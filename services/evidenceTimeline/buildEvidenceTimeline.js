export const EVIDENCE_TIMELINE_VERSION = 'decision-evidence-timeline/v1';

const STATE = {
  COMPLETE: 'complete',
  PARTIAL: 'partial',
  PENDING: 'pending',
  MISSING: 'missing',
  FAILED: 'failed',
  NOT_APPLICABLE: 'not_applicable',
};

function stage(id, title, state, summary, extra = {}) {
  return {
    id,
    title,
    state,
    summary,
    occurredAt: extra.occurredAt || null,
    evidence: extra.evidence || null,
    verification: extra.verification || null,
    links: extra.links || [],
  };
}

function compactLinks(...links) {
  return links.filter((link) => link && link.url);
}

function commitmentState(commitment, nearCommitment) {
  const solanaOk = commitment?.ok === true && commitment?.match !== false;
  const nearOk = nearCommitment?.state === 'anchored' && nearCommitment?.ok !== false && nearCommitment?.match !== false;
  if (solanaOk || nearOk) return STATE.COMPLETE;
  if (commitment?.ok === false || nearCommitment?.ok === false) return STATE.FAILED;
  return STATE.MISSING;
}

function resolveSettlementStage(settlementTx, settlementVerification) {
  if (!settlementTx) {
    return {
      state: STATE.MISSING,
      summary: 'No settlement transaction is linked to this decision timeline.',
      occurredAt: null,
      evidence: null,
      verification: null,
      links: [],
    };
  }

  const explorerUrl =
    settlementVerification?.explorerUrl ||
    `https://explorer.solana.com/tx/${settlementTx}?cluster=devnet`;
  const links = compactLinks({
    label: 'Settlement transaction',
    url: explorerUrl,
  });

  if (settlementVerification?.ok === true && settlementVerification?.verified === true) {
    const sol = settlementVerification.payoutSol;
    const recipient = settlementVerification.recipient || 'recipient';
    const cpiNote = settlementVerification.txoracleCpiVerified ? ' with txoracle CPI' : '';
    const slotNote = settlementVerification.slot ? ` at slot ${settlementVerification.slot}` : '';
    return {
      state: STATE.COMPLETE,
      summary: `Escrow settlement verified on-chain${slotNote}: ${sol} SOL released to ${recipient}${cpiNote}.`,
      occurredAt: settlementVerification.settledAt || null,
      evidence: {
        settlementTx,
        escrowAccount: settlementVerification.escrowAccount || null,
        escrowClosed: settlementVerification.escrowClosed ?? null,
        recipient: settlementVerification.recipient || null,
        payoutLamports: settlementVerification.payoutLamports ?? null,
        payoutSol: settlementVerification.payoutSol ?? null,
      },
      verification: settlementVerification,
      links,
    };
  }

  if (settlementVerification && settlementVerification.ok === false && !settlementVerification.rpcUnavailable) {
    return {
      state: STATE.FAILED,
      summary: `Linked settlement transaction failed independent verification: ${
        settlementVerification.reason || 'escrow effect not confirmed'
      }.`,
      occurredAt: settlementVerification.settledAt || null,
      evidence: { settlementTx },
      verification: settlementVerification,
      links,
    };
  }

  return {
    state: STATE.PARTIAL,
    summary: settlementVerification?.rpcUnavailable
      ? `A settlement transaction is linked, but Solana RPC was unavailable to independently verify its escrow effect (${settlementVerification.reason}).`
      : 'A settlement transaction is linked, but this timeline does not yet independently verify its escrow effect.',
    occurredAt: null,
    evidence: { settlementTx },
    verification: settlementVerification || null,
    links,
  };
}

function buildX402Stage(x402Payment) {
  const status = (x402Payment.status || '').toLowerCase();
  const txDigest = x402Payment.txDigest || x402Payment.tx_digest || null;
  const usdcMicro = Number(x402Payment.usdc ?? 0);
  const usdcDisplay = Number.isFinite(usdcMicro) && usdcMicro > 0 ? (usdcMicro / 1_000_000).toFixed(4) : null;
  const network = x402Payment.network || 'sui:mainnet';
  const state =
    status === 'delivered' && txDigest
      ? STATE.COMPLETE
      : status === 'failed'
        ? STATE.FAILED
        : txDigest
          ? STATE.PARTIAL
          : STATE.MISSING;

  const suiExplorer =
    txDigest && network.includes('mainnet')
      ? `https://suiscan.xyz/mainnet/tx/${txDigest}`
      : txDigest
        ? `https://suiscan.xyz/testnet/tx/${txDigest}`
        : null;

  return stage(
    'x402-payment',
    'x402 intelligence payment',
    state,
    state === STATE.COMPLETE
      ? `Paid resource delivered via x402 (${usdcDisplay ? `${usdcDisplay} USDC` : 'amount recorded'}) on ${network}.`
      : state === STATE.FAILED
        ? `x402 payment settled on-chain, but resource delivery failed: ${x402Payment.error || 'unknown error'}.`
        : 'x402 payment record is linked but not yet confirmed as delivered.',
    {
      occurredAt: x402Payment.deliveredAt || x402Payment.delivered_at || null,
      evidence: {
        txDigest,
        answerKey: x402Payment.answerKey || x402Payment.answer_key || null,
        runId: x402Payment.runId || x402Payment.run_id || null,
        resource: x402Payment.resource || null,
        usdcMicro: Number.isFinite(usdcMicro) ? usdcMicro : null,
        network,
        status: status || null,
      },
      links: compactLinks(suiExplorer ? { label: 'Sui x402 transaction', url: suiExplorer } : null),
    }
  );
}

function buildMemoryWriteStage(memoryWrite) {
  const blobId = memoryWrite.blobId || memoryWrite.blob_id || null;
  const memoryId = memoryWrite.memoryId || memoryWrite.memory_id || null;
  const error = memoryWrite.error || null;
  const network = memoryWrite.network || 'sui:mainnet';
  const state = error
    ? STATE.FAILED
    : blobId || memoryId
      ? STATE.COMPLETE
      : STATE.PARTIAL;

  return stage(
    'memory-write',
    'Walrus memory linkage',
    state,
    state === STATE.COMPLETE
      ? `Decision lesson persisted to Walrus Memory (${memoryWrite.namespace || 'fourcast'} · v${memoryWrite.version ?? 1}).`
      : state === STATE.FAILED
        ? `Walrus memory write failed: ${error}.`
        : 'Local memory ledger row exists without a confirmed Walrus blob id.',
    {
      occurredAt: memoryWrite.writtenAt || memoryWrite.written_at || null,
      evidence: {
        kind: memoryWrite.kind || null,
        namespace: memoryWrite.namespace || null,
        memkey: memoryWrite.memkey || null,
        version: memoryWrite.version ?? null,
        blobId,
        memoryId,
        textSha256: memoryWrite.textSha256 || memoryWrite.text_sha256 || null,
        network,
      },
    }
  );
}

export function buildEvidenceTimeline({
  fixtureId = null,
  variant = null,
  receipt = null,
  proof = null,
  verification = null,
  commitment = null,
  nearCommitment = null,
  settlementTx = null,
  settlementVerification = null,
  reconciliation = null,
  x402Payment = null,
  memoryWrite = null,
  generatedAt = new Date().toISOString(),
} = {}) {
  const evidenceSources = receipt?.evidence?.sources || [];
  const snapshot = receipt?.evidence?.snapshot || null;
  const decision = receipt?.decision || {};
  const simulation = receipt?.simulation || {};
  const integrity = reconciliation?.integrity || null;
  const execution = receipt?.execution || {};
  const verdict = (decision.verdict || '').toString().toUpperCase();
  const proofPresent = Boolean(proof?.eventStatRoot && proof?.statToProve);
  const onchainVerdict = verification?.verdict || null;
  const commitmentStatus = commitmentState(commitment, nearCommitment);

  const executionState = execution.attempted
    ? execution.failed
      ? STATE.FAILED
      : STATE.COMPLETE
    : execution.dryRun || verdict === 'PASS' || verdict === 'REVIEW'
      ? STATE.NOT_APPLICABLE
      : STATE.MISSING;

  const oracleState = !proofPresent
    ? STATE.PENDING
    : onchainVerdict === 'verified'
      ? STATE.COMPLETE
      : onchainVerdict === 'onchain-mismatch'
        ? STATE.FAILED
        : STATE.PARTIAL;

  const settlementStage = resolveSettlementStage(settlementTx, settlementVerification);

  const stages = [
    stage(
      'evidence',
      'Pre-outcome evidence',
      evidenceSources.length || snapshot ? STATE.COMPLETE : STATE.MISSING,
      evidenceSources.length
        ? `Evidence captured from ${evidenceSources.join(', ')} before outcome resolution.`
        : 'No pre-outcome evidence snapshot is bound to this receipt.',
      {
        occurredAt: snapshot?.capturedAt || receipt?.createdAt || null,
        evidence: {
          sources: evidenceSources,
          fixture: receipt?.evidence?.fixture || null,
          snapshotMode: snapshot?.mode || null,
        },
      }
    ),
    stage(
      'simulation',
      'Seeded decision simulation',
      Number.isFinite(Number(simulation.winProbability)) || simulation.runs ? STATE.COMPLETE : STATE.MISSING,
      simulation.runs
        ? `${simulation.runs} deterministic runs; win probability ${simulation.winProbability ?? 'unknown'}.`
        : 'No simulation summary is bound to this receipt.',
      {
        evidence: {
          runs: simulation.runs ?? null,
          seed: simulation.seed ?? null,
          direction: simulation.direction || null,
          winProbability: simulation.winProbability ?? null,
          lossProbability: simulation.lossProbability ?? null,
          expectedReturn: simulation.expectedReturn ?? null,
          interval: simulation.interval || null,
        },
      }
    ),
    stage(
      'policy-decision',
      'Policy-bound decision',
      decision.verdict ? STATE.COMPLETE : STATE.MISSING,
      decision.verdict
        ? `${decision.verdict} at ${decision.allocationPct ?? 0} allocation; policy adherence ${
            reconciliation?.decisionVsOutcome?.policyAdhered === false ? 'failed' : 'passed or not applicable'
          }.`
        : 'No policy decision is available.',
      {
        occurredAt: receipt?.createdAt || null,
        evidence: {
          verdict: decision.verdict || null,
          allocationPct: decision.allocationPct ?? null,
          executionEligible: decision.executionEligible ?? null,
          riskChecks: decision.riskChecks || [],
        },
      }
    ),
    stage(
      'receipt',
      'Canonical receipt integrity',
      integrity?.receiptIntact === true ? STATE.COMPLETE : integrity?.receiptIntact === false ? STATE.FAILED : STATE.MISSING,
      integrity?.receiptHash
        ? `Receipt hash ${integrity.receiptHash} ${integrity.receiptIntact ? 'verifies' : 'does not verify'}.`
        : 'No canonical receipt hash is available.',
      {
        occurredAt: receipt?.createdAt || null,
        verification: integrity,
      }
    ),
    stage(
      'commitment',
      'Pre-outcome chain commitment',
      commitmentStatus,
      commitmentStatus === STATE.COMPLETE
        ? 'A chain commitment matching the receipt hash was verified.'
        : commitmentStatus === STATE.FAILED
          ? 'A supplied chain commitment did not verify against the receipt hash.'
          : 'No matching Solana or NEAR receipt commitment was supplied or found.',
      {
        verification: {
          solana: commitment || null,
          near: nearCommitment || null,
        },
        links: compactLinks(
          commitment?.signature
            ? {
                label: 'Solana commitment transaction',
                url: `https://explorer.solana.com/tx/${commitment.signature}?cluster=devnet`,
              }
            : null,
          nearCommitment?.txHash
            ? {
                label: 'NEAR commitment transaction',
                url: `https://testnet.nearblocks.io/txns/${nearCommitment.txHash}`,
              }
            : null
        ),
      }
    ),
    stage(
      'execution',
      'Execution outcome',
      executionState,
      executionState === STATE.NOT_APPLICABLE
        ? execution.dryRun
          ? 'Dry-run receipt; no live execution was attempted.'
          : 'Policy declined execution, so no fill should exist.'
        : executionState === STATE.COMPLETE
          ? 'Execution was attempted and completed.'
          : executionState === STATE.FAILED
            ? 'Execution was attempted but failed.'
            : 'No execution record is bound to this receipt.',
      {
        evidence: execution,
      }
    ),
    stage(
      'outcome-proof',
      'Independent outcome proof',
      proofPresent ? STATE.COMPLETE : STATE.PENDING,
      proofPresent
        ? `Outcome proof present: home ${proof.statToProve?.value}, away ${proof.statToProve2?.value}.`
        : 'No independent outcome proof is available yet.',
      {
        evidence: proofPresent
          ? {
              eventStatRoot: proof.eventStatRoot || null,
              homeScore: Number(proof.statToProve?.value),
              awayScore: Number(proof.statToProve2?.value),
              winner: reconciliation?.outcome?.winner || null,
            }
          : null,
      }
    ),
    stage(
      'oracle-verification',
      'On-chain oracle verification',
      oracleState,
      onchainVerdict === 'verified'
        ? 'The outcome proof matches the on-chain daily root.'
        : onchainVerdict === 'onchain-mismatch'
          ? 'The outcome proof does not match the on-chain daily root.'
          : proofPresent
            ? 'Proof is present, but the on-chain oracle check is unavailable or inconclusive.'
            : 'Waiting for an outcome proof before oracle verification.',
      {
        verification: {
          verdict: onchainVerdict,
          dailyRootPda: verification?.dailyRootPda || null,
          checks: verification?.checks || [],
        },
      }
    ),
    stage(
      'settlement',
      'Settlement',
      settlementStage.state,
      settlementStage.summary,
      {
        occurredAt: settlementStage.occurredAt,
        evidence: settlementStage.evidence,
        verification: settlementStage.verification,
        links: settlementStage.links,
      }
    ),
    stage(
      'reconciliation',
      'Decision reconciliation',
      reconciliation?.status === 'reconciled'
        ? STATE.COMPLETE
        : reconciliation?.status
          ? STATE.PARTIAL
          : STATE.MISSING,
      reconciliation?.decisionVsOutcome?.notes || 'No reconciliation result is available.',
      {
        verification: {
          status: reconciliation?.status || null,
          decisionVsOutcome: reconciliation?.decisionVsOutcome || null,
          adherence: reconciliation?.adherence || null,
        },
      }
    ),
  ];

  if (x402Payment) {
    stages.push(buildX402Stage(x402Payment));
  }
  if (memoryWrite) {
    stages.push(buildMemoryWriteStage(memoryWrite));
  }

  const gaps = stages
    .filter((item) => item.state === STATE.MISSING || item.state === STATE.FAILED)
    .map((item) => ({ stage: item.id, state: item.state, summary: item.summary }));

  return {
    schemaVersion: EVIDENCE_TIMELINE_VERSION,
    subject: {
      type: 'fixture-decision',
      fixtureId,
      receiptId: receipt?.id || null,
      variant,
    },
    status: reconciliation?.status || null,
    generatedAt,
    stages,
    gaps,
  };
}

export default buildEvidenceTimeline;
