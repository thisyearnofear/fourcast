#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';

function parseArgs(argv) {
  const args = { outDir: '.delphi-evidence-miner', json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--run') args.runPath = argv[++i];
    else if (arg.startsWith('--run=')) args.runPath = arg.split('=')[1];
    else if (arg === '--out-dir') args.outDir = argv[++i];
    else if (arg.startsWith('--out-dir=')) args.outDir = arg.split('=')[1];
    else if (arg === '--approve') args.action = { type: 'approved', key: argv[++i] };
    else if (arg.startsWith('--approve=')) args.action = { type: 'approved', key: arg.split('=')[1] };
    else if (arg === '--reject') args.action = { type: 'rejected', key: argv[++i] };
    else if (arg.startsWith('--reject=')) args.action = { type: 'rejected', key: arg.split('=')[1] };
    else if (arg === '--reason') args.reason = argv[++i];
    else if (arg.startsWith('--reason=')) args.reason = arg.split('=')[1];
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return args;
}

function usage() {
  return `Usage: node scripts/delphi-evidence-review.mjs [options]

Local manual-review helper for dry-run Delphi evidence candidates. This records
review decisions only; it never submits evidence, signs transactions, or trades.

Options:
  --run PATH             Evidence run JSON (default: OUT_DIR/latest.json)
  --out-dir PATH         Output directory (default .delphi-evidence-miner)
  --approve KEY          Mark candidate key approved for the gated submission helper
  --reject KEY           Mark candidate key rejected
  --reason TEXT          Optional reviewer reason recorded with approve/reject
  --json                 Print machine-readable output
`;
}

function short(text, n = 100) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length <= n ? clean : `${clean.slice(0, n - 1)}…`;
}

async function readJsonl(file) {
  try {
    const text = await fs.readFile(file, 'utf8');
    return text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  } catch (err) {
    if (err?.code === 'ENOENT') return [];
    throw err;
  }
}

async function appendJsonl(file, row) {
  await fs.appendFile(file, `${JSON.stringify(row)}\n`);
}

function latestDecisionByKey(rows) {
  const out = new Map();
  for (const row of rows) if (row.candidateKey) out.set(row.candidateKey, row);
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  const outDir = path.resolve(process.cwd(), args.outDir);
  const runPath = path.resolve(process.cwd(), args.runPath || path.join(args.outDir, 'latest.json'));
  const run = JSON.parse(await fs.readFile(runPath, 'utf8'));
  const candidates = run.candidates || [];
  const decisionsPath = path.join(outDir, 'review-decisions.jsonl');
  const approvedPath = path.join(outDir, 'approved-queue.jsonl');
  const existingDecisions = await readJsonl(decisionsPath);
  const latestDecisions = latestDecisionByKey(existingDecisions);

  if (!args.action) {
    const rows = candidates.map((candidate) => ({
      candidateKey: candidate.candidateKey,
      minerDisposition: candidate.disposition,
      auditStatus: candidate.audit?.status,
      evidenceNature: candidate.evidenceNature,
      reviewDecision: latestDecisions.get(candidate.candidateKey)?.decision || null,
      question: candidate.marketQuestion,
      note: candidate.note,
      links: candidate.links,
    }));
    if (args.json) {
      console.log(JSON.stringify({ runPath, generatedAt: run.generatedAt, candidates: rows }, null, 2));
      return;
    }
    console.log(`Evidence review — ${run.generatedAt} — ${candidates.length} candidates`);
    for (const row of rows) {
      console.log(`${row.candidateKey} · miner=${row.minerDisposition} · audit=${row.auditStatus} · decision=${row.reviewDecision || 'pending'}`);
      console.log(`  ${short(row.question)}`);
      console.log(`  ${short(row.note, 180)}`);
    }
    return;
  }

  const exactCandidate = candidates.find((row) => row.candidateKey === args.action.key);
  const prefixMatches = exactCandidate ? [] : candidates.filter((row) => row.candidateKey?.startsWith(args.action.key));
  const candidate = exactCandidate || (prefixMatches.length === 1 ? prefixMatches[0] : null);
  if (!candidate) {
    throw new Error(prefixMatches.length > 1 ? `candidate key prefix is ambiguous in run: ${args.action.key}` : `candidate key not found in run: ${args.action.key}`);
  }
  const decision = {
    schemaVersion: 1,
    decidedAt: new Date().toISOString(),
    runGeneratedAt: run.generatedAt,
    candidateKey: candidate.candidateKey,
    decision: args.action.type,
    reason: args.reason || null,
    marketAddress: candidate.marketAddress,
    marketQuestion: candidate.marketQuestion,
    submissionPreview: {
      marketAddress: candidate.marketAddress,
      note: candidate.note,
      links: candidate.links,
    },
  };
  await appendJsonl(decisionsPath, decision);

  let approvedQueued = false;
  if (args.action.type === 'approved') {
    const approvedRows = await readJsonl(approvedPath);
    if (!approvedRows.some((row) => row.candidateKey === candidate.candidateKey && row.runGeneratedAt === run.generatedAt)) {
      await appendJsonl(approvedPath, decision);
      approvedQueued = true;
    }
  }

  const result = { decision, decisionsPath, approvedPath, approvedQueued, liveSubmission: false };
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`${args.action.type} candidate ${candidate.candidateKey}`);
    console.log(`decision log: ${decisionsPath}`);
    if (args.action.type === 'approved') console.log(`approved queue: ${approvedPath}${approvedQueued ? '' : ' (already present)'}`);
    console.log('No live submission was made. Use the gated submit helper only after re-checking the source and preflight.');
  }
}

main().catch((err) => {
  console.error(err?.stack || err);
  process.exit(1);
});
