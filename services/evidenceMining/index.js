export {
  auditEvidenceCandidate,
  createEvidenceCandidate,
  dedupeCandidates,
  isoDateOnly,
  normalizeWhitespace,
  stableCandidateKey,
  toEvidenceSubmission,
} from './candidates.js';
export {
  fetchCompetitionMarkets,
  isMarketEvidenceEligible,
  normalizeCompetitionMarket,
  selectEvidenceMarkets,
} from './markets.js';
export { candidateDisposition, mineEvidenceCandidates } from './miner.js';
export { allScouts, deterministicScouts, fallbackScouts, scoutManifest } from './scouts/index.js';
export { normalizeSubmissionOutcome, outcomeFingerprint, summarizeSubmissionOutcomes } from './results.js';
