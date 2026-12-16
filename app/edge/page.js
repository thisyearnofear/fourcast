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
  ArrowUpRight,
  ChevronDown,
  Layers,
} from 'lucide-react';
import { AppShell } from '@/app/components/PageNav';
import LiquidField from '@/components/LiquidField';
import GlassPanel from '@/components/ui/GlassPanel';
import MagneticButton from '@/components/ui/MagneticButton';
import TweenNumber from '@/components/motion/TweenNumber';
import Reveal from '@/components/motion/Reveal';
import { useBackdrop, BACKDROP_STATES, emitBackdropPulse } from '@/components/BackdropProvider';

const POLL_MS = 60_000;

function fmtPct(value, digits = 1) {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function fmtPrice(value, quote) {
  if (value == null) return '—';
  const digits = Math.abs(value) < 1 ? 4 : Math.abs(value) < 100 ? 2 : 2;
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

function WinRateGauge({ d30, compact = false }) {
  if (!d30 || d30.winRatePercentage == null) return null;
  const wr = Math.max(0, Math.min(100, d30.winRatePercentage));
  const tone =
    wr >= 50
      ? 'var(--color-accent)'
      : wr >= 40
        ? 'var(--color-sealed)'
        : 'var(--color-breach)';
  const ret = d30.averageReturnPercentage ?? d30.medianReturnPercentage;

  if (compact) {
    return (
      <span
        className="inline-flex items-center gap-2 border border-[var(--color-rule)] bg-[var(--color-paper-deep)] px-2 py-0.5 font-mono text-[11px] tabular-nums"
        title="Centaur-scored 30-day verified track record"
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone }} />
        <span style={{ color: tone }} className="font-semibold">
          {wr.toFixed(0)}% win
        </span>
        {ret != null && (
          <span className="text-[var(--color-ink-muted)]">{fmtPct(ret)} avg</span>
        )}
        {d30.positionsCount != null && (
          <span className="text-[var(--color-ink-faint)]">({d30.positionsCount})</span>
        )}
      </span>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 font-mono text-[11px] tabular-nums">
        <span className="uppercase tracking-[0.12em] text-[var(--color-ink-faint)]">
          Audited 30D{d30.positionsCount != null ? ` · ${d30.positionsCount} calls` : ''}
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

/**
 * Opposing tension instrument — visualizes Smart Money vs Crowd pulling
 * against a center zero-axis. Uses live open-return magnitude (or net% when
 * quote is unavailable) so divergence reads physically, not as raw digits.
 */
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
      <div className="grid grid-cols-[1fr_2px_1fr] items-center gap-0 bg-[var(--color-paper-deep)] p-1.5 border border-[var(--color-rule)]">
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

function EvidenceList({ items, traderStats }) {
  const rows = items || [];
  if (rows.length === 0) {
    return (
      <div className="fc-unseal border-l-2 border-[var(--color-accent)] bg-[var(--color-paper-deep)] px-5 py-4 text-xs text-[var(--color-ink-muted)]">
        No source posts cached in the current 60-event feed window for this asset yet — positioning is aggregated from active open positions.
      </div>
    );
  }
  return (
    <div className="fc-unseal border-l-2 border-[var(--color-accent)] bg-[var(--color-paper-deep)]">
      {rows.map((item, i) => {
        const stats = item.trader.id != null ? traderStats?.[item.trader.id] : null;
        const d30 = stats?.d30;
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
              {item.price != null && (
                <span className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                  @ {fmtPrice(item.price, item.quoteSymbol)}
                </span>
              )}
              <WinRateGauge d30={d30} compact />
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
}) {
  if (!row) return null;
  const asset = row.asset;
  const receipt = evidence?.[0] || fallbackReceipt || null;
  const isDirectEvidence = Boolean(evidence?.[0]);
  const receiptStats =
    receipt?.trader?.id != null ? traderStats?.[receipt.trader.id] : null;

  return (
    <GlassPanel className="mb-6 overflow-hidden">
      {/* Top rail — switcher for top divergences */}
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
                className={`px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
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

      {/* Main split stage */}
      <div className="grid divide-y divide-[var(--color-rule)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Editorial asset & opposing force readout */}
        <div className="p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <AssetLogo src={asset?.logoUrl} symbol={asset?.symbol} />
                <h2 className="font-display text-4xl font-semibold leading-none tracking-tight text-[var(--color-ink)] sm:text-5xl">
                  {asset?.symbol || asset?.name || `Asset ${row.assetId}`}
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

          {/* Head-to-head split readouts */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="border border-[var(--color-rule)] bg-[var(--color-paper-deep)] p-4">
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

            <div className="border border-[var(--color-rule)] bg-[var(--color-paper-deep)] p-4">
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
        </div>

        {/* Right: Audited source receipt */}
        <div className="flex flex-col justify-between bg-[var(--color-paper-deep)] p-6 lg:col-span-5">
          {receipt ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--color-accent)]">
                    {isDirectEvidence
                      ? `Source receipt · ${asset?.symbol || 'Asset'}`
                      : `Latest audited call · ${receipt.assetSymbol || 'Live feed'}`}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                    {timeAgo(receipt.timeOfEvent || receipt.writtenAt)}
                  </span>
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
                <WinRateGauge d30={receiptStats?.d30} />
                <div className="flex items-center justify-between gap-2">
                  {receipt.price != null ? (
                    <span className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                      Entry {fmtPrice(receipt.price, receipt.quoteSymbol)}
                    </span>
                  ) : (
                    <span />
                  )}
                  {receipt.sourceUrl && (
                    <a
                      href={receipt.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--color-accent)] hover:underline"
                    >
                      Verify original post <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col justify-center text-sm text-[var(--color-ink-muted)]">
              <p className="fc-kicker mb-2">Receipts</p>
              <p>Select any row below to inspect its source-linked posts and 30D track record.</p>
            </div>
          )}
        </div>
      </div>
    </GlassPanel>
  );
}

function VitalsStrip({ consensus, traders, feedItems, assetsResolved }) {
  const cells = [
    { icon: Radio, label: 'Consensus gaps', value: consensus },
    { icon: Users, label: 'Traders audited', value: traders },
    { icon: ShieldCheck, label: 'Feed events', value: feedItems },
    { icon: Layers, label: 'Assets resolved', value: assetsResolved },
  ];
  return (
    <GlassPanel className="mb-8 grid grid-cols-2 divide-x divide-y divide-[var(--color-rule)] sm:grid-cols-4 sm:divide-y-0">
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
    </GlassPanel>
  );
}

function AuditedTape({ receipts, traderStats }) {
  if (!receipts.length) return null;
  return (
    <Reveal>
      <section className="platform-open-section">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="fc-kicker mb-1.5">Calls vs track records</p>
            <h2 className="font-display text-xl font-semibold text-[var(--color-ink)]">
              Live audited receipts
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
            Every post scored against 30D history
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {receipts.slice(0, 6).map((item, idx) => {
            const stats = item.trader?.id != null ? traderStats?.[item.trader.id] : null;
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
                  {stats?.d30 ? (
                    <WinRateGauge d30={stats.d30} />
                  ) : (
                    <div className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                      30D window calibrating
                    </div>
                  )}
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="tabular-nums text-[var(--color-ink-faint)]">
                      {item.price != null ? fmtPrice(item.price, item.quoteSymbol) : item.eventType || 'call'}
                    </span>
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
            <div className="grid grid-cols-2 gap-4">
              <div className={`${bar} h-24 w-full`} />
              <div className={`${bar} h-24 w-full`} />
            </div>
          </div>
          <div className="space-y-4 lg:col-span-5">
            <div className={`${bar} h-3 w-36`} />
            <div className={`${bar} h-11 w-48`} />
            <div className={`${bar} h-20 w-full`} />
            <div className={`${bar} h-4 w-full`} />
          </div>
        </div>
      </GlassPanel>
      <GlassPanel className="mb-8 grid grid-cols-2 divide-x divide-[var(--color-rule)] sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-5">
            <div className={`${bar} h-3 w-24`} />
            <div className={`${bar} mt-3 h-7 w-16`} />
          </div>
        ))}
      </GlassPanel>
      <p className="sr-only">Loading Centaur positioning…</p>
    </div>
  );
}

export default function EdgePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedAssetId, setSelectedAssetId] = useState(null);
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
  const maxGap = useMemo(
    () => smartRows.reduce((m, r) => Math.max(m, Math.abs(r.gap ?? 0)), 1),
    [smartRows]
  );

  // Default spotlight to the top divergence once loaded.
  const activeSpotlightRow = useMemo(() => {
    if (!smartRows.length) return null;
    if (selectedAssetId != null) {
      const match = smartRows.find((r) => r.assetId === selectedAssetId);
      if (match) return match;
    }
    return smartRows[0];
  }, [smartRows, selectedAssetId]);

  // Flatten source-linked feed items across assets, prioritizing items that have
  // both verbatim post text and a scored 30D track record.
  const recentReceipts = useMemo(() => {
    const fba = data?.feedByAsset || {};
    const assets = data?.assets || {};
    const stats = data?.traderStats || {};
    const list = [];
    const seen = new Set();
    for (const [assetId, items] of Object.entries(fba)) {
      const asset = assets[assetId];
      for (const item of items || []) {
        const dedupeKey = item.sourceUrl || `${item.trader?.id}-${item.timeOfEvent}-${assetId}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        list.push({
          ...item,
          assetId: Number(assetId),
          assetSymbol: asset?.symbol || asset?.name || `#${assetId}`,
          hasStats: Boolean(item.trader?.id != null && stats[item.trader.id]?.d30),
        });
      }
    }
    list.sort((a, b) => {
      const scoreA = (a.text ? 2 : 0) + (a.hasStats ? 2 : 0);
      const scoreB = (b.text ? 2 : 0) + (b.hasStats ? 2 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return new Date(b.timeOfEvent || 0).getTime() - new Date(a.timeOfEvent || 0).getTime();
    });
    return list;
  }, [data]);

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
    ],
    []
  );

  // Backdrop state mirrors the live feed lifecycle.
  useEffect(() => {
    if (loading && !data) { setBackdrop(BACKDROP_STATES.scanning); return; }
    if (error && !data) { setBackdrop(BACKDROP_STATES.breach); return; }
    if (data?.configured) { setBackdrop(BACKDROP_STATES.reconciled); return; }
    setBackdrop(BACKDROP_STATES.idle);
  }, [loading, error, data, setBackdrop]);

  const handleSelectSpotlight = useCallback((assetId, e) => {
    setSelectedAssetId(assetId);
    if (e?.clientX != null) {
      emitBackdropPulse({ x: e.clientX, y: e.clientY, state: BACKDROP_STATES.reconciled });
    }
  }, []);

  if (!data && loading) {
    return (
      <>
        <LiquidField />
        <AppShell title="Social Edge" subtitle="Smart money vs the crowd — every call traced to a source post.">
          <EdgeSkeleton />
        </AppShell>
      </>
    );
  }

  if (data && data.configured === false) {
    return (
      <>
        <LiquidField />
        <AppShell title="Social Edge" subtitle="Smart money vs the crowd — every call traced to a source post.">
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
    ? data?.feedByAsset?.[activeSpotlightRow.assetId] || []
    : [];

  return (
    <>
      <LiquidField />
      <AppShell
        title="Social Edge"
        subtitle="Smart money vs the crowd — every call traced to its source post and 30D track record."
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

        {/* Lead divergence hero stage */}
        <LeadDivergenceStage
          row={activeSpotlightRow}
          smartRows={smartRows}
          selectedId={activeSpotlightRow?.assetId}
          onSelect={handleSelectSpotlight}
          evidence={spotlightEvidence}
          fallbackReceipt={recentReceipts[0] || null}
          traderStats={data?.traderStats}
        />

        {/* Board vitals — live TweenNumber counters */}
        <VitalsStrip
          consensus={smartRows.length}
          traders={Object.keys(data?.traderStats || {}).length}
          feedItems={data?.meta?.feedItems ?? 0}
          assetsResolved={data?.meta?.assetsResolved ?? 0}
        />

        {/* Smart money vs crowd — interactive divergence board */}
        <Reveal>
          <section className="platform-open-section">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="fc-kicker mb-1.5">Positioning divergence</p>
                <h2 className="font-display text-xl font-semibold text-[var(--color-ink)]">
                  Smart money vs crowd
                </h2>
              </div>
              {data?.views?.smartMoney?.calculationAt && (
                <span className="font-mono text-[11px] text-[var(--color-ink-faint)]">
                  calculated {timeAgo(data.views.smartMoney.calculationAt)}
                </span>
              )}
            </div>
            <p className="mb-4 max-w-2xl text-xs leading-5 text-[var(--color-ink-muted)]">
              Smart side = top leaders + same-asset specialists; crowd = the rest of eligible tracked
              traders. Click any row to load it into the spotlight and unseal its source posts.
            </p>

            {smartRows.length === 0 ? (
              <GlassPanel className="p-6 text-sm text-[var(--color-ink-muted)]">
                No qualifying smart-money divergences right now — the next Centaur calculation cycle may surface one.
              </GlassPanel>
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
                      const expanded = expandedAsset === row.assetId;
                      const isSpotlight = activeSpotlightRow?.assetId === row.assetId;
                      const evidence = data.feedByAsset?.[row.assetId] || [];
                      return (
                        <React.Fragment key={row.assetId}>
                          <tr
                            onClick={(e) => {
                              handleSelectSpotlight(row.assetId, e);
                              setExpandedAsset(expanded ? null : row.assetId);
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
                                <EvidenceList items={evidence} traderStats={data.traderStats} />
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

        {/* Live audited calls — brings the video's "calls vs track records" into the product */}
        <AuditedTape receipts={recentReceipts} traderStats={data?.traderStats} />

        {/* Secondary Centaur signal views */}
        <div className="mt-2 grid gap-6 lg:grid-cols-3">
          {signalViews.map(({ key, kicker, title, hint }) => {
            const payload = data?.views?.[key];
            const rows = payload?.results || [];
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
                        Nothing qualifying right now.
                      </div>
                    )}
                    {rows.slice(0, 6).map((row, i) => {
                      const asset = row.asset;
                      const expanded = expandedAsset === `sig-${key}-${row.assetId}-${i}`;
                      const dir = row.fadeDirection || row.direction;
                      const movePct = row.movementPercent ?? row.openReturnPercent;
                      const evidence = data.feedByAsset?.[row.assetId] || [];
                      return (
                        <div key={`${row.assetId}-${i}`} className="border-t border-[var(--color-rule)]">
                          <button
                            type="button"
                            onClick={(e) => {
                              emitBackdropPulse({ x: e.clientX, y: e.clientY });
                              setExpandedAsset(expanded ? null : `sig-${key}-${row.assetId}-${i}`);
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
                            <EvidenceList items={evidence} traderStats={data.traderStats} />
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
