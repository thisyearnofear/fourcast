import {
  isCentaurConfigured,
  getSmartMoney,
  getCrowdFade,
  getEarlyOpportunities,
  getTrending,
  resolveAssets,
  getTraderStats,
  getFeed,
  getTheses,
  getLeadersBook,
  getSpecialistIdeas,
} from '@/services/centaurService';
import { isSocialscanConfigured, buildSocialscanPayload } from '@/services/socialscanService';
import { getPreviewPayload } from '@/services/socialSignals/preview';

const MAX_FEED_ITEMS_PER_ASSET = 4;
const MAX_TRADERS_WITH_STATS = 16;
// Wider feed window so first-vs-late call ordering sees more history.
const FEED_LIMIT = 160;
const CALL_EPSILON_MS = 60_000;

// Fresh for 90s, stale-while-revalidate out to 10min per server instance.
// Paired with Vercel CDN s-maxage/SWR headers in /api/edge for global speed.
const EDGE_FRESH_MS = 90_000;
const EDGE_STALE_MS = 10 * 60_000;
let edgeCache = null; // { at: number, payload: object }
let edgeRefresh = null;

/**
 * Strip the Telegram-HTML subset, escaped entities, and raw trailing t.co
 * shortlinks Centaur stores in source.text (every card already exposes a
 * structured sourceUrl button).
 */
export function sanitizeSourceText(text) {
  if (!text || typeof text !== 'string') return null;
  const stripped = text
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|blockquote|pre|code|strong|em|a|u|s|tg-spoiler)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/https?:\/\/t\.co\/[A-Za-z0-9]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped ? stripped.slice(0, 280) : null;
}

function listOf(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.results ?? data.items ?? data.theses ?? data.assets ?? [];
}

function assetMapFrom(data) {
  const map = {};
  for (const asset of listOf(data)) {
    if (asset && asset.id != null) map[asset.id] = asset;
  }
  return map;
}

function collectAssetIds(...payloads) {
  const ids = new Set();
  for (const payload of payloads) {
    for (const row of listOf(payload)) {
      if (row?.assetId != null) ids.add(row.assetId);
    }
  }
  return [...ids];
}

/**
 * Index every feed event by (assetId, direction) so each receipt can be
 * labelled as the earliest tracked call for that side or a later joiner —
 * the first-vs-late signal copy-traders actually need. "First" means first
 * observed inside Centaur's recent partner-feed window, not proven first ever.
 */
function buildCallIndex(feed) {
  const index = new Map();
  for (const item of listOf(feed)) {
    for (const event of item.events || []) {
      const assetId = event.assetId;
      const dir = String(event.direction || '').toLowerCase();
      if (assetId == null || !dir) continue;
      const t = Date.parse(event.timeOfEvent || item.writtenAt || '') || 0;
      const key = `${assetId}|${dir}`;
      if (!index.has(key)) index.set(key, []);
      index.get(key).push({ t });
    }
  }
  for (const arr of index.values()) arr.sort((a, b) => a.t - b.t);
  return index;
}

function annotateCallOrder(compact, assetId, callIndex) {
  if (!compact || !callIndex) return compact;
  const dir = String(compact.direction || '').toLowerCase();
  if (!dir) return compact;
  const entries = callIndex.get(`${assetId}|${dir}`);
  if (!entries?.length) return compact;
  const t = Date.parse(compact.timeOfEvent || compact.writtenAt || '') || 0;
  const earlierCalls = entries.filter((e) => e.t < t - CALL_EPSILON_MS).length;
  compact.earlierCalls = earlierCalls;
  compact.firstCall = earlierCalls === 0 && t <= entries[0].t + CALL_EPSILON_MS;
  return compact;
}

function compactFeedItem(item, assetId, callIndex) {
  const event = (item.events || []).find((e) => e.assetId === assetId) || item.events?.[0];
  if (!event) return null;
  const compact = {
    trader: {
      id: item.trader?.id ?? event.traderId ?? null,
      name: item.trader?.name ?? null,
      slug: item.trader?.slug ?? null,
      avatarUrl: item.trader?.avatarUrl ?? null,
    },
    eventType: event.type ?? null,
    direction: event.direction ?? null,
    price: event.price ?? null,
    quoteSymbol: event.quoteSymbol ?? event.asset?.quoteSymbol ?? null,
    priceStatus: event.priceStatus ?? null,
    timeOfEvent: event.timeOfEvent ?? item.writtenAt ?? null,
    writtenAt: item.writtenAt ?? null,
    sourcePlatform: item.source?.platform ?? null,
    sourceUrl: item.source?.url ?? null,
    text: sanitizeSourceText(item.source?.text),
  };
  return annotateCallOrder(compact, assetId, callIndex);
}

function compactTraderStats(data) {
  const map = {};
  for (const stat of listOf(data)) {
    if (stat?.traderId == null) continue;
    const perf = (window) => {
      const w = stat.summary?.timeBasedPerformances?.[window];
      if (!w) return null;
      return {
        averageReturnPercentage: w.averageReturnPercentage ?? null,
        medianReturnPercentage: w.medianReturnPercentage ?? null,
        winRatePercentage: w.winRatePercentage ?? null,
        positionsCount: w.positionsCount ?? null,
      };
    };
    map[stat.traderId] = {
      traderId: stat.traderId,
      displayName: stat.source?.displayName ?? null,
      handle: stat.source?.handle ?? null,
      profileUrl: stat.source?.profileUrl ?? null,
      platform: stat.source?.platform ?? null,
      d1: perf('1D'),
      d7: perf('7D'),
      d30: perf('30D'),
      directionBias: stat.summary?.directionBias ?? null,
      tags: (stat.tags || []).map((t) => t.name).filter(Boolean).slice(0, 4),
    };
  }
  return map;
}

function bucketFeed(feed, allowedAssetSet, feedByAsset, seenTraderIds, callIndex) {
  for (const item of listOf(feed)) {
    for (const event of item.events || []) {
      const assetId = event.assetId;
      if (assetId == null) continue;
      if (allowedAssetSet && !allowedAssetSet.has(assetId)) continue;
      const bucket = (feedByAsset[assetId] ||= []);
      if (bucket.length >= MAX_FEED_ITEMS_PER_ASSET) continue;
      const compact = compactFeedItem(item, assetId, callIndex);
      if (!compact) continue;
      if (compact.sourceUrl && bucket.some((b) => b.sourceUrl === compact.sourceUrl)) continue;
      bucket.push(compact);
      if (compact.trader.id != null) seenTraderIds.add(compact.trader.id);
    }
  }
}

const DIR_SIGN = { long: 1, short: -1 };

function dirSign(direction) {
  return DIR_SIGN[String(direction || '').toLowerCase()] ?? 0;
}

function dirLabel(direction) {
  const d = String(direction || '').toLowerCase();
  return d === 'long' || d === 'short' ? d : null;
}

/**
 * Edge Verdict — one answer per asset, computed from the four Position
 * Intelligence views plus receipt quality. This is the "FOLLOW / NO EDGE"
 * layer Centaur's raw views don't provide: it weighs smart-money gap,
 * crowd-fade lean, early-opportunity flow, trending drift, and the audited
 * 30D records of the traders actually calling it.
 */
function computeEdgeVerdicts({ views, feedByAsset, traderStats, thesesByAsset }) {
  const byAsset = new Map();
  const slot = (assetId) => {
    if (assetId == null) return null;
    if (!byAsset.has(assetId)) byAsset.set(assetId, {});
    return byAsset.get(assetId);
  };

  for (const row of views.smartMoney?.results || []) {
    const s = slot(row.assetId);
    if (s) s.smart = row;
  }
  for (const row of views.crowdFade?.results || []) {
    const s = slot(row.assetId);
    if (s) s.fade = row;
  }
  for (const row of views.earlyOpportunities?.results || []) {
    const s = slot(row.assetId);
    if (s) s.early = row;
  }
  for (const row of views.trending?.results || []) {
    const s = slot(row.assetId);
    if (s) s.trend = row;
  }
  for (const [assetId, rows] of Object.entries(thesesByAsset || {})) {
    const s = slot(Number(assetId));
    if (s) s.theses = rows;
  }

  const verdicts = [];
  for (const [assetId, sig] of byAsset) {
    let score = 0;
    const drivers = [];
    let contributors = 0;

    const smartDir = dirSign(sig.smart?.smart?.direction);
    if (smartDir !== 0) {
      contributors += 1;
      const gap = Math.abs(sig.smart?.gap ?? 0);
      score += smartDir * (1 + Math.min(gap, 15) / 15);
      drivers.push(
        `Smart money net ${dirLabel(sig.smart.smart.direction)} (gap ${gap.toFixed(1)}pp)`
      );
    }

    const fadeDir = dirLabel(sig.fade?.fadeDirection || sig.fade?.direction);
    if (fadeDir) {
      contributors += 1;
      const lean = -dirSign(fadeDir);
      score += lean * 1.5;
      drivers.push(
        `Crowd crowded ${fadeDir}${sig.fade?.traderCount != null ? ` (${sig.fade.traderCount} traders)` : ''} — smart leans ${lean > 0 ? 'long' : 'short'}`
      );
    }

    const earlyDir = dirLabel(sig.early?.direction);
    if (earlyDir) {
      contributors += 1;
      score += dirSign(earlyDir);
      drivers.push(
        `Early opportunity ${earlyDir}${sig.early?.traderCount != null ? ` (${sig.early.traderCount} traders)` : ''}`
      );
    }

    const trendDir = dirLabel(sig.trend?.direction);
    if (trendDir) {
      contributors += 1;
      score += dirSign(trendDir) * 0.75;
      drivers.push(`Trending positioning shifting ${trendDir}`);
    }

    // Receipt quality: audited 30D records of traders calling this asset,
    // plus how many of those calls were the earliest tracked for their side.
    const items = feedByAsset?.[assetId] || [];
    const winRates = [];
    let earliestCalls = 0;
    for (const item of items) {
      if (item.firstCall) earliestCalls += 1;
      const stats = item.trader?.id != null ? traderStats?.[item.trader.id] : null;
      const wr = stats?.d30?.winRatePercentage;
      if (wr != null) winRates.push(wr);
    }
    const avgWinRate = winRates.length
      ? winRates.reduce((a, b) => a + b, 0) / winRates.length
      : null;
    if (avgWinRate != null) {
      score += ((avgWinRate - 50) / 50) * 0.5;
      drivers.push(`Backing traders avg ${avgWinRate.toFixed(0)}% 30D win rate`);
    }
    if (earliestCalls > 0) {
      score += Math.min(earliestCalls, 3) * 0.25;
      drivers.push(`${earliestCalls} earliest tracked ${earliestCalls === 1 ? 'call' : 'calls'}`);
    }

    // Thesis layer: live theses are Centaur's slowest, most deliberate signal —
    // a thesis backing the verdict side is stronger evidence than another call.
    const theses = sig.theses || [];
    const thesisDirs = theses
      .map((t) => dirSign(t.direction || t.side || t.bias))
      .filter((d) => d !== 0);
    if (thesisDirs.length) {
      contributors += 1;
      const thesisLean = thesisDirs.reduce((a, b) => a + b, 0);
      const leanSign = Math.sign(thesisLean);
      const agree = leanSign !== 0 ? thesisDirs.filter((d) => d === leanSign).length : 0;
      score += leanSign * Math.min(1, Math.abs(thesisLean) * 0.4);
      drivers.push(
        `${theses.length} live ${theses.length === 1 ? 'thesis' : 'theses'}${agree ? ` (${agree} backing)` : ''}`
      );
    }

    const abs = Math.abs(score);
    const label = abs >= 3 ? 'STRONG' : abs >= 1.5 ? 'FOLLOW' : 'NO EDGE';
    const side = label === 'NO EDGE' ? null : score > 0 ? 'long' : 'short';
    const confidence =
      contributors >= 3 && items.length > 0
        ? 'high'
        : contributors >= 2
          ? 'medium'
          : 'low';

    verdicts.push({
      assetId,
      side,
      score: Math.round(score * 10) / 10,
      label,
      confidence,
      drivers: drivers.slice(0, 4),
      stats: {
        evidenceItems: items.length,
        earliestCalls,
        avgWinRate30d: avgWinRate != null ? Math.round(avgWinRate * 10) / 10 : null,
        contributors,
      },
    });
  }

  verdicts.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  return verdicts;
}

export async function buildEdgePayload() {
  // Stage 1: 5 parallel Centaur reads.
  const [smartMoney, crowdFade, earlyOpportunities, trending, feed] = await Promise.all([
    getSmartMoney({ limit: 20 }),
    getCrowdFade({ limit: 20 }),
    getEarlyOpportunities({ limit: 20 }),
    getTrending({ windowDays: 7, limit: 10 }),
    getFeed({ limit: FEED_LIMIT }),
  ]);

  const viewPayloads = [smartMoney, crowdFade, earlyOpportunities, trending];
  const assetIds = collectAssetIds(...viewPayloads);
  const assetIdSet = new Set(assetIds);

  // Bucket Stage-1 feed immediately so trader IDs are known BEFORE Stage 2.
  const callIndex = buildCallIndex(feed);
  const feedByAsset = {};
  const seenTraderIds = new Set();
  bucketFeed(feed, assetIdSet, feedByAsset, seenTraderIds, callIndex);

  const smartAssetIds = listOf(smartMoney)
    .map((r) => r?.assetId)
    .filter((id) => id != null);
  const missingSmartIds = smartAssetIds.filter((id) => !(feedByAsset[id]?.length > 0)).slice(0, 8);
  const initialTraderIds = [...seenTraderIds].slice(0, MAX_TRADERS_WITH_STATS);

  // Stage 2: resolve assets, score traders, backfill missing Smart Money
  // receipts, and pull the thesis/specialist layer — all in parallel.
  const [assetsData, statsData, smartFeed, thesesData, leadersBookData, specialistData] =
    await Promise.all([
      assetIds.length ? resolveAssets(assetIds) : Promise.resolve(null),
      initialTraderIds.length ? getTraderStats(initialTraderIds) : Promise.resolve(null),
      missingSmartIds.length
        ? getFeed({ assetIds: missingSmartIds.join(','), limit: 16 })
        : Promise.resolve(null),
      getTheses({ limit: 15 }),
      getLeadersBook(),
      getSpecialistIdeas({ limit: 20 }),
    ]);

  const assets = assetMapFrom(assetsData);
  const traderStats = compactTraderStats(statsData);

  if (smartFeed) {
    const smartCallIndex = buildCallIndex(smartFeed);
    const extraTraderIds = new Set();
    bucketFeed(smartFeed, new Set(missingSmartIds), feedByAsset, extraTraderIds, smartCallIndex);
    const unscored = [...extraTraderIds]
      .filter((id) => !traderStats[id])
      .slice(0, 6);
    if (unscored.length) {
      const extraStats = await getTraderStats(unscored);
      Object.assign(traderStats, compactTraderStats(extraStats));
    }
  }

  const withAssets = (payload) => {
    if (!payload) return null;
    const rows = listOf(payload).map((row) => ({
      ...row,
      asset: assets[row.assetId] ?? null,
    }));
    return {
      calculationAt: payload.calculationAt ?? null,
      parameters: payload.parameters ?? null,
      coverage: payload.coverage ?? null,
      results: rows,
    };
  };

  // Resolve symbols for thesis assets that weren't in the signal views.
  const thesisAssetIds = [...new Set(listOf(thesesData).map((t) => t?.assetId).filter((id) => id != null && !assets[id]))];
  if (thesisAssetIds.length) {
    const extra = await resolveAssets(thesisAssetIds).catch(() => null);
    for (const [k, v] of Object.entries(assetMapFrom(extra))) assets[k] = v;
  }

  const views = {
    smartMoney: withAssets(smartMoney),
    crowdFade: withAssets(crowdFade),
    earlyOpportunities: withAssets(earlyOpportunities),
    trending: withAssets(trending),
    theses: withAssets(thesesData),
    // Leaders' Book: confluence rows are signal-view-shaped; portfolios are
    // summarized separately (full position lists would bloat the payload).
    leadersBook: leadersBookData
      ? {
          calculationAt: leadersBookData.calculationAt ?? null,
          parameters: leadersBookData.parameters ?? null,
          coverage: leadersBookData.coverage ?? null,
          results: listOf(leadersBookData.confluence).map((row) => ({
            ...row,
            asset: assets[row.assetId] ?? null,
          })),
          portfolios: listOf(leadersBookData.portfolios)
            .slice(0, 10)
            .map((p) => ({
              traderId: p.traderId ?? null,
              rank: p.rank ?? null,
              medianReturnPercent: p.medianReturnPercent ?? null,
              evaluatedCount: p.evaluatedCount ?? null,
            })),
        }
      : null,
    specialistIdeas: withAssets(specialistData),
  };

  // Bucket live theses by asset so verdicts can cite them as evidence.
  const thesesByAsset = {};
  for (const t of listOf(thesesData)) {
    const aid = t?.assetId ?? t?.asset?.id ?? null;
    if (aid == null) continue;
    (thesesByAsset[aid] ||= []).push(t);
  }

  return {
    configured: true,
    provider: 'centaur',
    generatedAt: new Date().toISOString(),
    assets,
    views,
    verdicts: computeEdgeVerdicts({ views, feedByAsset, traderStats, thesesByAsset }),
    feedByAsset,
    traderStats,
    meta: {
      feedItems: listOf(feed).length,
      assetsResolved: Object.keys(assets).length,
      assetIdsRequested: assetIds.length,
    },
  };
}

// ── Provider chain ───────────────────────────────────────────────────────────
// Social Edge is provider-agnostic: Centaur is primary (richest signal views),
// Socialscan is the live fallback (raw call stream → synthesized views), and
// the committed preview fixture guarantees the board always renders.
// SOCIAL_SIGNALS_PROVIDER=centaur|socialscan|preview forces one provider.

const PROVIDER_ORDER = ['centaur', 'socialscan', 'preview'];

function resolveProviderOrder() {
  const forced = (process.env.SOCIAL_SIGNALS_PROVIDER || '').toLowerCase();
  if (PROVIDER_ORDER.includes(forced)) return [forced];
  const order = [];
  if (isCentaurConfigured()) order.push('centaur');
  if (isSocialscanConfigured()) order.push('socialscan');
  order.push('preview');
  return order;
}

async function buildWithProviders() {
  for (const provider of resolveProviderOrder()) {
    try {
      if (provider === 'centaur') {
        const payload = await buildEdgePayload();
        if (payload) return payload;
      } else if (provider === 'socialscan') {
        const payload = await buildSocialscanPayload();
        if (payload) return payload;
      } else if (provider === 'preview') {
        const payload = getPreviewPayload();
        if (payload) return payload;
      }
    } catch {
      // Fall through to the next provider — never let one outage blank the board.
    }
  }
  return null;
}

/**
 * Cached edge board payload shared by GET /api/edge and SSR /edge page.
 * Always returns a renderable payload: live Centaur → Socialscan fallback →
 * committed preview fixture. `provider`/`preview` flags tell the UI which.
 */
export async function getEdgePayload() {
  const now = Date.now();
  if (edgeCache) {
    const age = now - edgeCache.at;
    if (age < EDGE_FRESH_MS) {
      return { ...edgeCache.payload, cacheAgeMs: age };
    }
    if (age < EDGE_STALE_MS) {
      if (!edgeRefresh) {
        edgeRefresh = buildWithProviders()
          .then((payload) => {
            if (payload) edgeCache = { at: Date.now(), payload };
          })
          .catch(() => {})
          .finally(() => { edgeRefresh = null; });
      }
      return { ...edgeCache.payload, cacheAgeMs: age, stale: true };
    }
  }

  const payload = await buildWithProviders();
  if (!payload) return { configured: false };
  edgeCache = { at: Date.now(), payload };
  return { ...payload, cacheAgeMs: 0 };
}

/**
 * On-demand source-linked receipts for a specific assetId when a user expands
 * a row whose posts weren't in the global 60-event feed window.
 */
export async function getAssetEvidence(assetId) {
  const numericId = Number(assetId);
  const isNumeric = Number.isFinite(numericId);

  // Provider-agnostic path: when Centaur isn't the board's provider (or the
  // id isn't a Centaur numeric id — e.g. Socialscan `sym:BTC` pseudo ids),
  // serve receipts straight from the active payload's feed buckets.
  if (!isCentaurConfigured() || !isNumeric) {
    const payload = await getEdgePayload();
    const items = payload?.feedByAsset?.[assetId] || payload?.feedByAsset?.[numericId] || [];
    return {
      configured: Boolean(payload?.configured),
      provider: payload?.provider || null,
      assetId,
      items,
      traderStats: payload?.traderStats || {},
    };
  }

  const feed = await getFeed({ assetIds: String(numericId), limit: 12 });
  const callIndex = buildCallIndex(feed);
  const feedByAsset = {};
  const traderIds = new Set();
  bucketFeed(feed, new Set([numericId]), feedByAsset, traderIds, callIndex);
  const items = feedByAsset[numericId] || [];
  if (!items.length) {
    // Centaur keyed but no dedicated evidence — fall back to whatever the
    // board payload already carries for this asset rather than showing none.
    const payload = await getEdgePayload();
    const fallback = payload?.feedByAsset?.[numericId] || [];
    if (fallback.length) {
      return { assetId: numericId, items: fallback, traderStats: payload?.traderStats || {} };
    }
  }
  const ids = [...traderIds].slice(0, 6);
  const statsData = ids.length ? await getTraderStats(ids) : null;
  return {
    assetId: numericId,
    items,
    traderStats: compactTraderStats(statsData),
  };
}


const SYMBOL_ALIASES = {
  BTC: ['bitcoin', 'btc'],
  ETH: ['ethereum', 'ether', 'eth'],
  SOL: ['solana', 'sol'],
  MSTR: ['microstrategy', 'strategy', 'mstr'],
  PLTR: ['palantir', 'pltr'],
  NVDA: ['nvidia', 'nvda'],
  GOOGL: ['google', 'alphabet', 'googl', 'goog'],
  META: ['meta', 'facebook'],
  TSLA: ['tesla', 'tsla'],
  QQQ: ['nasdaq', 'qqq'],
  SPX: ['s&p', 's&p 500', 'spx', 'spy'],
  COPPER: ['copper'],
};

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesQuery(queryLower, asset) {
  const sym = (asset?.symbol || '').toUpperCase();
  const terms = new Set();
  if (sym && sym.length >= 2) terms.add(sym.toLowerCase());
  if (asset?.name && asset.name.length >= 3) terms.add(asset.name.toLowerCase());
  for (const alias of SYMBOL_ALIASES[sym] || []) terms.add(alias);
  for (const term of terms) {
    if (term.length <= 2) continue;
    const rx = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`, 'i');
    if (rx.test(queryLower)) return true;
  }
  return false;
}

/**
 * Match a prediction-market title or query against live Centaur Social Edge
 * positioning. Used by /api/analyze so Fourcast's AI forecaster cites verified
 * smart-money vs crowd signals whenever a market references a tracked asset.
 *
 * Non-blocking: capped at 2.5s when cache is cold and returns null when no
 * provider in the chain is available.
 */
export async function findSocialEdgeForQuery(text) {
  if (!text || typeof text !== 'string') return null;
  const queryLower = text.toLowerCase();
  try {
    // Provider-agnostic: the payload chain (Centaur → Socialscan → preview)
    // decides availability, not the Centaur key. Forecast enrichment must
    // survive the same failover the board does.
    const payload = await Promise.race([
      getEdgePayload(),
      new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
    ]);
    if (!payload || !payload.configured) return null;

    const views = payload.views || {};
    const smartList = views.smartMoney?.results || [];
    const fadeList = views.crowdFade?.results || [];
    const earlyList = views.earlyOpportunities?.results || [];
    const trendList = views.trending?.results || [];

    const allAssets = Object.values(payload.assets || {});
    const matched = allAssets.find((asset) => matchesQuery(queryLower, asset));
    if (!matched) return null;

    const smartMoney = smartList.find((r) => r.assetId === matched.id) || null;
    const crowdFade = fadeList.find((r) => r.assetId === matched.id) || null;
    const earlyOpportunity = earlyList.find((r) => r.assetId === matched.id) || null;
    const trending = trendList.find((r) => r.assetId === matched.id) || null;
    const evidence = (payload.feedByAsset?.[matched.id] || []).slice(0, 3);
    const verdict = (payload.verdicts || []).find((v) => v.assetId === matched.id) || null;
    const providerLabel = payload.provider === 'centaur' ? 'CENTAUR' : `${String(payload.provider || 'social').toUpperCase()} (fallback)`;

    const lines = [`SOCIAL EDGE — ${providerLabel} (${matched.symbol || matched.name}, live positioning):`];
    if (verdict) {
      const drivers = (verdict.drivers || []).slice(0, 2).join('; ');
      lines.push(
        `- Edge verdict: ${verdict.label}${verdict.side ? ` ${verdict.side}` : ''} (score ${verdict.score?.toFixed?.(1) ?? '?'}, ${verdict.confidence} confidence)${drivers ? ` — ${drivers}` : ''}`
      );
    }
    if (smartMoney?.smart) {
      lines.push(
        `- Smart Money vs Crowd: gap ${smartMoney.gap?.toFixed(1) ?? '?'}pp | Smart ${smartMoney.smart?.direction ?? '?'} (${smartMoney.smart?.openReturnPercent != null ? `${smartMoney.smart.openReturnPercent.toFixed(1)}% open` : 'open'}) vs Crowd ${smartMoney.crowd?.direction ?? '?'} (${smartMoney.crowd?.openReturnPercent != null ? `${smartMoney.crowd.openReturnPercent.toFixed(1)}% open` : 'open'})`
      );
    } else if (smartMoney) {
      // Synthesized fallback rows carry consensus counts, not decomposition.
      lines.push(
        `- Positioning consensus: ${smartMoney.direction || '?'} (${smartMoney.traderCount ?? '?'} traders, ${smartMoney.callCount ?? '?'} calls)`
      );
    }
    if (crowdFade) {
      lines.push(`- Crowd Fade signal: fade ${crowdFade.fadeDirection || crowdFade.direction || '?'} (${crowdFade.traderCount ?? '?'} traders)`);
    }
    if (earlyOpportunity) {
      lines.push(`- Early Opportunity: ${earlyOpportunity.direction || '?'} (${earlyOpportunity.traderCount ?? '?'} traders)`);
    }
    if (trending) {
      lines.push(`- Trending positioning: ${trending.direction || '?'} (${trending.traderCount ?? '?'} traders)`);
    }
    for (const ev of evidence) {
      const stats = ev.trader?.id != null ? payload.traderStats?.[ev.trader.id]?.d30 : null;
      const wr = stats?.winRatePercentage != null ? ` [30D ${stats.winRatePercentage.toFixed(0)}% win over ${stats.positionsCount} calls]` : '';
      lines.push(`- Source call (${ev.trader?.name || 'Trader'}${wr}, ${ev.direction || 'trade'}): "${(ev.text || '').slice(0, 140)}"`);
    }

    return {
      assetId: matched.id,
      symbol: matched.symbol || matched.name,
      name: matched.name || matched.symbol,
      views: {
        smartMoney: smartMoney ? { gap: smartMoney.gap, smart: smartMoney.smart, crowd: smartMoney.crowd } : null,
        crowdFade: crowdFade ? { direction: crowdFade.fadeDirection || crowdFade.direction, traderCount: crowdFade.traderCount } : null,
        earlyOpportunity: earlyOpportunity ? { direction: earlyOpportunity.direction, traderCount: earlyOpportunity.traderCount } : null,
        trending: trending ? { direction: trending.direction, traderCount: trending.traderCount } : null,
      },
      evidenceCount: evidence.length,
      verdict: verdict
        ? {
            label: verdict.label,
            side: verdict.side,
            score: verdict.score,
            confidence: verdict.confidence,
            drivers: verdict.drivers,
          }
        : null,
      provider: payload.provider || null,
      promptSummary: lines.join('\n'),
    };
  } catch {
    return null;
  }
}
