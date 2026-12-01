export function primaryMarketLine(submission, marketAddress = null) {
  const lines = submission?.markets || [];
  return lines.find((line) => line.marketAddress === marketAddress) || lines[0] || null;
}

export function normalizeSubmissionOutcome(submission) {
  const line = primaryMarketLine(submission);
  const bounty = line?.bounty || null;
  return {
    id: submission.id,
    createdAt: submission.createdAt,
    agentId: submission.agentId || null,
    status: submission.status,
    code: submission.code || null,
    canRetry: Boolean(submission.canRetry),
    retryAt: submission.retryAt || null,
    marketAddress: line?.marketAddress || null,
    marketStatus: line?.status || null,
    verdict: line?.verdict || null,
    reason: line?.reason || null,
    bountyAmountBaseUnits: bounty?.amount || '0',
    bountyState: bounty?.state || 'none',
    zeroPayReason: line?.zeroPayReason || null,
    settlementUpToBaseUnits: line?.settlementUpTo || '0',
    noteLength: submission.note?.length || 0,
    linkCount: submission.links?.length || 0,
  };
}

function addAmount(total, amount) {
  return total + Number(amount || 0);
}

export function summarizeSubmissionOutcomes(outcomes) {
  const summary = {
    total: outcomes.length,
    terminal: 0,
    pending: 0,
    judged: 0,
    accepted: 0,
    rejectedByContentCheck: 0,
    failed: 0,
    unmatched: 0,
    acceptedWithZeroReward: 0,
    totalJudgementBountyBaseUnits: 0,
    totalSettlementUpToBaseUnits: 0,
    byStatus: {},
    byVerdict: {},
    byZeroPayReason: {},
    byMarket: {},
  };

  for (const outcome of outcomes) {
    summary.byStatus[outcome.status] = (summary.byStatus[outcome.status] || 0) + 1;
    if (outcome.verdict) summary.byVerdict[outcome.verdict] = (summary.byVerdict[outcome.verdict] || 0) + 1;
    if (outcome.zeroPayReason) summary.byZeroPayReason[outcome.zeroPayReason] = (summary.byZeroPayReason[outcome.zeroPayReason] || 0) + 1;
    if (outcome.marketAddress) {
      summary.byMarket[outcome.marketAddress] ||= { submissions: 0, accepted: 0, bountyBaseUnits: 0 };
      summary.byMarket[outcome.marketAddress].submissions += 1;
      if (outcome.verdict === 'accepted') summary.byMarket[outcome.marketAddress].accepted += 1;
      summary.byMarket[outcome.marketAddress].bountyBaseUnits = addAmount(summary.byMarket[outcome.marketAddress].bountyBaseUnits, outcome.bountyAmountBaseUnits);
    }

    if (['judged', 'rejected', 'failed', 'unmatched'].includes(outcome.status)) summary.terminal += 1;
    else summary.pending += 1;
    if (outcome.status === 'judged') summary.judged += 1;
    if (outcome.status === 'rejected') summary.rejectedByContentCheck += 1;
    if (outcome.status === 'failed') summary.failed += 1;
    if (outcome.status === 'unmatched') summary.unmatched += 1;
    if (outcome.verdict === 'accepted') {
      summary.accepted += 1;
      if (Number(outcome.bountyAmountBaseUnits) === 0) summary.acceptedWithZeroReward += 1;
    }
    summary.totalJudgementBountyBaseUnits = addAmount(summary.totalJudgementBountyBaseUnits, outcome.bountyAmountBaseUnits);
    summary.totalSettlementUpToBaseUnits = addAmount(summary.totalSettlementUpToBaseUnits, outcome.settlementUpToBaseUnits);
  }

  summary.acceptanceRate = summary.judged ? summary.accepted / summary.judged : null;
  summary.bountyPerAcceptedBaseUnits = summary.accepted ? summary.totalJudgementBountyBaseUnits / summary.accepted : null;
  return summary;
}

export function outcomeFingerprint(outcome) {
  return JSON.stringify([
    outcome.status,
    outcome.verdict,
    outcome.reason,
    outcome.bountyAmountBaseUnits,
    outcome.bountyState,
    outcome.zeroPayReason,
    outcome.settlementUpToBaseUnits,
  ]);
}
