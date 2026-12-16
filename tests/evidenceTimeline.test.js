import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { accept } from '@/services/txline/receiptAdapter';
import { reconcile } from '@/services/txline/reconciliationService';
import {
  analyzeSettlementTransaction,
  MATCH_ESCROW_PROGRAM_ID,
  TXORACLE_PROGRAM_ID,
} from '@/services/txline/settlementVerify';
import {
  buildEvidenceTimeline,
  EVIDENCE_TIMELINE_VERSION,
} from '@/services/evidenceTimeline/buildEvidenceTimeline';

const REPLAY_DIR = path.join(process.cwd(), 'data', 'txline-replays');
const FIXTURE_ID = '18175981';

function loadFixture() {
  return JSON.parse(fs.readFileSync(path.join(REPLAY_DIR, `${FIXTURE_ID}.json`), 'utf8'));
}

function loadReceipt() {
  return JSON.parse(fs.readFileSync(path.join(REPLAY_DIR, `${FIXTURE_ID}.receipt.json`), 'utf8'));
}

function timelineFor({
  verification = { verdict: 'proof-present' },
  commitment = null,
  nearCommitment = null,
  settlementTx = null,
  settlementVerification = null,
  x402Payment = null,
  memoryWrite = null,
} = {}) {
  const replay = loadFixture();
  const rawReceipt = loadReceipt();
  const receipt = accept(rawReceipt);
  const reconciliation = reconcile({
    receipt: rawReceipt,
    proof: replay.proof,
    verification,
    settlementTx,
    fixtureId: FIXTURE_ID,
  });
  return buildEvidenceTimeline({
    fixtureId: FIXTURE_ID,
    variant: 'allocate',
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
    generatedAt: '2026-12-01T00:00:00.000Z',
  });
}

function stage(timeline, id) {
  return timeline.stages.find((item) => item.id === id);
}

function mockSettleTx({
  err = null,
  programId = MATCH_ESCROW_PROGRAM_ID,
  includeOracleCpi = true,
  instruction = 'SettlePolicyV4',
  preBalances = [6870998821, 51153160, 51153160],
  postBalances = [6870988821, 102306320, 0],
  fee = 10000,
} = {}) {
  const logs = [
    `Program ${programId} invoke [1]`,
    `Program log: Instruction: ${instruction}`,
  ];
  if (includeOracleCpi) {
    logs.push(
      `Program ${TXORACLE_PROGRAM_ID} invoke [2]`,
      'Program log: Instruction: ValidateStatV4'
    );
  }
  return {
    slot: 519658033,
    blockTime: 1794054051,
    transaction: {
      message: {
        accountKeys: [
          'G33naaudTAyEWFnfLET51aWGNLry5BwUtZt6KwcniFoj',
          '7bsJvgpub1P3JiW2re6LGbkq3g2YqXGGypktGXthwbVw',
          'DfYL8R6HdqE2RwgETT3YDTYiRe1o13kPjz6J3fzcKUUu',
          programId,
        ],
        instructions: [{ programIdIndex: 3 }],
      },
    },
    meta: {
      err,
      fee,
      preBalances,
      postBalances,
      logMessages: logs,
      innerInstructions: [],
    },
  };
}

describe('canonical decision evidence timeline', () => {
  it('emits the v1 envelope with the canonical stage order', () => {
    const timeline = timelineFor();
    expect(timeline.schemaVersion).toBe(EVIDENCE_TIMELINE_VERSION);
    expect(timeline.subject).toEqual({
      type: 'fixture-decision',
      fixtureId: FIXTURE_ID,
      receiptId: expect.any(String),
      variant: 'allocate',
    });
    expect(timeline.stages.map((item) => item.id)).toEqual([
      'evidence',
      'simulation',
      'policy-decision',
      'receipt',
      'commitment',
      'execution',
      'outcome-proof',
      'oracle-verification',
      'settlement',
      'reconciliation',
    ]);
  });

  it('marks evidence, simulation, policy decision, receipt, proof, and reconciliation complete for the flagship replay', () => {
    const timeline = timelineFor();
    for (const id of ['evidence', 'simulation', 'policy-decision', 'receipt', 'outcome-proof', 'reconciliation']) {
      expect(stage(timeline, id).state).toBe('complete');
    }
    expect(stage(timeline, 'oracle-verification').state).toBe('partial');
    expect(stage(timeline, 'execution').state).toBe('not_applicable');
    expect(stage(timeline, 'execution').summary).toContain('Dry-run');
  });

  it('keeps absent commitments and settlement visible as gaps rather than implying verification', () => {
    const timeline = timelineFor();
    expect(stage(timeline, 'commitment').state).toBe('missing');
    expect(stage(timeline, 'settlement').state).toBe('missing');
    expect(timeline.gaps.map((gap) => gap.stage)).toEqual(expect.arrayContaining(['commitment', 'settlement']));
  });

  it('marks a matching chain commitment complete without hiding the oracle state', () => {
    const timeline = timelineFor({
      verification: { verdict: 'verified', dailyRootPda: 'root-pda' },
      commitment: { ok: true, match: true, signature: 'solana-signature' },
    });
    expect(stage(timeline, 'commitment').state).toBe('complete');
    expect(stage(timeline, 'commitment').links[0].url).toContain('solana-signature');
    expect(stage(timeline, 'oracle-verification').state).toBe('complete');
  });

  it('treats a linked settlement transaction as partial until its effect is independently verified', () => {
    const timeline = timelineFor({ settlementTx: 'settlement-signature' });
    expect(stage(timeline, 'settlement').state).toBe('partial');
    expect(stage(timeline, 'settlement').summary).toContain('does not yet independently verify');
    expect(stage(timeline, 'settlement').links[0].url).toContain('settlement-signature');
  });

  it('marks settlement complete when independent escrow verification proves payout on-chain', () => {
    const settlementVerification = analyzeSettlementTransaction(mockSettleTx(), {
      signature: '4UE3YM9xQHVRSxfGecAfs82h56k4hH6LevHCM5KMygJ2Vd4apzACSByPJfyUt6LaqtUgUZR7L96wntrGwSJYTPzX',
    });
    expect(settlementVerification.ok).toBe(true);
    expect(settlementVerification.verified).toBe(true);
    expect(settlementVerification.txoracleCpiVerified).toBe(true);
    expect(settlementVerification.escrowClosed).toBe(true);
    expect(settlementVerification.payoutSol).toBe(0.05115316);

    const timeline = timelineFor({
      settlementTx: settlementVerification.signature,
      settlementVerification,
    });
    expect(stage(timeline, 'settlement').state).toBe('complete');
    expect(stage(timeline, 'settlement').summary).toContain('0.05115316 SOL');
    expect(stage(timeline, 'settlement').evidence.recipient).toBe('7bsJvgpub1P3JiW2re6LGbkq3g2YqXGGypktGXthwbVw');
    expect(timeline.gaps.map((g) => g.stage)).not.toContain('settlement');
  });

  it('rejects CreatePolicy and failed transactions and marks settlement failed in gaps', () => {
    const createOnly = analyzeSettlementTransaction(
      mockSettleTx({ instruction: 'CreatePolicy', includeOracleCpi: false }),
      { signature: 'create-only-sig' }
    );
    expect(createOnly.ok).toBe(false);
    expect(createOnly.reason).toContain('created a policy');

    const failedOnchain = analyzeSettlementTransaction(
      mockSettleTx({ err: { InstructionError: [0, { Custom: 6000 }] } }),
      { signature: 'failed-sig' }
    );
    expect(failedOnchain.ok).toBe(false);

    const timeline = timelineFor({
      settlementTx: 'create-only-sig',
      settlementVerification: createOnly,
    });
    expect(stage(timeline, 'settlement').state).toBe('failed');
    expect(timeline.gaps.map((g) => g.stage)).toContain('settlement');
  });

  it('recovers exact payout when the recipient is also the transaction fee payer', () => {
    const feePayerWins = analyzeSettlementTransaction(
      mockSettleTx({
        preBalances: [1_000_000_000, 0, 50_000_000],
        postBalances: [1_049_990_000, 0, 0],
        fee: 10_000,
      }),
      { signature: 'fee-payer-wins' }
    );
    expect(feePayerWins.ok).toBe(true);
    expect(feePayerWins.recipient).toBe('G33naaudTAyEWFnfLET51aWGNLry5BwUtZt6KwcniFoj');
    expect(feePayerWins.payoutLamports).toBe(50_000_000);
    expect(feePayerWins.escrowClosed).toBe(true);
  });

  it('keeps settlement partial when Solana RPC is unavailable', () => {
    const timeline = timelineFor({
      settlementTx: 'rpc-down-sig',
      settlementVerification: {
        ok: false,
        verified: false,
        rpcUnavailable: true,
        reason: 'Solana RPC unavailable: timeout',
      },
    });
    expect(stage(timeline, 'settlement').state).toBe('partial');
    expect(stage(timeline, 'settlement').summary).toContain('RPC was unavailable');
  });

  it('appends optional x402-payment and memory-write stages when linked', () => {
    const timeline = timelineFor({
      x402Payment: {
        tx_digest: 'SuiDigest123',
        usdc: 25000,
        network: 'sui:mainnet',
        status: 'delivered',
        resource: '/api/intel/signal',
      },
      memoryWrite: {
        kind: 'calibration',
        namespace: 'fourcast',
        memkey: 'txline:18175981',
        version: 2,
        blob_id: 'walrus_blob_abc',
        network: 'sui:mainnet',
      },
    });
    expect(stage(timeline, 'x402-payment').state).toBe('complete');
    expect(stage(timeline, 'x402-payment').summary).toContain('0.0250 USDC');
    expect(stage(timeline, 'memory-write').state).toBe('complete');
    expect(stage(timeline, 'memory-write').evidence.blobId).toBe('walrus_blob_abc');
  });

  it('surfaces a failed commitment and failed oracle verification as failed stages', () => {
    const timeline = timelineFor({
      verification: { verdict: 'onchain-mismatch' },
      commitment: { ok: false, match: false, signature: 'bad-signature' },
    });
    expect(stage(timeline, 'commitment').state).toBe('failed');
    expect(stage(timeline, 'oracle-verification').state).toBe('failed');
    expect(timeline.gaps.map((gap) => gap.stage)).toEqual(expect.arrayContaining(['commitment', 'oracle-verification']));
  });
});
