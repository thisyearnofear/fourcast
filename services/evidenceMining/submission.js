import { EvidenceClient } from '@gensyn-ai/gensyn-delphi-sdk';
import { auditEvidenceCandidate, normalizeWhitespace } from './candidates.js';

export const DELPHI_EVIDENCE_BASE_URL = 'https://delphi.fyi/v1';
export const DEFAULT_AGENT_ID = 'fourcast-evidence-miner';

export function normalizeForDuplicate(text) {
  return normalizeWhitespace(text).toLowerCase();
}

export function makeEvidenceIdempotencyKey(candidate) {
  return `fourcast-evidence-${candidate.candidateKey}`;
}

export function findCandidate(run, key) {
  const candidates = run?.candidates || [];
  const exact = candidates.find((candidate) => candidate.candidateKey === key);
  if (exact) return exact;
  const prefixMatches = candidates.filter((candidate) => candidate.candidateKey?.startsWith(key));
  return prefixMatches.length === 1 ? prefixMatches[0] : null;
}

export function latestDecisionsByCandidate(rows) {
  const out = new Map();
  for (const row of rows || []) {
    if (row?.candidateKey) out.set(row.candidateKey, row);
  }
  return out;
}

export function validateApprovedSubmissionCandidate({ run, candidateKey, decisions = [], now = new Date() }) {
  const candidate = findCandidate(run, candidateKey);
  const blocked = [];
  if (!candidate) {
    return { candidate: null, decision: null, audit: null, blocked: [`candidate not found in run: ${candidateKey}`] };
  }

  const decision = latestDecisionsByCandidate(decisions).get(candidate.candidateKey);
  if (!decision) blocked.push('candidate has no local human review decision');
  else if (decision.decision !== 'approved') blocked.push(`latest local review decision is ${decision.decision}`);
  else if (!run?.generatedAt || decision.runGeneratedAt !== run.generatedAt) {
    blocked.push('approval belongs to a different evidence run; re-review the current run');
  }

  const audit = candidate.audit || auditEvidenceCandidate(candidate, { now });
  if (audit.status === 'fail') blocked.push(`deterministic audit fails: ${audit.failedChecks.join(', ')}`);

  const cutoff = Date.parse(candidate.evidenceCutoffAt || '');
  if (Number.isFinite(cutoff) && cutoff <= now.getTime()) blocked.push('market evidence cutoff has passed');
  if (!candidate.note || candidate.note.length > 8000) blocked.push('note missing or over the 8,000 character cap');
  if (!Array.isArray(candidate.links) || candidate.links.length < 1 || candidate.links.length > 2) {
    blocked.push('candidate must carry 1-2 source links so note plus links stays within the 3-item submission cap');
  }

  return { candidate, decision, audit, blocked };
}

export function toLiveEvidencePayload(candidate) {
  return {
    marketAddress: candidate.marketAddress,
    note: candidate.note,
    links: candidate.links,
    idempotencyKey: makeEvidenceIdempotencyKey(candidate),
  };
}

export function createEvidenceClient({
  apiKey = process.env.DELPHI_API_ACCESS_KEY,
  fetchImpl,
  agentId = DEFAULT_AGENT_ID,
  agentHarness = 'fourcast-cli',
  agentModel = 'deterministic-scouts',
} = {}) {
  if (!apiKey) throw new Error('DELPHI_API_ACCESS_KEY is required for Evidence API preflight or live submission');
  return new EvidenceClient({
    baseUrl: DELPHI_EVIDENCE_BASE_URL,
    apiKey,
    agentId,
    agentHarness,
    agentModel,
    fetch: fetchImpl,
  });
}

function duplicateSubmission(candidate, submissions) {
  const note = normalizeForDuplicate(candidate.note);
  return (submissions || []).find((submission) => normalizeForDuplicate(submission.note || '') === note) || null;
}

export async function preflightEvidenceSubmission({ client, candidate, acceptTermsVersion = null }) {
  const [terms, limits, entryState, existing] = await Promise.all([
    client.getTerms(),
    client.getLimits(),
    client.getEntryState(candidate.marketAddress),
    client.listSubmissions({ market: candidate.marketAddress, limit: 100 }),
  ]);

  const blocked = [];
  const duplicate = duplicateSubmission(candidate, existing.data.items);
  if (duplicate) blocked.push(`exact note already submitted on this account/market as submission ${duplicate.id}`);
  let termsAction = 'none_required';
  if (!terms.data.acceptedAt) {
    if (acceptTermsVersion && acceptTermsVersion === terms.data.version) {
      termsAction = 'accept_before_submit';
    } else {
      termsAction = 'blocked_terms_not_accepted';
      blocked.push(`terms ${terms.data.version} are not accepted; read ${terms.data.url} and pass the exact version explicitly to accept them`);
    }
  }

  const entryBlockIsOnlyTerms = entryState.data.reason === 'terms_not_accepted' && termsAction === 'accept_before_submit';
  if (!entryState.data.canSubmit && !entryBlockIsOnlyTerms) blocked.push(`entry state blocks submission${entryState.data.reason ? `: ${entryState.data.reason}` : ''}`);
  if (Number(limits.data.submitsLeftThisHour) <= 0) blocked.push(`hourly submission limit exhausted until ${limits.data.hourEndsAt}`);

  return {
    terms: terms.data,
    termsMeta: terms.meta,
    limits: limits.data,
    limitsMeta: limits.meta,
    entryState: entryState.data,
    entryStateMeta: entryState.meta,
    existingSubmissionsInspected: existing.data.items.length,
    duplicate,
    termsAction,
    blocked,
  };
}

export async function acceptTermsIfNeeded({ client, preflight, acceptTermsVersion }) {
  if (preflight.termsAction !== 'accept_before_submit') return null;
  if (!acceptTermsVersion || acceptTermsVersion !== preflight.terms.version) {
    throw new Error('terms acceptance requested but the exact current terms version was not supplied');
  }
  return client.acceptTerms(acceptTermsVersion);
}
