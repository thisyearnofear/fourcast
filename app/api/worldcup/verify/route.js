import txlineService from '@/services/txline/txlineService';
import { verifyFixtureProof } from '@/services/txline/solanaVerify';
import { accept } from '@/services/txline/receiptAdapter';
import { reconcile } from '@/services/txline/reconciliationService';
import { verifyCommitmentTx } from '@/services/txline/receiptCommitment';
import { verifySettlementTx } from '@/services/txline/settlementVerify';
import { buildEvidenceTimeline } from '@/services/evidenceTimeline/buildEvidenceTimeline';
import { query } from '@/services/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function resolveOptionalX402({ x402Tx, receiptId }) {
  try {
    if (x402Tx) {
      const rows = await query(
        'SELECT tx_digest, answer_key, payer, seller, usdc, network, resource, run_id, status, error, delivered_at FROM x402_payments WHERE tx_digest = ? LIMIT 1',
        [x402Tx]
      );
      if (rows?.[0]) return rows[0];
      return { txDigest: x402Tx, status: 'claimed', network: 'sui:mainnet' };
    }
    if (receiptId) {
      const rows = await query(
        'SELECT tx_digest, answer_key, payer, seller, usdc, network, resource, run_id, status, error, delivered_at FROM x402_payments WHERE run_id = ? OR signal_id = ? ORDER BY created_at DESC LIMIT 1',
        [receiptId, receiptId]
      );
      if (rows?.[0]) return rows[0];
    }
  } catch {
    if (x402Tx) return { txDigest: x402Tx, status: 'claimed', network: 'sui:mainnet' };
  }
  return null;
}

async function resolveOptionalMemoryWrite({ memoryBlobId, receiptId }) {
  try {
    if (memoryBlobId) {
      const rows = await query(
        'SELECT kind, namespace, memkey, version, text_sha256, blob_id, memory_id, network, trigger_receipt, error, written_at FROM memory_writes WHERE blob_id = ? LIMIT 1',
        [memoryBlobId]
      );
      if (rows?.[0]) return rows[0];
      return { blobId: memoryBlobId, network: 'sui:mainnet' };
    }
    if (receiptId) {
      const rows = await query(
        'SELECT kind, namespace, memkey, version, text_sha256, blob_id, memory_id, network, trigger_receipt, error, written_at FROM memory_writes WHERE trigger_receipt = ? ORDER BY version DESC, created_at DESC LIMIT 1',
        [receiptId]
      );
      if (rows?.[0]) return rows[0];
    }
  } catch {
    if (memoryBlobId) return { blobId: memoryBlobId, network: 'sui:mainnet' };
  }
  return null;
}

async function resolveNearCommitment({ nearTxParam, nearRecorded, contentHash, fixtureId }) {
  if (!contentHash) return null;
  const nearTxHash = nearTxParam || nearRecorded?.txHash || null;

  const tryContractState = async (accountId) => {
    const { readAnchoredCommitment } = await import('@/services/near/nearReceiptCommitment');
    const found = await withTimeout(
      readAnchoredCommitment({ accountId, fixtureId }),
      3000,
      'NEAR contract-state check'
    );
    if (found?.found && found.parsed?.contentHash === contentHash) {
      return {
        state: 'anchored',
        ok: true,
        match: true,
        via: 'contract-state',
        txHash: nearTxHash || undefined,
        memo: found.memo,
        socialKey: found.socialKey,
      };
    }
    return null;
  };

  if (nearTxHash) {
    try {
      const { verifyCommitmentTx: verifyNearTx } = await import('@/services/near/nearReceiptCommitment');
      const verified = await withTimeout(
        verifyNearTx(nearTxHash, contentHash, {
          senderId: nearRecorded?.accountId || undefined,
        }),
        3500,
        'NEAR tx lookup'
      );
      return { state: 'anchored', ...verified };
    } catch (err) {
      // Public testnet archival RPC can stall on historical tx hashes; fall back
      // to verifying the current NEAR Social contract state before degrading.
      try {
        const { getNearConfig } = await import('@/services/near/nearConfig');
        const accountId = nearRecorded?.accountId || getNearConfig().accountId;
        if (accountId) {
          const fallback = await tryContractState(accountId);
          if (fallback) return fallback;
        }
      } catch {
        // fall through to honest degraded error
      }
      return { state: 'anchored', ok: false, reason: err.message, txHash: nearTxHash };
    }
  }

  try {
    const { getNearConfig } = await import('@/services/near/nearConfig');
    const accountId = nearRecorded?.accountId || getNearConfig().accountId;
    if (accountId) {
      const found = await tryContractState(accountId);
      if (found) return found;
    }
  } catch {
    // contract-state check is a bonus — 'not-anchored' already tells the truth
  }
  return { state: 'not-anchored' };
}

/**
 * GET /api/worldcup/verify?fixtureId=...
 *   The flagship judge endpoint. Walks the full proof-of-decision chain for a
 *   fixture in one call:
 *
 *     pre-event receipt (hash + integrity)
 *       → optional on-chain receipt commitment (Solana Memo / NEAR Social)
 *       → TxLINE Merkle proof
 *       → on-chain Solana daily-root verification
 *       → optional independent Solana escrow settlement-effect verification
 *       → reconciliation (decision vs verified outcome + adherence)
 *
 *   No state is mutated. External RPC checks run in parallel with bounded
 *   timeouts so a slow devnet/testnet RPC never stalls the response.
 */
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const fixtureId = searchParams.get('fixtureId');

    if (!fixtureId) {
      return Response.json({
        success: true,
        status: txlineService.getTxlineStatus(),
        timestamp: new Date().toISOString(),
      });
    }

    const replay = txlineService.readReplayFixture(fixtureId);
    if (!replay || !replay.proof) {
      return Response.json(
        {
          success: false,
          error: 'No proof cached for fixture - finish TxLINE snapshot first',
          fixtureId,
        },
        { status: 404 }
      );
    }

    const variant = searchParams.get('variant') || 'allocate';
    const receiptFile = variant === 'pass' ? `${fixtureId}.pass.receipt.json` : `${fixtureId}.receipt.json`;
    const rawReceipt = txlineService.readReceiptFile(receiptFile);
    const receipt = rawReceipt ? accept(rawReceipt) : null;
    const contentHash = rawReceipt?.proof?.integrity?.contentHash || null;

    const commitmentTx = searchParams.get('commitmentTx');
    const nearTxParam = searchParams.get('nearTx');
    const nearRecorded = rawReceipt?.proof?.integrity?.onchainCommitments?.near;
    const settlementTx = searchParams.get('settlementTx');
    const x402Tx = searchParams.get('x402Tx');
    const memoryBlobId = searchParams.get('memoryBlobId');

    const [
      verification,
      commitment,
      nearCommitment,
      settlementVerification,
      x402Payment,
      memoryWrite,
    ] = await Promise.all([
      withTimeout(verifyFixtureProof(replay.proof, replay.fixture), 7000, 'Solana proof verification')
        .catch((err) => {
          console.error('[GET /api/worldcup/verify] on-chain check failed:', err.message);
          return { verdict: 'onchain-error', checks: [], nextStep: err.message };
        }),
      commitmentTx && contentHash
        ? withTimeout(verifyCommitmentTx(commitmentTx, contentHash), 5000, 'Solana commitment check')
            .catch((err) => ({ ok: false, reason: err.message, signature: commitmentTx }))
        : Promise.resolve(null),
      resolveNearCommitment({ nearTxParam, nearRecorded, contentHash, fixtureId }),
      settlementTx ? verifySettlementTx(settlementTx, { timeoutMs: 6000 }) : Promise.resolve(null),
      resolveOptionalX402({ x402Tx, receiptId: receipt?.id || null }),
      resolveOptionalMemoryWrite({ memoryBlobId, receiptId: receipt?.id || null }),
    ]);

    const reconciliation = reconcile({
      receipt: rawReceipt,
      proof: replay.proof,
      verification,
      settlementTx,
      fixtureId,
    });

    const evidenceTimeline = buildEvidenceTimeline({
      fixtureId,
      variant,
      receipt,
      proof: replay.proof,
      verification,
      commitment,
      nearCommitment,
      settlementTx,
      settlementVerification,
      reconciliation,
      x402Payment,
      memoryWrite,
    });

    return Response.json({
      success: true,
      provider: 'txline',
      fixtureId,
      variant,
      receipt,
      proof: replay.proof,
      verification,
      commitment,
      nearCommitment,
      settlementVerification,
      reconciliation,
      evidenceTimeline,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[GET /api/worldcup/verify]', err);
    return Response.json({ success: false, error: err.message }, { status: 500 });
  }
}
