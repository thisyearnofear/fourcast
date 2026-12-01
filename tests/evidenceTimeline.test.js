import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { accept } from '@/services/txline/receiptAdapter';
import { reconcile } from '@/services/txline/reconciliationService';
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

function timelineFor({ verification = { verdict: 'proof-present' }, commitment = null, nearCommitment = null, settlementTx = null } = {}) {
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
    reconciliation,
    generatedAt: '2026-12-01T00:00:00.000Z',
  });
}

function stage(timeline, id) {
  return timeline.stages.find((item) => item.id === id);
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
