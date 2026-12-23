'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  ExternalLink,
  Radio,
  Users,
  ShieldCheck,
  ArrowUpRight,
  ChevronDown,
  Layers,
  Fingerprint,
  Share2,
  Check,
  Copy,
  Compass,
} from 'lucide-react';
import { AppShell } from '@/app/components/PageNav';
import LiquidField from '@/components/LiquidField';
import GlassPanel from '@/components/ui/GlassPanel';
import MagneticButton from '@/components/ui/MagneticButton';
import TweenNumber from '@/components/motion/TweenNumber';
import Reveal from '@/components/motion/Reveal';
import { useBackdrop, BACKDROP_STATES, emitBackdropPulse } from '@/components/BackdropProvider';
import { useAudience } from '@/hooks/useAudience';

const POLL_MS = 60_000;
const WINDOWS = [
  { key: 'd1', label: '1D' },
  { key: 'd7', label: '7D' },
  { key: 'd30', label: '30D' },
];
const CLASS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'crypto', label: 'Crypto' },
  { key: 'stocks', label: 'Stocks' },
  { key: 'commodities', label: 'Commodities' },
];
const MARKET_NATIVE_SYMBOLS = new Set([
  'BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'MSTR', 'NVDA', 'TSLA', 'PLTR', 'META', 'GOOGL', 'SPX', 'QQQ',
]);
const AUDIENCE_COPY = {
  analyst: {
    subtitle: 'Analyst view — smart money vs the crowd, every call traced to its source post.',
    defaultWindow: 'd30',
  },
  operator: {
    subtitle: 'Operator view — live divergences, persisted SHA-256 thesis seals, and market cross-checks.',
    defaultWindow: 'd7',
  },
  allocator: {
    subtitle: 'Allocator view — 30D trader track-record accountability before positioning signals.',
    defaultWindow: 'd30',
  },
};

function fmtPct(value, digits = 1) {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function fmtPrice(value, quote) {
  if (value == null) return '—';
  const digits = Math.abs(value) < 1 ? 4 : 2;
  return `${value.toLocaleString('en-US', { maximumFractionDigits: digits })}${quote ? ` ${quote}` : ''}`;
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

function initialsOf(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

function normalizeAssetClass(asset) {
  const raw = String(asset?.resolvedAssetClass || asset?.assetClass || '').toLowerCase();
  if (raw.includes('crypto') || raw.includes('token') || raw.includes('coin')) return 'crypto';
  if (raw.includes('stock') || raw.includes('equit') || raw.includes('etf')) return 'stocks';
  if (raw.includes('commod') || raw.includes('metal') || raw.includes('agri') || raw.includes('energy')) return 'commodities';
  return 'other';
}

function buildReceiptOgUrl(item, perf, windowLabel) {
  const params = new URLSearchParams({
    type: 'edge-receipt',
    trader: item.trader?.name || 'Tracked trader',
    asset: item.assetSymbol || 'MARKET',
    window: windowLabel,
  });
  if (item.direction) params.set('dir', item.direction);
  if (perf?.winRatePercentage != null) params.set('win', perf.winRatePercentage.toFixed(0));
  const ret = perf?.averageReturnPercentage ?? perf?.medianReturnPercentage;
  if (ret != null) params.set('ret', fmtPct(ret));
  if (perf?.positionsCount != null) params.set('calls', String(perf.positionsCount));
  if (item.text) params.set('quote', item.text.slice(0, 175));
  return `/api/og?${params.toString()}`;
}

function TraderAvatar({ src, name, size = 'md' }) {
  const [broken, setBroken] = useState(false);
  const dim = size === 'lg' ? 'h-11 w-11 text-xs' : size === 'sm' ? 'h-7 w-7 text-[10px]' : 'h-9 w-9 text-[11px]';
  if (!src || broken) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--color-rule-strong)] bg-[var(--color-paper-soft)] font-mono font-semibold text-[var(--color-ink)] ${dim}`}
        aria-hidden="true"
      >
        {initialsOf(name)}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={name || 'Trader'}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={`shrink-0 rounded-full border border-[var(--color-rule-strong)] object-cover ${dim}`}
    />
  );
}

function AssetLogo({ src, symbol }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  return (
    <img
      src={src}
      alt={symbol || ''}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className="h-5 w-5 shrink-0 rounded-full border border-[var(--color-rule)] bg-[var(--color-paper-deep)] object-cover"
    />
  );
}

function DirectionMark({ direction, className = '' }) {
  if (direction === 'long') {
    return (
      <span className={`inline-flex items-center gap-1 font-mono font-semibold uppercase tracking-[0.08em] text-[var(--color-accent)] ${className}`}>
        <TrendingUp className="h-3.5 w-3.5" /> long
      </span>
    );
  }
  if (direction === 'short') {
    return (
      <span className={`inline-flex items-center gap-1 font-mono font-semibold uppercase tracking-[0.08em] text-[var(--color-breach)] ${className}`}>
        <TrendingDown className="h-3.5 w-3.5" /> short
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 font-mono uppercase tracking-[0.08em] text-[var(--color-ink-muted)] ${className}`}>
      <Minus className="h-3.5 w-3.5" /> flat
    </span>
  );
}

function WindowSwitch({ value, onChange }) {
  return (
    <div className="inline-flex border border-[var(--color-rule)] bg-[var(--color-paper-deep)] p-0.5">
      {WINDOWS.map((w) => {
        const active = value === w.key;
        return (
          <button
            key={w.key}
            type="button"
            onClick={() => onChange(w.key)}
            className={`cursor-pointer px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors ${
              active
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'text-[var(--color-ink-faint)] hover:text-[var(--color-ink)]'
            }`}
          >
            {w.label}
          </button>
        );
      })}
    </div>
  );
}

function WinRateGauge({ perf, windowLabel = '30D', compact = false }) {
  if (!perf || perf.winRatePercentage == null) return null;
  const wr = Math.max(0, Math.min(100, perf.winRatePercentage));
  const tone =
    wr >= 50
      ? 'var(--color-accent)'
      : wr >= 40
        ? 'var(--color-sealed)'
        : 'var(--color-breach)';
  const ret = perf.averageReturnPercentage ?? perf.medianReturnPercentage;

  if (compact) {
    return (
      <span
        className="inline-flex items-center gap-2 border border-[var(--color-rule)] bg-[var(--color-paper-deep)] px-2 py-0.5 font-mono text-[11px] tabular-nums"
        title={`Centaur-scored ${windowLabel} verified track record`}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone }} />
        <span style={{ color: tone }} className="font-semibold">
          {windowLabel} {wr.toFixed(0)}% win
        </span>
        {ret != null && (
          <span className="text-[var(--color-ink-muted)]">{fmtPct(ret)} avg</span>
        )}
        {perf.positionsCount != null && (
          <span className="text-[var(--color-ink-faint)]">({perf.positionsCount})</span>
        )}
      </span>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
        <span className="uppercase tracking-[0.12em] text-[var(--color-ink-faint)]">
          Audited {windowLabel}{perf.positionsCount != null ? ` · ${perf.positionsCount} calls` : ''}
        </span>
        <span className="flex items-center gap-2.5">
          <span className="font-semibold" style={{ color: tone }}>
            {wr.toFixed(0)}% win
          </span>
          {ret != null && (
            <span
              className="font-medium"
              style={{ color: ret >= 0 ? 'var(--color-accent)' : 'var(--color-breach)' }}
            >
              {fmtPct(ret)} avg
            </span>
          )}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden bg-[var(--color-paper-soft)]">
        <div
          className="h-full transition-[width] duration-500 ease-out"
          style={{ width: `${wr}%`, background: tone }}
        />
      </div>
    </div>
  );
}

function TensionBar({ smart, crowd }) {
  const smartRet = smart?.openReturnPercent;
  const crowdRet = crowd?.openReturnPercent;
  const smartMag = smartRet != null ? Math.min(100, Math.max(12, Math.abs(smartRet) * 1.4)) : 35;
  const crowdMag = crowdRet != null ? Math.min(100, Math.max(12, Math.abs(crowdRet) * 1.4)) : 35;
  const smartColor =
    smartRet != null
      ? smartRet >= 0
        ? 'var(--color-accent)'
        : 'var(--color-breach)'
      : smart?.direction === 'long'
        ? 'var(--color-accent)'
        : 'var(--color-breach)';
  const crowdColor =
    crowdRet != null
      ? crowdRet >= 0
        ? 'var(--color-accent)'
        : 'var(--color-breach)'
      : crowd?.direction === 'long'
        ? 'var(--color-accent)'
        : 'var(--color-breach)';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
        <span>Smart money</span>
        <span>Divergence axis</span>
        <span>Crowd</span>
      </div>
      <div className="grid grid-cols-[1fr_2px_1fr] items-center gap-0 bg-[var(--color-paper-deep)] p-1.5">
        <div className="flex justify-end overflow-hidden pr-1">
          <div
            className="h-2.5 transition-[width] duration-500 ease-out"
            style={{ width: `${smartMag}%`, background: smartColor }}
          />
        </div>
        <div className="h-4 w-[2px] bg-[var(--color-rule-strong)]" />
        <div className="flex justify-start overflow-hidden pl-1">
          <div
            className="h-2.5 transition-[width] duration-500 ease-out"
            style={{ width: `${crowdMag}%`, background: crowdColor }}
          />
        </div>
      </div>
    </div>
  );
}

function SideStat({ side }) {
  if (!side) return <div className="text-xs text-[var(--color-ink-faint)]">—</div>;
  return (
    <div>
      <div className="flex items-center gap-2">
        <DirectionMark direction={side.direction} className="text-xs" />
        {side.openReturnPercent != null && (
          <span
            className="font-mono text-xs font-medium tabular-nums"
            style={{
              color: side.openReturnPercent >= 0 ? 'var(--color-accent)' : 'var(--color-breach)',
            }}
          >
            {fmtPct(side.openReturnPercent)}
          </span>
        )}
      </div>
      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--color-ink-faint)]">
        {side.longs}L / {side.shorts}S · net {side.netPercent != null ? `${side.netPercent.toFixed(1)}%` : '—'}
      </div>
    </div>
  );
}

function GapBar({ gap, maxGap }) {
  if (gap == null) return null;
  const pct = Math.min(100, Math.max(10, (Math.abs(gap) / Math.max(maxGap || 1, 1)) * 100));
  return (
    <div className="flex items-center justify-end gap-2.5">
      <div className="h-1.5 w-20 overflow-hidden bg-[var(--color-paper-soft)]">
        <div
          className="h-full bg-[var(--color-accent)] transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-12 text-right font-mono text-xs font-semibold tabular-nums text-[var(--color-ink)]">
        {gap.toFixed(1)}pp
      </span>
    </div>
  );
}

function ShareReceiptButton({ item, perf, windowLabel }) {
  const [copied, setCopied] = useState(false);
  const ogUrl = useMemo(() => buildReceiptOgUrl(item, perf, windowLabel), [item, perf, windowLabel]);

  const handleShare = async (e) => {
    e.stopPropagation();
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://fourcastapp.vercel.app';
    const fullOg = `${origin}${ogUrl}`;
    const winStr = perf?.winRatePercentage != null ? ` (${perf.winRatePercentage.toFixed(0)}% ${windowLabel} win)` : '';
    const text = `${item.trader?.name || 'Trader'} · ${item.assetSymbol || ''} ${(item.direction || '').toUpperCase()}${winStr} — verified on Social Edge via @centaur_io\n${origin}/edge`;
    try {
      await navigator.clipboard.writeText(`${text}\nCard: ${fullOg}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.open(ogUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handleShare}
        className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] text-[var(--color-ink-muted)] transition-colors hover:text-[var(--color-accent)]"
        title="Copy shareable receipt summary + OG card URL"
      >
        {copied ? (
          <>
            <Check className="h-3 w-3 text-[var(--color-accent)]" />
            <span className="text-[var(--color-accent)]">Copied</span>
          </>
        ) : (
          <>
            <Share2 className="h-3 w-3" />
            <span>Share</span>
          </>
        )}
      </button>
      <a
        href={ogUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--color-ink-faint)] hover:text-[var(--color-ink)]"
        title="Open generated 1200×630 receipt card image"
      >
        Card ↗
      </a>
    </div>
  );
}

function EvidenceList({ items, traderStats, perfWindow, windowLabel, loadingEvidence }) {
  if (loadingEvidence) {
    return (
      <div className="border-l-2 border-[var(--color-accent)] bg-[var(--color-paper-deep)] px-5 py-4 font-mono text-xs text-[var(--color-ink-muted)]">
        Querying Centaur feed for source-linked posts…
      </div>
    );
  }
  const rows = items || [];
  if (rows.length === 0) {
    return (
      <div className="fc-unseal border-l-2 border-[var(--color-accent)] bg-[var(--color-paper-deep)] px-5 py-4 text-xs text-[var(--color-ink-muted)]">
        No public feed posts linked to this asset in the recent Centaur window — positioning is aggregated from active open positions.
      </div>
    );
  }
  return (
    <div className="fc-unseal border-l-2 border-[var(--color-accent)] bg-[var(--color-paper-deep)]">
      {rows.map((item, i) => {
        const stats = item.trader.id != null ? traderStats?.[item.trader.id] : null;
        const perf = stats?.[perfWindow] || stats?.d30;
        return (
          <div
            key={i}
            className="border-b border-[var(--color-rule)] px-5 py-4 last:border-b-0"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <TraderAvatar src={item.trader.avatarUrl} name={item.trader.name} size="sm" />
              <span className="text-sm font-semibold text-[var(--color-ink)]">
                {item.trader.name || 'Unknown trader'}
              </span>
              {item.sourcePlatform && (
                <span className="border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-faint)]">
                  {item.sourcePlatform === 'TELEGRAM' ? 'TG' : item.sourcePlatform}
                </span>
              )}
              <DirectionMark direction={item.direction} className="text-xs" />
              {item.firstCall ? (
                <span className="border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--color-accent)]">
                  Earliest call
                </span>
              ) : item.earlierCalls > 0 ? (
                <span className="border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--color-ink-faint)]">
                  joiner · {item.earlierCalls} earlier
                </span>
              ) : null}
              {item.price != null && (
                <span className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                  @ {fmtPrice(item.price, item.quoteSymbol)}
                </span>
              )}
              <WinRateGauge perf={perf} windowLabel={windowLabel} compact />
              <span className="ml-auto font-mono text-[11px] text-[var(--color-ink-faint)]">
                {timeAgo(item.timeOfEvent || item.writtenAt)}
              </span>
            </div>
            {item.text && (
              <p className="mt-2.5 max-w-3xl text-sm leading-6 text-[var(--color-ink)]">
                “{item.text}”
              </p>
            )}
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-mono text-xs text-[var(--color-accent)] hover:underline"
              >
                Inspect source post <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}

function LeadDivergenceStage({
  row,
  smartRows,
  selectedId,
  onSelect,
  evidence,
  fallbackReceipt,
  traderStats,
  perfWindow,
  windowLabel,
  onWindowChange,
  sealedReceipt,
  sealing,
  onSealThesis,
  verdict,
  trackRecord,
}) {
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  if (!row) return null;
  const asset = row.asset;
  const symbol = asset?.symbol || asset?.name || `Asset ${row.assetId}`;
  const isMarketNative = MARKET_NATIVE_SYMBOLS.has(String(asset?.symbol || '').toUpperCase());
  const receipt = evidence?.[0] || fallbackReceipt || null;
  const isDirectEvidence = Boolean(evidence?.[0]);
  const receiptStats =
    receipt?.trader?.id != null ? traderStats?.[receipt.trader.id] : null;
  const receiptPerf = receiptStats?.[perfWindow] || receiptStats?.d30;
  const activeSealed = sealedReceipt?.assetId === row.assetId ? sealedReceipt : null;

  const copyHash = async () => {
    if (!activeSealed) return;
    try {
      await navigator.clipboard.writeText(activeSealed.hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {}
  };

  const copyVerdictLink = async () => {
    try {
      const url = `${window.location.origin}/edge?a=${encodeURIComponent(symbol)}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {}
  };

  return (
    <GlassPanel className="mb-6 overflow-hidden">
      {/* Top rail */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-rule)] px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[var(--color-accent)]" />
          <span className="fc-kicker">Lead divergence · Smart vs Crowd</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {smartRows.slice(0, 5).map((item) => {
            const active = item.assetId === selectedId;
            const label = item.asset?.symbol || item.asset?.name || `#${item.assetId}`;
            return (
              <button
                key={item.assetId}
                type="button"
                onClick={(e) => onSelect(item.assetId, e)}
                className={`cursor-pointer px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  active
                    ? 'border border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                    : 'border border-[var(--color-rule)] bg-transparent text-[var(--color-ink-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ink)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main split stage — single outer GlassPanel with hairline internal rules per design.md */}
      <div className="grid divide-y divide-[var(--color-rule)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Editorial asset, tension instrument & Fourcast bridge */}
        <div className="p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <AssetLogo src={asset?.logoUrl} symbol={asset?.symbol} />
                <h2 className="font-display text-4xl font-semibold leading-none tracking-tight text-[var(--color-ink)] sm:text-5xl">
                  {symbol}
                </h2>
                {asset?.resolvedAssetClass && (
                  <span className="border border-[var(--color-rule)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--color-ink-faint)]">
                    {asset.resolvedAssetClass}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm text-[var(--color-ink-muted)]">
                {asset?.name || 'Tracked asset'}
                {row.smart?.currentPrice != null && (
                  <span className="ml-2.5 font-mono text-xs tabular-nums text-[var(--color-ink-faint)]">
                    · spot {fmtPrice(row.smart.currentPrice)}
                  </span>
                )}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
                Consensus gap
              </div>
              <div className="mt-0.5 font-display text-3xl font-semibold tabular-nums text-[var(--color-accent)] sm:text-4xl">
                <TweenNumber value={row.gap ?? 0} format={(v) => `${v.toFixed(1)}pp`} />
              </div>
            </div>
          </div>

          <div className="mt-6">
            <TensionBar smart={row.smart} crowd={row.crowd} />
          </div>

          {/* Edge Verdict — the one-answer layer on top of the raw views */}
          {verdict && (
            <div className="mt-5 border-l-2 border-[var(--color-accent)] bg-[var(--color-paper-deep)] px-4 py-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
                  Edge verdict
                </span>
                {verdict.label === 'NO EDGE' ? (
                  <span className="font-mono text-sm font-semibold uppercase tracking-[0.08em] text-[var(--color-ink-muted)]">
                    No edge — signals conflict
                  </span>
                ) : (
                  <span
                    className="font-mono text-sm font-semibold uppercase tracking-[0.08em]"
                    style={{
                      color: verdict.side === 'long' ? 'var(--color-accent)' : 'var(--color-breach)',
                    }}
                  >
                    {verdict.label} {verdict.side}
                  </span>
                )}
                <span className="font-mono text-[11px] tabular-nums text-[var(--color-ink-faint)]">
                  score {verdict.score > 0 ? '+' : ''}
                  {verdict.score} · {verdict.confidence} confidence
                </span>
              </div>
              {verdict.drivers?.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {verdict.drivers.slice(0, 3).map((d, i) => (
                    <li
                      key={i}
                      className="font-mono text-[11px] leading-5 text-[var(--color-ink-muted)]"
                    >
                      · {d}
                    </li>
                  ))}
                </ul>
              )}
              {trackRecord && (trackRecord['7d']?.overall?.decided > 0 || trackRecord['30d']?.overall?.decided > 0) && (
                <div className="mt-2 border-t border-[var(--color-rule)] pt-1.5 font-mono text-[10px] leading-4 text-[var(--color-ink-faint)]">
                  sealed track record (all verdicts)
                  {trackRecord['7d']?.overall?.decided > 0 && (
                    <> · 7D {trackRecord['7d'].overall.hitRate}% correct (n={trackRecord['7d'].overall.decided})</>
                  )}
                  {trackRecord['30d']?.overall?.decided > 0 && (
                    <> · 30D {trackRecord['30d'].overall.hitRate}% correct (n={trackRecord['30d'].overall.decided})</>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Hairline split readouts (no nested bordered boxes inside GlassPanel) */}
          <div className="mt-5 grid grid-cols-1 divide-y divide-[var(--color-rule)] border-y border-[var(--color-rule)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="py-4 sm:pr-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
                  Smart money
                </span>
                <DirectionMark direction={row.smart?.direction} className="text-xs" />
              </div>
              <div
                className="mt-2 font-mono text-2xl font-semibold tabular-nums"
                style={{
                  color:
                    (row.smart?.openReturnPercent ?? 0) >= 0
                      ? 'var(--color-accent)'
                      : 'var(--color-breach)',
                }}
              >
                {fmtPct(row.smart?.openReturnPercent)}
                <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-faint)]">
                  open return
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[11px] tabular-nums text-[var(--color-ink-muted)]">
                {row.smart?.longs ?? 0}L / {row.smart?.shorts ?? 0}S
                {row.smart?.averageEntry != null && ` · avg entry ${fmtPrice(row.smart.averageEntry)}`}
              </div>
            </div>

            <div className="py-4 sm:pl-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
                  The crowd
                </span>
                <DirectionMark direction={row.crowd?.direction} className="text-xs" />
              </div>
              <div
                className="mt-2 font-mono text-2xl font-semibold tabular-nums"
                style={{
                  color:
                    (row.crowd?.openReturnPercent ?? 0) >= 0
                      ? 'var(--color-accent)'
                      : 'var(--color-breach)',
                }}
              >
                {fmtPct(row.crowd?.openReturnPercent)}
                <span className="ml-1.5 text-[11px] font-normal text-[var(--color-ink-faint)]">
                  open return
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[11px] tabular-nums text-[var(--color-ink-muted)]">
                {row.crowd?.longs ?? 0}L / {row.crowd?.shorts ?? 0}S
                {row.crowd?.averageEntry != null && ` · avg entry ${fmtPrice(row.crowd.averageEntry)}`}
              </div>
            </div>
          </div>

          {/* Fourcast bridge actions */}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <MagneticButton
              type="button"
              intensity={0.18}
              disabled={sealing}
              onClick={(e) => onSealThesis(row, evidence, e)}
              className="inline-flex cursor-pointer items-center gap-2 border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3.5 py-2 font-mono text-xs font-semibold text-[var(--color-accent)] transition-colors hover:bg-[var(--color-accent)] hover:text-[var(--color-accent-ink)] disabled:opacity-60"
            >
              <Fingerprint className="h-3.5 w-3.5" />
              {sealing
                ? 'Sealing to ledger…'
                : activeSealed
                  ? 'Sealed to ledger · re-seal'
                  : 'Seal thesis receipt'}
            </MagneticButton>
            <Link
              href={`/markets?q=${encodeURIComponent(asset?.symbol || asset?.name || '')}`}
              className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-3.5 py-2 font-mono text-xs font-medium text-[var(--color-ink)] no-underline transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
            >
              <Compass className="h-3.5 w-3.5" />
              {isMarketNative ? `Trade ${symbol} Markets` : `Search Markets (${symbol})`}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={copyVerdictLink}
              title="Copy a shareable link to this asset's edge verdict"
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[var(--color-rule-strong)] px-3.5 py-2 font-mono text-xs font-medium text-[var(--color-ink)] transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedLink ? 'Link copied' : 'Share verdict'}
            </button>
          </div>

          {/* Persisted SHA-256 confirmation strip (left-rule only, no nested box) */}
          {activeSealed && (
            <div className="fc-unseal mt-4 border-l-2 border-[var(--color-sealed)] bg-[var(--color-paper-deep)] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-sealed)]">
                  Persisted SHA-256 thesis · Turso ledger
                </span>
                <span className="font-mono text-[10px] text-[var(--color-ink-faint)]">
                  {activeSealed.capturedAt}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[var(--color-ink)]">
                <code className="break-all text-[11px] text-[var(--color-accent)]">
                  {activeSealed.hash}
                </code>
                <button
                  type="button"
                  onClick={copyHash}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[var(--color-rule)] px-2 py-1 text-[10px] text-[var(--color-ink-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                >
                  {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedHash ? 'Copied' : 'Copy hash'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Audited source receipt */}
        <div className="flex flex-col justify-between bg-[var(--color-paper-deep)] p-6 lg:col-span-5">
          {receipt ? (
            <>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-accent)]">
                    {isDirectEvidence
                      ? `Source receipt · ${symbol}`
                      : `Latest audited call · ${receipt.assetSymbol || 'Live feed'}`}
                  </span>
                  <WindowSwitch value={perfWindow} onChange={onWindowChange} />
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <TraderAvatar src={receipt.trader?.avatarUrl} name={receipt.trader?.name} size="lg" />
                  <div className="min-w-0">
                    <div className="truncate text-base font-semibold text-[var(--color-ink)]">
                      {receipt.trader?.name || 'Tracked trader'}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--color-ink-faint)]">
                      {receiptStats?.handle && <span>@{receiptStats.handle}</span>}
                      {receipt.sourcePlatform && (
                        <span>· {receipt.sourcePlatform === 'TELEGRAM' ? 'Telegram' : receipt.sourcePlatform}</span>
                      )}
                      <span>· {timeAgo(receipt.timeOfEvent || receipt.writtenAt)}</span>
                      <DirectionMark direction={receipt.direction} className="text-[11px]" />
                    </div>
                  </div>
                </div>

                {receipt.text ? (
                  <blockquote className="mt-4 border-l-2 border-[var(--color-accent)] pl-4 text-[15px] leading-6 text-[var(--color-ink)]">
                    “{receipt.text}”
                  </blockquote>
                ) : (
                  <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                    Logged {receipt.eventType || 'trade'} position at {fmtPrice(receipt.price, receipt.quoteSymbol)}.
                  </p>
                )}
              </div>

              <div className="mt-6 space-y-4 border-t border-[var(--color-rule)] pt-4">
                <WinRateGauge perf={receiptPerf} windowLabel={windowLabel} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ShareReceiptButton
                    item={{ ...receipt, assetSymbol: isDirectEvidence ? symbol : receipt.assetSymbol }}
                    perf={receiptPerf}
                    windowLabel={windowLabel}
                  />
                  {receipt.sourceUrl && (
                    <a
                      href={receipt.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--color-accent)] hover:underline"
                    >
                      Verify post <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col justify-center text-sm text-[var(--color-ink-muted)]">
              <p className="fc-kicker mb-2">Receipts</p>
              <p>Select any row below to inspect its source-linked posts and track record.</p>
            </div>
          )}
        </div>
      </div>
    </GlassPanel>
  );
}

/**
 * Open evidence-strip vitals (per design.md: passive metric summaries stay in
 * open sections rather than card containers).
 */
function VitalsStrip({ consensus, traders, feedItems, assetsResolved }) {
  const cells = [
    { icon: Radio, label: 'Consensus gaps', value: consensus },
    { icon: Users, label: 'Traders audited', value: traders },
    { icon: ShieldCheck, label: 'Feed events', value: feedItems },
    { icon: Layers, label: 'Assets resolved', value: assetsResolved },
  ];
  return (
    <div className="evidence-strip mb-8 grid grid-cols-2 divide-x divide-y divide-[var(--color-rule)] sm:grid-cols-4 sm:divide-y-0">
      {cells.map(({ icon: Icon, label, value }) => (
        <div key={label} className="px-5 py-4">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
            <Icon className="h-3 w-3 text-[var(--color-accent)]" /> {label}
          </div>
          <div className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-[var(--color-ink)] sm:text-3xl">
            <TweenNumber value={value} />
          </div>
        </div>
      ))}
    </div>
  );
}

function formatCountdown(capturedAt, days) {
  const capMs = Date.parse(capturedAt || '');
  if (!Number.isFinite(capMs)) return `${days}D pending`;
  const remainingMs = capMs + days * 24 * 60 * 60 * 1000 - Date.now();
  if (remainingMs <= 0) return `${days}D due`;
  const remDays = Math.floor(remainingMs / (24 * 60 * 60 * 1000));
  const remHours = Math.floor((remainingMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  if (remDays > 0) return `${days}D in ${remDays}d ${remHours}h`;
  return `${days}D in ${Math.max(1, remHours)}h`;
}

function WindowReconcileBadge({ label, winner, returnPct, reconciledAt, capturedAt, days }) {
  if (reconciledAt) {
    const color =
      winner === 'smart'
        ? 'var(--color-accent)'
        : winner === 'crowd'
          ? 'var(--color-breach)'
          : 'var(--color-ink-muted)';
    return (
      <span
        className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider"
        style={{ borderColor: color, color }}
      >
        {label} {winner || 'tie'}
        {returnPct != null ? ` ${fmtPct(returnPct, 1)}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-ink-faint)]">
      {formatCountdown(capturedAt, days)}
    </span>
  );
}

function SealedThesesLedger({ theses, livePriceByAssetId, onReconcile, reconciling, reconcileNote }) {
  const [copiedKey, setCopiedKey] = useState(null);
  if (!theses?.length) return null;

  const rec7 = theses.filter((t) => t.reconciled7dAt);
  const smart7 = rec7.filter((t) => t.reconciled7dWinner === 'smart').length;
  const rec30 = theses.filter((t) => t.reconciled30dAt);
  const smart30 = rec30.filter((t) => t.reconciled30dWinner === 'smart').length;

  const copy = async (hash) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedKey(hash);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {}
  };

  return (
    <Reveal>
      <section className="platform-open-section">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="fc-kicker mb-1.5">Persisted commitments · Turso ledger · 7D / 30D auto-reconciliation</p>
            <h2 className="font-display text-xl font-semibold text-[var(--color-ink)]">
              Sealed thesis receipts
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--color-ink-faint)]">
            <span>
              {rec7.length > 0
                ? `7D smart ${smart7}/${rec7.length}`
                : `7D: ${theses.length} pending`}
              {' · '}
              {rec30.length > 0
                ? `30D smart ${smart30}/${rec30.length}`
                : `30D: ${theses.length} pending`}
            </span>
            {onReconcile && (
              <button
                type="button"
                disabled={reconciling}
                onClick={onReconcile}
                className="inline-flex cursor-pointer items-center gap-1 border border-[var(--color-rule)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--color-ink-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50"
              >
                {reconciling ? 'Scoring…' : 'Reconcile due'}
              </button>
            )}
          </div>
        </div>
        {reconcileNote && (
          <p className="mb-2.5 font-mono text-[11px] text-[var(--color-ink-faint)]">
            {reconcileNote}
          </p>
        )}

        <div className="divide-y divide-[var(--color-rule)] border-y border-[var(--color-rule)]">
          {theses.slice(0, 6).map((t) => {
            const liveSpot = livePriceByAssetId[t.assetId];
            const movePct =
              liveSpot != null && t.spotPrice != null && t.spotPrice > 0
                ? ((liveSpot - t.spotPrice) / t.spotPrice) * 100
                : null;
            const smartAligned =
              movePct != null && t.smartDirection
                ? (t.smartDirection === 'long' && movePct >= 0) ||
                  (t.smartDirection === 'short' && movePct <= 0)
                : null;
            return (
              <div
                key={t.hash}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-sealed)]" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--color-ink)]">{t.symbol}</span>
                      <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                        smart
                      </span>
                      <DirectionMark direction={t.smartDirection} className="text-[11px]" />
                      <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                        vs crowd
                      </span>
                      <DirectionMark direction={t.crowdDirection} className="text-[11px]" />
                      {t.gap != null && (
                        <span className="font-mono text-[11px] tabular-nums text-[var(--color-ink-muted)]">
                          · {t.gap.toFixed(1)}pp
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2.5 font-mono text-[11px] text-[var(--color-ink-faint)]">
                      <span>sha256:{t.hash.slice(0, 14)}…</span>
                      {t.spotPrice != null && <span>sealed @ {fmtPrice(t.spotPrice)}</span>}
                      <span>{timeAgo(t.capturedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs tabular-nums">
                  {movePct != null && (
                    <span
                      style={{
                        color:
                          smartAligned === true
                            ? 'var(--color-accent)'
                            : smartAligned === false
                              ? 'var(--color-breach)'
                              : 'var(--color-ink-muted)',
                      }}
                    >
                      {fmtPct(movePct, 2)} live
                    </span>
                  )}
                  <WindowReconcileBadge
                    label="7D"
                    winner={t.reconciled7dWinner}
                    returnPct={t.reconciled7dReturnPct}
                    reconciledAt={t.reconciled7dAt}
                    capturedAt={t.capturedAt}
                    days={7}
                  />
                  <WindowReconcileBadge
                    label="30D"
                    winner={t.reconciled30dWinner}
                    returnPct={t.reconciled30dReturnPct}
                    reconciledAt={t.reconciled30dAt}
                    capturedAt={t.capturedAt}
                    days={30}
                  />
                  <button
                    type="button"
                    onClick={() => copy(t.hash)}
                    className="inline-flex cursor-pointer items-center gap-1 border border-[var(--color-rule)] px-2 py-1 text-[10px] text-[var(--color-ink-muted)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                  >
                    {copiedKey === t.hash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === t.hash ? 'Copied' : 'Hash'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </Reveal>
  );
}

function TraderAccountabilityBoard({ traderStats, avatarByTraderId, perfWindow, windowLabel, onWindowChange }) {
  const ranked = useMemo(() => {
    const entries = Object.values(traderStats || {})
      .map((s) => {
        const perf = s?.[perfWindow] || s?.d30;
        if (!perf || perf.winRatePercentage == null || (perf.positionsCount ?? 0) < 3) return null;
        return {
          ...s,
          perf,
          ret: perf.averageReturnPercentage ?? perf.medianReturnPercentage ?? 0,
        };
      })
      .filter(Boolean);

    const verified = [...entries]
      .sort((a, b) => b.perf.winRatePercentage - a.perf.winRatePercentage || b.ret - a.ret)
      .slice(0, 4);
    const faded = [...entries]
      .sort((a, b) => a.perf.winRatePercentage - b.perf.winRatePercentage || a.ret - b.ret)
      .slice(0, 4);
    return { verified, faded };
  }, [traderStats, perfWindow]);

  if (!ranked.verified.length) return null;

  const renderRow = (t, tone) => (
    <div
      key={t.traderId}
      className="flex items-center justify-between gap-3 border-t border-[var(--color-rule)] py-3"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <TraderAvatar src={avatarByTraderId[t.traderId]} name={t.displayName || t.handle} size="sm" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {t.profileUrl ? (
              <a
                href={t.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate text-sm font-semibold text-[var(--color-ink)] hover:text-[var(--color-accent)] hover:underline"
              >
                {t.displayName || t.handle || `Trader #${t.traderId}`}
              </a>
            ) : (
              <span className="truncate text-sm font-semibold text-[var(--color-ink)]">
                {t.displayName || t.handle || `Trader #${t.traderId}`}
              </span>
            )}
          </div>
          <div className="font-mono text-[11px] text-[var(--color-ink-faint)]">
            {t.perf.positionsCount} calls · {t.platform === 'TELEGRAM' ? 'TG' : t.platform || 'Feed'}
            {(() => {
              const b = t.directionBias;
              if (!b) return '';
              if (typeof b === 'string') return ` · ${b} bias`;
              if (b.label) {
                const pct = b.label === 'short' ? b.shortPercentage : b.longPercentage;
                return pct != null ? ` · ${Math.round(pct)}% ${b.label}` : ` · ${b.label} bias`;
              }
              return '';
            })()}
          </div>
        </div>
      </div>
      <div className="shrink-0 text-right font-mono tabular-nums">
        <div className="text-sm font-semibold" style={{ color: tone }}>
          {t.perf.winRatePercentage.toFixed(0)}% win
        </div>
        <div
          className="text-[11px]"
          style={{ color: t.ret >= 0 ? 'var(--color-accent)' : 'var(--color-breach)' }}
        >
          {fmtPct(t.ret)} avg
        </div>
      </div>
    </div>
  );

  return (
    <Reveal>
      <section className="platform-open-section">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="fc-kicker mb-1.5">Accountability scoreboard</p>
            <h2 className="font-display text-xl font-semibold text-[var(--color-ink)]">
              Verified callers vs sharpest fades
            </h2>
          </div>
          <WindowSwitch value={perfWindow} onChange={onWindowChange} />
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-accent)]">
                Highest accuracy · {windowLabel}
              </span>
              <span className="font-mono text-[10px] text-[var(--color-ink-faint)]">min 3 calls</span>
            </div>
            {ranked.verified.map((t) => renderRow(t, 'var(--color-accent)'))}
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-breach)]">
                Most faded · {windowLabel}
              </span>
              <span className="font-mono text-[10px] text-[var(--color-ink-faint)]">contrarian watch</span>
            </div>
            {ranked.faded.map((t) => renderRow(t, 'var(--color-breach)'))}
          </div>
        </div>
      </section>
    </Reveal>
  );
}

function AuditedTape({ receipts, traderStats, perfWindow, windowLabel, onWindowChange }) {
  if (!receipts.length) return null;
  return (
    <Reveal>
      <section className="platform-open-section">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="fc-kicker mb-1.5">Calls vs track records</p>
            <h2 className="font-display text-xl font-semibold text-[var(--color-ink)]">
              Live audited receipts
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[11px] text-[var(--color-ink-faint)] sm:inline">
              Scored window:
            </span>
            <WindowSwitch value={perfWindow} onChange={onWindowChange} />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {receipts.slice(0, 6).map((item, idx) => {
            const stats = item.trader?.id != null ? traderStats?.[item.trader.id] : null;
            const perf = stats?.[perfWindow] || stats?.d30;
            return (
              <GlassPanel
                key={`${item.assetId}-${item.trader?.id || idx}-${idx}`}
                className="flex flex-col justify-between p-5 transition-colors hover:border-[var(--color-rule-strong)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TraderAvatar src={item.trader?.avatarUrl} name={item.trader?.name} size="md" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[var(--color-ink)]">
                          {item.trader?.name || 'Trader'}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                          {item.sourcePlatform === 'TELEGRAM' ? 'TG' : item.sourcePlatform || 'Feed'} ·{' '}
                          {timeAgo(item.timeOfEvent || item.writtenAt)}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="font-mono text-xs font-semibold text-[var(--color-ink)]">
                        {item.assetSymbol}
                      </span>
                      <DirectionMark direction={item.direction} className="text-[11px]" />
                    </div>
                  </div>

                  {item.text && (
                    <p className="mt-3.5 line-clamp-3 text-sm leading-6 text-[var(--color-ink-muted)]">
                      “{item.text}”
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-3 border-t border-[var(--color-rule)] pt-3.5">
                  {perf ? (
                    <WinRateGauge perf={perf} windowLabel={windowLabel} />
                  ) : (
                    <div className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                      {windowLabel} window calibrating
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                    <ShareReceiptButton item={item} perf={perf} windowLabel={windowLabel} />
                    {item.sourceUrl && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--color-accent)] hover:underline"
                      >
                        Source <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      </section>
    </Reveal>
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
          {loading ? 'SYNCING' : live ? (stale ? 'STALE · REVALIDATING' : 'LIVE') : 'OFFLINE'}
        </span>
      </div>
      <div className="operator-pulse__metrics">
        {lastUpdated && (
          <span className="operator-pulse__quiet">updated {lastUpdated.toLocaleTimeString()}</span>
        )}
        <MagneticButton
          type="button"
          intensity={0.22}
          onClick={onRefresh}
          className="fc-chip inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Sync
        </MagneticButton>
      </div>
    </div>
  );
}

function EdgeSkeleton() {
  const bar = 'animate-pulse bg-[var(--color-paper-soft)]';
  return (
    <div aria-hidden="true">
      <GlassPanel className="mb-6 p-6">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className={`${bar} h-3 w-40`} />
            <div className={`${bar} h-12 w-48`} />
            <div className={`${bar} h-6 w-full`} />
          </div>
          <div className="space-y-4 lg:col-span-5">
            <div className={`${bar} h-3 w-36`} />
            <div className={`${bar} h-20 w-full`} />
          </div>
        </div>
      </GlassPanel>
      <p className="sr-only">Loading Centaur positioning…</p>
    </div>
  );
}

export default function EdgeBoardClient({ initialData = null, initialTheses = [], focusAssetId = null }) {
  const { mode: audienceMode } = useAudience();
  const audienceCfg = AUDIENCE_COPY[audienceMode] || AUDIENCE_COPY.analyst;
  const userChoseWindow = useRef(false);

  const [data, setData] = useState(initialData);
  const [theses, setTheses] = useState(initialTheses);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState(null);
  const [selectedAssetId, setSelectedAssetId] = useState(null);
  const [expandedAsset, setExpandedAsset] = useState(null);
  const [perfWindow, setPerfWindow] = useState(audienceCfg.defaultWindow);
  const [classFilter, setClassFilter] = useState('all');
  const [extraFeedByAsset, setExtraFeedByAsset] = useState({});
  const [extraTraderStats, setExtraTraderStats] = useState({});
  const [loadingAssetIds, setLoadingAssetIds] = useState({});
  const [sealedReceipt, setSealedReceipt] = useState(null);
  const [sealing, setSealing] = useState(false);
  const [reconcilingTheses, setReconcilingTheses] = useState(false);
  const [reconcileNote, setReconcileNote] = useState(null);
  const [verdictTrack, setVerdictTrack] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(() => (initialData ? new Date() : null));
  const [cacheAgeMs, setCacheAgeMs] = useState(initialData?.cacheAgeMs ?? null);
  const { setState: setBackdrop } = useBackdrop();

  // Sync default scoring window when user flips the header AudienceSwitcher
  // (unless they explicitly picked a custom window on this page).
  useEffect(() => {
    if (!userChoseWindow.current) {
      setPerfWindow((AUDIENCE_COPY[audienceMode] || AUDIENCE_COPY.analyst).defaultWindow);
    }
  }, [audienceMode]);

  const handleWindowChange = useCallback((next) => {
    userChoseWindow.current = true;
    setPerfWindow(next);
  }, []);

  const windowLabel = WINDOWS.find((w) => w.key === perfWindow)?.label || '30D';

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
    if (!initialData) fetchEdge(true);
    const t = setInterval(() => fetchEdge(false), POLL_MS);
    return () => clearInterval(t);
  }, [fetchEdge, initialData]);

  const mergedFeedByAsset = useMemo(
    () => ({ ...(data?.feedByAsset || {}), ...extraFeedByAsset }),
    [data?.feedByAsset, extraFeedByAsset]
  );
  const mergedTraderStats = useMemo(
    () => ({ ...(data?.traderStats || {}), ...extraTraderStats }),
    [data?.traderStats, extraTraderStats]
  );
  const verdictByAssetId = useMemo(
    () => Object.fromEntries((data?.verdicts || []).map((v) => [v.assetId, v])),
    [data?.verdicts]
  );

  const ensureAssetEvidence = useCallback(
    async (assetId) => {
      if (assetId == null) return;
      if ((data?.feedByAsset?.[assetId]?.length || 0) > 0) return;
      if (extraFeedByAsset[assetId] !== undefined) return;
      if (loadingAssetIds[assetId]) return;

      setLoadingAssetIds((prev) => ({ ...prev, [assetId]: true }));
      try {
        const res = await fetch(`/api/edge?assetId=${encodeURIComponent(assetId)}`, {
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return;
        const json = await res.json();
        setExtraFeedByAsset((prev) => ({ ...prev, [assetId]: json.items || [] }));
        if (json.traderStats) {
          setExtraTraderStats((prev) => ({ ...prev, ...json.traderStats }));
        }
      } catch {
        setExtraFeedByAsset((prev) => ({ ...prev, [assetId]: [] }));
      } finally {
        setLoadingAssetIds((prev) => ({ ...prev, [assetId]: false }));
      }
    },
    [data?.feedByAsset, extraFeedByAsset, loadingAssetIds]
  );

  // Verdict track record: aggregate hit rates over sealed, reconciled calls.
  // Independent of the board payload — DB-backed, provider-agnostic provenance.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/edge/verdicts', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.trackRecord) setVerdictTrack(json.trackRecord);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Deep link: /edge?a=<symbol> spotlights that asset's verdict on load.
  const didFocusRef = useRef(false);
  useEffect(() => {
    if (didFocusRef.current || focusAssetId == null) return;
    didFocusRef.current = true;
    setSelectedAssetId(focusAssetId);
    ensureAssetEvidence(focusAssetId);
  }, [focusAssetId, ensureAssetEvidence]);

  const allSmartRows = useMemo(() => data?.views?.smartMoney?.results || [], [data]);
  const smartRows = useMemo(() => {
    if (classFilter === 'all') return allSmartRows;
    return allSmartRows.filter((r) => normalizeAssetClass(r.asset) === classFilter);
  }, [allSmartRows, classFilter]);

  const maxGap = useMemo(
    () => allSmartRows.reduce((m, r) => Math.max(m, Math.abs(r.gap ?? 0)), 1),
    [allSmartRows]
  );

  const livePriceByAssetId = useMemo(() => {
    const map = {};
    for (const r of allSmartRows) {
      if (r.assetId != null && r.smart?.currentPrice != null) {
        map[r.assetId] = r.smart.currentPrice;
      }
    }
    return map;
  }, [allSmartRows]);

  const activeSpotlightRow = useMemo(() => {
    if (!allSmartRows.length) return null;
    if (selectedAssetId != null) {
      const match = allSmartRows.find((r) => r.assetId === selectedAssetId);
      if (match) return match;
    }
    return smartRows[0] || allSmartRows[0];
  }, [allSmartRows, smartRows, selectedAssetId]);

  const avatarByTraderId = useMemo(() => {
    const map = {};
    for (const items of Object.values(mergedFeedByAsset)) {
      for (const it of items || []) {
        if (it.trader?.id != null && it.trader?.avatarUrl && !map[it.trader.id]) {
          map[it.trader.id] = it.trader.avatarUrl;
        }
      }
    }
    return map;
  }, [mergedFeedByAsset]);

  const recentReceipts = useMemo(() => {
    const assets = data?.assets || {};
    const list = [];
    const seen = new Set();
    for (const [assetId, items] of Object.entries(mergedFeedByAsset)) {
      const asset = assets[assetId];
      for (const item of items || []) {
        const dedupeKey = item.sourceUrl || `${item.trader?.id}-${item.timeOfEvent}-${assetId}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        list.push({
          ...item,
          assetId: Number(assetId),
          assetSymbol: asset?.symbol || asset?.name || `#${assetId}`,
          hasStats: Boolean(item.trader?.id != null && mergedTraderStats[item.trader.id]?.d30),
        });
      }
    }
    list.sort((a, b) => {
      const scoreA = (a.text ? 2 : 0) + (a.hasStats ? 2 : 0) + (a.firstCall ? 1 : 0);
      const scoreB = (b.text ? 2 : 0) + (b.hasStats ? 2 : 0) + (b.firstCall ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return new Date(b.timeOfEvent || 0).getTime() - new Date(a.timeOfEvent || 0).getTime();
    });
    return list;
  }, [mergedFeedByAsset, data?.assets, mergedTraderStats]);

  const signalViews = useMemo(
    () => [
      {
        key: 'crowdFade',
        kicker: 'Contrarian',
        title: 'Crowd fade',
        hint: 'Where the crowd is crowded — and which way smart positioning leans.',
      },
      {
        key: 'earlyOpportunities',
        kicker: 'Early signal',
        title: 'Early opportunities',
        hint: 'Lightly held assets already moving in the held direction.',
      },
      {
        key: 'trending',
        kicker: 'Momentum',
        title: 'Trending positioning',
        hint: 'Assets where net open trader count is shifting fastest.',
      },
      {
        key: 'leadersBook',
        kicker: 'Leadership',
        title: "Leaders' book",
        hint: 'Assets where the top audited leader portfolios concentrate.',
      },
      {
        key: 'specialistIdeas',
        kicker: 'Specialists',
        title: 'Specialist ideas',
        hint: 'Assets where proven specialists are calling the same side.',
      },
    ],
    []
  );

  const classCounts = useMemo(() => {
    const counts = { all: 0, crypto: 0, stocks: 0, commodities: 0 };
    const seen = new Set();
    for (const row of [
      ...allSmartRows,
      ...(data?.views?.crowdFade?.results || []),
      ...(data?.views?.earlyOpportunities?.results || []),
      ...(data?.views?.trending?.results || []),
    ]) {
      if (row?.assetId == null || seen.has(row.assetId)) continue;
      seen.add(row.assetId);
      counts.all += 1;
      const cls = normalizeAssetClass(row.asset);
      if (counts[cls] != null) counts[cls] += 1;
    }
    return counts;
  }, [allSmartRows, data?.views]);

  useEffect(() => {
    if (sealedReceipt) { setBackdrop(BACKDROP_STATES.sealed); return; }
    if (loading && !data) { setBackdrop(BACKDROP_STATES.scanning); return; }
    if (error && !data) { setBackdrop(BACKDROP_STATES.breach); return; }
    if (data?.configured) { setBackdrop(BACKDROP_STATES.reconciled); return; }
    setBackdrop(BACKDROP_STATES.idle);
  }, [loading, error, data, sealedReceipt, setBackdrop]);

  const handleSelectSpotlight = useCallback(
    (assetId, e) => {
      setSelectedAssetId(assetId);
      ensureAssetEvidence(assetId);
      if (e?.clientX != null) {
        emitBackdropPulse({ x: e.clientX, y: e.clientY, state: BACKDROP_STATES.reconciled });
      }
    },
    [ensureAssetEvidence]
  );

  // Persist authoritative SHA-256 thesis commitment to Turso via POST /api/edge/thesis.
  const handleSealThesis = useCallback(async (row, evidence, e) => {
    setSealing(true);
    try {
      const res = await fetch('/api/edge/thesis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetId: row.assetId,
          symbol: row.asset?.symbol || row.asset?.name || `ASSET-${row.assetId}`,
          assetName: row.asset?.name || null,
          gap: row.gap ?? null,
          spotPrice: row.smart?.currentPrice ?? null,
          smart: row.smart || null,
          crowd: row.crowd || null,
          sourceUrls: (evidence || []).map((it) => it.sourceUrl).filter(Boolean),
        }),
      });
      const json = await res.json();
      if (res.ok && json?.thesis) {
        setSealedReceipt(json.thesis);
        setTheses((prev) => [json.thesis, ...prev.filter((t) => t.hash !== json.thesis.hash)].slice(0, 8));
        emitBackdropPulse({
          x: e?.clientX,
          y: e?.clientY,
          state: BACKDROP_STATES.sealed,
        });
      }
    } finally {
      setSealing(false);
    }
  }, []);

  const handleReconcileTheses = useCallback(async () => {
    setReconcilingTheses(true);
    setReconcileNote(null);
    try {
      const res = await fetch('/api/edge/thesis/reconcile', { method: 'POST' });
      const json = await res.json();
      if (res.ok && json?.ok) {
        const refreshed = await fetch('/api/edge/thesis', { cache: 'no-store' }).then((r) => r.json());
        if (Array.isArray(refreshed?.theses)) setTheses(refreshed.theses);
        const scored = (json.updated7d || 0) + (json.updated30d || 0);
        setReconcileNote(
          scored > 0
            ? `Scored ${json.updated7d || 0} 7D and ${json.updated30d || 0} 30D thesis window(s) from live Centaur spot.`
            : `Checked ${json.checked || 0} thesis record(s) — none have reached their 7D/30D maturity window yet.`
        );
      }
    } finally {
      setReconcilingTheses(false);
    }
  }, []);

  if (!data && loading) {
    return (
      <>
        <LiquidField />
        <AppShell title="Social Edge" subtitle={audienceCfg.subtitle}>
          <EdgeSkeleton />
        </AppShell>
      </>
    );
  }

  if (data && data.configured === false) {
    return (
      <>
        <LiquidField />
        <AppShell title="Social Edge" subtitle={audienceCfg.subtitle}>
          <GlassPanel className="p-6">
            <p className="fc-kicker mb-2">Setup</p>
            <h2 className="font-display text-lg font-semibold text-[var(--color-ink)]">
              Connect Centaur to light this up
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--color-ink-muted)]">
              Social Edge reads live trader positioning, consensus clusters and source-linked trade
              evidence from the Centaur API. Set{' '}
              <code className="bg-[var(--color-paper-soft)] px-1.5 py-0.5 font-mono text-xs text-[var(--color-ink)]">
                CENTAUR_API_KEY
              </code>{' '}
              in the environment and restart — a free key is in Centaur Settings → API Keys.
            </p>
          </GlassPanel>
        </AppShell>
      </>
    );
  }

  const live = !!data?.configured;
  const spotlightEvidence = activeSpotlightRow
    ? mergedFeedByAsset[activeSpotlightRow.assetId] || []
    : [];

  const divergenceSection = (
    <Reveal key="divergence">
      <section className="platform-open-section">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CLASS_FILTERS.map((f) => {
              const active = classFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setClassFilter(f.key)}
                  className={`cursor-pointer px-3 py-1 font-mono text-[11px] font-medium transition-colors ${
                    active
                      ? 'border border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      : 'border border-[var(--color-rule)] bg-[var(--color-paper-glass)] text-[var(--color-ink-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {f.label}
                  <span className="ml-1.5 text-[10px] opacity-70">{classCounts[f.key] ?? 0}</span>
                </button>
              );
            })}
          </div>
          {data?.views?.smartMoney?.calculationAt && (
            <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
              Centaur snapshot · {timeAgo(data.views.smartMoney.calculationAt)}
            </span>
          )}
        </div>

        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="fc-kicker mb-1.5">Positioning divergence</p>
            <h2 className="font-display text-xl font-semibold text-[var(--color-ink)]">
              Smart money vs crowd
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
            Click any row to spotlight + fetch source receipts
          </span>
        </div>

        {smartRows.length === 0 ? (
          <div className="border-y border-[var(--color-rule)] py-6 text-sm text-[var(--color-ink-muted)]">
            No smart-money divergences in this asset class right now — switch to All to view every active split.
          </div>
        ) : (
          <GlassPanel className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-sm">
              <thead>
                <tr className="border-b border-[var(--color-rule)] text-left font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-ink-faint)]">
                  <th className="py-3 pl-5 pr-4 font-medium">Asset</th>
                  <th className="px-3 py-3 font-medium">Smart side</th>
                  <th className="px-3 py-3 font-medium">Crowd side</th>
                  <th className="px-3 py-3 text-right font-medium">Gap</th>
                  <th className="px-3 py-3 text-right font-medium">Spot</th>
                  <th className="py-3 pl-3 pr-5 text-right font-medium">Receipts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-rule)]">
                {smartRows.map((row) => {
                  const asset = row.asset;
                  const verdict = verdictByAssetId[row.assetId];
                  const expanded = expandedAsset === row.assetId;
                  const isSpotlight = activeSpotlightRow?.assetId === row.assetId;
                  const evidence = mergedFeedByAsset[row.assetId] || [];
                  return (
                    <React.Fragment key={row.assetId}>
                      <tr
                        onClick={(e) => {
                          handleSelectSpotlight(row.assetId, e);
                          const nextExpanded = expanded ? null : row.assetId;
                          setExpandedAsset(nextExpanded);
                          if (nextExpanded != null) ensureAssetEvidence(row.assetId);
                        }}
                        className={`cursor-pointer transition-colors hover:bg-[var(--color-grid)] ${
                          isSpotlight ? 'bg-[var(--color-accent-quiet)]' : ''
                        }`}
                      >
                        <td
                          className={`border-l-2 py-3.5 pl-4 pr-4 ${
                            isSpotlight ? 'border-[var(--color-accent)]' : 'border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <AssetLogo src={asset?.logoUrl} symbol={asset?.symbol} />
                            <div>
                              <div className="font-semibold text-[var(--color-ink)]">
                                {asset?.symbol || asset?.name || `Asset ${row.assetId}`}
                              </div>
                              <div className="text-[11px] text-[var(--color-ink-faint)]">
                                {asset?.name}
                              </div>
                              {verdict && verdict.label !== 'NO EDGE' && (
                                <div
                                  className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em]"
                                  style={{
                                    color:
                                      verdict.side === 'long'
                                        ? 'var(--color-accent)'
                                        : 'var(--color-breach)',
                                  }}
                                >
                                  {verdict.label} {verdict.side} · {verdict.score > 0 ? '+' : ''}
                                  {verdict.score}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          <SideStat side={row.smart} />
                        </td>
                        <td className="px-3 py-3.5">
                          <SideStat side={row.crowd} />
                        </td>
                        <td className="px-3 py-3.5">
                          <GapBar gap={row.gap} maxGap={maxGap} />
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                          {fmtPrice(row.smart?.currentPrice, null)}
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-ink-muted)]">
                            {evidence.length > 0 ? (
                              <span className="text-[var(--color-accent)]">
                                {evidence.length} {evidence.length === 1 ? 'post' : 'posts'}
                              </span>
                            ) : (
                              <span>inspect</span>
                            )}
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                                expanded ? 'rotate-180 text-[var(--color-accent)]' : ''
                              }`}
                            />
                          </span>
                        </td>
                      </tr>
                      {expanded && (
                        <tr>
                          <td colSpan={6} className="p-0">
                            <EvidenceList
                              items={evidence}
                              traderStats={mergedTraderStats}
                              perfWindow={perfWindow}
                              windowLabel={windowLabel}
                              loadingEvidence={Boolean(loadingAssetIds[row.assetId])}
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </GlassPanel>
        )}
      </section>
    </Reveal>
  );

  const receiptsSection = (
    <AuditedTape
      key="receipts"
      receipts={recentReceipts}
      traderStats={mergedTraderStats}
      perfWindow={perfWindow}
      windowLabel={windowLabel}
      onWindowChange={handleWindowChange}
    />
  );

  const accountabilitySection = (
    <TraderAccountabilityBoard
      key="accountability"
      traderStats={mergedTraderStats}
      avatarByTraderId={avatarByTraderId}
      perfWindow={perfWindow}
      windowLabel={windowLabel}
      onWindowChange={handleWindowChange}
    />
  );

  const thesesSection = (
    <SealedThesesLedger
      key="theses"
      theses={theses}
      livePriceByAssetId={livePriceByAssetId}
      onReconcile={handleReconcileTheses}
      reconciling={reconcilingTheses}
      reconcileNote={reconcileNote}
    />
  );

  // Audience-aware section ordering (mirrors SearchLanding & ProofTheatre):
  // - allocator: accountability & persisted commitments first
  // - operator : divergence board & persisted thesis ledger first
  // - analyst  : divergence board & audited source receipts first
  const orderedSections =
    audienceMode === 'allocator'
      ? [accountabilitySection, thesesSection, divergenceSection, receiptsSection]
      : audienceMode === 'operator'
        ? [divergenceSection, thesesSection, receiptsSection, accountabilitySection]
        : [divergenceSection, receiptsSection, accountabilitySection, thesesSection];

  return (
    <>
      <LiquidField />
      <AppShell
        title="Social Edge"
        subtitle={audienceCfg.subtitle}
        actions={
          <PulseStrip
            live={live}
            loading={loading}
            lastUpdated={lastUpdated}
            cacheAgeMs={cacheAgeMs}
            onRefresh={(e) => {
              emitBackdropPulse({ x: e?.clientX, y: e?.clientY, state: BACKDROP_STATES.scanning });
              fetchEdge(false);
            }}
          />
        }
      >
        {error && (
          <div
            className="fc-status mb-5 inline-flex items-center gap-2 px-3 py-1.5 text-[11px]"
            style={{
              color: 'var(--color-breach)',
              background: 'color-mix(in oklab, var(--color-breach) 10%, transparent)',
            }}
          >
            {error}
          </div>
        )}

        {/* Provider + surface nav strip */}
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {data?.provider && data.provider !== 'centaur' && (
            <span
              className="fc-kicker inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px]"
              style={{
                color: 'var(--color-warn, #fbbf24)',
                background: 'color-mix(in oklab, var(--color-warn, #fbbf24) 12%, transparent)',
              }}
              title={data.preview ? 'Static snapshot — no live provider key configured' : 'Live fallback provider'}
            >
              {data.preview ? 'preview data' : `${data.provider} provider`}
            </span>
          )}
          <Link
            href="/edge/pod"
            className="fc-kicker inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] opacity-80 transition hover:opacity-100"
            style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 15%, transparent)' }}
          >
            <Users size={11} /> Trader Pods
          </Link>
          <Link
            href="/edge/curve"
            className="fc-kicker inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] opacity-80 transition hover:opacity-100"
            style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 15%, transparent)' }}
          >
            <TrendingUp size={11} /> Basket Equity
          </Link>
        </div>

        {/* Lead divergence hero stage — only when the provider decomposes
            smart money vs crowd (Centaur). Synthesized fallback views lack
            that decomposition, and an empty tension instrument reads as
            broken rather than absent, so we drop the stage honestly. */}
        {activeSpotlightRow?.smart && (
        <LeadDivergenceStage
          row={activeSpotlightRow}
          smartRows={allSmartRows}
          selectedId={activeSpotlightRow?.assetId}
          onSelect={handleSelectSpotlight}
          evidence={spotlightEvidence}
          fallbackReceipt={recentReceipts[0] || null}
          traderStats={mergedTraderStats}
          perfWindow={perfWindow}
          windowLabel={windowLabel}
          onWindowChange={handleWindowChange}
          sealedReceipt={sealedReceipt}
          sealing={sealing}
          onSealThesis={handleSealThesis}
          verdict={activeSpotlightRow ? verdictByAssetId[activeSpotlightRow.assetId] : null}
          trackRecord={verdictTrack}
        />
        )}

        {/* Open evidence-strip vitals */}
        <VitalsStrip
          consensus={allSmartRows.length}
          traders={Object.keys(mergedTraderStats).length}
          feedItems={data?.meta?.feedItems ?? 0}
          assetsResolved={data?.meta?.assetsResolved ?? 0}
        />

        {/* Audience-ordered core workbench sections */}
        {orderedSections}

        {/* Live theses — Centaur's deliberative layer */}
        {(data?.views?.theses?.results || []).length > 0 && (
          <Reveal>
            <GlassPanel className="mb-6 p-5">
              <p className="fc-kicker mb-1.5">Thesis layer</p>
              <h3 className="font-display text-base font-semibold text-[var(--color-ink)]">
                Live theses backing the tape
              </h3>
              <p className="mb-4 mt-1 text-xs leading-5 text-[var(--color-ink-faint)]">
                Slow-moving, multi-backer arguments — heavier evidence than any single call.
              </p>
              <div className="grid gap-2 md:grid-cols-2">
                {(data.views.theses.results || [])
                  .slice()
                  .sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0))
                  .slice(0, 6)
                  .map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border p-3"
                      style={{ borderColor: 'color-mix(in oklab, var(--color-ink) 10%, transparent)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--color-ink)]">
                          {t.asset?.symbol || t.asset?.name || `Asset ${t.assetId}`}
                        </span>
                        <DirectionMark direction={t.side} className="shrink-0 text-[11px]" />
                      </div>
                      <div className="mt-1 text-xs font-medium text-[var(--color-ink)]">{t.title}</div>
                      {t.statement && (
                        <div className="mt-1 line-clamp-2 text-[11px] leading-4 text-[var(--color-ink-faint)]">
                          {t.statement}
                        </div>
                      )}
                      <div className="fc-kicker mt-2 opacity-60">
                        {t.backerCount != null ? `${t.backerCount} backers` : ''}
                        {t.horizon ? ` · ${t.horizon}` : ''}
                        {t.category ? ` · ${t.category}` : ''}
                      </div>
                    </div>
                  ))}
              </div>
            </GlassPanel>
          </Reveal>
        )}

        {/* Secondary Centaur signal views */}
        <div className="mt-2 grid gap-6 lg:grid-cols-3">
          {signalViews.map(({ key, kicker, title, hint }) => {
            const payload = data?.views?.[key];
            const rawRows = payload?.results || [];
            const rows =
              classFilter === 'all'
                ? rawRows
                : rawRows.filter((r) => normalizeAssetClass(r.asset) === classFilter);
            return (
              <Reveal key={key}>
                <GlassPanel className="h-full p-5">
                  <p className="fc-kicker mb-1.5">{kicker}</p>
                  <h3 className="font-display text-base font-semibold text-[var(--color-ink)]">
                    {title}
                  </h3>
                  <p className="mb-4 mt-1 text-xs leading-5 text-[var(--color-ink-faint)]">
                    {hint}
                  </p>
                  <div>
                    {rows.length === 0 && (
                      <div className="border-t border-[var(--color-rule)] py-4 text-xs text-[var(--color-ink-faint)]">
                        Nothing qualifying in this filter right now.
                      </div>
                    )}
                    {rows.slice(0, 6).map((row, i) => {
                      const asset = row.asset;
                      const expandedKey = `sig-${key}-${row.assetId}-${i}`;
                      const expanded = expandedAsset === expandedKey;
                      const dir = row.fadeDirection || row.direction;
                      const movePct = row.movementPercent ?? row.openReturnPercent;
                      const evidence = mergedFeedByAsset[row.assetId] || [];
                      return (
                        <div key={`${row.assetId}-${i}`} className="border-t border-[var(--color-rule)]">
                          <button
                            type="button"
                            onClick={(e) => {
                              emitBackdropPulse({ x: e.clientX, y: e.clientY });
                              const nextExpanded = expanded ? null : expandedKey;
                              setExpandedAsset(nextExpanded);
                              if (nextExpanded) ensureAssetEvidence(row.assetId);
                            }}
                            className="fc-market-row flex w-full cursor-pointer items-center justify-between gap-2 py-3 text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-semibold text-[var(--color-ink)]">
                                  {asset?.symbol || asset?.name || `Asset ${row.assetId}`}
                                </span>
                                {evidence.length > 0 && (
                                  <span className="font-mono text-[10px] text-[var(--color-accent)]">
                                    · {evidence.length}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--color-ink-faint)]">
                                {row.traderCount != null ? `${row.traderCount} traders` : ''}
                                {movePct != null
                                  ? `${row.traderCount != null ? ' · ' : ''}${fmtPct(movePct)}`
                                  : ''}
                              </div>
                            </div>
                            <DirectionMark direction={dir} className="shrink-0 text-xs" />
                          </button>
                          {expanded && (
                            <EvidenceList
                              items={evidence}
                              traderStats={mergedTraderStats}
                              perfWindow={perfWindow}
                              windowLabel={windowLabel}
                              loadingEvidence={Boolean(loadingAssetIds[row.assetId])}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </GlassPanel>
              </Reveal>
            );
          })}
        </div>

        <footer className="platform-footer mt-12 px-1 py-5 text-center">
          <p className="font-mono text-[11px] leading-5 text-[var(--color-ink-faint)]">
            Built for the{' '}
            <a
              href="https://www.centaur.io/campaigns/builder-challenge"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--color-accent)] underline"
            >
              Centaur Builder Challenge
            </a>{' '}
            · data via{' '}
            <a
              href="https://www.centaur.io"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--color-accent)] underline"
            >
              Centaur
            </a>{' '}
            Position Intelligence · positioning reflects self-reported public trades, not complete records.
          </p>
        </footer>
      </AppShell>
    </>
  );
}
