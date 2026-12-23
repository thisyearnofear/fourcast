'use client';

import React, { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { Search, Users, ShieldCheck, Copy, Check, ArrowLeft, ExternalLink } from 'lucide-react';
import { AppShell } from '@/app/components/PageNav';
import LiquidField from '@/components/LiquidField';
import GlassPanel from '@/components/ui/GlassPanel';

const POD_MIN = 3;
const POD_MAX = 5;

function fmtPct(n) {
  if (n == null) return '—';
  return `${n > 0 ? '+' : ''}${Number(n).toFixed(1)}%`;
}

function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export default function PodBoardClient({ initialIds = null }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(() => (initialIds || []).map(Number).filter(Boolean));
  const [pod, setPod] = useState(null);
  const [podError, setPodError] = useState(null);
  const [loadingPod, setLoadingPod] = useState(false);
  const [copied, setCopied] = useState(false);

  const search = useCallback(async (e) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/edge/pod?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      setResults(json.traders || []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }, [query]);

  const loadPod = useCallback(async (ids) => {
    setLoadingPod(true);
    setPodError(null);
    try {
      const res = await fetch(`/api/edge/pod?ids=${ids.join(',')}`);
      const json = await res.json();
      if (json.error) setPodError(json.error);
      else if (json.pod) setPod(json.pod);
      else setPodError('Could not build pod — check trader ids.');
    } catch {
      setPodError('Pod request failed.');
    } finally {
      setLoadingPod(false);
    }
  }, []);

  useEffect(() => {
    if (initialIds?.length >= POD_MIN) loadPod(initialIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addTrader = useCallback((t) => {
    setSelected((prev) => {
      if (prev.includes(t.id) || prev.length >= POD_MAX) return prev;
      const next = [...prev, t.id];
      loadPod(next);
      return next;
    });
    setResults([]);
    setQuery('');
  }, [loadPod]);

  const removeTrader = useCallback((id) => {
    setSelected((prev) => {
      const next = prev.filter((x) => x !== id);
      if (next.length >= POD_MIN) loadPod(next);
      else setPod(null);
      return next;
    });
  }, [loadPod]);

  const copyLink = useCallback(() => {
    const url = `${window.location.origin}/edge/pod?ids=${selected.join(',')}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  }, [selected]);

  const selectedNames = (pod?.traders || []).filter((t) => selected.includes(t.id));

  return (
    <div className="relative min-h-screen">
      <LiquidField />
      <AppShell
        title="Trader Pods"
        subtitle="Copy a team, not a star — pick 3–5 verified traders and see where they independently agree."
        actions={
          <Link href="/edge" className="fc-kicker inline-flex items-center gap-1.5 opacity-80 hover:opacity-100">
            <ArrowLeft size={12} /> Social Edge
          </Link>
        }
      >
        {/* Pod builder */}
        <GlassPanel className="mb-6 p-5">
          <div className="fc-kicker mb-3">Build your pod · {selected.length}/{POD_MAX} selected</div>
          <form onSubmit={search} className="flex gap-2">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search traders by name or handle…"
                className="w-full rounded-lg py-2 pl-9 pr-3 text-sm"
                style={{
                  border: '1px solid color-mix(in oklab, var(--color-ink) 15%, transparent)',
                  background: 'color-mix(in oklab, var(--color-ink) 4%, transparent)',
                  color: 'var(--color-ink)',
                }}
              />
            </div>
            <button type="submit" disabled={searching} className="fc-action rounded-lg px-4 py-2 text-sm">
              {searching ? '…' : 'Search'}
            </button>
          </form>

          {results.length > 0 && (
            <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {results.map((t) => (
                <button
                  key={t.id}
                  onClick={() => addTrader(t)}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition hover:border-white/30"
                  style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 12%, transparent)' }}
                >
                  <span>
                    <span className="font-medium">{t.name}</span>
                    {t.handle && <span className="ml-2 opacity-50">@{t.handle}</span>}
                  </span>
                  <span className="fc-kicker">+ add</span>
                </button>
              ))}
            </div>
          )}

          {selected.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {selectedNames.length
                ? selectedNames.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => removeTrader(t.id)}
                      className="rounded-full px-3 py-1 text-xs"
                      style={{ background: 'color-mix(in oklab, var(--color-accent, #7dd3fc) 15%, transparent)' }}
                      title="Remove"
                    >
                      {t.name} ×
                    </button>
                  ))
                : selected.map((id) => (
                    <button
                      key={id}
                      onClick={() => removeTrader(id)}
                      className="rounded-full px-3 py-1 text-xs"
                      style={{ background: 'color-mix(in oklab, var(--color-accent, #7dd3fc) 15%, transparent)' }}
                    >
                      #{id} ×
                    </button>
                  ))}
            </div>
          )}
          {selected.length > 0 && selected.length < POD_MIN && (
            <div className="fc-kicker mt-2 opacity-60">Add {POD_MIN - selected.length} more trader{POD_MIN - selected.length > 1 ? 's' : ''} to build the pod.</div>
          )}
        </GlassPanel>

        {loadingPod && <div className="fc-kicker py-8 text-center opacity-60">Building pod…</div>}
        {podError && <div className="fc-status mb-4 inline-flex px-3 py-1.5 text-[11px]" style={{ color: 'var(--color-breach)' }}>{podError}</div>}

        {pod && (
          <>
            {/* Pod vitals */}
            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <GlassPanel className="p-4">
                <div className="fc-kicker mb-1">Independence</div>
                <div className="text-lg font-semibold">
                  {pod.independence?.independent == null ? '—' : pod.independence.independent ? 'PASS' : 'CORRELATED'}
                </div>
                <div className="text-xs opacity-60">
                  mean overlap {pod.independence?.meanOverlap != null ? `${pod.independence.meanOverlap}%` : '—'} (limit 25%)
                </div>
                {pod.independence?.caveat && (
                  <div className="mt-1 text-[10px] leading-3 opacity-40">{pod.independence.caveat}</div>
                )}
              </GlassPanel>
              <GlassPanel className="p-4">
                <div className="fc-kicker mb-1">Pod 30D win rate</div>
                <div className="text-lg font-semibold">{fmtPct(pod.podStats?.avgWinRate30d)}</div>
                <div className="text-xs opacity-60">avg across members with audited records</div>
              </GlassPanel>
              <GlassPanel className="p-4">
                <div className="fc-kicker mb-1">Consensus assets</div>
                <div className="text-lg font-semibold">{pod.consensus?.length ?? 0}</div>
                <div className="text-xs opacity-60">≥2 members aligned</div>
              </GlassPanel>
              <GlassPanel className="p-4">
                <div className="fc-kicker mb-1">Tape</div>
                <div className="text-lg font-semibold">{pod.podStats?.totalCalls ?? 0}</div>
                <div className="text-xs opacity-60">recent member calls</div>
              </GlassPanel>
            </div>

            {/* Members */}
            <GlassPanel className="mb-6 p-5">
              <div className="fc-kicker mb-3 flex items-center gap-2"><Users size={12} /> Members</div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(pod.traders || []).map((t) => (
                  <div key={t.id} className="rounded-lg border p-3" style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 10%, transparent)' }}>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{t.name}</span>
                      <button onClick={() => removeTrader(t.id)} className="text-xs opacity-50 hover:opacity-100">remove</button>
                    </div>
                    <div className="mt-1 grid grid-cols-3 gap-1 text-[11px] opacity-70">
                      <span>30D WR {fmtPct(t.winRate30d)}</span>
                      <span>7D WR {fmtPct(t.winRate7d)}</span>
                      <span>{t.assetCount ?? '—'} assets</span>
                    </div>
                  </div>
                ))}
              </div>
            </GlassPanel>

            {/* Consensus */}
            {(pod.consensus || []).length > 0 && (
              <GlassPanel className="mb-6 p-5">
                <div className="fc-kicker mb-3">Where the pod agrees</div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="fc-kicker text-left">
                        <th className="pb-2 pr-4">Asset</th>
                        <th className="pb-2 pr-4">Side</th>
                        <th className="pb-2 pr-4">Support</th>
                        <th className="pb-2 pr-4">Dissent</th>
                        <th className="pb-2">Latest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pod.consensus.map((c) => (
                        <tr key={c.assetId} className="border-t" style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 8%, transparent)' }}>
                          <td className="py-2 pr-4 font-medium">{c.symbol || `#${c.assetId}`}</td>
                          <td className="py-2 pr-4">{c.direction === 'long' ? '▲ long' : '▼ short'}</td>
                          <td className="py-2 pr-4">{c.support}/{pod.size}{c.unanimous ? ' · unanimous' : ''}</td>
                          <td className="py-2 pr-4">{c.dissent || '—'}</td>
                          <td className="py-2 opacity-60">{timeAgo(c.latestAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </GlassPanel>
            )}

            {/* Tape */}
            <GlassPanel className="mb-6 p-5">
              <div className="fc-kicker mb-3">Merged call tape</div>
              <div className="space-y-2">
                {(pod.tape || []).slice(0, 15).map((item, i) => (
                  <div key={item.id || i} className="flex items-start gap-3 rounded-lg border p-3" style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 8%, transparent)' }}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium">{item.traderName || `#${item.traderId}`}</span>
                        {item.symbol && <span className="fc-kicker">{item.symbol} {item.direction || ''}</span>}
                        {item.eventType && item.eventType !== 'open' && <span className="opacity-50">{item.eventType}</span>}
                        <span className="opacity-40">{timeAgo(item.postedAt)}</span>
                      </div>
                      {item.text && <div className="mt-1 line-clamp-2 text-xs opacity-70">{item.text}</div>}
                    </div>
                    {item.sourceUrl && (
                      <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="opacity-50 hover:opacity-100">
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </GlassPanel>

            {/* Share */}
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={copyLink} className="fc-action fc-action--quiet inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm">
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy pod link'}
              </button>
              <Link href={`/edge/curve?ids=${selected.join(',')}`} className="fc-kicker inline-flex items-center gap-1.5 opacity-80 hover:opacity-100">
                <ShieldCheck size={12} /> View basket equity curve →
              </Link>
            </div>
          </>
        )}
      </AppShell>
    </div>
  );
}
