'use client';

import React, { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, TrendingUp } from 'lucide-react';
import { AppShell } from '@/app/components/PageNav';
import LiquidField from '@/components/LiquidField';
import GlassPanel from '@/components/ui/GlassPanel';

function fmtPct(n) {
  if (n == null) return '—';
  return `${n > 0 ? '+' : ''}${Number(n).toFixed(2)}%`;
}

const WINDOWS = ['1D', '7D', '30D'];

export default function CurveBoardClient({ initialIds = null }) {
  const [idsInput, setIdsInput] = useState((initialIds || []).join(','));
  const [curve, setCurve] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (ids) => {
    const clean = (ids || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!clean.length) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/edge/curve?ids=${clean.join(',')}`);
      const json = await res.json();
      if (json.error) setError(json.error);
      else if (json.curve) setCurve(json.curve);
      else setError('No curve data returned.');
    } catch {
      setError('Curve request failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialIds?.length) load(initialIds.join(','));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Chart geometry: map window index → x, return pct → y (symmetric domain).
  const chart = (() => {
    const points = curve?.points || [];
    if (!points.length || points.every((p) => p.podReturnPct == null)) return null;
    const W = 560, H = 180, PAD = 28;
    const vals = points.flatMap((p) => [p.podReturnPct, p.benchmarkReturnPct]).filter((v) => v != null);
    const maxAbs = Math.max(1, ...vals.map(Math.abs)) * 1.15;
    const x = (i) => PAD + (i / Math.max(1, points.length - 1)) * (W - PAD * 2);
    const y = (v) => H / 2 - (v / maxAbs) * (H / 2 - PAD / 2);
    const line = (key) =>
      points
        .map((p, i) => (p[key] == null ? null : `${x(i)},${y(p[key])}`))
        .filter(Boolean)
        .join(' ');
    return { W, H, points, x, y, podLine: line('podReturnPct'), benchLine: line('benchmarkReturnPct'), maxAbs };
  })();

  return (
    <div className="relative min-h-screen">
      <LiquidField />
      <AppShell
        title="Basket Equity"
        subtitle="Audited fixed-window returns for a trader cohort — pod vs the median tracked position."
        actions={
          <Link href="/edge" className="fc-kicker inline-flex items-center gap-1.5 opacity-80 hover:opacity-100">
            <ArrowLeft size={12} /> Social Edge
          </Link>
        }
      >
        <GlassPanel className="mb-6 p-5">
          <div className="fc-kicker mb-3">Trader cohort · comma-separated Centaur ids (1–200)</div>
          <form
            onSubmit={(e) => { e.preventDefault(); load(idsInput); }}
            className="flex gap-2"
          >
            <input
              value={idsInput}
              onChange={(e) => setIdsInput(e.target.value)}
              placeholder="e.g. 2914,57,1641"
              className="flex-1 rounded-lg px-3 py-2 text-sm"
              style={{
                border: '1px solid color-mix(in oklab, var(--color-ink) 15%, transparent)',
                background: 'color-mix(in oklab, var(--color-ink) 4%, transparent)',
                color: 'var(--color-ink)',
              }}
            />
            <button type="submit" disabled={loading} className="fc-action rounded-lg px-4 py-2 text-sm">
              {loading ? '…' : 'Load'}
            </button>
          </form>
          <div className="fc-kicker mt-2 opacity-60">
            Tip: build a pod at <Link href="/edge/pod" className="underline">/edge/pod</Link> and jump here with its ids.
          </div>
        </GlassPanel>

        {error && <div className="fc-status mb-4 inline-flex px-3 py-1.5 text-[11px]" style={{ color: 'var(--color-breach)' }}>{error}</div>}

        {chart && (
          <GlassPanel className="mb-6 p-5">
            <div className="fc-kicker mb-3">Equity step-curve · equal-weight mean position return</div>
            <svg viewBox={`0 0 ${chart.W} ${chart.H}`} className="w-full">
              {/* zero line */}
              <line x1={28} x2={chart.W - 28} y1={chart.H / 2} y2={chart.H / 2} stroke="currentColor" strokeOpacity={0.15} />
              {[chart.podLine, chart.benchLine].map((pts, i) => (
                <polyline
                  key={i}
                  points={pts}
                  fill="none"
                  stroke={i === 0 ? 'var(--color-accent)' : 'currentColor'}
                  strokeOpacity={i === 0 ? 0.95 : 0.4}
                  strokeWidth={i === 0 ? 2.5 : 1.5}
                  strokeDasharray={i === 1 ? '5 4' : undefined}
                />
              ))}
              {chart.points.map((p, i) => (
                <g key={p.window}>
                  <circle cx={chart.x(i)} cy={chart.y(p.podReturnPct ?? 0)} r={3.5} fill="var(--color-accent)" />
                  <text x={chart.x(i)} y={chart.H - 8} textAnchor="middle" fontSize={10} fill="currentColor" fillOpacity={0.6}>{p.window}</text>
                  <text x={chart.x(i)} y={chart.y(p.podReturnPct ?? 0) - 8} textAnchor="middle" fontSize={10} fill="currentColor" fillOpacity={0.8}>
                    {fmtPct(p.podReturnPct)}
                  </text>
                </g>
              ))}
            </svg>
            <div className="fc-kicker mt-2 flex flex-wrap gap-4 opacity-70">
              <span>— cohort mean</span>
              <span>┄ median tracked position (benchmark)</span>
              <span>n={curve?.meta?.positionsScored ?? '—'} scored positions</span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="fc-kicker text-left">
                    <th className="pb-2 pr-4">Window</th>
                    <th className="pb-2 pr-4">Cohort mean</th>
                    <th className="pb-2 pr-4">Benchmark median</th>
                    <th className="pb-2">Positions</th>
                  </tr>
                </thead>
                <tbody>
                  {(curve?.points || []).map((p) => (
                    <tr key={p.window} className="border-t" style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 8%, transparent)' }}>
                      <td className="py-2 pr-4 font-medium">{p.window}</td>
                      <td className="py-2 pr-4">{fmtPct(p.podReturnPct)}</td>
                      <td className="py-2 pr-4 opacity-70">{fmtPct(p.benchmarkReturnPct)}</td>
                      <td className="py-2 opacity-60">{p.positions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="fc-kicker mt-3 opacity-50">{curve?.meta?.benchmark}</div>
          </GlassPanel>
        )}

        {curve?.attribution?.length > 0 && (
          <GlassPanel className="mb-6 p-5">
            <div className="fc-kicker mb-3 flex items-center gap-2"><TrendingUp size={12} /> Attribution — who drove the basket (30D mean)</div>
            <div className="space-y-2">
              {curve.attribution.map((t) => (
                <div key={t.traderId} className="flex items-center gap-3">
                  <div className="w-40 truncate text-sm">#{t.traderId}</div>
                  <div className="relative h-4 flex-1 rounded" style={{ background: 'color-mix(in oklab, var(--color-ink) 8%, transparent)' }}>
                    <div
                      className="absolute inset-y-0 left-0 rounded"
                      style={{
                        width: `${Math.min(100, Math.abs(t.meanReturnPct ?? 0) * 4)}%`,
                        background: (t.meanReturnPct ?? 0) >= 0
                          ? 'color-mix(in oklab, var(--color-accent) 70%, transparent)'
                          : 'color-mix(in oklab, var(--color-breach) 70%, transparent)',
                      }}
                    />
                  </div>
                  <div className="w-20 text-right text-xs">{fmtPct(t.meanReturnPct)}</div>
                  <div className="w-16 text-right text-[11px] opacity-50">{t.scored30d ?? 0}/{t.positions} pos</div>
                </div>
              ))}
            </div>
            <div className="fc-kicker mt-2 opacity-50">top symbols: {curve.attribution.slice(0, 3).flatMap((t) => t.topSymbols || []).filter((v, i, a) => a.indexOf(v) === i).slice(0, 6).join(', ') || '—'}</div>
          </GlassPanel>
        )}

        {curve?.traders?.length > 0 && (
          <GlassPanel className="p-5">
            <div className="fc-kicker mb-3">Audited performance (trader × horizon)</div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="fc-kicker text-left">
                    <th className="pb-2 pr-4">Trader</th>
                    {WINDOWS.map((w) => (
                      <th key={w} className="pb-2 pr-4" colSpan={3}>{w}</th>
                    ))}
                  </tr>
                  <tr className="fc-kicker text-left opacity-60">
                    <th className="pb-2 pr-4"></th>
                    {WINDOWS.map((w) => (
                      <React.Fragment key={w}>
                        <th className="pb-2 pr-2 text-[10px]">WR%</th>
                        <th className="pb-2 pr-2 text-[10px]">Mean%</th>
                        <th className="pb-2 text-[10px]">n</th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {curve.traders.map((t) => (
                    <tr key={t.id} className="border-t" style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 8%, transparent)' }}>
                      <td className="py-2 pr-4 font-medium">#{t.id}</td>
                      {WINDOWS.map((w) => {
                        const cell = t[w.toLowerCase()] || {};
                        return (
                          <React.Fragment key={w}>
                            <td className="py-2 pr-2">{cell.winRate != null ? cell.winRate.toFixed(0) : '—'}</td>
                            <td className="py-2 pr-2">{fmtPct(cell.meanReturn)}</td>
                            <td className="py-2 opacity-60">{cell.scored ?? '—'}</td>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassPanel>
        )}
      </AppShell>
    </div>
  );
}
