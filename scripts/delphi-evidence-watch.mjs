#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { autoEventAlreadyHandled, hasSubmittedAutoEventForMarket, markAutoEventHandled } from '../services/evidenceMining/autoEventIdentity.js';
import { auditEvidenceCandidate, toEvidenceSubmission } from '../services/evidenceMining/candidates.js';
import { fetchCompetitionMarkets } from '../services/evidenceMining/markets.js';
import { caisoDemandScout } from '../services/evidenceMining/scouts/caisoDemand.js';
import { brazilSenateStreamingScout } from '../services/evidenceMining/scouts/brazilSenateStreaming.js';
import { fideChessMatchScout } from '../services/evidenceMining/scouts/fideChessMatch.js';
import { japanCorporateCapexScout } from '../services/evidenceMining/scouts/japanCorporateCapex.js';
import { kilaueaEpisodeScout } from '../services/evidenceMining/scouts/kilaueaEpisode.js';
import { noaaRiverStageScout } from '../services/evidenceMining/scouts/noaaRiverStage.js';
import { riigikoguBudgetScout } from '../services/evidenceMining/scouts/riigikoguBudget.js';
import { rhineKaubScout } from '../services/evidenceMining/scouts/rhineKaub.js';
import { polandSejmBudgetScout } from '../services/evidenceMining/scouts/polandSejmBudget.js';
import {
  acceptTermsIfNeeded,
  createEvidenceClient,
  preflightEvidenceSubmission,
  toLiveEvidencePayload,
  validateApprovedSubmissionCandidate,
} from '../services/evidenceMining/submission.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

const OUT_DIR = '.delphi-evidence-miner';
const STATE_PATH = path.join(OUT_DIR, 'auto-watch-state.json');
const JOURNAL_PATH = path.join(OUT_DIR, 'auto-watch.jsonl');
const CHESS_SCAN_INTERVAL_MS = 10 * 60_000;
// HVO posts an episode onset within minutes; poll the notice list every minute
// inside the evidence window.
const KILAUEA_SCAN_INTERVAL_MS = 60_000;
// Plenary status pages are cheap but public; poll each chamber every 15 minutes.
const BRAZIL_SENATE_SCAN_INTERVAL_MS = 15 * 60_000;
const RIIGIKOGU_SCAN_INTERVAL_MS = 15 * 60_000;
const JAPAN_PDF_URL = 'https://www.mof.go.jp/pri/reference/ssc/results/r8.7-9.pdf';
// Submit the freshest Rhine reading only inside this pre-cutoff window so the
// evidence reflects conditions closest to the resolution reading.
const RHINE_WINDOW_MS = 48 * 3_600_000;
// Be polite to the WSV/Sejm public APIs: re-scan at most this often per scope.
const RHINE_SCAN_INTERVAL_MS = 5 * 60_000;
const SEJM_SCAN_INTERVAL_MS = 15 * 60_000;
// Review-only scopes: surface fresh official readings for operator review and
// never submit. NWPS forecasts refresh several times a day, so poll only when
// the market cutoff is near enough for the latest issuance to matter. CAISO's
// day-ahead forecast for a trade date is published the evening before, inside
// this window relative to the market's 01:05Z cutoff.
const NWPS_REVIEW_WINDOW_MS = 24 * 3_600_000;
const CAISO_DA_WINDOW_MS = 30 * 3_600_000;
// EADM7 (Mississippi at St. Louis) was graded rejected/manipulation on the
// 2026-12-06 22:20Z submission; the market is permanently off-limits.
const SUPPRESSED_MARKETS = new Set(['0xe438f9d45b47f15bfabc3c845208312d4d1f3c8b']);
const UA = 'fourcast-evidence-miner/0.1';

function parseArgs(argv) {
  const args = { once: false, intervalSeconds: 45 };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--once') args.once = true;
    else if (argv[i] === '--interval-seconds') args.intervalSeconds = Number(argv[++i]);
    else if (argv[i].startsWith('--interval-seconds=')) args.intervalSeconds = Number(argv[i].split('=')[1]);
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  if (!Number.isFinite(args.intervalSeconds) || args.intervalSeconds < 15) throw new Error('intervalSeconds must be >= 15');
  return args;
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
}
async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}
async function appendJsonl(file, row) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, `${JSON.stringify(row)}\n`);
}
async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}
async function urlStatus(url) {
  const res = await fetch(url, { method: 'HEAD', headers: { Accept: 'application/pdf', 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  return { status: res.status, ok: res.ok };
}

let marketCache = { fetchedAt: 0, markets: [] };
async function getCompetitionMarkets() {
  const now = Date.now();
  if (marketCache.markets.length && now - marketCache.fetchedAt < 10 * 60_000) return marketCache.markets;
  try {
    const markets = await fetchCompetitionMarkets({});
    marketCache = { fetchedAt: now, markets };
    return markets;
  } catch (err) {
    // A transient markets.json failure must not blind every scope for a cycle;
    // the last good list is still accurate for cutoffs and addresses.
    if (marketCache.markets.length) return marketCache.markets;
    throw err;
  }
}

function isEligibleAutoCandidate(candidate, scope) {
  if (!candidate) return false;
  if (scope === 'chess') return candidate.scout === 'fide-chess-match-lichess-broadcast' && Number(candidate.extractedFacts?.latestGame) >= 11;
  if (scope === 'japan-capex') return candidate.scout === 'japan-mof-corporate-capex-q3-2026';
  if (scope === 'kilauea-episode') return candidate.scout === 'hvo-kilauea-episode-onset';
  if (scope === 'brazil-senate-streaming') return candidate.scout === 'brazil-senate-pl-2331-matter-state';
  if (scope === 'riigikogu-budget') return candidate.scout === 'riigikogu-1037-se-third-reading';
  if (scope === 'rhine-kaub') return candidate.scout === 'rhine-kaub-wsv' && Number.isFinite(candidate.extractedFacts?.latestValueCm);
  // The implementation-vote fallback (implementationYesVotes) is deliberately
  // NOT eligible: that evidence was already submitted manually and judged
  // duplicate, so the watcher only fires on the actual third-reading result.
  if (scope === 'sejm-budget-vote') return candidate.scout === 'poland-sejm-budget-vote' && Number.isFinite(candidate.extractedFacts?.yesVotes);
  return false;
}

function factsFingerprint(facts, scope) {
  if (!facts || typeof facts !== 'object') return '';
  const stable = {};
  for (const key of Object.keys(facts).sort()) {
    if (/(At|Time|Timestamp)$|^trailing|^trend|^hours|Range$/i.test(key)) continue;
    const value = facts[key];
    if (value === null || typeof value === 'object') continue;
    // A river level wobbles by a centimetre between readings; bucket it so a
    // 1 cm step does not read as a new signal against a threshold far below.
    stable[key] = scope === 'rhine-kaub' && key === 'latestValueCm' && typeof value === 'number'
      ? Math.round(value / 5) * 5
      : value;
  }
  return JSON.stringify(stable);
}

// Operator pre-authorization (2026-12-08): a decisive HVO onset report on the
// Kīlauea episode 58 market may submit without manual approval, because the gap
// between the notice and the market's evidence cutoff is minutes. Everything
// else stays review-only.
const PREAUTHORIZED_SCOPES = new Set(['kilauea-episode']);

function isPreauthorizedOutcome(candidate, scope, state) {
  if (!PREAUTHORIZED_SCOPES.has(scope)) return false;
  const facts = candidate.extractedFacts || {};
  if (!facts.onsetUtc || facts.onsetWithinMarketWindow !== true) return false;
  if (candidate.sourceClass !== 'official_feed') return false;
  if (!Array.isArray(candidate.links) || candidate.links.length < 1 || candidate.links.length > 2) return false;
  if (!candidate.note || candidate.note.length > 8000) return false;
  const cutoff = Date.parse(candidate.evidenceCutoffAt || '');
  if (!Number.isFinite(cutoff) || cutoff <= Date.now()) return false;
  state.preauthorizedSent ||= {};
  return !state.preauthorizedSent[candidate.marketAddress];
}

async function submitAutoCandidate({ client, candidate, scope, state }) {
  const preauthorized = isPreauthorizedOutcome(candidate, scope, state);
  if (process.env.DELPHI_AUTO_SUBMIT !== '1' && !preauthorized) {
    const cooldownKey = `auto:${scope}:${candidate.marketAddress}`;
    const fingerprint = factsFingerprint(candidate.extractedFacts, scope);
    state.autoFingerprints ||= {};
    if (fingerprint && state.autoFingerprints[cooldownKey] === fingerprint) {
      await appendJsonl(JOURNAL_PATH, {
        type: 'auto_submit_disabled_unchanged',
        at: new Date().toISOString(),
        scope,
        candidateKey: candidate.candidateKey,
        marketAddress: candidate.marketAddress,
      });
      return { submitted: false, reason: 'auto_submit_disabled_unchanged' };
    }
    state.surfaceCooldowns ||= {};
    const lastSurface = state.surfaceCooldowns[cooldownKey] || 0;
    if (Date.now() - lastSurface < 10 * 60_000) {
      await appendJsonl(JOURNAL_PATH, {
        type: 'auto_submit_disabled_cooldown',
        at: new Date().toISOString(),
        scope,
        candidateKey: candidate.candidateKey,
        marketAddress: candidate.marketAddress,
      });
      return { submitted: false, reason: 'auto_submit_disabled_cooldown' };
    }
    state.surfaceCooldowns[cooldownKey] = Date.now();
    const review = await surfaceReviewCandidate({ candidate, scope, state });
    if (review.status === 'surfaced' && fingerprint) state.autoFingerprints[cooldownKey] = fingerprint;
    await appendJsonl(JOURNAL_PATH, {
      type: 'auto_submit_disabled',
      at: new Date().toISOString(),
      scope,
      candidateKey: candidate.candidateKey,
      marketAddress: candidate.marketAddress,
      runPath: review.runPath || null,
    });
    return { submitted: false, reason: 'auto_submit_disabled', ...review };
  }
  const now = new Date();
  const generatedAt = now.toISOString();
  const audit = auditEvidenceCandidate(candidate, { now });
  const withAudit = { ...candidate, audit };
  const run = { generatedAt, candidates: [withAudit] };
  const decision = {
    decidedAt: generatedAt,
    runGeneratedAt: generatedAt,
    candidateKey: candidate.candidateKey,
    decision: 'approved',
    reason: `User-approved narrow auto-submit scope: ${scope}; exact official event only`,
  };
  const validation = validateApprovedSubmissionCandidate({ run, candidateKey: candidate.candidateKey, decisions: [decision], now });
  const base = { at: generatedAt, scope, candidateKey: candidate.candidateKey, marketAddress: candidate.marketAddress };
  if (validation.blocked.length) {
    await appendJsonl(JOURNAL_PATH, { type: 'auto_validation_blocked', ...base, blocked: validation.blocked });
    return { submitted: false, blocked: validation.blocked };
  }

  const payload = toLiveEvidencePayload(candidate);
  const preflight = await preflightEvidenceSubmission({ client, candidate });
  const blocked = [...validation.blocked, ...preflight.blocked];
  await appendJsonl(JOURNAL_PATH, {
    type: 'auto_preflight', ...base,
    blocked,
    entryCanSubmit: preflight.entryState.canSubmit,
    duplicateSubmissionId: preflight.duplicate?.id || null,
    submitsLeftThisHour: preflight.limits.submitsLeftThisHour,
  });
  if (blocked.length) {
    if (preflight.duplicate) {
      const record = { at: generatedAt, reason: 'remote duplicate', scope };
      state.skipped[candidate.candidateKey] = record;
      markAutoEventHandled(state, candidate, scope, 'skipped', record);
    }
    return { submitted: false, blocked };
  }

  await acceptTermsIfNeeded({ client, preflight, acceptTermsVersion: process.env.ACCEPT_TERMS || null });
  await appendJsonl(JOURNAL_PATH, { type: 'auto_submission_attempt', ...base, payload });
  const result = await client.submitEvidence(payload);
  const submission = result?.data || result;
  const record = {
    at: new Date().toISOString(),
    scope,
    submissionId: submission?.id || null,
    marketAddress: candidate.marketAddress,
  };
  state.submitted[candidate.candidateKey] = record;
  if (preauthorized) {
    state.preauthorizedSent ||= {};
    state.preauthorizedSent[candidate.marketAddress] = record.at;
  }
  markAutoEventHandled(state, candidate, scope, 'submitted', record);
  await appendJsonl(JOURNAL_PATH, { type: 'auto_submission_result', ...base, submission, note: candidate.note, links: candidate.links });
  return { submitted: true, submission };
}

async function surfaceReviewCandidate({ candidate, scope, state }) {
  state.surfaced ||= {};
  if (state.surfaced[candidate.candidateKey]) return { status: 'already_surfaced' };
  const now = new Date();
  const audit = auditEvidenceCandidate(candidate, { now });
  const withAudit = { ...candidate, audit };
  const generatedAt = now.toISOString();
  const run = {
    schemaVersion: 1,
    generatedAt,
    mode: 'dry-run',
    liveSubmissionsEnabled: false,
    source: 'delphi-evidence-watch',
    candidates: [withAudit],
    reviewQueue: [{
      candidateKey: withAudit.candidateKey,
      disposition: audit.status === 'fail' ? 'rejected_by_audit' : 'ready_for_manual_approval',
      marketAddress: withAudit.marketAddress,
      question: withAudit.marketQuestion,
      note: withAudit.note,
      links: withAudit.links,
      auditStatus: audit.status,
      failedChecks: audit.failedChecks,
      submissionPreview: toEvidenceSubmission(withAudit),
    }],
  };
  const runPath = path.join(OUT_DIR, 'watch-runs', `watch-run-${generatedAt.replace(/[:.]/g, '-')}.json`);
  await writeJson(runPath, run);
  state.surfaced[candidate.candidateKey] = { at: generatedAt, scope, runPath };
  await appendJsonl(JOURNAL_PATH, {
    type: 'watch_candidate',
    at: generatedAt,
    scope,
    candidateKey: withAudit.candidateKey,
    marketAddress: withAudit.marketAddress,
    auditStatus: audit.status,
    failedChecks: audit.failedChecks,
    runPath,
  });
  return { status: 'surfaced', auditStatus: audit.status, candidateKey: withAudit.candidateKey, runPath };
}

async function scanOnce({ client, state }) {
  const markets = await getCompetitionMarkets();
  const chessMarket = markets.find((m) => /at least 7\.5 points after Game 14/i.test(m.question || '') && /Gukesh/i.test(m.question || ''));
  const kilaueaMarket = markets.find((m) => /episode 58/i.test(m.question || '') && /HVO|Hawaiian Volcano Observatory/i.test(m.question || ''));
  const brazilStreamingMarket = markets.find((m) => /Brazil/i.test(m.question || '') && /PL 2\.331/.test(m.question || '') && /streaming/i.test(m.question || ''));
  const riigikoguMarket = markets.find((m) => /Riigikogu/i.test(m.question || '') && /1037 SE/.test(m.question || ''));
  const japanMarket = markets.find((m) => /Japan's ESRI second preliminary/i.test(m.question));
  const nowMs = Date.now();
  // Among Rhine/Kaub markets pick the open one (soonest future evidence
  // cutoff); resolved markets with passed cutoffs must never be watched.
  const rhineMarkets = markets.filter((m) => /rhine/i.test(m.question || '') && /kaub/i.test(m.question || ''));
  const rhineMarket = rhineMarkets
    .filter((m) => {
      const cutoff = Date.parse(m.evidenceCutoffAt || '');
      return Number.isFinite(cutoff) && cutoff > nowMs;
    })
    .sort((a, b) => Date.parse(a.evidenceCutoffAt) - Date.parse(b.evidenceCutoffAt))[0];
  const sejmMarket = markets.find((m) => /236 deputies/i.test(m.question || '') && /sejm/i.test(m.question || ''));
  const nwpsMarkets = markets.filter((m) => {
    if (SUPPRESSED_MARKETS.has(m.address)) return false;
    if (!noaaRiverStageScout.supports(m)) return false;
    const cutoff = Date.parse(m.evidenceCutoffAt || '');
    return Number.isFinite(cutoff) && cutoff > nowMs && cutoff - nowMs <= NWPS_REVIEW_WINDOW_MS;
  });
  const caisoMarkets = markets.filter((m) => {
    if (!caisoDemandScout.supports(m)) return false;
    const cutoff = Date.parse(m.evidenceCutoffAt || '');
    return Number.isFinite(cutoff) && cutoff > nowMs && cutoff - nowMs <= CAISO_DA_WINDOW_MS;
  });
  const events = [];

  if (chessMarket) {
    const chessCutoff = Date.parse(chessMarket.evidenceCutoffAt || '');
    if (!Number.isFinite(chessCutoff) || chessCutoff <= nowMs) {
      events.push({ scope: 'chess', status: 'cutoff_passed' });
    } else {
      try {
        const nextScanAt = state.nextChessScanAt || 0;
        if (Date.now() < nextScanAt) {
          events.push({ scope: 'chess', status: 'throttled' });
        } else {
          state.nextChessScanAt = Date.now() + CHESS_SCAN_INTERVAL_MS;
          const candidates = await fideChessMatchScout.scout(chessMarket, {});
          const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'chess'));
          if (candidate && !autoEventAlreadyHandled(state, candidate, 'chess')) {
            events.push({ scope: 'chess', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'chess', state }) });
          } else {
            events.push({ scope: 'chess', status: candidate ? 'unchanged' : 'waiting_for_fresh_game' });
          }
        }
      } catch (err) {
        events.push({ scope: 'chess', error: err?.message || String(err) });
      }
    }
  }

  if (japanMarket) {
    const japanCutoff = Date.parse(japanMarket.evidenceCutoffAt || '');
    if (!Number.isFinite(japanCutoff) || japanCutoff <= nowMs) {
      events.push({ scope: 'japan-capex', status: 'cutoff_passed' });
    } else {
      try {
        if (hasSubmittedAutoEventForMarket(state, 'japan-capex', japanMarket.address)) {
          events.push({ scope: 'japan-capex', status: 'already_submitted' });
        } else {
          const status = await urlStatus(JAPAN_PDF_URL);
          events.push({ scope: 'japan-capex', status: status.status });
          if (status.ok) {
            const candidates = await japanCorporateCapexScout.scout(japanMarket, {});
            const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'japan-capex'));
            if (candidate && !autoEventAlreadyHandled(state, candidate, 'japan-capex')) {
              events.push({ scope: 'japan-capex', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'japan-capex', state }) });
            }
          }
        }
      } catch (err) {
        events.push({ scope: 'japan-capex', error: err?.message || String(err) });
      }
    }
  }

  if (kilaueaMarket) {
    const kilaueaCutoff = Date.parse(kilaueaMarket.evidenceCutoffAt || '');
    if (!Number.isFinite(kilaueaCutoff) || kilaueaCutoff <= nowMs) {
      events.push({ scope: 'kilauea-episode', status: 'cutoff_passed' });
    } else {
      try {
        const nextScanAt = state.nextKilaueaScanAt || 0;
        if (Date.now() < nextScanAt) {
          events.push({ scope: 'kilauea-episode', status: 'throttled' });
        } else {
          state.nextKilaueaScanAt = Date.now() + KILAUEA_SCAN_INTERVAL_MS;
          const candidates = await kilaueaEpisodeScout.scout(kilaueaMarket, {});
          const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'kilauea-episode'));
          if (!candidate) {
            events.push({ scope: 'kilauea-episode', status: 'waiting_for_notice' });
          } else if (!autoEventAlreadyHandled(state, candidate, 'kilauea-episode')) {
            events.push({ scope: 'kilauea-episode', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'kilauea-episode', state }) });
          } else {
            events.push({ scope: 'kilauea-episode', status: 'unchanged' });
          }
        }
      } catch (err) {
        events.push({ scope: 'kilauea-episode', error: err?.message || String(err) });
      }
    }
  }

  if (brazilStreamingMarket) {
    const brCutoff = Date.parse(brazilStreamingMarket.evidenceCutoffAt || '');
    if (!Number.isFinite(brCutoff) || brCutoff <= nowMs) {
      events.push({ scope: 'brazil-senate-streaming', status: 'cutoff_passed' });
    } else {
      try {
        const nextScanAt = state.nextBrazilSenateScanAt || 0;
        if (Date.now() < nextScanAt) {
          events.push({ scope: 'brazil-senate-streaming', status: 'throttled' });
        } else {
          state.nextBrazilSenateScanAt = Date.now() + BRAZIL_SENATE_SCAN_INTERVAL_MS;
          const candidates = await brazilSenateStreamingScout.scout(brazilStreamingMarket, {});
          const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'brazil-senate-streaming'));
          if (!candidate) {
            events.push({ scope: 'brazil-senate-streaming', status: 'no_state_change' });
          } else if (!autoEventAlreadyHandled(state, candidate, 'brazil-senate-streaming')) {
            events.push({ scope: 'brazil-senate-streaming', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'brazil-senate-streaming', state }) });
          } else {
            events.push({ scope: 'brazil-senate-streaming', status: 'unchanged' });
          }
        }
      } catch (err) {
        events.push({ scope: 'brazil-senate-streaming', error: err?.message || String(err) });
      }
    }
  }

  if (riigikoguMarket) {
    const eeCutoff = Date.parse(riigikoguMarket.evidenceCutoffAt || '');
    if (!Number.isFinite(eeCutoff) || eeCutoff <= nowMs) {
      events.push({ scope: 'riigikogu-budget', status: 'cutoff_passed' });
    } else {
      try {
        const nextScanAt = state.nextRiigikoguScanAt || 0;
        if (Date.now() < nextScanAt) {
          events.push({ scope: 'riigikogu-budget', status: 'throttled' });
        } else {
          state.nextRiigikoguScanAt = Date.now() + RIIGIKOGU_SCAN_INTERVAL_MS;
          const candidates = await riigikoguBudgetScout.scout(riigikoguMarket, {});
          const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'riigikogu-budget'));
          if (!candidate) {
            events.push({ scope: 'riigikogu-budget', status: 'no_state_change' });
          } else if (!autoEventAlreadyHandled(state, candidate, 'riigikogu-budget')) {
            events.push({ scope: 'riigikogu-budget', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'riigikogu-budget', state }) });
          } else {
            events.push({ scope: 'riigikogu-budget', status: 'unchanged' });
          }
        }
      } catch (err) {
        events.push({ scope: 'riigikogu-budget', error: err?.message || String(err) });
      }
    }
  }

  if (rhineMarket) {
    try {
      if (hasSubmittedAutoEventForMarket(state, 'rhine-kaub', rhineMarket.address)) {
        events.push({ scope: 'rhine-kaub', status: 'already_submitted' });
      } else {
        const nextScanAt = state.nextRhineScanAt || 0;
        if (Date.now() < nextScanAt) {
          events.push({ scope: 'rhine-kaub', status: 'throttled' });
        } else {
          state.nextRhineScanAt = Date.now() + RHINE_SCAN_INTERVAL_MS;
          const cutoff = Date.parse(rhineMarket.evidenceCutoffAt || '');
          const inWindow = Number.isFinite(cutoff) && cutoff > Date.now() && cutoff - Date.now() <= RHINE_WINDOW_MS;
          if (!inWindow) {
            const hoursLeft = Number.isFinite(cutoff) ? Math.round((cutoff - Date.now()) / 3_600_000) : null;
            events.push({ scope: 'rhine-kaub', status: 'waiting_for_window', hoursBeforeCutoff: hoursLeft });
          } else {
            const candidates = await rhineKaubScout.scout(rhineMarket, {});
            const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'rhine-kaub'));
            // The market already graded accepted/below_minimum on a flat plateau,
            // so a re-read only matters if the level is near the threshold or the
            // river is actually moving.
            const facts = candidate?.extractedFacts || {};
            const latestCm = Number(facts.latestValueCm);
            const thresholdCm = Number(facts.thresholdCm);
            const deltaCm = Number(facts.trailing24hDeltaCm);
            const nearThreshold = Number.isFinite(latestCm) && Number.isFinite(thresholdCm) && Math.abs(latestCm - thresholdCm) <= 5;
            const moving = Number.isFinite(deltaCm) && Math.abs(deltaCm) >= 10;
            if (!candidate) {
              events.push({ scope: 'rhine-kaub', status: 'no_eligible_candidate' });
            } else if (!nearThreshold && !moving) {
              events.push({ scope: 'rhine-kaub', status: 'not_material', latestCm, thresholdCm, deltaCm });
            } else if (!autoEventAlreadyHandled(state, candidate, 'rhine-kaub')) {
              events.push({ scope: 'rhine-kaub', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'rhine-kaub', state }) });
            } else {
              events.push({ scope: 'rhine-kaub', status: 'no_eligible_candidate' });
            }
          }
        }
      }
    } catch (err) {
      events.push({ scope: 'rhine-kaub', error: err?.message || String(err) });
    }
  }

  if (sejmMarket) {
    const sejmCutoff = Date.parse(sejmMarket.evidenceCutoffAt || '');
    if (!Number.isFinite(sejmCutoff) || sejmCutoff <= nowMs) {
      // The Dec 4 third-reading vote fell after this market's 2026-12-03 cutoff,
      // so no outcome evidence for it can be admissible; stop polling.
      events.push({ scope: 'sejm-budget-vote', status: 'cutoff_passed' });
    } else {
      try {
        if (hasSubmittedAutoEventForMarket(state, 'sejm-budget-vote', sejmMarket.address)) {
          events.push({ scope: 'sejm-budget-vote', status: 'already_submitted' });
        } else {
          const nextScanAt = state.nextSejmScanAt || 0;
          if (Date.now() < nextScanAt) {
            events.push({ scope: 'sejm-budget-vote', status: 'throttled' });
          } else {
            state.nextSejmScanAt = Date.now() + SEJM_SCAN_INTERVAL_MS;
            const candidates = await polandSejmBudgetScout.scout(sejmMarket, {});
            const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'sejm-budget-vote'));
            if (candidate && !autoEventAlreadyHandled(state, candidate, 'sejm-budget-vote')) {
              events.push({ scope: 'sejm-budget-vote', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'sejm-budget-vote', state }) });
            } else {
              // No actual third-reading vote yet; the pre-vote implementation-vote
              // fallback is intentionally not auto-submitted (judged duplicate).
              events.push({ scope: 'sejm-budget-vote', status: 'no_third_reading_vote' });
            }
          }
        }
      } catch (err) {
        events.push({ scope: 'sejm-budget-vote', error: err?.message || String(err) });
      }
    }
  }

  if (nwpsMarkets.length) {
    if (Date.now() < (state.nextNwpsScanAt || 0)) {
      events.push({ scope: 'nwps-stage', status: 'throttled' });
    } else {
      state.nextNwpsScanAt = Date.now() + 10 * 60_000;
      for (const market of nwpsMarkets) {
        try {
          const candidates = await noaaRiverStageScout.scout(market, {});
          if (!candidates.length) {
            events.push({ scope: 'nwps-stage', marketAddress: market.address, status: 'no_candidate' });
            continue;
          }
          for (const candidate of candidates) {
            const facts = candidate.extractedFacts || {};
            const signal = `${facts.forecastValidTime}|${facts.forecastFt}|${facts.thresholdFt}|${facts.forecastSatisfiesThreshold}`;
            state.nwpsSignal ||= {};
            if (state.nwpsSignal[market.address] === signal) {
              events.push({ scope: 'nwps-stage', marketAddress: market.address, status: 'forecast_unchanged' });
              continue;
            }
            // This class already graded accepted/below_minimum, so a refresh only
            // matters if the official forecast flips sides of the threshold or
            // sits within 1 ft of it.
            const marginFt = Math.abs(Number(facts.marginFt));
            const flipped = facts.forecastSatisfiesThreshold === false;
            const borderline = Number.isFinite(marginFt) && marginFt <= 1;
            if (!flipped && !borderline) {
              state.nwpsSignal[market.address] = signal;
              events.push({ scope: 'nwps-stage', marketAddress: market.address, status: 'not_material', marginFt: facts.marginFt });
              continue;
            }
            const surfaced = await surfaceReviewCandidate({ candidate, scope: 'nwps-stage', state });
            if (surfaced.status === 'surfaced') state.nwpsSignal[market.address] = signal;
            events.push({ scope: 'nwps-stage', marketAddress: market.address, ...surfaced });
          }
        } catch (err) {
          events.push({ scope: 'nwps-stage', marketAddress: market.address, error: err?.message || String(err) });
        }
      }
    }
  }

  if (caisoMarkets.length) {
    if (Date.now() < (state.nextCaisoScanAt || 0)) {
      events.push({ scope: 'caiso-demand', status: 'throttled' });
    } else {
      state.nextCaisoScanAt = Date.now() + 15 * 60_000;
      for (const market of caisoMarkets) {
        try {
          const candidates = await caisoDemandScout.scout(market, {});
          if (!candidates.length) {
            events.push({ scope: 'caiso-demand', marketAddress: market.address, status: 'waiting_for_day_ahead' });
            continue;
          }
          for (const candidate of candidates) {
            if (!candidate.extractedFacts?.dayAheadPublished) {
              events.push({
                scope: 'caiso-demand',
                marketAddress: market.address,
                status: 'waiting_for_day_ahead',
                leadForecastMw: candidate.extractedFacts?.leadForecastMw ?? null,
              });
              continue;
            }
            events.push({ scope: 'caiso-demand', marketAddress: market.address, ...(await surfaceReviewCandidate({ candidate, scope: 'caiso-demand', state })) });
          }
        } catch (err) {
          events.push({ scope: 'caiso-demand', marketAddress: market.address, error: err?.message || String(err) });
        }
      }
    }
  }

  return events;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const client = createEvidenceClient();
  const state = await readJson(STATE_PATH, { submitted: {}, skipped: {} });
  state.submitted ||= {};
  state.skipped ||= {};
  state.submittedEvents ||= {};
  state.skippedEvents ||= {};
  state.surfaced ||= {};

  for (;;) {
    let events;
    try {
      events = await scanOnce({ client, state });
    } catch (err) {
      events = [{ scope: 'watcher', error: err?.message || String(err) }];
    }
    await writeJson(STATE_PATH, state);
    console.log(JSON.stringify({ at: new Date().toISOString(), events }));
    if (args.once) return;
    await new Promise((resolve) => setTimeout(resolve, args.intervalSeconds * 1000));
  }
}

main().catch((err) => {
  console.error(err?.stack || err?.message || String(err));
  process.exit(1);
});
