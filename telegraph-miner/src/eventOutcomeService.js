/**
 * Shared EVENT_OUTCOME_RESOLUTION assembly.
 *
 * The canonical endpoint and the Cascade calibration facade must never drift:
 * both call this module. The facade may relabel the result for calibration,
 * but it may not resolve a different proposition or relax the fail-closed
 * evidence rules.
 */

import { resolveFromMarkets } from './marketResolution.js';
import { resolvePublicEvent } from './publicEventResolution.js';

const MAX_CANONICAL_EVENT_BYTES = 256;

export function normalizeEventProposition(value) {
  const event = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!event) return { ok: false, error: 'missing_event', message: 'Pass the complete event or question.' };
  if (Buffer.byteLength(event, 'utf8') > MAX_CANONICAL_EVENT_BYTES) {
    return {
      ok: false,
      error: 'event_too_long',
      message: `The canonical event input is limited to ${MAX_CANONICAL_EVENT_BYTES} bytes.`,
    };
  }
  return { ok: true, event };
}

function compactWhitespace(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Evidence attached to an outcome. `quote_verified` means the exact normalized
 * sentence returned here appears in the retrieved source extract. It does not
 * mean the source itself is true; venue and public-record provenance remain
 * separate trust layers.
 */
export function outcomeEvidence(answer) {
  if (!answer) return null;

  if (
    answer.evidence?.type === 'wikipedia_explicit_outcome'
    || answer.evidence?.type === 'wikipedia_explicit_occurrence'
    || answer.evidence?.type === 'parallel_primary_source_occurrence'
  ) {
    return {
      type: 'public_record_explicit_outcome',
      source: answer.source ?? 'wikipedia',
      title: answer.evidence.title ?? null,
      url: answer.evidence.url ?? null,
      publish_date: answer.evidence.publish_date ?? null,
      quote: answer.evidence.quote ?? null,
      quote_verified: answer.evidence.quote_verified === true,
      relevance: answer.evidence.relevance ?? null,
      coverage: answer.evidence.coverage ?? null,
      trust_boundary:
        'The quote proves that the cited source contains this outcome sentence; it does not independently prove the underlying real-world claim.',
    };
  }

  if (answer.market) {
    return {
      type: 'venue_settlement_record',
      source: answer.source ?? answer.market.platform ?? null,
      market_question: answer.market.question ?? null,
      market_url: answer.market.url ?? null,
      resolution_source: answer.market.resolution_source ?? null,
      rules_excerpt: answer.market.rules_excerpt ?? null,
      quote: null,
      quote_verified: null,
      trust_boundary:
        'The venue settlement record is oracle evidence for that named market; it is not a cryptographic proof and must not be generalized to a different event.',
    };
  }

  return {
    type: 'source_backed_outcome',
    source: answer.source ?? null,
    quote: null,
    quote_verified: null,
    trust_boundary: 'Inspect sources and summary; no stronger evidence contract is claimed.',
  };
}

/** Resolve one canonical event using the same precedence as /event-outcome. */
export async function resolveCanonicalEventOutcome(event) {
  const [marketResult, publicResult] = await Promise.all([
    resolveFromMarkets({ event, question: event }),
    resolvePublicEvent(event),
  ]);
  return marketResult.answer || marketResult.metadata?.error !== 'absent'
    ? marketResult
    : publicResult;
}

/** Shape the network-facing canonical response. */
export function canonicalEventOutcomeResponse(event, result, { asOf = new Date().toISOString() } = {}) {
  const answer = result.answer;
  const outcome = answer?.outcome || 'unresolved';
  const settledYesNo = outcome === 'yes' || outcome === 'no';
  return {
    event,
    outcome,
    resolved: Boolean(answer?.resolved),
    ...(settledYesNo ? { resolved_yes: outcome === 'yes' } : {}),
    winner: answer?.winner ?? null,
    resolved_at: answer?.resolved_at ?? null,
    sources: answer?.sources || [],
    summary:
      answer?.summary ||
      result.metadata?.message ||
      'No supported settlement or explicit public-record evidence was found; the event is unresolved here.',
    settlement_status: answer?.status || 'absent',
    market: answer?.market || null,
    evidence: outcomeEvidence(answer),
    verified: false,
    proof: null,
    as_of: asOf,
  };
}

/**
 * Calibration view of the same resolution. An unresolved claim is excluded
 * from scoring rather than silently treated as a miss or as zero confidence.
 */
export function cascadeCalibrationResponse(claim, result, { asOf = new Date().toISOString() } = {}) {
  const canonical = canonicalEventOutcomeResponse(claim, result, { asOf });
  const scoringEligible = canonical.outcome === 'yes' || canonical.outcome === 'no';
  return {
    schema: 'fourcast.cascade-calibration.v1',
    claim,
    normalized_event: compactWhitespace(claim),
    epistemic_class: scoringEligible ? 'SOURCE_BACKED_RESOLUTION' : 'UNKNOWN',
    resolution_state: scoringEligible
      ? canonical.outcome === 'yes'
        ? 'resolved_yes'
        : 'resolved_no'
      : 'unresolved',
    outcome: canonical.outcome,
    resolved: canonical.resolved,
    ...(scoringEligible ? { resolved_yes: canonical.resolved_yes } : {}),
    winner: canonical.winner,
    resolved_at: canonical.resolved_at,
    sources: canonical.sources,
    summary: canonical.summary,
    settlement_status: canonical.settlement_status,
    market: canonical.market,
    evidence: canonical.evidence,
    calibration: {
      scoring_eligible: scoringEligible,
      brier_outcome: scoringEligible ? (canonical.outcome === 'yes' ? 1 : 0) : null,
      unresolved_policy: 'excluded_not_scored_as_failure',
      proposition_policy: 'verbatim_no_semantic_substitution',
    },
    limitations: [
      'This resolves whether cited venue or public-record evidence supports the exact proposition; it does not establish causation or business impact.',
      'Unresolved means evidence was absent, ambiguous, open, pending, void, or outside supported sources; it is not evidence that the claim is false.',
      'Prediction-market settlement is valid only for the named market and must not be substituted for a broader real-world claim.',
    ],
    verified: false,
    proof: null,
    as_of: asOf,
  };
}
