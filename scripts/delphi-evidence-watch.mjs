#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { autoEventAlreadyHandled, hasSubmittedAutoEventForMarket, markAutoEventHandled } from '../services/evidenceMining/autoEventIdentity.js';
import { auditEvidenceCandidate } from '../services/evidenceMining/candidates.js';
import { fetchCompetitionMarkets } from '../services/evidenceMining/markets.js';
import { fideChessMatchScout } from '../services/evidenceMining/scouts/fideChessMatch.js';
import { japanCorporateCapexScout } from '../services/evidenceMining/scouts/japanCorporateCapex.js';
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
const CHESS_GAME6_URL = 'https://lichess.org/api/broadcast/fide-world-chess-championship-2026/game-6/b0ACq4LF';
const JAPAN_PDF_URL = 'https://www.mof.go.jp/pri/reference/ssc/results/r8.7-9.pdf';
// Submit the freshest Rhine reading only inside this pre-cutoff window so the
// evidence reflects conditions closest to the resolution reading.
const RHINE_WINDOW_MS = 48 * 3_600_000;
// Be polite to the WSV/Sejm public APIs: re-scan at most this often per scope.
const RHINE_SCAN_INTERVAL_MS = 5 * 60_000;
const SEJM_SCAN_INTERVAL_MS = 15 * 60_000;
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
  const markets = await fetchCompetitionMarkets({});
  marketCache = { fetchedAt: now, markets };
  return markets;
}

function finalChessStatus(status) {
  return ['1-0', '0-1', '½-½', '1/2-1/2'].includes(status);
}

function isEligibleAutoCandidate(candidate, scope) {
  if (!candidate) return false;
  if (scope === 'chess') return candidate.scout === 'fide-chess-match-lichess-broadcast' && candidate.extractedFacts?.latestGame === 6;
  if (scope === 'japan-capex') return candidate.scout === 'japan-mof-corporate-capex-q3-2026';
  if (scope === 'rhine-kaub') return candidate.scout === 'rhine-kaub-wsv' && Number.isFinite(candidate.extractedFacts?.latestValueCm);
  // The implementation-vote fallback (implementationYesVotes) is deliberately
  // NOT eligible: that evidence was already submitted manually and judged
  // duplicate, so the watcher only fires on the actual third-reading result.
  if (scope === 'sejm-budget-vote') return candidate.scout === 'poland-sejm-budget-vote' && Number.isFinite(candidate.extractedFacts?.yesVotes);
  return false;
}

async function submitAutoCandidate({ client, candidate, scope, state }) {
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
  markAutoEventHandled(state, candidate, scope, 'submitted', record);
  await appendJsonl(JOURNAL_PATH, { type: 'auto_submission_result', ...base, submission, note: candidate.note, links: candidate.links });
  return { submitted: true, submission };
}

async function scanOnce({ client, state }) {
  const markets = await getCompetitionMarkets();
  const chessMarket = markets.find((m) => /After Game 8/i.test(m.question) && /Sindarov/i.test(m.question));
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
  const events = [];

  if (chessMarket) {
    try {
      const game = await fetchJson(CHESS_GAME6_URL);
      const status = game.games?.[0]?.status;
      events.push({ scope: 'chess', status });
      if (finalChessStatus(status)) {
        const candidates = await fideChessMatchScout.scout(chessMarket, {});
        const candidate = candidates.find((c) => isEligibleAutoCandidate(c, 'chess'));
        if (candidate && !autoEventAlreadyHandled(state, candidate, 'chess')) {
          events.push({ scope: 'chess', candidateKey: candidate.candidateKey, result: await submitAutoCandidate({ client, candidate, scope: 'chess', state }) });
        }
      }
    } catch (err) {
      events.push({ scope: 'chess', error: err?.message || String(err) });
    }
  }

  if (japanMarket) {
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
            if (candidate && !autoEventAlreadyHandled(state, candidate, 'rhine-kaub')) {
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
