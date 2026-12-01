#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { createEvidenceClient } from '../services/evidenceMining/submission.js';
import { normalizeSubmissionOutcome, outcomeFingerprint, summarizeSubmissionOutcomes } from '../services/evidenceMining/results.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

function parseArgs(argv) {
  const args = { outDir: '.delphi-evidence-miner', json: false, limit: 100, maxPages: 5 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--out-dir') args.outDir = argv[++i];
    else if (arg.startsWith('--out-dir=')) args.outDir = arg.split('=')[1];
    else if (arg === '--limit') args.limit = Number(argv[++i]);
    else if (arg.startsWith('--limit=')) args.limit = Number(arg.split('=')[1]);
    else if (arg === '--max-pages') args.maxPages = Number(argv[++i]);
    else if (arg.startsWith('--max-pages=')) args.maxPages = Number(arg.split('=')[1]);
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!Number.isFinite(args.limit) || args.limit < 1 || args.limit > 100) throw new Error('limit must be 1-100');
  if (!Number.isFinite(args.maxPages) || args.maxPages < 1) throw new Error('max-pages must be positive');
  return args;
}

function usage() {
  return `Usage: node scripts/delphi-evidence-sync.mjs [options]

Read-only Evidence API outcome sync. Never submits evidence, accepts terms, or
retries failed judgments.

Options:
  --out-dir PATH   Output directory (default .delphi-evidence-miner)
  --limit N        Page size, 1-100 (default 100)
  --max-pages N    Maximum pages to inspect (default 5)
  --json           Print machine-readable output
`;
}

async function readJson(file, fallback = null) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (err) { if (err?.code === 'ENOENT') return fallback; throw err; }
}

async function appendJsonl(file, row) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, `${JSON.stringify(row)}\n`);
}

function usdc(baseUnits) {
  return (Number(baseUnits || 0) / 1e6).toFixed(6);
}

async function listSubmissionPages(client, { limit, maxPages }) {
  const submissions = [];
  const requestIds = [];
  let cursor;
  for (let page = 0; page < maxPages; page += 1) {
    const res = await client.listSubmissions({ limit, cursor });
    requestIds.push(res.meta.requestId || null);
    submissions.push(...res.data.items);
    cursor = res.data.nextCursor;
    if (!cursor) return { submissions, requestIds, complete: true };
  }
  return { submissions, requestIds, complete: false };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(usage()); return; }

  const outDir = path.resolve(process.cwd(), args.outDir);
  const latestPath = path.join(outDir, 'submission-outcomes.json');
  const historyPath = path.join(outDir, 'submission-outcomes.jsonl');
  const previous = await readJson(latestPath, null);
  const previousFingerprints = new Map((previous?.outcomes || []).map((row) => [row.id, outcomeFingerprint(row)]));

  const client = createEvidenceClient();
  const listed = await listSubmissionPages(client, args);
  const outcomes = listed.submissions.map((submission) => normalizeSubmissionOutcome(submission));
  const summary = summarizeSubmissionOutcomes(outcomes);
  const result = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mode: 'read-only-sync',
    submissionsInspected: outcomes.length,
    complete: listed.complete,
    summary,
    outcomes,
    requestIds: listed.requestIds,
  };

  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(latestPath, `${JSON.stringify(result, null, 2)}\n`);
  let changed = 0;
  for (const outcome of outcomes) {
    const fingerprint = outcomeFingerprint(outcome);
    if (previousFingerprints.get(outcome.id) !== fingerprint) {
      changed += 1;
      await appendJsonl(historyPath, { at: result.generatedAt, type: 'outcome', outcome });
    }
  }
  result.changedOutcomes = changed;
  result.latestPath = latestPath;
  result.historyPath = historyPath;
  await fs.writeFile(latestPath, `${JSON.stringify(result, null, 2)}\n`);

  if (args.json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`Evidence outcome sync — ${outcomes.length} submissions inspected · ${changed} new/changed`);
    console.log(`terminal ${summary.terminal} · pending ${summary.pending} · judged ${summary.judged} · accepted ${summary.accepted}`);
    console.log(`acceptance rate ${summary.acceptanceRate == null ? 'n/a' : `${(summary.acceptanceRate * 100).toFixed(1)}%`} · judgement bounty $${usdc(summary.totalJudgementBountyBaseUnits)} · settlement upside $${usdc(summary.totalSettlementUpToBaseUnits)}`);
    if (summary.acceptedWithZeroReward) console.log(`accepted with zero reward: ${summary.acceptedWithZeroReward}`);
    console.log(`latest: ${latestPath}`);
  }
}

main().catch((err) => {
  console.error(err?.stack || err);
  process.exit(1);
});
