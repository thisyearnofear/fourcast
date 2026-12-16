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

/**
 * GET /api/worldcup/verify?fixtureId=...
 *   The flagship judge endpoint. Walks the full proof-of-decision chain for a
 *   fixture in one call:
 *
 *     pre-event receipt (hash + integrity)
 *       → optional on-chain receipt commitment (if commitmentTx is provided)
 *       → TxLINE Merkle proof
 *       → on-chain Solana daily-root verification
 *       → optional independent Solana escrow settlement-effect verification
 *       → reconciliation (decision vs verified outcome + adherence)
 *
 *   No state is mutated. When Solana RPC is unreachable the reconciliation
 *   still completes on the proof alone — the on-chain anchor is a strengthening
 *   signal, not a hard dependency for the demo.
 *
 * Query params:
 *   fixtureId     — required, the TxLINE fixture id
 *   variant       — optional, 'allocate' (default) or 'pass'. Selects which
 *                   bound receipt to load when a fixture has multiple receipts
 *                   (e.g. the ALLOCATE flagship and the PASS-gate refusal).
 *   commitmentTx  — optional, a Solana tx signature that committed the receipt
 *                   contentHash on-chain via the Memo program.
 *   settlementTx  — optional, a Solana match-escrow settlement transaction.
 *                   Independently verified on-chain via Solana RPC (`meta.err`,
 *                   `match-escrow` program invocation, `txoracle` CPI, and net
 *                   lamport payout from escrow to recipient). Degrades cleanly
 *                   to `partial` when RPC is unreachable.
 *   x402Tx        — optional, a Sui x402 payment digest to link into the
 *                   canonical evidence timeline (also auto-resolved by receipt id).
 *   memoryBlobId  — optional, a Walrus memory blob id to link into the
 *                   canonical evidence timeline (also auto-resolved by receipt id).
 *   nearTx        — optional, a NEAR tx hash committing the same contentHash
 *                   via NEAR Social `set`.
 *
 * GET /api/worldcup/verify
 *   Returns TxLINE status only.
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

    // Select the receipt variant. 'allocate' (default) reads {fixtureId}.receipt.json;
    // 'pass' reads {fixtureId}.pass.receipt.json. This lets the judge walkthrough
    // show both the ALLOCATE flagship and the PASS-gate refusal on the same fixture.
    const variant = searchParams.get('variant') || 'allocate';
    const receiptFile = variant === 'pass' ? `${fixtureId}.pass.receipt.json` : `${fixtureId}.receipt.json`;
    const rawReceipt = txlineService.readReceiptFile(receiptFile);
    const receipt = rawReceipt ? accept(rawReceipt) : null;

    // On-chain verification is best-effort: a devnet/mainnet RPC failure must
    // not break the judge walkthrough. The reconciliation layer falls back to
    // proof-only verification when the verdict is null.
    let verification = null;
    try {
      verification = await verifyFixtureProof(replay.proof, replay.fixture);
    } catch (err) {
      console.error('[GET /api/worldcup/verify] on-chain check failed:', err.message);
      verification = { verdict: 'onchain-error', checks: [], nextStep: err.message };
    }

    // Optional on-chain receipt commitment verification. Only attempted when
    // the caller passes a commitmentTx signature — the create-commitment route
    // returns this signature after the client signs and submits.
    let commitment = null;
    const commitmentTx = searchParams.get('commitmentTx');
    if (commitmentTx && rawReceipt?.proof?.integrity?.contentHash) {
      try {
        commitment = await verifyCommitmentTx(commitmentTx, rawReceipt.proof.integrity.contentHash);
      } catch (err) {
        commitment = { ok: false, reason: err.message, signature: commitmentTx };
      }
    }

    // NEAR receipt anchor — same commitment role as the Solana memo, verified
    // server-side (the agent treasury signs, no client wallet step). Sources,
    // in precedence order:
    //   a) ?nearTx= param for ad-hoc verification
    //   b) the receipt's integrity.onchainCommitments.near — written by the
    //      anchor queue (services/near/nearAnchorQueue.js) after a drain
    //   c) the social contract's current state, when an account id is known —
    //      the judge-facing "no tx hash needed" check
    // A NEAR RPC failure degrades to a reason, never a route failure.
    let nearCommitment = null;
    const nearTxParam = searchParams.get('nearTx');
    const nearRecorded = rawReceipt?.proof?.integrity?.onchainCommitments?.near;
    const nearTxHash = nearTxParam || nearRecorded?.txHash || null;
    if (nearTxHash && rawReceipt?.proof?.integrity?.contentHash) {
      try {
        const { verifyCommitmentTx } = await import('@/services/near/nearReceiptCommitment');
        nearCommitment = {
          state: 'anchored',
          ...(await verifyCommitmentTx(nearTxHash, rawReceipt.proof.integrity.contentHash, {
            senderId: nearRecorded?.accountId || undefined,
          })),
        };
      } catch (err) {
        nearCommitment = { state: 'anchored', ok: false, reason: err.message, txHash: nearTxHash };
      }
    } else if (rawReceipt?.proof?.integrity?.contentHash) {
      nearCommitment = { state: 'not-anchored' };
      try {
        const { readAnchoredCommitment } = await import('@/services/near/nearReceiptCommitment');
        const { getNearConfig } = await import('@/services/near/nearConfig');
        const accountId = nearRecorded?.accountId || getNearConfig().accountId;
        if (accountId) {
          const found = await readAnchoredCommitment({ accountId, fixtureId });
          if (found.found && found.parsed?.contentHash === rawReceipt.proof.integrity.contentHash) {
            nearCommitment = {
              state: 'anchored',
              ok: true,
              match: true,
              via: 'contract-state',
              memo: found.memo,
              socialKey: found.socialKey,
            };
          }
        }
      } catch {
        // contract-state check is a bonus — 'not-anchored' already tells the truth
      }
    }

    const settlementTx = searchParams.get('settlementTx');
    const x402Tx = searchParams.get('x402Tx');
    const memoryBlobId = searchParams.get('memoryBlobId');

    // Run independent settlement-effect verification and optional x402/Walrus
    // ledger lookups concurrently so they never add serial latency.
    const [settlementVerification, x402Payment, memoryWrite] = await Promise.all([
      settlementTx ? verifySettlementTx(settlementTx) : Promise.resolve(null),
      resolveOptionalX402({ x402Tx, receiptId: receipt?.id || null }),
      resolveOptionalMemoryWrite({ memoryBlobId, receiptId: receipt?.id || null }),
    ]);

    // reconcile() accepts the raw (canonical) receipt and normalizes internally
    // so Person 1's verifyDecisionReceipt hashes the original proof payload.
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
