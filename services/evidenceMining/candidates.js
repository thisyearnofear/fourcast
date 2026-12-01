import crypto from 'node:crypto';

export function normalizeWhitespace(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

export function isoDateOnly(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function stableCandidateKey({ marketAddress, note, links = [] }) {
  const normalized = `${String(marketAddress || '').toLowerCase()}|${normalizeWhitespace(note).toLowerCase()}|${links
    .map((x) => String(x).toLowerCase())
    .sort()
    .join('|')}`;
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
}

export function createEvidenceCandidate({
  market,
  scout,
  note,
  links,
  claimDate,
  quote = null,
  confidence = 'LOW',
  sourceClass = 'web',
  exactExtraction = false,
  rationale = null,
  extra = {},
}) {
  const cleanLinks = [...new Set((links || []).filter(Boolean))].slice(0, 2);
  const cleanNote = normalizeWhitespace(note);
  const candidate = {
    ...extra,
    schemaVersion: 1,
    marketAddress: market.address,
    marketQuestion: market.question,
    marketCategory: market.category,
    marketOdds: market.odds,
    evidenceCutoffAt: market.evidenceCutoffAt,
    scout,
    note: cleanNote,
    links: cleanLinks,
    claimDate,
    quote: quote ? normalizeWhitespace(quote) : null,
    confidence,
    sourceClass,
    exactExtraction: Boolean(exactExtraction),
    rationale,
  };
  candidate.candidateKey = stableCandidateKey(candidate);
  return candidate;
}

function validHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function hasDatePrefix(note) {
  return /^As of \d{4}-\d{2}-\d{2}:/.test(note);
}

function extractNumbers(text) {
  return normalizeWhitespace(text).match(/-?\d+(?:\.\d+)?%?/g) || [];
}

function yearsIn(text) {
  return new Set((String(text || '').match(/\b20\d{2}\b/g) || []).map(Number));
}

function noteDatePrefix(note) {
  return String(note || '').match(/^As of (\d{4}-\d{2}-\d{2}):/)?.[1] || null;
}

function tokenOverlapScore(a, b) {
  const stop = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'will', 'from', 'into', 'are', 'was', 'were', 'has', 'have', 'had', 'not', 'per', 'its']);
  const tokens = (s) => new Set(normalizeWhitespace(s).toLowerCase().match(/[a-z0-9][a-z0-9_-]{2,}/g)?.filter((x) => !stop.has(x)) || []);
  const aa = tokens(a);
  const bb = tokens(b);
  if (!aa.size || !bb.size) return 0;
  let overlap = 0;
  for (const x of aa) if (bb.has(x)) overlap += 1;
  return overlap / Math.min(aa.size, bb.size);
}

/**
 * Deterministic pre-submission audit. This is deliberately stricter than the
 * Delphi API schema: it is a quality gate for evidence we would be comfortable
 * showing to a human reviewer, not merely a valid multipart request.
 */
export function auditEvidenceCandidate(candidate, { now = new Date() } = {}) {
  const checks = [];
  const add = (name, passed, severity, message) => checks.push({ name, passed: Boolean(passed), severity, message });

  add('schema.market', Boolean(candidate.marketAddress && candidate.marketQuestion), 'fail', 'candidate is bound to one market');
  add('schema.note', Boolean(candidate.note && candidate.note.length <= 8000), 'fail', 'note is present and under the 8,000 character API cap');
  add('schema.links', candidate.links?.length >= 1 && candidate.links.length <= 2 && candidate.links.every(validHttpUrl), 'fail', '1-2 valid HTTP(S) source links');
  add('schema.date-prefix', hasDatePrefix(candidate.note || ''), 'fail', 'note starts with an explicit "As of YYYY-MM-DD:" date');

  const claimTime = Date.parse(candidate.claimDate || '');
  add('temporal.claim-date', Number.isFinite(claimTime) && claimTime <= now.getTime() + 86_400_000, 'fail', 'claim date is parseable and not implausibly future-dated');

  const cutoff = Date.parse(candidate.evidenceCutoffAt || '');
  add('temporal.before-cutoff', !Number.isFinite(cutoff) || cutoff > now.getTime(), 'fail', 'market evidence cutoff has not passed');

  const minimumQuoteLength = candidate.exactExtraction ? 10 : 30;
  add('traceability.quote', Boolean(candidate.quote && candidate.quote.length >= minimumQuoteLength), 'review', 'exact source quote/extraction is retained for review');
  add('traceability.source-class', ['official_api', 'official_page', 'official_feed', 'web'].includes(candidate.sourceClass), 'review', 'source class is explicit');

  const overlap = candidate.quote ? tokenOverlapScore(candidate.note, candidate.quote) : 0;
  add(
    'traceability.lexical-overlap',
    candidate.exactExtraction || overlap >= 0.12,
    'review',
    `note shares enough source vocabulary with the retained extraction (overlap ${overlap.toFixed(2)})`
  );

  const numbersInNote = extractNumbers(candidate.note);
  const numbersInQuote = extractNumbers(candidate.quote || '');
  const numericTrace = numbersInNote.length === 0 || numbersInNote.some((n) => numbersInQuote.includes(n));
  add('traceability.numeric', candidate.exactExtraction || numericTrace, 'review', 'at least one numeric claim traces to the retained extraction');

  const questionOverlap = tokenOverlapScore(`${candidate.marketQuestion || ''} ${(candidate.dataSources || []).join(' ')}`, candidate.note || '');
  add(
    'traceability.question-overlap',
    questionOverlap >= 0.08,
    'review',
    `note shares enough market-specific vocabulary with the question (overlap ${questionOverlap.toFixed(2)})`
  );

  const noteDate = noteDatePrefix(candidate.note || '');
  add('traceability.claim-date-consistency', Boolean(noteDate && candidate.claimDate && noteDate === candidate.claimDate), 'review', 'note date prefix matches the structured claim date');

  const questionYears = yearsIn(candidate.marketQuestion || '');
  const evidenceYears = yearsIn(`${candidate.note || ''} ${candidate.quote || ''}`);
  const targetYear = questionYears.size ? Math.max(...questionYears) : null;
  const staleYear = targetYear ? [...evidenceYears].some((year) => year < targetYear - 1) : false;
  add('temporal.no-stale-year', !staleYear, 'review', 'note/extraction does not rely on an implausibly stale year for a future-dated market');

  add(
    'provenance.evidence-nature',
    ['observation', 'current_state', 'forecast', 'web_mention'].includes(candidate.evidenceNature),
    'review',
    'candidate declares whether it is an observation, current-state, forecast, or retrieved web mention'
  );

  const certainty = /\b(certain|guaranteed|definitely will|impossible|already resolved|final result)\b/i.test(candidate.note || '');
  add('epistemic.no-overclaim', !certainty, 'fail', 'note does not overclaim a future outcome');

  const fails = checks.filter((c) => !c.passed && c.severity === 'fail');
  const reviews = checks.filter((c) => !c.passed && c.severity === 'review');
  return {
    status: fails.length ? 'fail' : reviews.length ? 'review' : 'pass',
    checks,
    failedChecks: checks.filter((c) => !c.passed).map((c) => c.name),
  };
}

export function dedupeCandidates(candidates) {
  const seen = new Set();
  const out = [];
  for (const candidate of candidates) {
    if (seen.has(candidate.candidateKey)) continue;
    seen.add(candidate.candidateKey);
    out.push(candidate);
  }
  return out;
}

export function toEvidenceSubmission(candidate) {
  return {
    marketAddress: candidate.marketAddress,
    note: candidate.note,
    links: candidate.links,
  };
}
