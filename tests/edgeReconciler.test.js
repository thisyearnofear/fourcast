import { describe, it, expect } from 'vitest';
import {
  WINDOW_7D_MS,
  WINDOW_30D_MS,
  evaluateThesisWindow,
  findDueWindows,
  summarizeEdgeReconciliation,
  reconcileDueEdgeTheses,
} from '@/services/edgeReconciler';

describe('Social Edge 7D / 30D thesis reconciler', () => {
  it('awards Smart Money when Smart is short, Crowd is long, and spot falls', () => {
    const res = evaluateThesisWindow({
      smartDirection: 'short',
      crowdDirection: 'long',
      spotPrice: 100,
      currentPrice: 82,
    });
    expect(res.returnPct).toBe(-18);
    expect(res.smartDirectionalPct).toBe(18);
    expect(res.crowdDirectionalPct).toBe(-18);
    expect(res.winner).toBe('smart');
  });

  it('awards Crowd when Smart is long, Crowd is short, and spot falls', () => {
    const res = evaluateThesisWindow({
      smartDirection: 'long',
      crowdDirection: 'short',
      spotPrice: 100,
      currentPrice: 90,
    });
    expect(res.winner).toBe('crowd');
  });

  it('marks flat moves within tie epsilon as tie', () => {
    const res = evaluateThesisWindow({
      smartDirection: 'long',
      crowdDirection: 'short',
      spotPrice: 100,
      currentPrice: 100.01,
    });
    expect(res.winner).toBe('tie');
  });

  it('gates reconciliation windows strictly by elapsed age', () => {
    const now = Date.parse('2026-12-31T00:00:00Z');
    expect(findDueWindows({ capturedAt: new Date(now - 2 * 86400_000).toISOString() }, now)).toEqual([]);
    expect(findDueWindows({ capturedAt: new Date(now - WINDOW_7D_MS - 1000).toISOString() }, now)).toEqual(['7d']);
    expect(findDueWindows({ capturedAt: new Date(now - WINDOW_30D_MS - 1000).toISOString() }, now)).toEqual(['7d', '30d']);
    expect(
      findDueWindows(
        {
          capturedAt: new Date(now - WINDOW_30D_MS - 1000).toISOString(),
          reconciled7dAt: '2026-12-08T00:00:00Z',
        },
        now
      )
    ).toEqual(['30d']);
  });

  it('reconciles only due theses and summarizes win rates accurately', async () => {
    const now = Date.parse('2026-12-31T00:00:00Z');
    const saved = [];
    const theses = [
      {
        hash: 'h-young',
        assetId: 1,
        symbol: 'BTC',
        spotPrice: 100000,
        smartDirection: 'long',
        crowdDirection: 'short',
        capturedAt: new Date(now - 86400_000).toISOString(),
      },
      {
        hash: 'h-due7',
        assetId: 917,
        symbol: 'AAOI',
        spotPrice: 33.45,
        smartDirection: 'short',
        crowdDirection: 'long',
        capturedAt: new Date(now - WINDOW_7D_MS - 60_000).toISOString(),
      },
    ];

    const out = await reconcileDueEdgeTheses({
      nowMs: now,
      listTheses: async () => theses,
      fetchSpotPrices: async () => ({ 917: 28.0 }),
      recordReconciliation: async (entry) => saved.push(entry),
    });

    expect(out.dueCount).toBe(1);
    expect(out.updated7d).toBe(1);
    expect(out.updated30d).toBe(0);
    expect(saved[0].hash).toBe('h-due7');
    expect(saved[0].winner).toBe('smart');

    const summary = summarizeEdgeReconciliation(
      [
        { capturedAt: theses[0].capturedAt },
        { capturedAt: theses[1].capturedAt, reconciled7dAt: '2026-12-31T00:00:00Z', reconciled7dWinner: 'smart' },
      ],
      now
    );
    expect(summary.reconciled7d).toBe(1);
    expect(summary.smartWinRate7d).toBe(100);
    expect(summary.pending7d).toBe(1);
  });
});
