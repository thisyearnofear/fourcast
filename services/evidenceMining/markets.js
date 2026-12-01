/**
 * Competition market discovery for the Delphi evidence miner.
 *
 * This module intentionally uses the public competition export rather than the
 * trading SDK. Evidence submission does not need a wallet private key.
 */

const DEFAULT_SITE_URL = 'https://competition.delphi.fyi';
const DEFAULT_USER_AGENT = 'fourcast-evidence-miner/0.1 (+https://github.com/thisyearnofear/fourcast)';

export function normalizeCompetitionMarket(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const yes = Number(raw.odds?.yes);
  return {
    address: raw.address,
    question: raw.question || '',
    delphiUrl: raw.delphiUrl || null,
    category: raw.category || 'uncategorized',
    categoryLabel: raw.categoryLabel || raw.category || 'uncategorized',
    marketTier: raw.marketTier || null,
    wave: raw.wave ?? null,
    status: raw.status || 'unknown',
    odds: {
      yes: Number.isFinite(yes) ? yes : null,
      no: Number.isFinite(Number(raw.odds?.no)) ? Number(raw.odds.no) : null,
    },
    closesAt: raw.closesAt || null,
    evidenceCutoffAt: raw.evidenceCutoffAt || null,
    evidenceOpen: raw.evidenceOpen !== false,
    dataSources: Array.isArray(raw.dataSources) ? raw.dataSources.filter(Boolean) : [],
    resolutionCriteria: raw.resolutionCriteria || '',
    potsRemaining: raw.potsRemaining || null,
    raw,
  };
}

export async function fetchCompetitionMarkets({
  siteUrl = DEFAULT_SITE_URL,
  fetchImpl = fetch,
  userAgent = DEFAULT_USER_AGENT,
  timeoutMs = 20_000,
} = {}) {
  const url = new URL('/markets.json', siteUrl).toString();
  const res = await fetchImpl(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': userAgent,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  const body = await res.json();
  const rows = Array.isArray(body) ? body : body.markets;
  if (!Array.isArray(rows)) throw new Error('markets.json did not contain a market array');
  return rows.map(normalizeCompetitionMarket).filter((m) => m?.address && m.question);
}

export function isMarketEvidenceEligible(market, now = new Date()) {
  if (!market || market.status !== 'open' || market.evidenceOpen === false) return false;
  if (!market.evidenceCutoffAt) return false;
  const cutoff = Date.parse(market.evidenceCutoffAt);
  return Number.isFinite(cutoff) && cutoff > now.getTime();
}

export const CATEGORY_STRATEGIC_WEIGHTS = {
  // Competition-strategy prior, not a claim about intrinsic market quality:
  // local/niche/government sources are where dated semi-public evidence is most
  // likely to be unpriced. Broad macro/controls are usually crowded.
  votes_government: 1,
  niche_communities: 0.95,
  local_language: 0.95,
  cities_local: 0.9,
  official_statistics: 0.72,
  releases_standards: 0.68,
  weather_energy_crops: 0.48,
  controls: 0.32,
};

export function strategicCategoryWeight(category) {
  return CATEGORY_STRATEGIC_WEIGHTS[category] ?? 0.55;
}

function uncertaintyScore(market) {
  const p = market.odds?.yes;
  if (!Number.isFinite(p)) return 0.35;
  return Math.max(0, 1 - Math.abs(p - 0.5) * 2);
}

function judgementPotScore(market) {
  const raw = Number(market.potsRemaining?.judgement ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  // Reward pots are integer micro-USDC in the export. Normalize to a 0..1-ish
  // score without making pot size dominate source quality.
  return Math.min(1, raw / 20_000_000);
}

export function scoreMarketForEvidence(market, now = new Date()) {
  if (!isMarketEvidenceEligible(market, now)) return 0;
  const cutoff = Date.parse(market.evidenceCutoffAt);
  const hoursToCutoff = Math.max(0, (cutoff - now.getTime()) / 3_600_000);
  // Urgency matters, but a market closing in minutes is not useful for a slow
  // research loop. The plateau after 72h keeps long-dated markets eligible.
  const urgency = hoursToCutoff < 2 ? 0.15 : Math.min(1, 1.25 - Math.min(hoursToCutoff, 72) / 96);
  const tier = market.marketTier === 'A' ? 1 : market.marketTier === 'B' ? 0.75 : 0.55;
  return uncertaintyScore(market) * 0.38 + judgementPotScore(market) * 0.22 + urgency * 0.15 + tier * 0.08 + strategicCategoryWeight(market.category) * 0.17;
}

export function selectEvidenceMarkets(markets, {
  now = new Date(),
  categories = null,
  limit = 20,
  minYes = 0.05,
  maxYes = 0.95,
} = {}) {
  const categorySet = categories?.length ? new Set(categories) : null;
  return markets
    .filter((m) => isMarketEvidenceEligible(m, now))
    .filter((m) => !categorySet || categorySet.has(m.category))
    .filter((m) => {
      const p = m.odds?.yes;
      return !Number.isFinite(p) || (p >= minYes && p <= maxYes);
    })
    .map((m) => ({ ...m, evidenceScore: scoreMarketForEvidence(m, now), strategicCategoryWeight: strategicCategoryWeight(m.category) }))
    .sort((a, b) => b.evidenceScore - a.evidenceScore)
    .slice(0, limit);
}

export const EVIDENCE_MARKET_DEFAULTS = {
  siteUrl: DEFAULT_SITE_URL,
  userAgent: DEFAULT_USER_AGENT,
};
