/**
 * Independent on-chain settlement-effect verifier for Fourcast's Solana
 * match-escrow program (devnet: AMT4n3imwTgHEpafKhsjfhfM5tKPXmTBVKvMCW4ohrvQ).
 *
 * Read-only: inspects a submitted settlement transaction via Solana JSON-RPC
 * `getTransaction`, confirms the transaction succeeded (`meta.err === null`),
 * confirms it invoked `match-escrow` with a settlement instruction (not merely
 * policy creation), checks whether TxLINE `txoracle` was CPI-invoked, and
 * verifies the net lamport transfer out of the escrow account to a recipient.
 */

const LAMPORTS_PER_SOL = 1_000_000_000;

export const MATCH_ESCROW_PROGRAM_ID =
  process.env.NEXT_PUBLIC_MATCH_ESCROW_PROGRAM_ID ||
  'AMT4n3imwTgHEpafKhsjfhfM5tKPXmTBVKvMCW4ohrvQ';

export const TXORACLE_PROGRAM_ID =
  process.env.NEXT_PUBLIC_TXORACLE_PROGRAM_ID ||
  '6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J';

const DEFAULT_RPC_URL =
  process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';

const DEFAULT_CLUSTER = process.env.SOLANA_CLUSTER || 'devnet';

function keyToString(key) {
  if (!key) return null;
  if (typeof key === 'string') return key;
  if (typeof key.pubkey === 'string') return key.pubkey;
  if (typeof key.toBase58 === 'function') return key.toBase58();
  if (key.pubkey && typeof key.pubkey.toBase58 === 'function') {
    return key.pubkey.toBase58();
  }
  return String(key);
}

function extractAccountKeys(tx) {
  const msg = tx?.transaction?.message || {};
  const baseKeys = Array.isArray(msg.accountKeys)
    ? msg.accountKeys
    : Array.isArray(msg.staticAccountKeys)
      ? msg.staticAccountKeys
      : [];
  const loadedWritable = tx?.meta?.loadedAddresses?.writable || [];
  const loadedReadonly = tx?.meta?.loadedAddresses?.readonly || [];
  return [...baseKeys, ...loadedWritable, ...loadedReadonly]
    .map(keyToString)
    .filter(Boolean);
}

function collectInvokedPrograms(tx, accountKeys) {
  const invoked = new Set();
  const msg = tx?.transaction?.message || {};
  const topIxs = Array.isArray(msg.instructions)
    ? msg.instructions
    : Array.isArray(msg.compiledInstructions)
      ? msg.compiledInstructions
      : [];

  for (const ix of topIxs) {
    if (ix?.programId) {
      invoked.add(keyToString(ix.programId));
    } else if (Number.isInteger(ix?.programIdIndex) && accountKeys[ix.programIdIndex]) {
      invoked.add(accountKeys[ix.programIdIndex]);
    }
  }

  for (const group of tx?.meta?.innerInstructions || []) {
    for (const ix of group?.instructions || []) {
      if (ix?.programId) {
        invoked.add(keyToString(ix.programId));
      } else if (Number.isInteger(ix?.programIdIndex) && accountKeys[ix.programIdIndex]) {
        invoked.add(accountKeys[ix.programIdIndex]);
      }
    }
  }

  for (const line of tx?.meta?.logMessages || []) {
    const match = /^Program ([1-9A-HJ-NP-Za-km-z]{32,44}) invoke \[/.exec(line);
    if (match) invoked.add(match[1]);
  }

  return invoked;
}

function detectInstructionNames(logs) {
  const names = [];
  for (const line of logs || []) {
    const match = /^Program log: Instruction: ([A-Za-z0-9_]+)/.exec(line);
    if (match) names.push(match[1]);
  }
  return names;
}

function explorerUrlFor(signature, cluster = DEFAULT_CLUSTER) {
  if (!signature) return null;
  const suffix = cluster === 'mainnet-beta' ? '' : `?cluster=${encodeURIComponent(cluster)}`;
  return `https://explorer.solana.com/tx/${signature}${suffix}`;
}

/**
 * Pure, deterministic analyzer over a Solana `getTransaction` response.
 * Separates verification logic from network transport for unit testing.
 */
export function analyzeSettlementTransaction(
  tx,
  {
    signature = null,
    expectedProgramId = MATCH_ESCROW_PROGRAM_ID,
    txoracleProgramId = TXORACLE_PROGRAM_ID,
    cluster = DEFAULT_CLUSTER,
  } = {}
) {
  const base = {
    ok: false,
    verified: false,
    rpcUnavailable: false,
    found: Boolean(tx),
    signature,
    cluster,
    explorerUrl: explorerUrlFor(signature, cluster),
    slot: tx?.slot ?? null,
    blockTime: tx?.blockTime ?? null,
    settledAt: tx?.blockTime ? new Date(tx.blockTime * 1000).toISOString() : null,
    feePayer: null,
    feeLamports: tx?.meta?.fee ?? null,
    programId: expectedProgramId,
    programMatched: false,
    settlementInstruction: null,
    txoracleCpiVerified: false,
    instructions: [],
    escrowAccount: null,
    escrowClosed: false,
    escrowDebitedLamports: 0,
    recipient: null,
    payoutLamports: 0,
    payoutSol: 0,
    balanceEffects: [],
    onchainError: tx?.meta?.err ?? null,
    reason: null,
  };

  if (!tx) {
    base.reason = 'settlement transaction not found on Solana cluster';
    return base;
  }

  if (tx.meta?.err != null) {
    base.reason = 'settlement transaction failed on-chain';
    return base;
  }

  const accountKeys = extractAccountKeys(tx);
  const logs = Array.isArray(tx.meta?.logMessages) ? tx.meta.logMessages : [];
  const invoked = collectInvokedPrograms(tx, accountKeys);
  const instructions = detectInstructionNames(logs);

  base.feePayer = accountKeys[0] || null;
  base.instructions = instructions;
  base.programMatched = invoked.has(expectedProgramId);
  base.txoracleCpiVerified = invoked.has(txoracleProgramId);

  if (!base.programMatched) {
    base.reason = `transaction did not invoke match-escrow program (${expectedProgramId})`;
    return base;
  }

  const settleIx = instructions.find((name) => /^SettlePolicy/i.test(name)) || null;
  base.settlementInstruction = settleIx;

  // Reject create-only transactions passed as settlement signatures.
  if (!settleIx && instructions.some((name) => /^CreatePolicy/i.test(name))) {
    base.reason = 'transaction created a policy rather than settling escrow';
    return base;
  }

  const pre = Array.isArray(tx.meta?.preBalances) ? tx.meta.preBalances : [];
  const post = Array.isArray(tx.meta?.postBalances) ? tx.meta.postBalances : [];
  const feeLamports = Number(tx.meta?.fee || 0);
  const count = Math.min(accountKeys.length, pre.length, post.length);

  const effects = [];
  for (let i = 0; i < count; i += 1) {
    const rawDelta = Number(post[i]) - Number(pre[i]);
    // Account 0 pays the transaction fee; add it back to isolate escrow payout/refund movement.
    const economicDelta = i === 0 ? rawDelta + feeLamports : rawDelta;
    if (rawDelta !== 0 || economicDelta !== 0) {
      effects.push({
        account: accountKeys[i],
        role: i === 0 ? 'fee-payer' : 'account',
        preLamports: Number(pre[i]),
        postLamports: Number(post[i]),
        deltaLamports: rawDelta,
        economicDeltaLamports: economicDelta,
        closed: Number(pre[i]) > 0 && Number(post[i]) === 0,
      });
    }
  }
  base.balanceEffects = effects;

  // Identify the escrow account drained and the recipient credited.
  const debits = effects
    .filter((e) => e.economicDeltaLamports < 0)
    .sort((a, b) => a.economicDeltaLamports - b.economicDeltaLamports);
  const credits = effects
    .filter((e) => e.economicDeltaLamports > 0)
    .sort((a, b) => b.economicDeltaLamports - a.economicDeltaLamports);

  const primaryDebit = debits.find((e) => e.closed) || debits[0] || null;
  const primaryCredit = credits[0] || null;

  if (primaryDebit) {
    base.escrowAccount = primaryDebit.account;
    base.escrowClosed = primaryDebit.closed;
    base.escrowDebitedLamports = Math.abs(primaryDebit.economicDeltaLamports);
  }

  if (primaryCredit) {
    base.recipient = primaryCredit.account;
    base.payoutLamports = primaryCredit.economicDeltaLamports;
    base.payoutSol = Number((primaryCredit.economicDeltaLamports / LAMPORTS_PER_SOL).toFixed(9));
  }

  if (base.payoutLamports <= 0 || base.escrowDebitedLamports <= 0) {
    base.reason = 'match-escrow invoked, but no net SOL payout effect was detected in account balances';
    return base;
  }

  base.ok = true;
  base.verified = true;
  return base;
}

/**
 * Fetch a Solana transaction via JSON-RPC and independently verify its escrow
 * settlement effects. Never throws; RPC failures return `rpcUnavailable: true`.
 */
export async function verifySettlementTx(
  signature,
  {
    rpcUrl = DEFAULT_RPC_URL,
    expectedProgramId = MATCH_ESCROW_PROGRAM_ID,
    txoracleProgramId = TXORACLE_PROGRAM_ID,
    cluster = DEFAULT_CLUSTER,
    timeoutMs = 8000,
    fetchImpl = fetch,
  } = {}
) {
  const sig = typeof signature === 'string' ? signature.trim() : '';
  if (!sig) {
    return analyzeSettlementTransaction(null, {
      signature: null,
      expectedProgramId,
      txoracleProgramId,
      cluster,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getTransaction',
        params: [
          sig,
          {
            encoding: 'json',
            commitment: 'confirmed',
            maxSupportedTransactionVersion: 0,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ...analyzeSettlementTransaction(null, {
          signature: sig,
          expectedProgramId,
          txoracleProgramId,
          cluster,
        }),
        rpcUnavailable: true,
        reason: `Solana RPC returned HTTP ${res.status}`,
      };
    }

    const payload = await res.json();
    if (payload?.error) {
      return {
        ...analyzeSettlementTransaction(null, {
          signature: sig,
          expectedProgramId,
          txoracleProgramId,
          cluster,
        }),
        rpcUnavailable: true,
        reason: `Solana RPC error: ${payload.error.message || JSON.stringify(payload.error)}`,
      };
    }

    return analyzeSettlementTransaction(payload?.result || null, {
      signature: sig,
      expectedProgramId,
      txoracleProgramId,
      cluster,
    });
  } catch (err) {
    return {
      ...analyzeSettlementTransaction(null, {
        signature: sig,
        expectedProgramId,
        txoracleProgramId,
        cluster,
      }),
      rpcUnavailable: true,
      reason: `Solana RPC unavailable: ${err.name === 'AbortError' ? 'timeout' : err.message}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export default {
  MATCH_ESCROW_PROGRAM_ID,
  TXORACLE_PROGRAM_ID,
  analyzeSettlementTransaction,
  verifySettlementTx,
};
