/**
 * Deterministic 7D / 30D outcome reconciliation for persisted Social Edge theses.
 *
 * Scores whether Smart Money or Crowd positioning won over the 7-day and 30-day
 * windows after a thesis SHA-256 snapshot was sealed. Never fabricates outcomes
 * for theses whose window has not elapsed yet.
 */

export const WINDOW_7D_MS = 7 * 24 * 60 * 60 * 1000;
export const WINDOW_30D_MS = 30 * 24 * 60 * 60 * 1000;
const TIE_EPSILON_PCT = 0.05;

function directionalReturn(direction, priceReturnPct) {
  const dir = String(direction || '').toLowerCase();
  if (dir === 'long') return priceReturnPct;
  if (dir === 'short') return -priceReturnPct;
  return null;
}

/**
 * Pure scoring function for one thesis window.
 * Returns { returnPct, smartDirectionalPct, crowdDirectionalPct, winner } or null
 * when entry/exit spot prices are missing or invalid.
 */
export function evaluateThesisWindow({
  smartDirection,
  crowdDirection,
  spotPrice,
  currentPrice,
}) {
  const entry = Number(spotPrice);
  const exit = Number(currentPrice);
  if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(exit) || exit <= 0) {
    return null;
  }

  const returnPct = Number((((exit - entry) / entry) * 100).toFixed(4));
  const smartDirPct = directionalReturn(smartDirection, returnPct);
  const crowdDirPct = directionalReturn(crowdDirection, returnPct);

  let winner = 'tie';
  if (smartDirPct != null && crowdDirPct != null) {
    const spread = smartDirPct - crowdDirPct;
    if (spread > TIE_EPSILON_PCT) winner = 'smart';
    else if (spread < -TIE_EPSILON_PCT) winner = 'crowd';
    else winner = 'tie';
  } else if (smartDirPct != null) {
    if (smartDirPct > TIE_EPSILON_PCT) winner = 'smart';
    else if (smartDirPct < -TIE_EPSILON_PCT) winner = 'crowd';
  } else if (crowdDirPct != null) {
    if (crowdDirPct > TIE_EPSILON_PCT) winner = 'crowd';
    else if (crowdDirPct < -TIE_EPSILON_PCT) winner = 'smart';
  }

  return {
    returnPct,
    smartDirectionalPct: smartDirPct != null ? Number(smartDirPct.toFixed(4)) : null,
    crowdDirectionalPct: crowdDirPct != null ? Number(crowdDirPct.toFixed(4)) : null,
    winner,
  };
}

/**
 * Determine which reconciliation windows ('7d', '30d') are currently due for a thesis.
 */
export function findDueWindows(thesis, nowMs = Date.now()) {
  const capturedMs = Date.parse(thesis?.capturedAt || '');
  if (!Number.isFinite(capturedMs)) return [];
  const ageMs = nowMs - capturedMs;
  const due = [];
  if (ageMs >= WINDOW_7D_MS && !thesis.reconciled7dAt) due.push('7d');
  if (ageMs >= WINDOW_30D_MS && !thesis.reconciled30dAt) due.push('30d');
  return due;
}

/**
 * Compute aggregate Smart-vs-Crowd reconciliation statistics across persisted theses.
 */
export function summarizeEdgeReconciliation(theses = [], nowMs = Date.now()) {
  let reconciled7d = 0;
  let smartWins7d = 0;
  let crowdWins7d = 0;
  let ties7d = 0;
  let pending7d = 0;

  let reconciled30d = 0;
  let smartWins30d = 0;
  let crowdWins30d = 0;
  let ties30d = 0;
  let pending30d = 0;

  let next7dDueAt = null;

  for (const t of theses) {
    if (t.reconciled7dAt) {
      reconciled7d += 1;
      if (t.reconciled7dWinner === 'smart') smartWins7d += 1;
      else if (t.reconciled7dWinner === 'crowd') crowdWins7d += 1;
      else ties7d += 1;
    } else {
      pending7d += 1;
      const capMs = Date.parse(t.capturedAt || '');
      if (Number.isFinite(capMs)) {
        const dueMs = capMs + WINDOW_7D_MS;
        if (dueMs > nowMs && (next7dDueAt == null || dueMs < next7dDueAt)) {
          next7dDueAt = dueMs;
        }
      }
    }

    if (t.reconciled30dAt) {
      reconciled30d += 1;
      if (t.reconciled30dWinner === 'smart') smartWins30d += 1;
      else if (t.reconciled30dWinner === 'crowd') crowdWins30d += 1;
      else ties30d += 1;
    } else {
      pending30d += 1;
    }
  }

  const decided7d = smartWins7d + crowdWins7d;
  const decided30d = smartWins30d + crowdWins30d;

  return {
    totalSealed: theses.length,
    reconciled7d,
    pending7d,
    smartWins7d,
    crowdWins7d,
    ties7d,
    smartWinRate7d: decided7d > 0 ? Number(((smartWins7d / decided7d) * 100).toFixed(1)) : null,
    reconciled30d,
    pending30d,
    smartWins30d,
    crowdWins30d,
    ties30d,
    smartWinRate30d: decided30d > 0 ? Number(((smartWins30d / decided30d) * 100).toFixed(1)) : null,
    next7dDueAt: next7dDueAt ? new Date(next7dDueAt).toISOString() : null,
  };
}

/**
 * Reconcile all persisted theses whose 7D or 30D window has elapsed using live
 * Centaur spot prices. Idempotent and safe to run on a daily schedule.
 */
export async function reconcileDueEdgeTheses({
  nowMs = Date.now(),
  listTheses,
  recordReconciliation,
  fetchSpotPrices,
} = {}) {
  const dbMod = (!listTheses || !recordReconciliation) ? await import('./db.js') : null;
  const getTheses = listTheses || dbMod.listUnreconciledEdgeTheses;
  const saveResult = recordReconciliation || dbMod.recordEdgeThesisReconciliation;

  const candidates = await getTheses(100);
  const dueItems = [];
  const assetIdsNeeded = new Set();

  for (const thesis of candidates) {
    const dueWindows = findDueWindows(thesis, nowMs);
    if (dueWindows.length > 0 && thesis.spotPrice != null && thesis.spotPrice > 0) {
      dueItems.push({ thesis, dueWindows });
      if (thesis.assetId != null) assetIdsNeeded.add(thesis.assetId);
    }
  }

  let updated7d = 0;
  let updated30d = 0;
  const reconciledRecords = [];

  if (dueItems.length > 0 && assetIdsNeeded.size > 0) {
    let priceByAssetId = {};
    if (fetchSpotPrices) {
      priceByAssetId = await fetchSpotPrices([...assetIdsNeeded]);
    } else {
      // Centaur exposes no quote endpoint — current prices only ride inside
      // signal view rows. resolveAssets returns catalog metadata without
      // prices, which is why reconciliation must read the payload views.
      const { getEdgePayload } = await import('./edgeAggregator.js');
      const { collectViewPrices } = await import('./edgeVerdictTracker.js');
      const payload = await getEdgePayload();
      for (const [id, v] of collectViewPrices(payload).entries()) {
        priceByAssetId[Number(id)] = v.price;
      }
    }

    const reconciledAt = new Date(nowMs).toISOString();

    for (const { thesis, dueWindows } of dueItems) {
      const currentPrice = priceByAssetId[thesis.assetId];
      if (!Number.isFinite(currentPrice) || currentPrice <= 0) continue;

      const scored = evaluateThesisWindow({
        smartDirection: thesis.smartDirection,
        crowdDirection: thesis.crowdDirection,
        spotPrice: thesis.spotPrice,
        currentPrice,
      });
      if (!scored) continue;

      for (const windowKey of dueWindows) {
        await saveResult({
          hash: thesis.hash,
          windowKey,
          price: currentPrice,
          returnPct: scored.returnPct,
          winner: scored.winner,
          reconciledAt,
        });
        if (windowKey === '7d') updated7d += 1;
        if (windowKey === '30d') updated30d += 1;
        reconciledRecords.push({
          hash: thesis.hash,
          symbol: thesis.symbol,
          window: windowKey,
          price: currentPrice,
          returnPct: scored.returnPct,
          winner: scored.winner,
        });
      }
    }
  }

  const allTheses = dbMod ? await dbMod.listEdgeTheses(50) : candidates;
  return {
    ok: true,
    checked: candidates.length,
    dueCount: dueItems.length,
    updated7d,
    updated30d,
    reconciled: reconciledRecords,
    summary: summarizeEdgeReconciliation(allTheses, nowMs),
    timestamp: new Date(nowMs).toISOString(),
  };
}

export default {
  WINDOW_7D_MS,
  WINDOW_30D_MS,
  evaluateThesisWindow,
  findDueWindows,
  summarizeEdgeReconciliation,
  reconcileDueEdgeTheses,
};
