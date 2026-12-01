function factsFor(candidate) {
  return candidate?.extractedFacts || {};
}

function numericSuffix(value) {
  return Number.isFinite(value) ? String(value) : 'unknown';
}

/**
 * Stable identity for the underlying event, independent of the UTC date on which
 * the evidence note was generated. Candidate keys intentionally include the note
 * text so manual approvals remain exact; auto-watchers need a second identity so
 * a midnight rollover cannot make the same terminal event look new.
 */
export function autoEventIdentity(candidate, scope) {
  if (!candidate?.marketAddress) return null;
  const market = String(candidate.marketAddress).toLowerCase();
  const facts = factsFor(candidate);

  if (scope === 'chess') {
    if (!Number.isFinite(facts.latestGame) || !facts.latestStatus) return null;
    const totals = facts.totals || {};
    return [
      'chess',
      market,
      facts.latestGame,
      facts.latestStatus,
      numericSuffix(totals.sindarov),
      numericSuffix(totals.gukesh),
    ].join(':');
  }

  if (scope === 'japan-capex') {
    const qoq = facts.qoqAll?.value;
    if (!Number.isFinite(qoq)) return null;
    return [
      'japan-capex',
      market,
      numericSuffix(qoq),
      numericSuffix(facts.qoqManufacturing?.value),
      numericSuffix(facts.qoqNonManufacturing?.value),
      numericSuffix(facts.yoyAll?.value),
    ].join(':');
  }

  return null;
}

export function autoEventAlreadyHandled(state, candidate, scope) {
  if (state?.submitted?.[candidate?.candidateKey] || state?.skipped?.[candidate?.candidateKey]) return true;
  const identity = autoEventIdentity(candidate, scope);
  return Boolean(identity && (state?.submittedEvents?.[identity] || state?.skippedEvents?.[identity]));
}

export function hasSubmittedAutoEventForMarket(state, scope, marketAddress) {
  const prefix = `${scope}:${String(marketAddress || '').toLowerCase()}:`;
  return Object.keys(state?.submittedEvents || {}).some((identity) => identity.startsWith(prefix));
}

export function markAutoEventHandled(state, candidate, scope, kind, record) {
  const identity = autoEventIdentity(candidate, scope);
  if (!identity) return null;
  const target = kind === 'skipped' ? 'skippedEvents' : 'submittedEvents';
  state[target] ||= {};
  state[target][identity] = {
    ...record,
    identity,
    candidateKey: candidate.candidateKey,
    marketAddress: candidate.marketAddress,
    scope,
  };
  return identity;
}
