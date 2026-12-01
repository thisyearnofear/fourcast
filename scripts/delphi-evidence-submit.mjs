#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  acceptTermsIfNeeded,
  createEvidenceClient,
  preflightEvidenceSubmission,
  toLiveEvidencePayload,
  validateApprovedSubmissionCandidate,
} from '../services/evidenceMining/submission.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

function parseArgs(argv) {
  const args = {
    outDir: '.delphi-evidence-miner',
    json: false,
    preflight: false,
    live: false,
    wait: false,
    waitSeconds: 120,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--preflight') args.preflight = true;
    else if (arg === '--live') args.live = true;
    else if (arg === '--wait') args.wait = true;
    else if (arg === '--candidate') args.candidateKey = argv[++i];
    else if (arg.startsWith('--candidate=')) args.candidateKey = arg.split('=')[1];
    else if (arg === '--confirm') args.confirmKey = argv[++i];
    else if (arg.startsWith('--confirm=')) args.confirmKey = arg.split('=')[1];
    else if (arg === '--accept-terms') args.acceptTermsVersion = argv[++i];
    else if (arg.startsWith('--accept-terms=')) args.acceptTermsVersion = arg.split('=')[1];
    else if (arg === '--run') args.runPath = argv[++i];
    else if (arg.startsWith('--run=')) args.runPath = arg.split('=')[1];
    else if (arg === '--out-dir') args.outDir = argv[++i];
    else if (arg.startsWith('--out-dir=')) args.outDir = arg.split('=')[1];
    else if (arg === '--wait-seconds') args.waitSeconds = Number(argv[++i]);
    else if (arg.startsWith('--wait-seconds=')) args.waitSeconds = Number(arg.split('=')[1]);
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!Number.isFinite(args.waitSeconds) || args.waitSeconds <= 0) throw new Error('waitSeconds must be positive');
  return args;
}

function usage() {
  return `Usage: node scripts/delphi-evidence-submit.mjs --candidate KEY [options]

Gated Delphi evidence submission helper.

Default mode is local dry-run validation only. No network write is made.
--preflight performs read-only Evidence API checks and never submits.
--live submits only after local approval, exact confirmation, terms state,
entry-state, duplicate, and rate-limit gates pass.

Options:
  --candidate KEY          Candidate key or unambiguous prefix from the evidence run
  --confirm KEY            Required in --live mode; must be the full candidate key
  --preflight              Read terms, limits, entry state, and prior submissions only
  --live                   Actually submit evidence after all gates pass
  --accept-terms VERSION   Permit one-time acceptance of exactly this current terms version
  --wait                   Poll the submission after a live submit (default 120 seconds)
  --wait-seconds N         Poll timeout when --wait is used
  --run PATH               Evidence run JSON (default: OUT_DIR/latest.json)
  --out-dir PATH           Output directory (default .delphi-evidence-miner)
  --json                   Print machine-readable output

Terms are never accepted automatically. If preflight says terms are unaccepted,
read the printed terms URL yourself, then pass --accept-terms EXACT_VERSION.
`;
}

function short(text, n = 110) {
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
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, `${JSON.stringify(row)}\n`);
}

function printHuman(result) {
  if (result.mode === 'local-dry-run') {
    console.log(`local dry run — candidate ${result.candidateKey}`);
    console.log(`market: ${short(result.marketQuestion)}`);
    console.log(`note: ${short(result.payload.note, 180)}`);
    console.log(`idempotency key: ${result.payload.idempotencyKey}`);
    console.log('No network calls made. Use --preflight for read-only Evidence API checks.');
    return;
  }
  if (result.mode === 'preflight') {
    console.log(`preflight — candidate ${result.candidateKey}`);
    console.log(`terms: ${result.preflight.terms.acceptedAt ? `accepted ${result.preflight.terms.acceptedAt}` : `not accepted · version ${result.preflight.terms.version} · ${result.preflight.terms.url}`}`);
    console.log(`entry state: ${result.preflight.entryState.canSubmit ? 'can submit' : `blocked · ${result.preflight.entryState.reason || 'no reason supplied'}`}`);
    console.log(`limits: ${result.preflight.limits.submitsLeftThisHour}/${result.preflight.limits.submitsPerHour} submissions left this hour`);
    console.log(`existing account submissions inspected: ${result.preflight.existingSubmissionsInspected}`);
    console.log(result.blocked.length ? `blocked: ${result.blocked.join(' | ')}` : 'preflight gates passed; no evidence was submitted');
    return;
  }
  if (result.mode === 'live') {
    console.log(`live submission — candidate ${result.candidateKey}`);
    console.log(`submission id: ${result.submission.id} · status ${result.submission.status}`);
    if (result.finalSubmission) console.log(`terminal status: ${result.finalSubmission.status}`);
    console.log(`journal: ${result.journalPath}`);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }
  if (!args.candidateKey) throw new Error('--candidate is required');
  if (args.live) args.preflight = true;

  const outDir = path.resolve(process.cwd(), args.outDir);
  const runPath = path.resolve(process.cwd(), args.runPath || path.join(args.outDir, 'latest.json'));
  const decisionsPath = path.join(outDir, 'review-decisions.jsonl');
  const journalPath = path.join(outDir, 'submissions.jsonl');
  const run = JSON.parse(await fs.readFile(runPath, 'utf8'));
  const decisions = await readJsonl(decisionsPath);
  const journal = await readJsonl(journalPath);

  const validation = validateApprovedSubmissionCandidate({
    run,
    candidateKey: args.candidateKey,
    decisions,
  });
  if (!validation.candidate) throw new Error(validation.blocked.join('; '));

  const priorSubmission = journal.find((row) => row.type === 'submission_result' && row.candidateKey === validation.candidate.candidateKey && row.submission?.id);
  if (priorSubmission) validation.blocked.push(`candidate already has recorded submission ${priorSubmission.submission.id}; create a new evidence run instead of resubmitting`);

  const payload = toLiveEvidencePayload(validation.candidate);
  const base = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    runPath,
    journalPath,
    candidateKey: validation.candidate.candidateKey,
    marketAddress: validation.candidate.marketAddress,
    marketQuestion: validation.candidate.marketQuestion,
    reviewDecision: validation.decision?.decision || null,
    auditStatus: validation.audit?.status || null,
    payload,
    blocked: validation.blocked,
  };

  if (validation.blocked.length) {
    const result = { ...base, mode: args.live ? 'live' : args.preflight ? 'preflight' : 'local-dry-run' };
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else console.error(`blocked: ${validation.blocked.join(' | ')}`);
    process.exit(1);
  }

  if (!args.preflight) {
    const result = { ...base, mode: 'local-dry-run', liveSubmission: false };
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else printHuman(result);
    return;
  }

  const client = createEvidenceClient();
  let preflight;
  try {
    preflight = await preflightEvidenceSubmission({
      client,
      candidate: validation.candidate,
      acceptTermsVersion: args.acceptTermsVersion || process.env.ACCEPT_TERMS || null,
    });
  } catch (err) {
    await appendJsonl(journalPath, {
      type: 'preflight_error',
      at: new Date().toISOString(),
      candidateKey: validation.candidate.candidateKey,
      marketAddress: validation.candidate.marketAddress,
      error: {
        name: err?.name || 'Error',
        message: err?.message || String(err),
        code: err?.code || null,
        status: err?.status || null,
        retryable: err?.retryable ?? null,
        retryAfterSeconds: err?.retryAfterSeconds ?? null,
        requestId: err?.requestId || null,
      },
    });
    throw err;
  }
  const preflightResult = {
    ...base,
    mode: 'preflight',
    preflight,
    blocked: [...validation.blocked, ...preflight.blocked],
    liveSubmission: false,
  };
  await appendJsonl(journalPath, {
    type: 'preflight',
    at: preflightResult.generatedAt,
    candidateKey: preflightResult.candidateKey,
    marketAddress: preflightResult.marketAddress,
    termsVersion: preflight.terms.version,
    termsAccepted: Boolean(preflight.terms.acceptedAt),
    entryCanSubmit: preflight.entryState.canSubmit,
    duplicateSubmissionId: preflight.duplicate?.id || null,
    blocked: preflightResult.blocked,
    requestIds: {
      terms: preflight.termsMeta.requestId || null,
      limits: preflight.limitsMeta.requestId || null,
      entryState: preflight.entryStateMeta.requestId || null,
    },
  });

  if (!args.live) {
    if (args.json) console.log(JSON.stringify(preflightResult, null, 2));
    else printHuman(preflightResult);
    if (preflightResult.blocked.length) process.exit(1);
    return;
  }

  if (args.confirmKey !== validation.candidate.candidateKey) {
    throw new Error(`--live requires --confirm ${validation.candidate.candidateKey}`);
  }
  if (preflightResult.blocked.length) {
    if (args.json) console.log(JSON.stringify({ ...preflightResult, mode: 'live', liveSubmission: false }, null, 2));
    else printHuman({ ...preflightResult, mode: 'preflight' });
    process.exit(1);
  }

  const termsAcceptance = await acceptTermsIfNeeded({
    client,
    preflight,
    acceptTermsVersion: args.acceptTermsVersion || process.env.ACCEPT_TERMS || null,
  });
  if (termsAcceptance) {
    await appendJsonl(journalPath, {
      type: 'terms_acceptance',
      at: new Date().toISOString(),
      candidateKey: validation.candidate.candidateKey,
      version: termsAcceptance.data.version,
      acceptedAt: termsAcceptance.data.acceptedAt,
      requestId: termsAcceptance.meta.requestId || null,
    });
  }

  await appendJsonl(journalPath, {
    type: 'submission_attempt',
    at: new Date().toISOString(),
    candidateKey: validation.candidate.candidateKey,
    marketAddress: validation.candidate.marketAddress,
    idempotencyKey: payload.idempotencyKey,
    payload,
  });

  let submissionResult;
  try {
    submissionResult = await client.submitEvidence(payload);
  } catch (err) {
    await appendJsonl(journalPath, {
      type: 'submission_error',
      at: new Date().toISOString(),
      candidateKey: validation.candidate.candidateKey,
      marketAddress: validation.candidate.marketAddress,
      idempotencyKey: payload.idempotencyKey,
      error: {
        name: err?.name || 'Error',
        message: err?.message || String(err),
        code: err?.code || null,
        status: err?.status || null,
        retryable: err?.retryable ?? null,
        retryAfterSeconds: err?.retryAfterSeconds ?? null,
        requestId: err?.requestId || null,
      },
    });
    throw err;
  }

  await appendJsonl(journalPath, {
    type: 'submission_result',
    at: new Date().toISOString(),
    candidateKey: validation.candidate.candidateKey,
    marketAddress: validation.candidate.marketAddress,
    idempotencyKey: payload.idempotencyKey,
    submission: submissionResult.data,
    requestId: submissionResult.meta.requestId || null,
  });

  let finalSubmission = null;
  let waitError = null;
  if (args.wait) {
    try {
      const waited = await client.waitForSubmission(submissionResult.data.id, { timeoutMs: args.waitSeconds * 1000 });
      finalSubmission = waited.data;
      await appendJsonl(journalPath, {
        type: 'submission_wait_result',
        at: new Date().toISOString(),
        candidateKey: validation.candidate.candidateKey,
        submissionId: submissionResult.data.id,
        finalSubmission,
        requestId: waited.meta.requestId || null,
      });
    } catch (err) {
      waitError = { name: err?.name || 'Error', message: err?.message || String(err) };
      await appendJsonl(journalPath, {
        type: 'submission_wait_error',
        at: new Date().toISOString(),
        candidateKey: validation.candidate.candidateKey,
        submissionId: submissionResult.data.id,
        error: waitError,
      });
    }
  }

  const liveResult = {
    ...base,
    mode: 'live',
    preflight,
    submission: submissionResult.data,
    submissionMeta: submissionResult.meta,
    finalSubmission,
    waitError,
    liveSubmission: true,
  };

  if (args.json) console.log(JSON.stringify(liveResult, null, 2));
  else printHuman(liveResult);
}

main().catch((err) => {
  console.error(err?.stack || err);
  process.exit(1);
});
