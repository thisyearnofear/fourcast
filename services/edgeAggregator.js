import {
  isCentaurConfigured,
  getSmartMoney,
  getCrowdFade,
  getEarlyOpportunities,
  getTrending,
  resolveAssets,
  getTraderStats,
  getFeed,
} from '@/services/centaurService';

const MAX_FEED_ITEMS_PER_ASSET = 4;
const MAX_TRADERS_WITH_STATS = 16;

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
  return data.results ?? data.items ?? data.assets ?? [];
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

function compactFeedItem(item, assetId) {
  const event = (item.events || []).find((e) => e.assetId === assetId) || item.events?.[0];
  if (!event) return null;
  return {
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

function bucketFeed(feed, allowedAssetSet, feedByAsset, seenTraderIds) {
  for (const item of listOf(feed)) {
    for (const event of item.events || []) {
      const assetId = event.assetId;
      if (assetId == null) continue;
      if (allowedAssetSet && !allowedAssetSet.has(assetId)) continue;
      const bucket = (feedByAsset[assetId] ||= []);
      if (bucket.length >= MAX_FEED_ITEMS_PER_ASSET) continue;
      const compact = compactFeedItem(item, assetId);
      if (!compact) continue;
      if (compact.sourceUrl && bucket.some((b) => b.sourceUrl === compact.sourceUrl)) continue;
      bucket.push(compact);
      if (compact.trader.id != null) seenTraderIds.add(compact.trader.id);
    }
  }
}

export async function buildEdgePayload() {
  // Stage 1: 5 parallel Centaur reads.
  const [smartMoney, crowdFade, earlyOpportunities, trending, feed] = await Promise.all([
    getSmartMoney({ limit: 20 }),
    getCrowdFade({ limit: 20 }),
    getEarlyOpportunities({ limit: 20 }),
    getTrending({ windowDays: 7, limit: 10 }),
    getFeed({ limit: 60 }),
  ]);

  const viewPayloads = [smartMoney, crowdFade, earlyOpportunities, trending];
  const assetIds = collectAssetIds(...viewPayloads);
  const assetIdSet = new Set(assetIds);

  // Bucket Stage-1 feed immediately so trader IDs are known BEFORE Stage 2.
  const feedByAsset = {};
  const seenTraderIds = new Set();
  bucketFeed(feed, assetIdSet, feedByAsset, seenTraderIds);

  const smartAssetIds = listOf(smartMoney)
    .map((r) => r?.assetId)
    .filter((id) => id != null);
  const missingSmartIds = smartAssetIds.filter((id) => !(feedByAsset[id]?.length > 0)).slice(0, 8);
  const initialTraderIds = [...seenTraderIds].slice(0, MAX_TRADERS_WITH_STATS);

  // Stage 2: resolve assets, score traders, and backfill missing Smart Money
  // receipts in parallel — eliminates the previous 3-stage serial waterfall.
  const [assetsData, statsData, smartFeed] = await Promise.all([
    assetIds.length ? resolveAssets(assetIds) : Promise.resolve(null),
    initialTraderIds.length ? getTraderStats(initialTraderIds) : Promise.resolve(null),
    missingSmartIds.length
      ? getFeed({ assetIds: missingSmartIds.join(','), limit: 16 })
      : Promise.resolve(null),
  ]);

  const assets = assetMapFrom(assetsData);
  const traderStats = compactTraderStats(statsData);

  if (smartFeed) {
    const extraTraderIds = new Set();
    bucketFeed(smartFeed, new Set(missingSmartIds), feedByAsset, extraTraderIds);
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

  return {
    configured: true,
    generatedAt: new Date().toISOString(),
    assets,
    views: {
      smartMoney: withAssets(smartMoney),
      crowdFade: withAssets(crowdFade),
      earlyOpportunities: withAssets(earlyOpportunities),
      trending: withAssets(trending),
    },
    feedByAsset,
    traderStats,
    meta: {
      feedItems: listOf(feed).length,
      assetsResolved: Object.keys(assets).length,
      assetIdsRequested: assetIds.length,
    },
  };
}

/**
 * Cached edge board payload shared by GET /api/edge and SSR /edge page.
 * Returns { configured: false } when CENTAUR_API_KEY is unset.
 */
export async function getEdgePayload() {
  if (!isCentaurConfigured()) {
    return { configured: false };
  }

  const now = Date.now();
  if (edgeCache) {
    const age = now - edgeCache.at;
    if (age < EDGE_FRESH_MS) {
      return { ...edgeCache.payload, cacheAgeMs: age };
    }
    if (age < EDGE_STALE_MS) {
      if (!edgeRefresh) {
        edgeRefresh = buildEdgePayload()
          .then((payload) => { edgeCache = { at: Date.now(), payload }; })
          .catch(() => {})
          .finally(() => { edgeRefresh = null; });
      }
      return { ...edgeCache.payload, cacheAgeMs: age, stale: true };
    }
  }

  const payload = await buildEdgePayload();
  edgeCache = { at: Date.now(), payload };
  return { ...payload, cacheAgeMs: 0 };
}

/**
 * On-demand source-linked receipts for a specific assetId when a user expands
 * a row whose posts weren't in the global 60-event feed window.
 */
export async function getAssetEvidence(assetId) {
  if (!isCentaurConfigured()) return { configured: false, assetId, items: [], traderStats: {} };
  const numericId = Number(assetId);
  if (!Number.isFinite(numericId)) return { assetId, items: [], traderStats: {} };

  const feed = await getFeed({ assetIds: String(numericId), limit: 6 });
  const feedByAsset = {};
  const traderIds = new Set();
  bucketFeed(feed, new Set([numericId]), feedByAsset, traderIds);
  const items = feedByAsset[numericId] || [];
  const ids = [...traderIds].slice(0, 6);
  const statsData = ids.length ? await getTraderStats(ids) : null;
  return {
    assetId: numericId,
    items,
    traderStats: compactTraderStats(statsData),
  };
}
