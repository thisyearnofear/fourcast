#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { autoEventAlreadyHandled, hasSubmittedAutoEventForMarket, markAutoEventHandled } from '../services/evidenceMining/autoEventIdentity.js';
import { auditEvidenceCandidate } from '../services/evidenceMining/candidates.js';
import { fetchCompetitionMarkets } from '../services/evidenceMining/markets.js';
import { fideChessMatchScout } from '../services/evidenceMining/scouts/fideChessMatch.js';
import { japanCorporateCapexScout } from '../services/evidenceMining/scouts/japanCorporateCapex.js';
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
