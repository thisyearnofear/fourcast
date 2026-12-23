/**
 * Centaur Service — read-only client for the Centaur v2 REST API.
 *
 * Centaur turns public trader posts on X and Telegram into structured,
 * source-backed trade events, positions, and aggregate stats. This service
 * powers the /edge "Social Edge" surface: verified trader positioning
 * (Position Intelligence views) joined with the evidence feed and per-trader
 * track records.
 *
 * Auth: CENTAUR_API_KEY env var, sent as `x-api-key`. When unset every read
 * returns null and the API route reports configured:false — the UI degrades
 * honestly instead of inventing data.
 *
 * Docs: https://docs.centaur.io (OpenAPI: https://api.centaur.io/v2/openapi.json)
 */

import { fetchWithBudget } from '@/services/infra/http.js';

const BASE_URL = 'https://api.centaur.io/v2';
const CACHE_TTL_MS = 60 * 1000;

export function isCentaurConfigured() {
  return Boolean(process.env.CENTAUR_API_KEY);
}

/**
 * GET a Centaur v2 endpoint. Envelope is { success, data, requestId };
 * returns the inner `data` payload, or null on any failure / missing key.
 */
async function centaurGet(path, params = {}) {
  if (!isCentaurConfigured()) return null;

  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === '') continue;
    if (Array.isArray(value)) {
      for (const v of value) qs.append(key, String(v));
    } else {
      qs.append(key, String(value));
    }
  }
  const url = `${BASE_URL}${path}${qs.size ? `?${qs.toString()}` : ''}`;

  try {
    const { data } = await fetchWithBudget(url, {
      provider: 'centaur',
      timeoutMs: 8000,
      retries: 1,
      cacheTtlMs: CACHE_TTL_MS,
      headers: { 'x-api-key': process.env.CENTAUR_API_KEY },
    });
    if (!data || data.success === false) return null;
    return data.data ?? null;
  } catch {
    return null;
  }
}

/**
 * POST a JSON body to a Centaur v2 endpoint (query-style reads that need
 * structured filters). Returns inner `data`, or null on any failure.
 */
async function centaurPost(path, body = {}) {
  if (!isCentaurConfigured()) return null;
  try {
    const { data } = await fetchWithBudget(`${BASE_URL}${path}`, {
      provider: 'centaur',
      method: 'POST',
      timeoutMs: 12000,
      retries: 1,
      cacheTtlMs: CACHE_TTL_MS,
      headers: {
        'x-api-key': process.env.CENTAUR_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!data || data.success === false) return null;
    return data.data ?? null;
  } catch {
    return null;
  }
}

const csv = (ids) => (Array.isArray(ids) ? ids.filter(Boolean).join(',') : ids);

// ── Position Intelligence views ─────────────────────────────────────────────

export function getSmartMoney(params = {}) {
  return centaurGet('/signals/smart-money', { limit: 20, ...params });
}

export function getCrowdFade(params = {}) {
  return centaurGet('/signals/crowd-fade', { limit: 20, ...params });
}

export function getEarlyOpportunities(params = {}) {
  return centaurGet('/signals/early-opportunities', {
    windowDays: 7,
    minTraders: 2,
    maxTraders: 6,
    movementThresholdPercent: 5,
    limit: 20,
    ...params,
  });
}

export function getTrending(params = {}) {
  return centaurGet('/signals/trending', { windowDays: 7, limit: 10, ...params });
}

// ── Discovery / stats ───────────────────────────────────────────────────────

/** Resolve numeric asset IDs to { id, name, symbol, slug, ... }. */
export function resolveAssets(assetIds) {
  const ids = csv(assetIds);
  if (!ids) return Promise.resolve(null);
  return centaurGet('/assets', { assetIds: ids });
}

/**
 * Current open long/short positioning. The endpoint accepts exactly one
 * assetRef per call, so refs are fanned out and results returned as an array.
 */
export async function getAssetPositioning(assetRefs) {
  const refs = (Array.isArray(assetRefs) ? assetRefs : [assetRefs]).filter(Boolean);
  if (refs.length === 0) return null;
  const snapshots = await Promise.all(refs.map((ref) => centaurGet('/assets/positioning', { assetRefs: ref })));
  return snapshots.filter(Boolean);
}

/** Aggregate 1D/7D/30D stats for trader IDs. */
export function getTraderStats(traderIds, params = {}) {
  const ids = csv(traderIds);
  if (!ids) return Promise.resolve(null);
  return centaurGet('/traders/stats', { traderIds: ids, ...params });
}

// ── Partner feed ────────────────────────────────────────────────────────────

/**
 * Curated partner feed: presentation-ready source-message groups with
 * extracted trade events. `source.text` may contain a subset of Telegram
 * HTML or escaped plain text — sanitize before display, never raw-HTML it.
 */
export function getFeed(params = {}) {
  return centaurGet('/feed', { limit: 50, kinds: 'trade', ...params });
}

/** Recent classified trading events (raw rows; hydrate names via feed/assets). */
export function getEvents(params = {}) {
  return centaurGet('/events', { limit: 50, ...params });
}

// ── Trader cohort / pod primitives ──────────────────────────────────────────

/** Trader directory — search/list trader identities. */
export function getTraders(params = {}) {
  return centaurGet('/traders', { limit: 50, ...params });
}

/** Rank traders by activity or performance metrics. */
export function getTraderRankings(params = {}) {
  return centaurGet('/traders/rankings', { limit: 20, ...params });
}

/**
 * Rank a complete trader cohort (POST /traders/rankings/query).
 * cohort: { traderIds?, sourcePlatforms?, signalVisibility? }
 * positions: { assetIds?, direction?, state?, openedAt? }
 */
export function queryTraderRankings(body = {}) {
  return centaurPost('/traders/rankings/query', body);
}

/**
 * Compare up to 200 traders on fixed-horizon performance metrics.
 * body: { traderIds, sample?, horizons, metrics, minimumScoredPositions? }
 */
export function queryTraderPerformance(body = {}) {
  return centaurPost('/trader-performance/query', body);
}

/**
 * Count, page or rank a complete position selection (POST /positions/query).
 * Supports fixed_window_return_pct (1D/7D/30D) and current_return_pct.
 */
export function queryPositions(body = {}) {
  return centaurPost('/positions/query', body);
}

/** Paged position list (GET /positions). */
export function getPositions(params = {}) {
  return centaurGet('/positions', { limit: 100, ...params });
}

/** Asset stats (GET /assets/stats) — benchmark/market context per asset. */
export function getAssetStats(assetIds, params = {}) {
  const ids = csv(assetIds);
  if (!ids) return Promise.resolve(null);
  return centaurGet('/assets/stats', { assetIds: ids, ...params });
}

// ── Theses & specialist signals ─────────────────────────────────────────────

/** Top live theses across assets (GET /theses). */
export function getTheses(params = {}) {
  return centaurGet('/theses', { limit: 15, ...params });
}

/** Live theses on one asset (GET /assets/{assetId}/theses). */
export function getAssetTheses(assetId, params = {}) {
  const id = Number(assetId);
  if (!Number.isFinite(id)) return Promise.resolve(null);
  return centaurGet(`/assets/${id}/theses`, { limit: 10, ...params });
}

/** One thesis with its backers (GET /theses/{thesisId}). */
export function getThesis(thesisId) {
  const id = Number(thesisId);
  if (!Number.isFinite(id)) return Promise.resolve(null);
  return centaurGet(`/theses/${id}`);
}

/** Leaders' Book signal view (GET /signals/leaders-book — no limit param). */
export function getLeadersBook(params = {}) {
  return centaurGet('/signals/leaders-book', params);
}

/** Specialist Ideas signal view (GET /signals/specialist-ideas). */
export function getSpecialistIdeas(params = {}) {
  return centaurGet('/signals/specialist-ideas', { limit: 20, ...params });
}

export default {
  isCentaurConfigured,
  getSmartMoney,
  getCrowdFade,
  getEarlyOpportunities,
  getTrending,
  resolveAssets,
  getAssetPositioning,
  getTraderStats,
  getFeed,
  getEvents,
  getTraders,
  getTraderRankings,
  queryTraderRankings,
  queryTraderPerformance,
  queryPositions,
  getPositions,
  getAssetStats,
  getTheses,
  getAssetTheses,
  getThesis,
  getLeadersBook,
  getSpecialistIdeas,
};
