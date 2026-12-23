/**
 * Basket Equity Curve + Attribution — CentaurCurve-style analytics for a pod
 * or arbitrary trader cohort.
 *
 * Honest scope: Centaur's positions/query returns a fixed-window return per
 * position (value, in percent) for one horizon per call, and there is no
 * price-history endpoint. So the "curve" is the cohort's equal-weight mean
 * position return at 1D / 7D / 30D — a step curve across horizons — plus
 * per-trader attribution. The benchmark is the cross-sectional median
 * position return over the same selection, clearly labeled.
 */

import {
  isCentaurConfigured,
  queryPositions,
  queryTraderPerformance,
  resolveAssets,
} from '@/services/centaurService';

const HORIZONS = ['1D', '7D', '30D'];
const MAX_POSITIONS = 200;

// Centaur list envelopes: query endpoints → rows, catalog endpoints →
// results. Never treat a bare object as a list.
const listOf = (d) => {
  if (Array.isArray(d)) return d;
  for (const key of ['rows', 'results', 'items', 'positions']) {
    if (Array.isArray(d?.[key])) return d[key];
  }
  return Array.isArray(d?.data) ? d.data : [];
};

const num = (v) => {
  if (v == null) return null;
  const n = typeof v === 'string' ? Number(v) : v;
  return Number.isFinite(n) ? n : null;
};

const horizonKey = (h) => String(h).toLowerCase().replace(/[^a-z0-9]/g, '');

function median(values) {
  const xs = values.filter((v) => v != null).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

const round2 = (n) => (n == null ? null : Math.round(n * 100) / 100);

/**
 * Build the basket curve + attribution for a trader cohort.
 * traderIds: array of Centaur trader ids (1–200).
 */
export async function buildBasketCurve(traderIds, { horizons = HORIZONS } = {}) {
  if (!isCentaurConfigured()) return { configured: false };
  const ids = [...new Set((traderIds || []).map(Number).filter(Number.isFinite))].slice(0, 200);
  if (!ids.length) return { configured: true, error: 'traderIds required', curve: null };

  // One positions/query call per horizon — the API takes a single measure.
  const positionCalls = horizons.map((h) =>
    queryPositions({
      cohort: { traderIds: ids },
      positions: { state: 'any' },
      measure: { id: 'fixed_window_return_pct', horizon: h },
      result: { kind: 'page', limit: MAX_POSITIONS },
    })
  );
  const perfPromise = queryTraderPerformance({
    traderIds: ids,
    horizons,
    metrics: ['win_rate_pct', 'mean_return_pct', 'median_return_pct'],
  });

  const [positionResults, perfData] = await Promise.all([
    Promise.all(positionCalls),
    perfPromise,
  ]);

  // ── Normalize positions: keep only scored rows (returnStatus 'ready'),
  //    keyed by horizon. `value` is the fixed-window return in percent. ──
  const positions = new Map(); // positionId -> normalized row
  horizons.forEach((h, idx) => {
    const key = horizonKey(h);
    for (const row of listOf(positionResults[idx]?.rows || positionResults[idx])) {
      if (!row || row.positionId == null) continue;
      const ret = num(row.value);
      const ready = row.returnStatus === 'ready' || (ret != null && row.returnStatus !== 'too_young');
      if (!positions.has(row.positionId)) {
        positions.set(row.positionId, {
          positionId: row.positionId,
          traderId: num(row.traderId),
          assetId: num(row.assetId),
          symbol: null,
          direction: row.direction || null,
          state: row.state || null,
          openedAt: row.openedAt || null,
          closedAt: row.closedAt || null,
          returns: {},
        });
      }
      const p = positions.get(row.positionId);
      if (ready && ret != null) p.returns[key] = ret;
      if (p.assetId != null && row.asset?.symbol) p.symbol = row.asset.symbol;
    }
  });
  const positionRows = [...positions.values()];

  // Resolve symbols for assets not embedded in position rows.
  const unresolved = [...new Set(positionRows.filter((p) => p.assetId != null && !p.symbol).map((p) => p.assetId))];
  if (unresolved.length) {
    const assetsData = await resolveAssets(unresolved);
    const symById = new Map(
      listOf(assetsData?.results || assetsData).map((a) => [Number(a.id ?? a.assetId), a.symbol || a.name || null])
    );
    for (const p of positionRows) {
      if (p.assetId != null && !p.symbol) p.symbol = symById.get(p.assetId) || null;
    }
  }

  // ── Step curve: basket = equal-weight mean of per-trader mean returns, so
  //    a hyperactive trader can't dominate the curve. Benchmark = median of
  //    all scored position returns in the same selection. ──
  const points = horizons.map((h) => {
    const key = horizonKey(h);
    const byTraderVals = new Map(); // traderId -> [returns]
    const allVals = [];
    for (const p of positionRows) {
      const v = p.returns[key];
      if (v == null || p.traderId == null) continue;
      allVals.push(v);
      if (!byTraderVals.has(p.traderId)) byTraderVals.set(p.traderId, []);
      byTraderVals.get(p.traderId).push(v);
    }
    const traderMeans = [...byTraderVals.values()].map(
      (vs) => vs.reduce((a, b) => a + b, 0) / vs.length
    );
    const podReturn = traderMeans.length
      ? traderMeans.reduce((a, b) => a + b, 0) / traderMeans.length
      : null;
    const benchmark = median(allVals);
    return {
      window: h,
      podReturnPct: round2(podReturn),
      benchmarkReturnPct: round2(benchmark),
      traders: traderMeans.length,
      positions: allVals.length,
    };
  });

  // ── Attribution: per-trader mean 30D return across their scored positions.
  //    Only positions scored on the same 30D window contribute to the mean —
  //    mixing 1D/7D/30D returns in one average would compare unlike windows. ──
  const byTrader = new Map();
  for (const p of positionRows) {
    if (p.traderId == null) continue;
    if (!byTrader.has(p.traderId)) byTrader.set(p.traderId, { returns: [], positions: 0, symbols: new Set() });
    const t = byTrader.get(p.traderId);
    t.positions += 1;
    if (p.symbol) t.symbols.add(p.symbol);
    if (p.returns['30d'] != null) t.returns.push(p.returns['30d']);
  }
  const attribution = [...byTrader.entries()]
    .map(([traderId, t]) => ({
      traderId,
      positions: t.positions,
      scored30d: t.returns.length,
      meanReturnPct: t.returns.length ? round2(t.returns.reduce((a, b) => a + b, 0) / t.returns.length) : null,
      topSymbols: [...t.symbols].slice(0, 3),
    }))
    .sort((a, b) => (b.meanReturnPct ?? -Infinity) - (a.meanReturnPct ?? -Infinity));
  const totalAbs = attribution.reduce((a, t) => a + Math.abs(t.meanReturnPct ?? 0), 0) || 1;
  for (const t of attribution) {
    t.contributionShare = Math.round((Math.abs(t.meanReturnPct ?? 0) / totalAbs) * 1000) / 10;
  }

  // ── Audited performance per trader/horizon ──
  const perfByTrader = new Map(); // traderId -> {horizonKey: row}
  for (const row of listOf(perfData)) {
    const tid = num(row?.traderId);
    if (tid == null) continue;
    const h = horizonKey(row?.horizon || '');
    if (!perfByTrader.has(tid)) perfByTrader.set(tid, {});
    perfByTrader.get(tid)[h] = row;
  }
  const traders = ids.map((id) => {
    const per = perfByTrader.get(id) || {};
    const pick = (h) => {
      const row = per[horizonKey(h)] || {};
      const v = row.values || {};
      return {
        winRate: v.win_rate_pct ?? null,
        meanReturn: v.mean_return_pct ?? null,
        medianReturn: v.median_return_pct ?? null,
        scored: row.scored ?? null,
      };
    };
    return { id, ...Object.fromEntries(horizons.map((h) => [h.toLowerCase(), pick(h)])) };
  });

  return {
    configured: true,
    curve: {
      traderIds: ids,
      size: ids.length,
      horizons,
      points,
      attribution,
      traders,
      meta: {
        positionsScored: positionRows.filter((p) => Object.keys(p.returns).length).length,
        positionsTotal: positionRows.length,
        benchmark: 'median scored position return across the same cohort selection',
      },
    },
  };
}

export default { buildBasketCurve, HORIZONS };
