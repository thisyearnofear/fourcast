'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  ExternalLink,
  Radio,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '@/app/components/PageNav';
import Reveal from '@/components/motion/Reveal';
import { useCountUp } from '@/hooks/useCountUp';
import { useBackdrop, BACKDROP_STATES, emitBackdropPulse } from '@/components/BackdropProvider';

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

function dirColor(dir) {
  if (dir === 'long') return 'var(--color-accent)';
  if (dir === 'short') return 'var(--color-breach)';
  return 'var(--color-ink-faint)';
}

function DirectionMark({ direction, className = '' }) {
  if (direction === 'long') {
    return (
      <span className={`inline-flex items-center gap-1 font-medium text-[var(--color-accent)] ${className}`}>
        <TrendingUp className="h-3.5 w-3.5" /> long
      </span>
    );
  }
  if (direction === 'short') {
    return (
      <span className={`inline-flex items-center gap-1 font-medium text-[var(--color-breach)] ${className}`}>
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

function SideStat({ side }) {
  if (!side) return <div className="text-xs text-[var(--color-ink-faint)]">—</div>;
  return (
    <div>
      <DirectionMark direction={side.direction} className="text-xs" />
      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--color-ink-faint)]">
        net {side.netPercent != null ? `${side.netPercent.toFixed(0)}%` : '—'} · {side.longs}L/{side.shorts}S
      </div>
    </div>
  );
}

function GapBar({ gap }) {
  if (gap == null) return null;
  const pct = Math.min(100, Math.abs(gap) * 18);
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-[3px] w-16 overflow-hidden rounded-full bg-[var(--color-paper-soft)]">
        <div
          className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-xs tabular-nums text-[var(--color-ink)]">{gap.toFixed(1)}pp</span>
    </div>
  );
}

function EvidenceList({ assetId, items, traderStats }) {
  const rows = items || [];
  if (rows.length === 0) {
    return (
      <div className="border-l-2 border-[var(--color-accent)] px-5 py-3 pl-4 text-xs text-[var(--color-ink-faint)]">
        No feed evidence cached for this asset yet — the next Centaur feed cycle may surface it.
      </div>
    );
  }
  return (
    <div className="border-l-2 border-[var(--color-accent)]">
      {rows.map((item, i) => {
        const stats = item.trader.id != null ? traderStats?.[item.trader.id] : null;
        const d30 = stats?.d30;
        return (
          <div key={i} className="border-b border-[var(--color-rule)] px-5 py-3 pl-4 last:border-b-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-sm font-medium text-[var(--color-ink)]">
                {item.trader.name || 'Unknown trader'}
              </span>
              <span className="rounded-sm border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-[var(--color-ink-muted)]">
                {item.eventType || 'trade'}
              </span>
              <DirectionMark direction={item.direction} className="text-xs" />
              {item.price != null && (
                <span className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                  {fmtPrice(item.price, item.quoteSymbol)}
                </span>
              )}
              {d30?.winRatePercentage != null && (
                <span
                  className="rounded-sm border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-[var(--color-ink-muted)]"
                  title="Verified 30-day track record (Centaur-scored positions)"
                >
                  30D {d30.winRatePercentage.toFixed(0)}% win · {fmtPct(d30.medianReturnPercentage)} med
                </span>
              )}
              <span className="ml-auto font-mono text-[11px] text-[var(--color-ink-faint)]">
                {timeAgo(item.timeOfEvent || item.writtenAt)}
              </span>
            </div>
            {item.text && (
              <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[var(--color-ink-muted)]">
                “{item.text}”
              </p>
            )}
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-accent-ink)] hover:underline"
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

function StatCell({ icon: Icon, label, value, suffix }) {
  return (
    <div className="bg-[var(--color-paper)] p-4">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
        {Icon && <Icon className="h-3 w-3" />} {label}
      </div>
      <div className="mt-1.5 font-mono text-2xl font-light tabular-nums text-[var(--color-ink)]">
        {value}
        {suffix && <span className="ml-1 text-xs text-[var(--color-ink-faint)]">{suffix}</span>}
      </div>
    </div>
  );
}

function PulseStrip({ live, loading, lastUpdated, onRefresh, cacheAgeMs }) {
  const stale = cacheAgeMs != null && cacheAgeMs > 90_000;
  return (
    <div className="operator-pulse">
      <div className="operator-pulse__primary">
        <span className={`operator-pulse__lamp ${live && !loading ? 'is-active' : ''}`} />
        <strong>SOCIAL EDGE</strong>
        <span className="operator-pulse__label">
          {loading ? 'SYNCING CENTAUR VIEWS' : live ? (stale ? 'STALE · REVALIDATING' : 'LIVE') : 'OFFLINE'}
        </span>
      </div>
      <div className="operator-pulse__metrics">
        {lastUpdated && (
          <span className="operator-pulse__quiet">updated {lastUpdated.toLocaleTimeString()}</span>
        )}
        <button
          type="button"
          onClick={onRefresh}
          className="fc-chip inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Sync
        </button>
      </div>
    </div>
  );
}

function EdgeSkeleton() {
  const bar = 'animate-pulse rounded bg-[var(--color-paper-soft)]';
  return (
    <div aria-hidden="true">
      <div className="operator-pulse mb-6">
        <div className="operator-pulse__primary">
          <span className="operator-pulse__lamp" />
          <strong>SOCIAL EDGE</strong>
        </div>
      </div>
      <section className="evidence-strip mb-8 grid grid-cols-2 gap-px sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-[var(--color-paper)] p-4">
            <div className={`${bar} h-3 w-24`} />
            <div className={`${bar} mt-3 h-7 w-16`} />
          </div>
        ))}
      </section>
      <section className="platform-open-section">
        <div className={`${bar} h-4 w-56`} />
        <div className="mt-4 space-y-px border-y border-[var(--color-rule)]">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-6 py-4">
              <div className={`${bar} h-5 w-20`} />
              <div className={`${bar} h-4 w-32`} />
              <div className={`${bar} h-4 w-24`} />
              <div className={`${bar} ml-auto h-4 w-16`} />
            </div>
          ))}
        </div>
      </section>
      <section className="platform-open-section grid gap-8 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <div className={`${bar} h-4 w-40`} />
            <div className="mt-3 space-y-3">
              {[0, 1, 2, 3].map((j) => (
                <div key={j} className="border-t border-[var(--color-rule)] py-3">
                  <div className={`${bar} h-4 w-24`} />
                  <div className={`${bar} mt-2 h-3 w-40`} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
      <p className="sr-only">Loading Centaur positioning…</p>
    </div>
  );
}

export default function EdgePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedAsset, setExpandedAsset] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [cacheAgeMs, setCacheAgeMs] = useState(null);
  const { setState: setBackdrop } = useBackdrop();

  const fetchEdge = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/edge', { signal: AbortSignal.timeout(20000) });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || `Edge feed unavailable (${res.status})`);
        if (initial) setData(null);
        return;
      }
      setData(json);
      setLastUpdated(new Date());
      setCacheAgeMs(json.cacheAgeMs ?? null);
    } catch (e) {
      setError(e?.name === 'TimeoutError' ? 'Centaur feed timed out' : 'Failed to load edge data');
      if (initial) setData(null);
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
  const signalViews = useMemo(
    () =>
      [
        {
          key: 'crowdFade',
          title: 'Crowd fade',
          hint: 'Where the crowd is crowded — and which way smart positioning leans.',
        },
        {
          key: 'earlyOpportunities',
          title: 'Early opportunities',
          hint: 'Lightly held assets already moving in the held direction.',
        },
        {
          key: 'trending',
          title: 'Trending positioning',
          hint: 'Assets where net open trader count is shifting fastest.',
        },
      ],
    []
  );

  // Backdrop mirrors the feed lifecycle like the other live surfaces.
  useEffect(() => {
    if (loading && !data) { setBackdrop(BACKDROP_STATES.scanning); return; }
    if (error && !data) { setBackdrop(BACKDROP_STATES.breach); return; }
    if (data?.configured) { setBackdrop(BACKDROP_STATES.review); return; }
    setBackdrop(BACKDROP_STATES.idle);
  }, [loading, error, data, setBackdrop]);

  const [consensusRef, consensusValue] = useCountUp(smartRows.length);
  const [tradersRef, tradersValue] = useCountUp(Object.keys(data?.traderStats || {}).length);
  const [feedRef, feedValue] = useCountUp(data?.meta?.feedItems ?? 0);
  const [assetsRef, assetsValue] = useCountUp(data?.meta?.assetsResolved ?? 0);

  // Live tape — every qualifying asset scrolls beneath the header like a
  // trading-floor ticker. Smart-money divergences first, then signal views.
  const tapeItems = useMemo(() => {
    const items = [];
    for (const row of smartRows) {
      items.push({
        key: `s-${row.assetId}`,
        sym: row.asset?.symbol || row.asset?.name || `#${row.assetId}`,
        detail: `smart ${row.smart?.direction || '—'} · crowd ${row.crowd?.direction || '—'}`,
        gap: row.gap,
        pct: row.smart?.openReturnPercent,
        dir: row.smart?.direction,
      });
    }
    for (const { key } of signalViews) {
      for (const row of (data?.views?.[key]?.results || []).slice(0, 4)) {
        const dir = row.fadeDirection || row.direction;
        const pct = row.movementPercent ?? row.openReturnPercent;
        const detail = [dir, row.traderCount != null ? `${row.traderCount} traders` : null]
          .filter(Boolean)
          .join(' · ');
        items.push({
          key: `v-${key}-${row.assetId}-${items.length}`,
          sym: row.asset?.symbol || row.asset?.name || `#${row.assetId}`,
          detail: detail || 'signal',
          pct,
          dir,
        });
      }
    }
    return items;
  }, [smartRows, data, signalViews]);

  if (!data && loading) {
    return (
      <AppShell title="Social Edge" subtitle="Verified trader positioning, joined to the evidence.">
        <div className="fc-film-grain" aria-hidden="true" />
        <div className="fc-film-vignette" aria-hidden="true" />
        <EdgeSkeleton />
      </AppShell>
    );
  }

  if (data && data.configured === false) {
    return (
      <AppShell title="Social Edge" subtitle="Verified trader positioning, joined to the evidence.">
        <section className="platform-open-section">
          <p className="fc-kicker mb-2">Setup</p>
          <h2 className="text-lg font-medium text-[var(--color-ink)]">Connect Centaur to light this up</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--color-ink-muted)]">
            Social Edge reads live trader positioning, consensus clusters and source-linked trade
            evidence from the Centaur API. Set{' '}
            <code className="rounded-sm bg-[var(--color-paper-soft)] px-1 font-mono text-xs">
              CENTAUR_API_KEY
            </code>{' '}
            in the environment and restart — a free key is in Centaur Settings → API Keys.
          </p>
        </section>
      </AppShell>
    );
  }

  const live = !!data?.configured;

  return (
    <AppShell
      title="Social Edge"
      subtitle="Where verified traders are positioned — and what the crowd is doing instead. Every row traces to a source post."
      actions={
        <PulseStrip
          live={live}
          loading={loading}
          lastUpdated={lastUpdated}
          cacheAgeMs={cacheAgeMs}
          onRefresh={() => { emitBackdropPulse(); fetchEdge(false); }}
        />
      }
    >
      <div className="fc-film-grain" aria-hidden="true" />
      <div className="fc-film-vignette" aria-hidden="true" />

      {error && (
        <div
          className="fc-status mb-4 inline-flex items-center gap-2 px-3 py-1.5 text-[11px]"
          style={{ color: 'var(--color-breach)', background: 'color-mix(in oklab, var(--color-breach) 10%, transparent)' }}
        >
          {error}
        </div>
      )}

      {/* Live positioning tape */}
      {tapeItems.length > 0 && (
        <div className="fc-marquee mb-6" aria-hidden="true">
          <div className="fc-marquee__track">
            {tapeItems.concat(tapeItems).map((it, i) => (
              <span key={i} className="fc-marquee__item">
                <span className="fc-marquee__dot" style={{ background: dirColor(it.dir) }} />
                <span className="font-semibold text-[var(--color-ink)]">{it.sym}</span>
                <span>{it.detail}{it.gap != null ? ` · gap ${it.gap.toFixed(1)}pp` : ''}</span>
                {it.pct != null && (
                  <span className="font-semibold" style={{ color: dirColor(it.dir) }}>
                    {fmtPct(it.pct)}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Evidence strip — the board's vitals */}
      <Reveal>
        <section className="evidence-strip mb-2 grid grid-cols-2 gap-px sm:grid-cols-4">
          <StatCell icon={Radio} label="Consensus gaps" value={<span ref={consensusRef}>{Math.round(consensusValue)}</span>} />
          <StatCell icon={Users} label="Traders scored" value={<span ref={tradersRef}>{Math.round(tradersValue)}</span>} />
          <StatCell icon={ShieldCheck} label="Feed events" value={<span ref={feedRef}>{Math.round(feedValue)}</span>} />
          <StatCell label="Assets resolved" value={<span ref={assetsRef}>{Math.round(assetsValue)}</span>} />
        </section>
      </Reveal>

      {/* Smart money vs crowd — the flagship table */}
      <Reveal>
        <section className="platform-open-section">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="fc-kicker mb-1.5">Positioning divergence</p>
              <h2 className="text-lg font-medium text-[var(--color-ink)]">Smart money vs crowd</h2>
            </div>
            {data?.views?.smartMoney?.calculationAt && (
              <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                calculated {timeAgo(data.views.smartMoney.calculationAt)}
              </span>
            )}
          </div>
          <p className="mb-4 max-w-2xl text-xs leading-5 text-[var(--color-ink-muted)]">
            Smart side = top leaders + same-asset specialists; crowd = the rest of eligible tracked
            traders. Click a row for the source-linked trades behind it.
          </p>

          {smartRows.length === 0 ? (
            <div className="border-y border-[var(--color-rule)] py-8 text-sm text-[var(--color-ink-muted)]">
              No qualifying smart-money divergences right now — the next Centaur calculation cycle may surface one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-y border-[var(--color-rule)] text-left font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
                    <th className="py-2.5 pr-4 font-medium">Asset</th>
                    <th className="px-3 py-2.5 font-medium">Smart side</th>
                    <th className="px-3 py-2.5 font-medium">Crowd side</th>
                    <th className="px-3 py-2.5 text-right font-medium">Gap</th>
                    <th className="px-3 py-2.5 text-right font-medium">Open return</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Price</th>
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
                          onClick={(e) => {
                            emitBackdropPulse({ x: e.clientX, y: e.clientY });
                            setExpandedAsset(expanded ? null : row.assetId);
                          }}
                          className="fc-market-row cursor-pointer"
                        >
                          <td className="py-3.5 pr-4">
                            <div className="font-medium text-[var(--color-ink)]">
                              {asset?.symbol || asset?.name || `Asset ${row.assetId}`}
                            </div>
                            <div className="text-[11px] text-[var(--color-ink-faint)]">{asset?.name}</div>
                          </td>
                          <td className="px-3 py-3.5"><SideStat side={row.smart} /></td>
                          <td className="px-3 py-3.5"><SideStat side={row.crowd} /></td>
                          <td className="px-3 py-3.5"><GapBar gap={row.gap} /></td>
                          <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums">
                            <span className={row.smart?.openReturnPercent >= 0 ? 'text-[var(--color-accent)]' : 'text-[var(--color-breach)]'}>
                              {fmtPct(row.smart?.openReturnPercent)}
                            </span>
                          </td>
                          <td className="py-3.5 pl-3 text-right font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                            {fmtPrice(row.smart?.currentPrice, null)}
                          </td>
                        </tr>
                        {expanded && (
                          <tr>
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
        </section>
      </Reveal>

      {/* Other Centaur signal views */}
      <div className="grid gap-x-10 gap-y-2 lg:grid-cols-3">
        {signalViews.map(({ key, title, hint }) => {
          const payload = data?.views?.[key];
          const rows = payload?.results || [];
          return (
            <Reveal key={key}>
              <section className="platform-open-section">
                <p className="fc-kicker mb-1.5">{key === 'crowdFade' ? 'Contrarian' : key === 'earlyOpportunities' ? 'Early signal' : 'Momentum'}</p>
                <h3 className="text-sm font-medium text-[var(--color-ink)]">{title}</h3>
                <p className="mb-3 mt-0.5 text-[11px] leading-4 text-[var(--color-ink-faint)]">{hint}</p>
                <div>
                  {rows.length === 0 && (
                    <div className="border-t border-[var(--color-rule)] py-4 text-xs text-[var(--color-ink-faint)]">
                      Nothing qualifying right now.
                    </div>
                  )}
                  {rows.slice(0, 6).map((row, i) => {
                    const asset = row.asset;
                    const expanded = expandedAsset === `sig-${key}-${row.assetId}-${i}`;
                    const dir = row.fadeDirection || row.direction;
                    return (
                      <div key={`${row.assetId}-${i}`} className="border-t border-[var(--color-rule)]">
                        <button
                          type="button"
                          onClick={(e) => {
                            emitBackdropPulse({ x: e.clientX, y: e.clientY });
                            setExpandedAsset(expanded ? null : `sig-${key}-${row.assetId}-${i}`);
                          }}
                          className="fc-market-row flex w-full items-center justify-between gap-2 py-2.5 text-left"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[var(--color-ink)]">
                              {asset?.symbol || asset?.name || `Asset ${row.assetId}`}
                            </div>
                            <div className="font-mono text-[11px] tabular-nums text-[var(--color-ink-faint)]">
                              {dir ? `${dir} · ` : ''}
                              {row.traderCount != null ? `${row.traderCount} traders` : ''}
                              {row.movementPercent != null
                                ? ` · ${fmtPct(row.movementPercent)}`
                                : row.openReturnPercent != null
                                  ? ` · open ${fmtPct(row.openReturnPercent)}`
                                  : ''}
                            </div>
                          </div>
                          <DirectionMark direction={dir} className="shrink-0 text-xs" />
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

      <footer className="platform-footer mt-10 px-1 py-4 text-center">
        <p className="font-mono text-[11px] leading-5 text-[var(--color-ink-faint)]">
          Built for the{' '}
          <a
            href="https://www.centaur.io/campaigns/builder-challenge"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--color-accent-ink)] underline"
          >
            Centaur Builder Challenge
          </a>{' '}
          · data via{' '}
          <a href="https://www.centaur.io" target="_blank" rel="noopener noreferrer" className="text-[var(--color-accent-ink)] underline">
            Centaur
          </a>{' '}
          Position Intelligence · positioning reflects self-reported public trades, not complete records.
        </p>
      </footer>
    </AppShell>
  );
}
