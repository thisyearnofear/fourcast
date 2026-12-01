import { auditEvidenceCandidate, dedupeCandidates, toEvidenceSubmission } from './candidates.js';
import { fetchCompetitionMarkets, isMarketEvidenceEligible, selectEvidenceMarkets } from './markets.js';
import { allScouts, deterministicScouts, scoutManifest } from './scouts/index.js';
import { webSearchScout } from './scouts/webSearch.js';

function errorMessage(err) {
  return err instanceof Error ? err.message : String(err);
}

export function candidateDisposition(candidate) {
  if (candidate.audit?.status === 'fail') return 'rejected_by_audit';
  if (candidate.requiresHumanReview || candidate.audit?.status === 'review') return 'needs_research_review';
  return 'ready_for_manual_approval';
}

export async function mineEvidenceCandidates({
  now = new Date(),
  fetchImpl = fetch,
  siteUrl,
  categories = null,
  marketLimit = 10,
  scanLimit = 30,
  includeWeb = true,
  maxWebSearches = 4,
  numSearchResults = 5,
} = {}) {
  const diagnostics = {
    fetchedMarkets: 0,
    eligibleMarkets: 0,
    scannedMarkets: 0,
    deterministicHits: 0,
    webSearchesAttempted: 0,
    webHits: 0,
    scoutErrors: [],
  };

  const markets = await fetchCompetitionMarkets({ siteUrl, fetchImpl });
  diagnostics.fetchedMarkets = markets.length;
  const eligible = markets.filter((m) => isMarketEvidenceEligible(m, now));
  diagnostics.eligibleMarkets = eligible.length;

  const ranked = selectEvidenceMarkets(markets, { now, categories, limit: scanLimit });
  const supported = eligible.filter((m) => deterministicScouts.some((s) => s.supports(m)));
  const scanOrder = [];
  const seen = new Set();
  for (const market of [...supported, ...ranked]) {
    if (seen.has(market.address)) continue;
    seen.add(market.address);
    scanOrder.push(market);
    if (scanOrder.length >= marketLimit) break;
  }

  const candidates = [];
  let webSearches = 0;

  for (const market of scanOrder) {
    diagnostics.scannedMarkets += 1;
    let marketCandidates = [];

    for (const scout of deterministicScouts) {
      if (!scout.supports(market)) continue;
      try {
        const produced = await scout.scout(market, { fetchImpl, now });
        marketCandidates.push(...produced);
      } catch (err) {
        diagnostics.scoutErrors.push({ marketAddress: market.address, scout: scout.id, error: errorMessage(err) });
      }
    }

    if (!marketCandidates.length && includeWeb && webSearches < maxWebSearches) {
      webSearches += 1;
      diagnostics.webSearchesAttempted += 1;
      try {
        const produced = await webSearchScout.scout(market, { fetchImpl, now, numResults: numSearchResults });
        marketCandidates.push(...produced);
        if (produced.length) diagnostics.webHits += 1;
      } catch (err) {
        diagnostics.scoutErrors.push({ marketAddress: market.address, scout: webSearchScout.id, error: errorMessage(err) });
      }
    }

    if (marketCandidates.length) diagnostics.deterministicHits += marketCandidates.filter((c) => c.sourceClass === 'official_api').length;
    candidates.push(...marketCandidates);
  }

  const deduped = dedupeCandidates(candidates).map((candidate) => {
    const audit = auditEvidenceCandidate(candidate, { now });
    const withAudit = { ...candidate, audit };
    return { ...withAudit, disposition: candidateDisposition(withAudit) };
  });

  return {
    schemaVersion: 1,
    generatedAt: now.toISOString(),
    mode: 'dry-run',
    liveSubmissionsEnabled: false,
    machineManifest: scoutManifest(),
    diagnostics,
    marketWatchlist: ranked.slice(0, 15).map((m) => ({
      address: m.address,
      question: m.question,
      category: m.category,
      odds: m.odds,
      evidenceCutoffAt: m.evidenceCutoffAt,
      judgementPotRemainingBaseUnits: m.potsRemaining?.judgement || '0',
      evidenceScore: m.evidenceScore ?? null,
      strategicCategoryWeight: m.strategicCategoryWeight ?? null,
    })),
    marketsScanned: scanOrder.map((m) => ({
      address: m.address,
      question: m.question,
      category: m.category,
      odds: m.odds,
      evidenceCutoffAt: m.evidenceCutoffAt,
      dataSources: m.dataSources,
      evidenceScore: m.evidenceScore ?? null,
    })),
    candidates: deduped,
    reviewQueue: deduped.map((candidate) => ({
      candidateKey: candidate.candidateKey,
      disposition: candidate.disposition,
      marketAddress: candidate.marketAddress,
      question: candidate.marketQuestion,
      note: candidate.note,
      links: candidate.links,
      auditStatus: candidate.audit.status,
      failedChecks: candidate.audit.failedChecks,
      submissionPreview: toEvidenceSubmission(candidate),
    })),
  };
}

export { allScouts, deterministicScouts };
