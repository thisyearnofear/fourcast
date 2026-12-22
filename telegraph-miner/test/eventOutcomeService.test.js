import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalEventOutcomeResponse,
  cascadeCalibrationResponse,
  normalizeEventProposition,
  outcomeEvidence,
} from '../src/eventOutcomeService.js';

describe('normalizeEventProposition', () => {
  it('preserves the proposition verbatim apart from whitespace compaction', () => {
    const got = normalizeEventProposition('  Did   ExampleCo reach 10% by 31 Dec 2026?  ');
    assert.equal(got.ok, true);
    assert.equal(got.event, 'Did ExampleCo reach 10% by 31 Dec 2026?');
  });

  it('rejects empty and over-long canonical inputs', () => {
    assert.equal(normalizeEventProposition('  ').ok, false);
    assert.equal(normalizeEventProposition('x'.repeat(257)).ok, false);
  });
});

describe('outcomeEvidence', () => {
  it('carries exact public-record quotes and their verification state', () => {
    const evidence = outcomeEvidence({
      source: 'wikipedia',
      evidence: {
        type: 'wikipedia_explicit_outcome',
        title: 'Example final',
        quote: 'A defeated B in the final.',
        quote_verified: true,
        relevance: 0.8,
      },
    });
    assert.equal(evidence.type, 'public_record_explicit_outcome');
    assert.equal(evidence.quote, 'A defeated B in the final.');
    assert.equal(evidence.quote_verified, true);
    assert.match(evidence.trust_boundary, /does not independently prove/);
  });

  it('keeps venue settlement evidence scoped to the named market', () => {
    const evidence = outcomeEvidence({
      source: 'polymarket',
      market: {
        platform: 'polymarket',
        question: 'Example market?',
        url: 'https://polymarket.com/event/example',
        resolution_source: 'https://example.test/source',
        rules_excerpt: 'Resolves yes if…',
      },
    });
    assert.equal(evidence.type, 'venue_settlement_record');
    assert.equal(evidence.market_question, 'Example market?');
    assert.equal(evidence.quote_verified, null);
    assert.match(evidence.trust_boundary, /not be generalized/);
  });
});

describe('canonical and calibration response shapes', () => {
  const result = {
    answer: {
      outcome: 'yes',
      resolved: true,
      resolved_yes: true,
      winner: 'Yes',
      resolved_at: '2026-01-01T00:00:00Z',
      sources: ['https://example.test/source'],
      summary: 'Example resolved yes.',
      status: 'resolved',
      source: 'wikipedia',
      evidence: {
        type: 'wikipedia_explicit_outcome',
        title: 'Example',
        quote: 'Example happened.',
        quote_verified: true,
      },
    },
    metadata: {},
  };

  it('omits resolved_yes only for unresolved outcomes and attaches evidence', () => {
    const yes = canonicalEventOutcomeResponse('Did Example happen?', result, { asOf: '2026-12-22T00:00:00Z' });
    assert.equal(yes.resolved_yes, true);
    assert.equal(yes.evidence.quote_verified, true);

    const unresolved = canonicalEventOutcomeResponse('Did Example happen?', { answer: null, metadata: {} });
    assert.equal(unresolved.outcome, 'unresolved');
    assert.equal('resolved_yes' in unresolved, false);
    assert.equal(unresolved.evidence, null);
  });

  it('maps only yes/no outcomes into Brier outcomes; unresolved is excluded', () => {
    const yes = cascadeCalibrationResponse('Did Example happen?', result);
    assert.equal(yes.calibration.scoring_eligible, true);
    assert.equal(yes.calibration.brier_outcome, 1);
    assert.equal(yes.epistemic_class, 'SOURCE_BACKED_RESOLUTION');

    const unresolved = cascadeCalibrationResponse('Did Example happen?', { answer: null, metadata: {} });
    assert.equal(unresolved.calibration.scoring_eligible, false);
    assert.equal(unresolved.calibration.brier_outcome, null);
    assert.equal(unresolved.epistemic_class, 'UNKNOWN');
    assert.equal(unresolved.calibration.unresolved_policy, 'excluded_not_scored_as_failure');
  });
});
