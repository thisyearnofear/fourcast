'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  ExternalLink,
  Radio,
  Users,
  LineChart,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '@/app/components/PageNav';
import Reveal from '@/components/motion/Reveal';

const POLL_MS = 60_000;

function fmtPct(value, digits = 1) {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function fmtPrice(value, quote) {
  if (value == null) return '—';
  return `${value.toLocaleString('en-US', { maximumFractionDigits: 4 })}${quote ? ` ${quote}` : ''}`;
}

function timeAgo(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function DirectionMark({ direction, className = '' }) {
  if (direction === 'long') {
    return (
      <span className={`inline-flex items-center gap-1 font-medium text-emerald-600 ${className}`}>
        <TrendingUp className="h-3.5 w-3.5" /> long
      </span>
    );
  }
  if (direction === 'short') {
    return (
      <span className={`inline-flex items-center gap-1 font-medium text-rose-600 ${className}`}>
        <TrendingDown className="h-3.5 w-3.5" /> short
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 text-[var(--color-ink-muted)] ${className}`}>
      <Minus className="h-3.5 w-3.5" /> flat
    </span>
  );
}

function SideStat({ label, side }) {
  if (!side) return <div className="text-xs text-[var(--color-ink-faint)]">—</div>;
  return (
    <div>
      <DirectionMark direction={side.direction} className="text-xs" />
      <div className="mt-0.5 text-[11px] text-[var(--color-ink-faint)]">
        net {side.netPercent != null ? `${side.netPercent.toFixed(0)}%` : '—'} · {side.longs}L/{side.shorts}S
      </div>
    </div>
  );
}

function EvidenceList({ assetId, items, traderStats }) {
  const rows = items || [];
  if (rows.length === 0) {
    return <div className="px-4 py-3 text-xs text-[var(--color-ink-faint)]">No feed evidence cached for this asset yet.</div>;
  }
  return (
    <div className="divide-y divide-[var(--color-rule)]">
      {rows.map((item, i) => {
        const stats = item.trader.id != null ? traderStats?.[item.trader.id] : null;
        const d30 = stats?.d30;
        return (
          <div key={i} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-sm font-medium text-[var(--color-ink)]">{item.trader.name || 'Unknown trader'}</span>
              <span className="rounded bg-[var(--color-paper-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                {item.eventType || 'trade'}
              </span>
              <span className="text-xs capitalize text-[var(--color-ink-muted)]">
                <DirectionMark direction={item.direction} className="text-xs" />
              </span>
              {item.price != null && (
                <span className="text-xs tabular-nums text-[var(--color-ink-muted)]">
                  {fmtPrice(item.price, item.quoteSymbol)}
                </span>
              )}
              {d30?.winRatePercentage != null && (
                <span
                  className="rounded bg-[var(--color-paper-soft)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--color-ink-muted)]"
                  title="Verified 30-day track record (Centaur-scored positions)"
                >
                  30D {d30.winRatePercentage.toFixed(0)}% win · {fmtPct(d30.medianReturnPercentage)} med
                </span>
              )}
              <span className="ml-auto text-[11px] text-[var(--color-ink-faint)]">{timeAgo(item.timeOfEvent || item.writtenAt)}</span>
            </div>
            {item.text && (
              <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[var(--color-ink-muted)]">{item.text}</p>
            )}
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--color-accent-ink)] hover:underline"
              >
                source post <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function EdgePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedAsset, setExpandedAsset] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchEdge = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/edge', { signal: AbortSignal.timeout(20000) });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || `Edge feed unavailable (${res.status})`);
        setData(null);
        return;
      }
      setData(json);
      setLastUpdated(new Date());
    } catch (e) {
      setError(e?.name === 'TimeoutError' ? 'Centaur feed timed out' : 'Failed to load edge data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEdge(true);
    const t = setInterval(() => fetchEdge(false), POLL_MS);
    return () => clearInterval(t);
  }, [fetchEdge]);

  const smartRows = useMemo(() => data?.views?.smartMoney?.results || [], [data]);
  const signalRows = useMemo(() => {
    const rows = [];
    for (const [view, payload] of Object.entries(data?.views || {})) {
      if (view === 'smartMoney') continue;
      for (const r of payload?.results || []) rows.push({ view, ...r });
    }
    return rows;
  }, [data]);

  const statStrip = useMemo(() => {
    if (!data?.configured) return [];
    return [
      { icon: LineChart, label: 'Consensus assets', value: data.meta?.assetsResolved ?? '—' },
      { icon: Radio, label: 'Verified trades in view', value: smartRows.length },
      { icon: Users, label: 'Traders with records', value: Object.keys(data.traderStats || {}).length },
      { icon: ShieldCheck, label: 'Source-linked', value: '100%' },
    ];
  }, [data, smartRows.length]);

  if (loading && !data) {
    return (
      <AppShell title="Social Edge" subtitle="Verified trader positioning, joined to the evidence.">
        <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-panel)] p-8 text-sm text-[var(--color-ink-muted)]">
          Loading Centaur positioning…
        </div>
      </AppShell>
    );
  }

  if (data && data.configured === false) {
    return (
      <AppShell title="Social Edge" subtitle="Verified trader positioning, joined to the evidence.">
        <div className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-panel)] p-8">
          <h2 className="text-base font-semibold text-[var(--color-ink)]">Connect Centaur to light this up</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--color-ink-muted)]">
            Social Edge reads live trader positioning, consensus clusters and source-linked trade
            evidence from the Centaur API. Set <code className="rounded bg-[var(--color-paper-soft)] px-1">CENTAUR_API_KEY</code> in the
            environment and restart — a free key is in Centaur Settings → API Keys.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Social Edge"
      subtitle="Where verified traders are positioned — and what the crowd is doing instead. Every row traces to a source post."
      actions={
        <div className="flex items-center gap-2">
          {lastUpdated && (
            <span className="text-[11px] text-[var(--color-ink-faint)]">
              updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={() => fetchEdge(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-rule)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-muted)] transition-colors hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ink)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-4 rounded-lg border border-[var(--color-breach)]/30 bg-[var(--color-breach)]/5 px-4 py-2.5 text-sm text-[var(--color-breach)]">
          {error}
        </div>
      )}

      {/* Stat strip */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statStrip.map((s) => (
          <div key={s.label} className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-panel)] px-4 py-3">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-[var(--color-ink-faint)]">
              <s.icon className="h-3.5 w-3.5" /> {s.label}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-ink)]">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Smart money vs crowd — the flagship table */}
      <Reveal>
        <section className="mb-8">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">Smart money vs crowd</h2>
            {data?.views?.smartMoney?.calculationAt && (
              <span className="text-[11px] text-[var(--color-ink-faint)]">
                calculated {timeAgo(data.views.smartMoney.calculationAt)}
              </span>
            )}
          </div>
          <div className="overflow-hidden rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-panel)]">
            {smartRows.length === 0 ? (
              <div className="px-4 py-6 text-sm text-[var(--color-ink-muted)]">
                No qualifying smart-money divergences right now.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-rule)] text-left text-[11px] uppercase tracking-wide text-[var(--color-ink-faint)]">
                      <th className="px-4 py-2.5 font-medium">Asset</th>
                      <th className="px-3 py-2.5 font-medium">Smart side</th>
                      <th className="px-3 py-2.5 font-medium">Crowd side</th>
                      <th className="px-3 py-2.5 font-medium text-right">Gap</th>
                      <th className="px-3 py-2.5 font-medium text-right">Open return</th>
                      <th className="px-3 py-2.5 font-medium text-right">Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-rule)]">
                    {smartRows.map((row) => {
                      const asset = row.asset;
                      const expanded = expandedAsset === row.assetId;
                      const evidence = data.feedByAsset?.[row.assetId] || [];
                      return (
                        <React.Fragment key={row.assetId}>
                          <tr
                            onClick={() => setExpandedAsset(expanded ? null : row.assetId)}
                            className="cursor-pointer transition-colors hover:bg-[var(--color-wash-soft)]"
                          >
                            <td className="px-4 py-3">
                              <div className="font-medium text-[var(--color-ink)]">
                                {asset?.symbol || asset?.name || `Asset ${row.assetId}`}
                              </div>
                              <div className="text-[11px] text-[var(--color-ink-faint)]">{asset?.name}</div>
                            </td>
                            <td className="px-3 py-3"><SideStat label="smart" side={row.smart} /></td>
                            <td className="px-3 py-3"><SideStat label="crowd" side={row.crowd} /></td>
                            <td className="px-3 py-3 text-right tabular-nums text-[var(--color-ink)]">
                              {row.gap != null ? `${row.gap.toFixed(1)}pp` : '—'}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums">
                              <span className={row.smart?.openReturnPercent >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                                {fmtPct(row.smart?.openReturnPercent)}
                              </span>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-[var(--color-ink-muted)]">
                              {fmtPrice(row.smart?.currentPrice, null)}
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="bg-[var(--color-paper-soft)]/50">
                              <td colSpan={6} className="p-0">
                                <EvidenceList assetId={row.assetId} items={evidence} traderStats={data.traderStats} />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-4 text-[var(--color-ink-faint)]">
            Smart side = top leaders + same-asset specialists; crowd = the rest of eligible tracked traders.
            Click a row for the source-linked trades behind it. Data:{' '}
            <a href="https://www.centaur.io" target="_blank" rel="noopener noreferrer" className="underline">Centaur</a>.
          </p>
        </section>
      </Reveal>

      {/* Other signal views */}
      <div className="grid gap-6 lg:grid-cols-3">
        {[
          { key: 'crowdFade', title: 'Crowd fade', hint: 'Where the crowd is crowded — and which way smart positioning leans.' },
          { key: 'earlyOpportunities', title: 'Early opportunities', hint: 'Lightly held assets already moving in the held direction.' },
          { key: 'trending', title: 'Trending positioning', hint: 'Assets where net open trader count is shifting fastest.' },
        ].map(({ key, title, hint }) => {
          const payload = data?.views?.[key];
          const rows = payload?.results || [];
          return (
            <Reveal key={key}>
              <section className="rounded-xl border border-[var(--color-rule)] bg-[var(--color-paper-panel)]">
                <div className="border-b border-[var(--color-rule)] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[var(--color-ink)]">{title}</h3>
                  <p className="mt-0.5 text-[11px] leading-4 text-[var(--color-ink-faint)]">{hint}</p>
                </div>
                <div className="divide-y divide-[var(--color-rule)]">
                  {rows.length === 0 && (
                    <div className="px-4 py-4 text-xs text-[var(--color-ink-faint)]">Nothing qualifying right now.</div>
                  )}
                  {rows.slice(0, 6).map((row, i) => {
                    const asset = row.asset;
                    const expanded = expandedAsset === `sig-${key}-${row.assetId}-${i}`;
                    return (
                      <div key={`${row.assetId}-${i}`}>
                        <button
                          onClick={() => setExpandedAsset(expanded ? null : `sig-${key}-${row.assetId}-${i}`)}
                          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors hover:bg-[var(--color-wash-soft)]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[var(--color-ink)]">
                              {asset?.symbol || asset?.name || `Asset ${row.assetId}`}
                            </div>
                            <div className="text-[11px] text-[var(--color-ink-faint)]">
                              {row.direction ? `${row.direction} · ` : ''}
                              {row.traderCount != null ? `${row.traderCount} traders` : ''}
                              {row.movementPercent != null
                                ? ` · ${fmtPct(row.movementPercent)}`
                                : row.openReturnPercent != null
                                  ? ` · open ${fmtPct(row.openReturnPercent)}`
                                  : ''}
                            </div>
                          </div>
                          {row.fadeDirection && <DirectionMark direction={row.fadeDirection} className="text-xs" />}
                          {!row.fadeDirection && row.direction && <DirectionMark direction={row.direction} className="text-xs" />}
                        </button>
                        {expanded && (
                          <EvidenceList
                            assetId={row.assetId}
                            items={data.feedByAsset?.[row.assetId] || []}
                            traderStats={data.traderStats}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </Reveal>
          );
        })}
      </div>

      <p className="mt-8 text-center text-[11px] text-[var(--color-ink-faint)]">
        Built for the{' '}
        <a href="https://www.centaur.io/campaigns/builder-challenge" target="_blank" rel="noopener noreferrer" className="underline">
          Centaur Builder Challenge
        </a>{' '}
        · positioning reflects self-reported public trades, not complete records.
      </p>
    </AppShell>
  );
}
