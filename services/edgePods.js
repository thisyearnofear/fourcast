/**
 * Trader Pods — build a small team of verified traders and measure whether
 * the *team* has edge, not just individuals.
 *
 * Inspired by the Centaur Builder Challenge runners-up (Tawam: "copy a team,
 * not one star"): a pod of 3–5 traders with low position overlap is a more
 * robust signal than any leaderboard topper, because independent conviction
 * is harder to fake and survives one trader going quiet.
 *
 * Data: Centaur /feed (pod tape), /trader-performance/query (audited
 * horizons), /traders (identity). Everything degrades gracefully — a pod
 * with partial data still renders what it has.
 */

import {
  isCentaurConfigured,
  getFeed,
  getTraders,
  queryTraderPerformance,
  getTraderStats,
  resolveAssets,
} from '@/services/centaurService';

const POD_MIN = 3;
const POD_MAX = 5;
const MAX_TAPE_ITEMS = 40;
const OVERLAP_LIMIT = 0.25;

// Centaur list envelopes: /feed → results, query endpoints → rows,
// /traders/stats → results. Never treat a bare object as a list.
const listOf = (d) => {
  if (Array.isArray(d)) return d;
  for (const key of ['results', 'rows', 'items']) {
    if (Array.isArray(d?.[key])) return d[key];
  }
  return Array.isArray(d?.data) ? d.data : [];
};

function pct(n) {
  return n == null ? null : Math.round(n * 10) / 10;
}

/**
 * Normalize one trader-performance row:
 * { traderId, horizon: '30D', sampled, scored, coverage,
 *   values: { mean_return_pct, median_return_pct, win_rate_pct } }
 * into { '30d': {positions, winRate, avgReturn} }.
 */
function normalizePerfRow(row) {
  const h = String(row?.horizon || '').toLowerCase();
  if (!h) return {};
  const v = row?.values || {};
  return {
    [h]: {
      positions: row?.scored ?? v?.positions_count ?? null,
      winRate: v?.win_rate_pct ?? null,
      avgReturn: v?.mean_return_pct ?? null,
    },
  };
}

/**
 * Flatten a Centaur /feed page into pod tape entries. Each feed item is a
 * source post with `events[]`; we emit one tape row per event so direction,
 * asset and timing survive.
 */
function flattenFeedPosts(feed) {
  const posts = listOf(feed);
  const rows = [];
  for (const post of posts) {
    const trader = post?.trader || {};
    const source = post?.source || {};
    const events = Array.isArray(post?.events) ? post.events : [];
    for (const ev of events) {
      rows.push({
        id: ev?.id ?? post?.id ?? null,
        traderId: trader?.id ?? ev?.traderId ?? null,
        traderName: trader?.name || source?.identity?.displayName || trader?.slug || null,
        assetId: ev?.assetId ?? ev?.asset?.id ?? null,
        symbol: ev?.asset?.symbol || null,
        direction: ev?.direction || null,
        eventType: ev?.type || null,
        price: ev?.price ?? null,
        text: source?.text || null,
        sourceUrl: source?.url || null,
        platform: source?.platform || null,
        postedAt: ev?.timeOfEvent || post?.writtenAt || null,
        leverage: ev?.leverage ?? null,
      });
    }
    if (!events.length) {
      rows.push({
        id: post?.id ?? null,
        traderId: trader?.id ?? null,
        traderName: trader?.name || source?.identity?.displayName || null,
        assetId: null,
        symbol: null,
        direction: null,
        text: source?.text || null,
        sourceUrl: source?.url || null,
        platform: source?.platform || null,
        postedAt: post?.writtenAt || null,
      });
    }
  }
  return rows;
}

/** Jaccard overlap between two sets of asset ids. */
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

/**
 * Search the trader directory for pod candidates.
 * GET /api/edge/pod/traders?q=<query>
 */
export async function searchTraders(query, limit = 12) {
  if (!isCentaurConfigured()) return { configured: false, traders: [] };
  const q = String(query || '').trim();
  const data = await getTraders({ search: q || undefined, limit });
  const rows = listOf(data);
  return {
    configured: true,
    traders: rows.slice(0, limit).map((t) => ({
      id: t.id ?? t.traderId ?? null,
      name: t.name || t.handle || t.username || `Trader ${t.id}`,
      handle: t.handle || t.username || null,
      platform: t.platform || t.sourcePlatform || null,
      followers: t.followers ?? t.followerCount ?? null,
    })).filter((t) => t.id != null),
  };
}

/**
 * Build a pod from explicit trader ids.
 * Returns { configured, pod: { traders, independence, tape, consensus } }.
 */
export async function buildPod(traderIds) {
  if (!isCentaurConfigured()) return { configured: false };
  const ids = [...new Set((traderIds || []).map(Number).filter(Number.isFinite))].slice(0, POD_MAX);
  if (ids.length < POD_MIN) {
    return { configured: true, error: `A pod needs ${POD_MIN}–${POD_MAX} traders`, pod: null };
  }

  // Parallel: pod tape, audited performance, per-trader stats.
  const [feed, perf, stats] = await Promise.all([
    getFeed({ traderIds: ids.join(','), limit: MAX_TAPE_ITEMS * 2 }),
    queryTraderPerformance({
      traderIds: ids,
      horizons: ['1D', '7D', '30D'],
      metrics: ['win_rate_pct', 'mean_return_pct', 'median_return_pct'],
    }),
    getTraderStats(ids),
  ]);

  // ── Tape: pod members' recent calls, annotated with first-vs-late order ──
  const tape = flattenFeedPosts(feed)
    .filter((item) => {
      const tid = item?.traderId ?? null;
      return tid != null && ids.includes(Number(tid));
    })
    .sort((a, b) => String(b.postedAt || '').localeCompare(String(a.postedAt || '')))
    .slice(0, MAX_TAPE_ITEMS);

  // Resolve asset symbols for tape rows whose events didn't embed them.
  const unresolvedIds = [...new Set(tape.filter((t) => t.assetId != null && !t.symbol).map((t) => t.assetId))];
  if (unresolvedIds.length) {
    const assetsData = await resolveAssets(unresolvedIds);
    const assetRows = listOf(assetsData?.results || assetsData);
    const symById = new Map(assetRows.map((a) => [Number(a.id ?? a.assetId), a.symbol || a.name || null]));
    for (const t of tape) {
      if (t.assetId != null && !t.symbol) t.symbol = symById.get(Number(t.assetId)) || null;
    }
  }

  // ── Per-trader asset footprint → independence (Jaccard < 25%).
  //    Exits ('close') don't count — independence measures shared exposure,
  //    and a closed position is no longer exposure. ──
  const footprint = new Map(); // traderId -> Set(assetId)
  for (const item of tape) {
    if (item.assetId == null || item.traderId == null) continue;
    if (item.eventType === 'close') continue;
    if (!footprint.has(item.traderId)) footprint.set(item.traderId, new Set());
    footprint.get(item.traderId).add(item.assetId);
  }
  const pairwise = [];
  let overlapSum = 0;
  let pairCount = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = footprint.get(ids[i]) || new Set();
      const b = footprint.get(ids[j]) || new Set();
      const jac = jaccard(a, b);
      pairwise.push({ a: ids[i], b: ids[j], overlap: pct(jac) });
      overlapSum += jac;
      pairCount += 1;
    }
  }
  const meanOverlap = pairCount ? overlapSum / pairCount : null;
  // Independence is measured over the recent tape window only. Sparse tape
  // (few footprint assets across members) can't prove independence — a near-
  // zero overlap then says nothing, so refuse the PASS label honestly.
  const totalFootprint = [...footprint.values()].reduce((a, s) => a + s.size, 0);
  const sparse = totalFootprint < ids.length * 2;
  const independent = sparse
    ? null
    : meanOverlap == null
      ? null
      : meanOverlap < OVERLAP_LIMIT;

  // ── Audited performance per trader ──
  const perfRows = listOf(perf);
  const perfByTrader = new Map();
  for (const row of perfRows) {
    const tid = row?.traderId ?? row?.trader?.id ?? null;
    if (tid == null) continue;
    const id = Number(tid);
    perfByTrader.set(id, { ...(perfByTrader.get(id) || {}), ...normalizePerfRow(row) });
  }
  // Fallback: /traders/stats batch shape (per-window fields on the trader row)
  const statsByTrader = new Map();
  for (const s of listOf(stats)) {
    const tid = s?.traderId ?? s?.id ?? null;
    if (tid != null) statsByTrader.set(Number(tid), s);
  }

  const nameById = new Map();
  for (const t of tape) {
    if (t.traderId != null && t.traderName && !nameById.has(Number(t.traderId))) {
      nameById.set(Number(t.traderId), t.traderName);
    }
  }
  const traders = ids.map((id) => {
    const perfRow = perfByTrader.get(id) || {};
    const statRow = statsByTrader.get(id) || {};
    const tbp = statRow?.summary?.timeBasedPerformances || {};
    const pick = (h) => perfRow[h] || (() => {
      // /traders/stats fallback: nested per-window performances keyed '1D'|'7D'|'30D'
      const w = tbp[h.replace('d', 'D').toUpperCase()] || {};
      return {
        positions: w.positionsCount ?? null,
        winRate: w.winRatePercentage ?? null,
        avgReturn: w.averageReturnPercentage ?? null,
      };
    })();
    const assets = footprint.get(id) || new Set();
    return {
      id,
      name: nameById.get(id) || `Trader ${id}`,
      positions: pick('30d')?.positions ?? null,
      winRate30d: pick('30d')?.winRate ?? pick('d30')?.winRate ?? null,
      avgReturn30d: pick('30d')?.avgReturn ?? pick('d30')?.avgReturn ?? null,
      winRate7d: pick('7d')?.winRate ?? pick('d7')?.winRate ?? null,
      assetCount: assets.size,
      callCount: tape.filter((t) => Number(t.traderId) === id).length,
    };
  });

  // ── Pod consensus: where do multiple members agree? ──
  const byAsset = new Map();
  for (const item of tape) {
    if (item.assetId == null || !item.direction) continue;
    if (item.eventType === 'close') continue;
    if (!byAsset.has(item.assetId)) {
      byAsset.set(item.assetId, {
        assetId: item.assetId,
        symbol: item.symbol,
        longs: new Set(),
        shorts: new Set(),
        latestAt: null,
      });
    }
    const row = byAsset.get(item.assetId);
    const tid = Number(item.traderId);
    (item.direction === 'short' ? row.shorts : row.longs).add(tid);
    if (item.postedAt && (!row.latestAt || item.postedAt > row.latestAt)) row.latestAt = item.postedAt;
  }
  const consensus = [...byAsset.values()]
    .map((r) => {
      const oppose = Math.min(r.longs.size, r.shorts.size);
      const direction = r.longs.size >= r.shorts.size ? 'long' : 'short';
      const support = direction === 'long' ? r.longs.size : r.shorts.size;
      return {
        assetId: r.assetId,
        symbol: r.symbol,
        direction,
        support,
        dissent: oppose,
        unanimous: support === ids.length,
        podShare: pct(support / ids.length),
        latestAt: r.latestAt,
      };
    })
    .filter((r) => r.support >= 2)
    .sort((a, b) => b.support - a.support || b.podShare - a.podShare);

  // Pod-level verdict: does the pod agree anywhere with audited backing?
  const podWinRates = traders.map((t) => t.winRate30d).filter((w) => w != null);
  const podAvgWinRate = podWinRates.length
    ? podWinRates.reduce((a, b) => a + b, 0) / podWinRates.length
    : null;

  return {
    configured: true,
    pod: {
      traderIds: ids,
      size: ids.length,
      traders,
      independence: {
        meanOverlap: pct(meanOverlap),
        limit: OVERLAP_LIMIT,
        independent,
        sparse,
        caveat: sparse
          ? 'Measured over the recent call tape only — too few positions to judge independence'
          : 'Measured over the recent call tape window (≤40 events)',
        pairwise,
      },
      consensus,
      tape,
      podStats: {
        avgWinRate30d: podAvgWinRate != null ? pct(podAvgWinRate) : null,
        totalCalls: tape.length,
        consensusAssets: consensus.length,
      },
    },
  };
}

export default { searchTraders, buildPod, POD_MIN, POD_MAX, OVERLAP_LIMIT };
