/**
 * Edge Verdict track record — auto-seal actionable verdicts and reconcile
 * them against outcomes, closing the "prove it, don't claim it" loop for
 * the product's own directional calls.
 *
 * Sealing policy (run daily from the reconcile cron):
 *  - Only actionable verdicts: label STRONG or FOLLOW with a long/short side.
 *    NO EDGE is an abstention — unscorable, never sealed.
 *  - Dedupe per asset: skip when the latest sealed verdict for the asset has
 *    the same side and is younger than 7D. A side flip or a 7D+ elapsed window
 *    is a genuinely new call and seals fresh.
 *
 * Scoring: signed return over the window (long: raw pct, short: negated)
 * beyond ±0.05% tie band → correct / incorrect / flat. Hit rate counts only
 * decided outcomes — flats are honest noise, neither right nor wrong.
 */

import crypto from 'crypto';

const SEAL_DEDUPE_MS = 7 * 24 * 60 * 60 * 1000;
const TIE_EPSILON_PCT = 0.05;
const WINDOW_7D_MS = 7 * 24 * 60 * 60 * 1000;
const WINDOW_30D_MS = 30 * 24 * 60 * 60 * 1000;

const ACTIONABLE = new Set(['STRONG', 'FOLLOW']);

/**
 * Collect current spot prices from every signal view's rows — Centaur has no
 * price endpoint; quotes only ride inside view rows (currentPrice +
 * priceStatus). Union across views maximizes asset coverage. Prefers the
 * freshest quoteAt per asset.
 */
export function collectViewPrices(payload) {
  const priceByAsset = new Map();
  const views = payload?.views || {};
  for (const key of ['smartMoney', 'crowdFade', 'earlyOpportunities', 'trending']) {
    for (const row of views[key]?.results || []) {
      if (row?.assetId == null) continue;
      const p = Number(row?.smart?.currentPrice ?? row?.currentPrice);
      if (!Number.isFinite(p) || p <= 0) continue;
      const quoteAt = row?.smart?.currentQuoteAt ?? row?.currentQuoteAt ?? null;
      const prev = priceByAsset.get(row.assetId);
      if (!prev || (quoteAt && (!prev.quoteAt || quoteAt > prev.quoteAt))) {
        priceByAsset.set(row.assetId, { price: p, quoteAt });
      }
    }
  }
  return priceByAsset;
}


function scoreOutcome(side, returnPct) {
  if (returnPct == null) return null;
  const dir = side === 'short' ? -returnPct : returnPct;
  if (dir > TIE_EPSILON_PCT) return 'correct';
  if (dir < -TIE_EPSILON_PCT) return 'incorrect';
  return 'flat';
}

/**
 * Seal today's actionable verdicts. Returns { sealed, skipped, reasons }.
 * Spot price comes from the payload's smart-money rows when present,
 * falling back to a batched asset resolution.
 */
export async function sealCurrentVerdicts({ nowMs = Date.now() } = {}) {
  const { getEdgePayload } = await import('./edgeAggregator.js');
  const db = await import('./db.js');

  const payload = await getEdgePayload();
  if (!payload?.configured || payload.provider !== 'centaur') {
    // Only seal verdicts backed by the primary provider's decomposition —
    // synthesized fallback verdicts don't exist yet, but if they ever do,
    // mixing methodologies in one track record would corrupt the hit rate.
    return { sealed: 0, skipped: 0, reason: `provider:${payload?.provider || 'none'}` };
  }

  const verdicts = (payload.verdicts || []).filter(
    (v) => ACTIONABLE.has(v.label) && (v.side === 'long' || v.side === 'short')
  );
  if (!verdicts.length) return { sealed: 0, skipped: 0, reason: 'no actionable verdicts' };

  // Centaur exposes prices only inside signal view rows — no quote endpoint
  // exists. Verdicts for assets outside the current view universe can't be
  // priced, and an unpriceable call is an unverifiable one: skip it honestly.
  const viewPrices = collectViewPrices(payload);
  const priceByAsset = new Map([...viewPrices.entries()].map(([id, v]) => [id, v.price]));

  const latest = await db.latestEdgeVerdictsByAsset();
  const capturedAt = new Date(nowMs).toISOString();
  let sealed = 0;
  let skipped = 0;

  for (const v of verdicts) {
    const spotPrice = priceByAsset.get(v.assetId) ?? null;
    if (!Number.isFinite(spotPrice) || spotPrice <= 0) { skipped += 1; continue; }

    const prev = latest[v.assetId];
    if (prev && prev.side === v.side) {
      const ageMs = nowMs - Date.parse(prev.capturedAt || '');
      if (Number.isFinite(ageMs) && ageMs < SEAL_DEDUPE_MS) { skipped += 1; continue; }
    }

    const asset = payload.assets?.[v.assetId] || {};
    const snapshot = {
      schema: 'fourcast.edge-verdict.v1',
      capturedAt,
      assetId: v.assetId,
      symbol: asset.symbol || v.symbol || null,
      label: v.label,
      side: v.side,
      score: v.score,
      confidence: v.confidence,
      spotPrice,
      drivers: (v.drivers || []).slice(0, 5),
    };
    const snapshotJson = JSON.stringify(snapshot);
    const hash = crypto.createHash('sha256').update(snapshotJson).digest('hex');

    await db.saveEdgeVerdict({
      hash,
      assetId: v.assetId,
      symbol: snapshot.symbol || `#${v.assetId}`,
      assetName: asset.name || null,
      label: v.label,
      side: v.side,
      score: typeof v.score === 'number' ? v.score : null,
      confidence: v.confidence || null,
      spotPrice,
      drivers: snapshot.drivers,
      snapshotJson,
      capturedAt,
    });
    sealed += 1;
  }

  return { sealed, skipped, candidates: verdicts.length };
}

/** Score due windows for sealed verdicts against live spot prices. */
export async function reconcileDueVerdicts({ nowMs = Date.now() } = {}) {
  const db = await import('./db.js');
  const candidates = await db.listUnreconciledEdgeVerdicts(200);

  const due = [];
  const assetIds = new Set();
  for (const v of candidates) {
    const capMs = Date.parse(v.capturedAt || '');
    if (!Number.isFinite(capMs) || !v.spotPrice || v.spotPrice <= 0) continue;
    const age = nowMs - capMs;
    const windows = [];
    if (age >= WINDOW_7D_MS && !v.reconciled7dAt) windows.push('7d');
    if (age >= WINDOW_30D_MS && !v.reconciled30dAt) windows.push('30d');
    if (windows.length) {
      due.push({ verdict: v, windows });
      assetIds.add(v.assetId);
    }
  }

  if (!due.length || !assetIds.size) return { updated7d: 0, updated30d: 0, due: 0 };

  let priceByAssetId = {};
  try {
    const { getEdgePayload } = await import('./edgeAggregator.js');
    const payload = await getEdgePayload();
    for (const [id, v] of collectViewPrices(payload).entries()) {
      priceByAssetId[Number(id)] = v.price;
    }
  } catch {
    return { updated7d: 0, updated30d: 0, due: due.length, error: 'price resolution failed' };
  }

  const reconciledAt = new Date(nowMs).toISOString();
  let updated7d = 0;
  let updated30d = 0;

  for (const { verdict, windows } of due) {
    const currentPrice = priceByAssetId[verdict.assetId];
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) continue;
    const returnPct = Number((((currentPrice - verdict.spotPrice) / verdict.spotPrice) * 100).toFixed(4));
    const outcome = scoreOutcome(verdict.side, returnPct);
    if (!outcome) continue;

    for (const w of windows) {
      await db.recordEdgeVerdictReconciliation({
        hash: verdict.hash, windowKey: w, price: currentPrice, returnPct, outcome, reconciledAt,
      });
      if (w === '7d') updated7d += 1; else updated30d += 1;
    }
  }

  return { updated7d, updated30d, due: due.length };
}

/**
 * Aggregate hit rates — overall and per label. The per-label split is the
 * epistemically valuable part: does STRONG actually outperform FOLLOW?
 */
export function summarizeVerdictTrackRecord(verdicts = []) {
  const empty = { correct: 0, incorrect: 0, flat: 0, hitRate: null, decided: 0 };
  const windows = { '7d': { overall: { ...empty }, byLabel: {} }, '30d': { overall: { ...empty }, byLabel: {} } };

  for (const w of ['7d', '30d']) {
    for (const v of verdicts) {
      const outcome = w === '7d' ? v.reconciled7dOutcome : v.reconciled30dOutcome;
      if (!outcome) continue;
      const label = v.label || 'UNKNOWN';
      if (!windows[w].byLabel[label]) windows[w].byLabel[label] = { ...empty };
      for (const bucket of [windows[w].overall, windows[w].byLabel[label]]) {
        bucket[outcome] += 1;
      }
    }
    for (const bucket of [windows[w].overall, ...Object.values(windows[w].byLabel)]) {
      bucket.decided = bucket.correct + bucket.incorrect;
      bucket.hitRate = bucket.decided > 0
        ? Number(((bucket.correct / bucket.decided) * 100).toFixed(1))
        : null;
    }
  }

  return {
    totalSealed: verdicts.length,
    '7d': windows['7d'],
    '30d': windows['30d'],
  };
}
