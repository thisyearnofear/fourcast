#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import { mineEvidenceCandidates } from '../services/evidenceMining/miner.js';

function parseArgs(argv) {
  const args = {
    limit: 8,
    scanLimit: 30,
    maxWebSearches: 4,
    outDir: '.delphi-evidence-miner',
    json: false,
    noWeb: false,
    categories: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--no-web') args.noWeb = true;
    else if (arg === '--limit') args.limit = Number(argv[++i]);
    else if (arg.startsWith('--limit=')) args.limit = Number(arg.split('=')[1]);
    else if (arg === '--scan-limit') args.scanLimit = Number(argv[++i]);
    else if (arg.startsWith('--scan-limit=')) args.scanLimit = Number(arg.split('=')[1]);
    else if (arg === '--max-web-searches') args.maxWebSearches = Number(argv[++i]);
    else if (arg.startsWith('--max-web-searches=')) args.maxWebSearches = Number(arg.split('=')[1]);
    else if (arg === '--out-dir') args.outDir = argv[++i];
    else if (arg.startsWith('--out-dir=')) args.outDir = arg.split('=')[1];
    else if (arg === '--category') args.categories = [...(args.categories || []), argv[++i]];
    else if (arg.startsWith('--category=')) args.categories = [...(args.categories || []), ...arg.split('=')[1].split(',').filter(Boolean)];
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  for (const key of ['limit', 'scanLimit', 'maxWebSearches']) {
    if (!Number.isFinite(args[key]) || args[key] < 0) throw new Error(`${key} must be a non-negative number`);
  }
  return args;
}

function usage() {
  return `Usage: node scripts/delphi-evidence-miner.mjs [options]

Dry-run Delphi evidence mining. No trading, no wallet private key, no live submission.

Options:
  --limit N                 Markets to scan (default 8)
  --scan-limit N            Ranked market universe size before scanning (default 30)
  --max-web-searches N      Keyless web-search budget for this run (default 4)
  --category NAME           Restrict to one competition category; repeat or comma-separate
  --no-web                  Deterministic official-data scouts only
  --out-dir PATH            Output directory (default .delphi-evidence-miner)
  --json                    Print full machine-readable result to stdout
`;
}

function short(text, n = 110) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length <= n ? clean : `${clean.slice(0, n - 1)}…`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  const result = await mineEvidenceCandidates({
    marketLimit: args.limit,
    scanLimit: args.scanLimit,
    categories: args.categories,
    includeWeb: !args.noWeb,
    maxWebSearches: args.maxWebSearches,
  });

  const stamp = result.generatedAt.replace(/[:.]/g, '-');
  const outDir = path.resolve(process.cwd(), args.outDir);
  await fs.mkdir(outDir, { recursive: true });
  const fullPath = path.join(outDir, `evidence-run-${stamp}.json`);
  const latestPath = path.join(outDir, 'latest.json');
  const jsonlPath = path.join(outDir, 'review-queue.jsonl');
  await fs.writeFile(fullPath, `${JSON.stringify(result, null, 2)}\n`);
  await fs.writeFile(latestPath, `${JSON.stringify(result, null, 2)}\n`);
  await fs.writeFile(jsonlPath, result.reviewQueue.map((row) => JSON.stringify(row)).join('\n') + (result.reviewQueue.length ? '\n' : ''));

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log(`Delphi evidence miner dry run — ${result.generatedAt}`);
  console.log(`markets: ${result.diagnostics.fetchedMarkets} fetched · ${result.diagnostics.eligibleMarkets} eligible · ${result.diagnostics.scannedMarkets} scanned`);
  console.log(`candidates: ${result.candidates.length} total · ${result.reviewQueue.filter((c) => c.disposition === 'ready_for_manual_approval').length} ready for manual approval · ${result.reviewQueue.filter((c) => c.disposition === 'needs_research_review').length} need research review`);
  console.log(`outputs: ${fullPath}`);
  console.log(`review queue: ${jsonlPath}`);
  if (result.diagnostics.scoutErrors.length) {
    console.log(`scout errors: ${result.diagnostics.scoutErrors.length}`);
    for (const err of result.diagnostics.scoutErrors.slice(0, 5)) console.log(`  - ${err.scout}: ${short(err.error, 90)}`);
  }
  console.log('');
  console.log('strategic watchlist:');
  for (const market of (result.marketWatchlist || []).slice(0, 5)) {
    console.log(`  ${market.category} · score ${market.evidenceScore?.toFixed(2) || 'n/a'} · ${short(market.question, 92)}`);
  }
  console.log('');
  for (const candidate of result.reviewQueue) {
    console.log(`${candidate.disposition} · ${candidate.auditStatus} · ${short(candidate.question, 92)}`);
    console.log(`  ${short(candidate.note, 170)}`);
    console.log(`  source: ${candidate.links[0] || 'none'}`);
  }
  if (!result.reviewQueue.length) console.log('No evidence candidates produced. Try --scan-limit higher or remove category filters.');
}

main().catch((err) => {
  console.error(err?.stack || err);
  process.exit(1);
});
