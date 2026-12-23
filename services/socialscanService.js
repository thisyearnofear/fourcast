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
 * Fetch recent calls for one platform (`twitter` or `telegram`).
 * GET /v3/calls takes a single `platform` value — no multi-platform filter.
 */
function getCallsForPlatform(platform, params = {}) {
  return ssGet('/v3/calls', {
    limit: 100,
    platform,
    ...params,
  });
}

/**
 * Fetch recent X + Telegram calls and merge newest-first.
 * Returns the `items` array of post envelopes (each with `canonical.calls`).
 */
export async function getCalls(params = {}) {
  const [twitter, telegram] = await Promise.all([
    getCallsForPlatform('twitter', params),
    getCallsForPlatform('telegram', params),
  ]);
  const items = [
    ...(Array.isArray(twitter?.items) ? twitter.items : []),
    ...(Array.isArray(telegram?.items) ? telegram.items : []),
  ];
  items.sort((a, b) =>
    String(b?.canonical?.postedAt || b?.canonical?.firstSeenAt || '').localeCompare(
      String(a?.canonical?.postedAt || a?.canonical?.firstSeenAt || '')
    )
  );
  return { items: items.slice(0, Number(params.limit) || 100) };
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

/** Socialscan Amount {value, decimals, currency} → JS number (USD). */
function amountToNumber(amount) {
  if (!amount || amount.value == null) return null;
  const base = Number(amount.value);
  if (!Number.isFinite(base)) return null;
  const decimals = Number.isFinite(Number(amount.decimals)) ? Number(amount.decimals) : 18;
  return base / 10 ** decimals;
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
      const platform = c?.platform
        || (post?.sources && typeof post.sources === 'object' ? Object.keys(post.sources)[0] : null)
        || null;
      // Emit the same shape edgeAggregator.compactFeedItem produces so the
      // board's receipt list, badges and stats lookups work unchanged.
      items.push({
        id: `ss-${post?.id || c?.id || items.length}-${call.symbol || symbol}`,
        trader: {
          id: traderId,
          name: handle || traderId || null,
          slug: null,
          avatarUrl: null,
        },
        eventType: call.status || null,
        direction,
        price: amountToNumber(call.price),
        quoteSymbol: call.price?.currency === 'USD' ? 'USD' : null,
        priceStatus: call.price ? 'final' : null,
        timeOfEvent: call.priceAt || postedAt,
        writtenAt: postedAt,
        sourcePlatform: platform,
        sourceUrl: c?.url || null,
        text: c?.body || null,
        leverage: call.leverage ?? null,
        entry: amountToNumber(call.entry),
        stop: amountToNumber(call.stop),
        targets: Array.isArray(call.targets) ? call.targets.map(amountToNumber).filter((v) => v != null) : [],
        assetId: `sym:${(symbol || '').toUpperCase()}`,
        symbol,
        provider: 'socialscan',
      });
    }
  }

  // First-vs-late call order per asset+direction: count strictly-earlier
  // calls for the same symbol+side; zero means earliest observed.
  const EPS = 60_000;
  for (const item of items) {
    const t = item.timeOfEvent || item.writtenAt;
    if (!t) continue;
    const ti = new Date(t).getTime();
    const earlier = items.filter((o) => {
      if (o === item || o.assetId !== item.assetId || o.direction !== item.direction) return false;
      const ot = o.timeOfEvent || o.writtenAt;
      return ot && new Date(ot).getTime() < ti - EPS;
    }).length;
    item.earlierCalls = earlier;
    item.firstCall = earlier === 0;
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

    // earliest/latest call timestamps per direction
    for (const i of symItems) {
      const ts = i.timeOfEvent || i.writtenAt;
      const k = `${symbol}:${i.direction}`;
      if (!ts) continue;
      if (!seenCallTimes.has(k) || ts < seenCallTimes.get(k)) seenCallTimes.set(k, ts);
    }

    results.push({
      // Symbol-keyed pseudo assetId keeps the row compatible with the board's
      // assetId lookups (feedByAsset, evidence counts, deep links).
      assetId: `sym:${symbol}`,
      symbol,
      asset: { id: `sym:${symbol}`, symbol, name: symbol, kind: 'crypto' },
      direction,
      netCalls: net,
      longCount,
      shortCount,
      traderCount: traders.size,
      callCount: symItems.length,
      firstCallAt: seenCallTimes.get(`${symbol}:${direction}`) || null,
      latestCallAt: symItems.map((i) => i.timeOfEvent || i.writtenAt).filter(Boolean).sort().pop() || null,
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
  const feedByAsset = {};
  const seenTraderIds = new Set();

  // Bucket by symbol-keyed pseudo assetId (see synthesizeViews).
  for (const item of items.slice(0, 160)) {
    const key = item.assetId;
    if (!key) continue;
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
  for (const view of Object.values(views)) {
    for (const row of view?.results || []) {
      if (row.assetId) assets[row.assetId] = row.asset || { id: row.assetId, symbol: row.symbol, name: row.symbol };
    }
  }
  for (const key of Object.keys(feedByAsset)) {
    if (!assets[key]) {
      const sym = key.replace(/^sym:/, '');
      assets[key] = { id: key, symbol: sym, name: sym, kind: 'crypto' };
    }
  }

  return {
    configured: true,
    provider: 'socialscan',
    generatedAt: new Date().toISOString(),
    assets,
    views,
    // Verdicts need Centaur's smart-money-vs-crowd decomposition; the
    // synthesized views don't carry enough structure yet — honest empty.
    verdicts: [],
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
