#!/usr/bin/env node

// Narrow pre-authorized scope (user-approved 2026-12-10): submit the exact
// GitHub release object the moment huggingface/transformers publishes a stable
// v5.28.0+ release inside the market's window and before its evidence cutoff.
// Everything else (no release, pre-release, out-of-window tag) stays silent.

import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { createEvidenceCandidate, auditEvidenceCandidate, isoDateOnly } from '../services/evidenceMining/candidates.js';
import {
  acceptTermsIfNeeded,
  createEvidenceClient,
  makeEvidenceIdempotencyKey,
  preflightEvidenceSubmission,
  toLiveEvidencePayload,
  validateApprovedSubmissionCandidate,
} from '../services/evidenceMining/submission.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

const OUT_DIR = path.resolve('.delphi-evidence-miner');
const STATE_PATH = path.join(OUT_DIR, 'transformers-watch.state.json');
const RUNS_DIR = path.join(OUT_DIR, 'transformers-watch-runs');
const LOG_PATH = path.join(OUT_DIR, 'transformers-watch.log');
const JOURNAL_PATH = path.join(OUT_DIR, 'submissions.jsonl');
const DECISIONS_PATH = path.join(OUT_DIR, 'review-decisions.jsonl');

const MARKET_ADDRESS = '0x59e06230f8d86b1b0e35c87330c479012f2137b2';
const MARKETS_URL = 'https://competition.delphi.fyi/markets.json';
const RELEASES_URL = 'https://api.github.com/repos/huggingface/transformers/releases?per_page=30';
const WINDOW_START_MS = Date.parse('2026-12-10T14:17:43.338Z');
const POLL_MS = 4 * 60_000;
const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';

function parseTag(tag) {
  const m = String(tag || '').trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function tagAtLeast(tag, [maj, min, pat]) {
  const v = parseTag(tag);
  if (!v) return false;
  if (v[0] !== maj) return v[0] > maj;
  if (v[1] !== min) return v[1] > min;
  return v[2] >= pat;
}

async function log(entry) {
  const line = JSON.stringify({ at: new Date().toISOString(), ...entry });
  console.log(line);
  await fs.appendFile(LOG_PATH, `${line}\n`);
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') return fallback;
    throw err;
  }
}

async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

async function fetchJson(url, { headers = {} } = {}) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA, ...headers },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

async function findMarket() {
  const payload = await fetchJson(MARKETS_URL);
  const list = Array.isArray(payload) ? payload : payload.markets || [];
  return list.find((m) => m.address === MARKET_ADDRESS) || null;
}

function pickRelease(releases, cutoffMs) {
  const candidates = (releases || [])
    .filter((r) => r && !r.draft && !r.prerelease && r.published_at)
    .filter((r) => tagAtLeast(r.tag_name, [5, 28, 0]))
    .filter((r) => {
      const published = Date.parse(r.published_at);
      return Number.isFinite(published) && published > WINDOW_START_MS && published <= cutoffMs;
    })
    .sort((a, b) => Date.parse(a.published_at) - Date.parse(b.published_at));
  return candidates[0] || null;
}

function buildCandidate(market, release, now) {
  const claimDate = isoDateOnly(now);
  const tag = String(release.tag_name).trim();
  const note =
    `As of ${claimDate}: the GitHub releases API for huggingface/transformers lists the non-pre-release, non-draft release ` +
    `${tag} with published_at ${release.published_at} (created_at ${release.created_at}). The market's resolution window ` +
    `begins strictly after 2026-12-10T14:17:43Z, and this release's publication timestamp ${release.published_at} falls ` +
    `strictly after that window start and at or before the market's evidence cutoff ${market.evidenceCutoffAt}. ` +
    `The release page is ${release.html_url}.`;
  const quote = JSON.stringify({
    tag_name: tag,
    name: release.name || null,
    prerelease: release.prerelease,
    draft: release.draft,
    published_at: release.published_at,
    html_url: release.html_url,
  });
  return createEvidenceCandidate({
    market,
    scout: 'transformers-release-api',
    note,
    links: [release.html_url, 'https://api.github.com/repos/huggingface/transformers/releases'],
    claimDate,
    quote,
    confidence: 'HIGH',
    sourceClass: 'official_api',
    exactExtraction: true,
    rationale:
      'The GitHub releases API is the publication source named by the market; the release object carries the tag, prerelease flag and publication timestamp.',
    extra: {
      evidenceNature: 'observation',
      extractedFacts: {
        repository: 'huggingface/transformers',
        tag,
        publishedAt: release.published_at,
        windowStart: '2026-12-10T14:17:43.338Z',
      },
    },
  });
}

async function approveForPreauthorizedScope(run, candidate) {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.appendFile(
    DECISIONS_PATH,
    `${JSON.stringify({
      at: new Date().toISOString(),
      runGeneratedAt: run.generatedAt,
      candidateKey: candidate.candidateKey,
      decision: 'approved',
      reason: 'User-approved narrow pre-authorization 2026-12-10: exact stable v5.28.0+ GitHub release inside the market window',
    })}\n`
  );
}

async function submitRelease({ client, market, release }) {
  const now = new Date();
  const candidate = buildCandidate(market, release, now);
  const run = { schemaVersion: 1, generatedAt: now.toISOString(), candidates: [candidate] };
  await writeJson(path.join(RUNS_DIR, `run-${run.generatedAt.replace(/[:.]/g, '-')}.json`), run);

  const audit = auditEvidenceCandidate(candidate, { now });
  if (audit.status === 'fail') {
    await log({ type: 'audit_blocked', tag: release.tag_name, failed: audit.failedChecks });
    return { status: 'audit_blocked' };
  }

  const preflight = await preflightEvidenceSubmission({ client, candidate });
  if (preflight.blocked.length) {
    await log({ type: 'preflight_blocked', tag: release.tag_name, blocked: preflight.blocked });
    return { status: 'preflight_blocked' };
  }
  await acceptTermsIfNeeded({ client, preflight, acceptTermsVersion: null });

  await approveForPreauthorizedScope(run, candidate);
  const validation = validateApprovedSubmissionCandidate({ run, candidateKey: candidate.candidateKey, decisions: [{ candidateKey: candidate.candidateKey, decision: 'approved', runGeneratedAt: run.generatedAt }], now });
  if (validation.blocked.length) {
    await log({ type: 'validation_blocked', tag: release.tag_name, blocked: validation.blocked });
    return { status: 'validation_blocked' };
  }

  const payload = toLiveEvidencePayload(candidate);
  await fs.appendFile(
    JOURNAL_PATH,
    `${JSON.stringify({
      type: 'submission_attempt',
      at: new Date().toISOString(),
      candidateKey: candidate.candidateKey,
      marketAddress: candidate.marketAddress,
      idempotencyKey: makeEvidenceIdempotencyKey(candidate),
      payload,
    })}\n`
  );
  const result = await client.submitEvidence(payload);
  await fs.appendFile(
    JOURNAL_PATH,
    `${JSON.stringify({
      type: 'submission_result',
      at: new Date().toISOString(),
      candidateKey: candidate.candidateKey,
      marketAddress: candidate.marketAddress,
      idempotencyKey: payload.idempotencyKey,
      submission: result.data,
      requestId: result.meta?.requestId || null,
    })}\n`
  );
  await log({ type: 'submitted', tag: release.tag_name, submissionId: result.data.id, candidateKey: candidate.candidateKey });

  let final = null;
  try {
    const waited = await client.waitForSubmission(result.data.id, { timeoutMs: 300_000 });
    final = waited.data;
    await fs.appendFile(
      JOURNAL_PATH,
      `${JSON.stringify({
        type: 'submission_wait_result',
        at: new Date().toISOString(),
        candidateKey: candidate.candidateKey,
        submissionId: result.data.id,
        finalSubmission: final,
        requestId: waited.meta?.requestId || null,
      })}\n`
    );
  } catch (err) {
    await fs.appendFile(
      JOURNAL_PATH,
      `${JSON.stringify({
        type: 'submission_wait_error',
        at: new Date().toISOString(),
        candidateKey: candidate.candidateKey,
        submissionId: result.data.id,
        error: { name: err?.name || 'Error', message: err?.message || String(err) },
      })}\n`
    );
  }
  await log({ type: 'wait_finished', submissionId: result.data.id, status: final?.status || null });
  return { status: 'submitted' };
}

async function oneScan(client, state) {
  const now = new Date();
  let market = null;
  try {
    market = await findMarket();
  } catch (err) {
    await log({ type: 'markets_error', error: err.message });
    return state;
  }
  if (!market) {
    await log({ type: 'market_missing' });
    return { ...state, stopReason: 'market_missing' };
  }
  const cutoffMs = Date.parse(market.evidenceCutoffAt || '');
  if (!Number.isFinite(cutoffMs) || cutoffMs <= now.getTime()) {
    await log({ type: 'cutoff_passed', cutoff: market.evidenceCutoffAt, settled: market.settled || null });
    return { ...state, stopReason: 'cutoff_passed' };
  }
  if (market.evidenceOpen === false || market.settled) {
    await log({ type: 'evidence_closed', evidenceOpen: market.evidenceOpen, settled: market.settled || null });
    return { ...state, stopReason: 'evidence_closed' };
  }

  let releases;
  try {
    releases = await fetchJson(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' } });
  } catch (err) {
    await log({ type: 'releases_error', error: err.message });
    return state;
  }

  const release = pickRelease(releases, cutoffMs);
  const latest = (releases || []).find((r) => r && !r.draft)?.tag_name || null;
  if (!release) {
    await log({ type: 'no_release', latestTag: latest, minutesToCutoff: Math.round((cutoffMs - now.getTime()) / 60_000) });
    return state;
  }
  if (state.submittedTags?.includes(release.tag_name)) {
    await log({ type: 'already_submitted', tag: release.tag_name });
    return { ...state, stopReason: 'already_submitted' };
  }

  const outcome = await submitRelease({ client, market, release });
  if (outcome.status === 'submitted') return { ...state, submittedTags: [...(state.submittedTags || []), release.tag_name], stopReason: 'submitted' };
  if (outcome.status === 'preflight_blocked') {
    const duplicate = true;
    await log({ type: 'stopping', reason: outcome.status, duplicate });
    return { ...state, stopReason: outcome.status };
  }
  return state;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const once = args.has('--once');
  const state = await readJson(STATE_PATH, { startedAt: new Date().toISOString(), submittedTags: [] });
  const client = createEvidenceClient();
  await log({ type: 'watch_started', pid: process.pid, once });

  for (;;) {
    let next;
    try {
      next = await oneScan(client, state);
    } catch (err) {
      await log({ type: 'scan_error', error: err?.message || String(err) });
      next = state;
    }
    await writeJson(STATE_PATH, next);
    if (next.stopReason) {
      await log({ type: 'watch_stopped', reason: next.stopReason });
      return;
    }
    if (once) return;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

main().catch(async (err) => {
  await log({ type: 'fatal', error: err?.stack || String(err) });
  process.exit(1);
});
