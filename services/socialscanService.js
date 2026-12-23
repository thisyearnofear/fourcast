/**
 * Socialscan v3 client — provider-agnostic fallback for the Social Edge board.
 *
 * Socialscan reads trade calls out of X/Twitter, Telegram, news and platform
 * callouts (GMGN, Axiom). It returns raw calls rather than pre-computed
 * signal views, so this module normalizes calls into the canonical shapes
 * edgeAggregator consumes and synthesizes the four views itself.
 *
 * Env: SOCIALSCAN_API_KEY (required), SOCIALSCAN_BASE_URL (optional override).
 */

import { fetchWithBudget } from './infra/http.js';

const BASE_URL = process.env.SOCIALSCAN_BASE_URL || 'https://api.socialscan.sh';
const CACHE_TTL_MS = 90_000;

export function isSocialscanConfigured() {
  return Boolean(process.env.SOCIALSCAN_API_KEY);
}

async function ssGet(path, params = {}) {
  if (!isSocialscanConfigured()) return null;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') qs.set(k, String(v));
  }
  const url = `${BASE_URL}${path}${qs.size ? `?${qs}` : ''}`;
  try {
    const { data } = await fetchWithBudget(url, {
      provider: 'socialscan',
      timeoutMs: 12000,
      retries: 1,
      cacheTtlMs: CACHE_TTL_MS,
      headers: { Authorization: `Bearer ${process.env.SOCIALSCAN_API_KEY}` },
    });
    return data ?? null;
  } catch {
    return null;
  }
}

/**
 * Fetch recent calls. Returns the array of call posts (each post has
 * `canonical.calls`), newest first.
 */
export function getCalls(params = {}) {
  return ssGet('/v3/calls', {
    limit: 100,
    platforms: 'twitter,telegram',
    ...params,
  });
}

/** Trader PnL record (GET /v3/traders/{id}/pnl). */
export function getTraderPnL(traderId) {
  const id = String(traderId || '').trim();
  if (!id) return Promise.resolve(null);
  return ssGet(`/v3/traders/${encodeURIComponent(id)}/pnl`);
}

// ── Normalization ────────────────────────────────────────────────────────────

function directionOf(call) {
  const side = call?.side || call?.status;
  const sentiment = call?.sentiment;
  if (side === 'short' || sentiment === 'bearish') return 'short';
  if (side === 'long' || sentiment === 'bullish') return 'long';
  if (call?.status === 'add' || call?.action === 'buy') return 'long';
  if (call?.action === 'sell') return 'short';
  return null;
}

function isActionable(call) {
  const st = call?.status;
  return ['long', 'short', 'add', 'setup_long', 'setup_short', 'bullish', 'bearish'].includes(st)
    || ['buy', 'sell'].includes(call?.action);
}

/**
 * Flatten Socialscan call posts into canonical feed items compatible with
 * edgeAggregator's bucketFeed / compactFeedItem expectations.
 */
export function normalizeCalls(data) {
  const posts = Array.isArray(data) ? data : (data?.items || data?.calls || data?.results || []);
  const items = [];
  for (const post of posts) {
    const c = post?.canonical || post;
    const author = c?.author || {};
    const traderId = author.trader || author.id || null;
    const handle = author.handle || author.username || author.name || null;
    const postedAt = c?.postedAt || c?.firstSeenAt || null;
    const calls = Array.isArray(c?.calls) ? c.calls : [];
    for (const call of calls) {
      if (!isActionable(call)) continue;
      const direction = directionOf(call);
      if (!direction) continue;
      const token = call.token || null;
      const symbol = call.symbol || token?.symbol || null;
      if (!symbol) continue;
      const price = call.price && typeof call.price.value === 'string'
        ? Number(call.price.value) / 1e18
        : call.price?.value ?? null;
      items.push({
        id: `ss-${post?.id || c?.id || items.length}-${call.symbol || symbol}`,
        kind: 'trade',
        symbol,
        assetSymbol: symbol,
        direction,
        status: call.status || null,
        leverage: call.leverage ?? null,
        market: call.market || null,
        entry: call.entry && typeof call.entry.value === 'string'
          ? Number(call.entry.value) / 1e18
          : call.entry?.value ?? null,
        targets: Array.isArray(call.targets) ? call.targets.map((t) => Number(t.value) / 1e18) : [],
        stop: call.stop && typeof call.stop.value === 'string'
          ? Number(call.stop.value) / 1e18
          : call.stop?.value ?? null,
        price,
        priceAt: call.priceAt || postedAt,
        postedAt,
        text: c?.body || null,
        platform: c?.platform || post?.sources && Object.keys(post.sources)[0] || null,
        url: c?.url || post?.url || null,
        trader: traderId
          ? { id: traderId, handle, name: handle || traderId, platform: c?.platform || null }
          : handle ? { id: null, handle, name: handle, platform: c?.platform || null } : null,
        assetId: null,
        provider: 'socialscan',
      });
    }
  }
  return items;
}

// ── Signal synthesis ─────────────────────────────────────────────────────────
// Socialscan has no pre-computed views; we derive the four canonical views
// from the call stream. Views are directional aggregates per symbol.

function directionSign(d) {
  return d === 'long' ? 1 : d === 'short' ? -1 : 0;
}

/**
 * Build the four view payloads (smartMoney, crowdFade, earlyOpportunities,
 * trending) from normalized call items. Returns Centaur-shaped view objects
 * with `results` rows carrying assetId=null + asset symbol info inline.
 */
export function synthesizeViews(items) {
  const bySymbol = new Map();
  for (const item of items) {
    const key = (item.symbol || '').toUpperCase();
    if (!key || key.length < 2) continue;
    if (!bySymbol.has(key)) bySymbol.set(key, { symbol: key, items: [] });
    bySymbol.get(key).items.push(item);
  }

  const results = [];
  const seenCallTimes = new Map(); // symbol+dir -> earliest postedAt
  for (const { symbol, items: symItems } of bySymbol) {
    if (symItems.length < 2) continue;
    const net = symItems.reduce((a, i) => a + directionSign(i.direction), 0);
    const traders = new Set(symItems.map((i) => i.trader?.id || i.trader?.handle).filter(Boolean));
    const longCount = symItems.filter((i) => i.direction === 'long').length;
    const shortCount = symItems.length - longCount;
    const direction = net > 0 ? 'long' : net < 0 ? 'short' : null;
    if (!direction) continue;

    // earliest call per direction
    for (const i of symItems) {
      const k = `${symbol}:${i.direction}`;
      if (!seenCallTimes.has(k) || (i.postedAt && i.postedAt < seenCallTimes.get(k))) {
        seenCallTimes.set(k, i.postedAt);
      }
    }

    results.push({
      assetId: null,
      symbol,
      asset: { id: null, symbol, name: symbol, kind: 'crypto' },
      direction,
      netCalls: net,
      longCount,
      shortCount,
      traderCount: traders.size,
      callCount: symItems.length,
      firstCallAt: seenCallTimes.get(`${symbol}:${direction}`) || null,
      latestCallAt: symItems.map((i) => i.postedAt).filter(Boolean).sort().pop() || null,
      confidence: Math.min(100, traders.size * 10 + symItems.length * 2),
    });
  }

  results.sort((a, b) => b.traderCount - a.traderCount || b.callCount - a.callCount);
  const top = results.slice(0, 20);

  const wrap = (rows, extra = {}) => ({
    calculationAt: new Date().toISOString(),
    parameters: { provider: 'socialscan' },
    coverage: { items: items.length },
    results: rows.map((r) => ({ ...r, ...extra })),
  });

  // smartMoney: strongest consensus (trader diversity + net dominance)
  const smartMoney = wrap(top.filter((r) => r.traderCount >= 2).slice(0, 15));
  // crowdFade: crowded one direction with thin trader base (proxy: low trader diversity, high count)
  const crowdFade = wrap(
    results.filter((r) => r.traderCount <= 3 && r.callCount >= 4).slice(0, 15),
    { fadeDirection: null }
  );
  // earlyOpportunities: symbols whose first tracked call is recent (< 24h)
  const dayAgo = Date.now() - 24 * 3600 * 1000;
  const earlyOpportunities = wrap(
    results.filter((r) => r.firstCallAt && new Date(r.firstCallAt).getTime() > dayAgo).slice(0, 15)
  );
  // trending: most calls in window
  const trending = wrap(
    [...results].sort((a, b) => b.callCount - a.callCount).slice(0, 10)
  );

  return { smartMoney, crowdFade, earlyOpportunities, trending };
}

/**
 * Build a full edge payload from Socialscan data, shaped like
 * edgeAggregator.buildEdgePayload() output. Returns null on failure so the
 * caller can fall through to the next provider.
 */
export async function buildSocialscanPayload() {
  if (!isSocialscanConfigured()) return null;
  const raw = await getCalls({ limit: 100 });
  if (!raw) return null;
  const items = normalizeCalls(raw);
  if (!items.length) return null;

  const views = synthesizeViews(items);
  const assetIds = new Set();
  const feedByAsset = {};
  const seenTraderIds = new Set();

  // Bucket by symbol (assetId stays null; UI resolves via item.symbol/asset).
  for (const item of items.slice(0, 160)) {
    const key = item.symbol;
    if (!feedByAsset[key]) feedByAsset[key] = [];
    if (feedByAsset[key].length < 4) feedByAsset[key].push(item);
    if (item.trader?.id) seenTraderIds.add(item.trader.id);
  }

  // Trader PnL for up to 8 traders — best-effort, parallel.
  const traderStats = {};
  const pnlEntries = await Promise.all(
    [...seenTraderIds].slice(0, 8).map(async (id) => [id, await getTraderPnL(id)])
  );
  for (const [id, pnl] of pnlEntries) {
    if (pnl) traderStats[id] = { provider: 'socialscan', raw: pnl };
  }

  const assets = {};
  for (const sym of Object.keys(feedByAsset)) {
    assets[`sym:${sym}`] = { id: null, symbol: sym, name: sym, kind: 'crypto' };
  }
  for (const view of Object.values(views)) {
    for (const row of view?.results || []) {
      if (row.symbol) assets[`sym:${row.symbol}`] = row.asset || assets[`sym:${row.symbol}`];
    }
  }

  return {
    configured: true,
    provider: 'socialscan',
    generatedAt: new Date().toISOString(),
    assets,
    views,
    feedByAsset,
    traderStats,
    meta: {
      feedItems: items.length,
      assetsResolved: Object.keys(assets).length,
      provider: 'socialscan',
    },
  };
}

export default {
  isSocialscanConfigured,
  getCalls,
  getTraderPnL,
  normalizeCalls,
  synthesizeViews,
  buildSocialscanPayload,
};
