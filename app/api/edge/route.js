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

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FEED_ITEMS_PER_ASSET = 4;
const MAX_TRADERS_WITH_STATS = 12;

// Social Edge assembles ~6 upstream Centaur calls; cache the joined payload so
// repeat page loads and the 60s client poll don't re-fan-out. Fresh for 90s,
// then stale-while-revalidate out to 10min.
const EDGE_FRESH_MS = 90_000;
const EDGE_STALE_MS = 10 * 60_000;
let edgeCache = null; // { at: number, payload: object }
let edgeRefresh = null; // in-flight background refresh promise

/** Strip the Telegram-HTML subset / escaped entities Centaur stores in source.text. */
function sanitizeSourceText(text) {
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
    // Smart Money vs Crowd nests rows under results with assetId at top level —
    // already covered. Early Opportunities/trending same shape.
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

/**
 * GET /api/edge — Social Edge board.
 *
 * Joins Centaur Position Intelligence views (smart money vs crowd, crowd
 * fade, early opportunities, trending) with the partner feed evidence and
 * per-trader verified track records. Every row traces back to source posts.
 */
export async function GET() {
  if (!isCentaurConfigured()) {
    return Response.json({ configured: false }, { status: 503 });
  }

  const now = Date.now();
  if (edgeCache) {
    const age = now - edgeCache.at;
    if (age < EDGE_FRESH_MS) {
      return Response.json({ ...edgeCache.payload, cacheAgeMs: age });
    }
    if (age < EDGE_STALE_MS) {
      // Stale-while-revalidate: serve immediately, refresh in background.
      if (!edgeRefresh) {
        edgeRefresh = buildEdgePayload()
          .then((payload) => { edgeCache = { at: Date.now(), payload }; })
          .catch(() => {})
          .finally(() => { edgeRefresh = null; });
      }
      return Response.json({ ...edgeCache.payload, cacheAgeMs: age, stale: true });
    }
  }

  const payload = await buildEdgePayload();
  edgeCache = { at: Date.now(), payload };
  return Response.json({ ...payload, cacheAgeMs: 0 });
}

async function buildEdgePayload() {
  const [smartMoney, crowdFade, earlyOpportunities, trending, feed] = await Promise.all([
    getSmartMoney({ limit: 20 }),
    getCrowdFade({ limit: 20 }),
    getEarlyOpportunities({ limit: 20 }),
    getTrending({ windowDays: 7, limit: 10 }),
    getFeed({ limit: 60 }),
  ]);

  const viewPayloads = [smartMoney, crowdFade, earlyOpportunities, trending];
  const assetIds = collectAssetIds(...viewPayloads);

  const [assetsData, traderStatsData] = await Promise.all([
    assetIds.length ? resolveAssets(assetIds) : Promise.resolve(null),
    Promise.resolve(null), // placeholder; trader stats resolved after feed bucketing
  ]);

  const assets = assetMapFrom(assetsData);

  // Bucket feed evidence per asset, newest first.
  const feedByAsset = {};
  const seenTraderIds = new Set();
  for (const item of listOf(feed)) {
    for (const event of item.events || []) {
      const assetId = event.assetId;
      if (assetId == null) continue;
      if (!assetIds.includes(assetId)) continue; // only assets the views surfaced
      const bucket = (feedByAsset[assetId] ||= []);
      if (bucket.length >= MAX_FEED_ITEMS_PER_ASSET) continue;
      const compact = compactFeedItem(item, assetId);
      if (!compact) continue;
      bucket.push(compact);
      if (compact.trader.id != null) seenTraderIds.add(compact.trader.id);
    }
  }

  // Verified track records for the traders behind the surfaced evidence.
  const traderIds = [...seenTraderIds].slice(0, MAX_TRADERS_WITH_STATS);
  const statsData = traderIds.length ? await getTraderStats(traderIds) : null;
  const traderStats = compactTraderStats(statsData);

  // Attach resolved asset metadata onto each view row.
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
