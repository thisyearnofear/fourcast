'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, ChevronDown, Database, Fingerprint, Lock, ShieldCheck, X } from 'lucide-react';
import { AUDIENCE_META, useAudience } from '@/hooks/useAudience';
import ShareReceiptButton from '@/components/ShareReceiptButton';
import ReceiptCall from '@/components/ReceiptCall';

/* --------------------------------------------------------------------------
   Proof Theatre — the final act of a decision, not a sports-data utility.

   Given a selected fixture, this panel renders the vertical evidence
   timeline that makes the on-chain distinction obvious:

     1. Pre-match evidence and consensus odds
     2. Seeded simulation output
     3. Versioned policy gates (including failures)
     4. Immutable decision receipt
     5. TxLINE Merkle proof + Solana validation
     6. Escrow settlement effect verification (Solana devnet match-escrow)
     7. Reconciliation: decision quality, policy adherence, calibration

   Composed entirely from /api/txline/verify (including its canonical
   decision-evidence-timeline/v1 payload) — no parallel data model.
   -------------------------------------------------------------------------- */

const SAMPLE_DEVNET_SETTLEMENT_TX =
  '4UE3YM9xQHVRSxfGecAfs82h56k4hH6LevHCM5KMygJ2Vd4apzACSByPJfyUt6LaqtUgUZR7L96wntrGwSJYTPzX';

// Maps audience dossierLead to the matching ProofTheatre stage index.
// evidence → 01, decision/policy → 03, verification → 05, timing/reconcile → 07.
const LEAD_STAGE = {
  evidence: '01',
  decision: '03',
  policy: '03',
  verification: '05',
  timing: '07',
};

const TIMELINE_STATE_STYLE = {
  complete: {
    border: 'var(--mc-reconciled)',
    color: 'var(--mc-reconciled)',
    label: 'complete',
  },
  partial: {
    border: 'var(--mc-sealed)',
    color: 'var(--mc-sealed)',
    label: 'partial',
  },
  pending: {
    border: 'var(--mc-evidence)',
    color: 'var(--mc-evidence)',
    label: 'pending',
  },
  failed: {
    border: 'var(--mc-breach)',
    color: 'var(--mc-breach)',
    label: 'failed',
  },
  missing: {
    border: 'var(--mc-rule-strong)',
    color: 'var(--color-ink-faint)',
    label: 'missing',
  },
  not_applicable: {
    border: 'var(--mc-rule)',
    color: 'var(--color-ink-faint)',
    label: 'n/a',
  },
};

function formatTime(value) {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('en', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
      timeZoneName: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function pct(p) {
  if (p == null || !Number.isFinite(p)) return '—';
  return `${(p * 100).toFixed(1)}%`;
}

function shortAddr(value) {
  if (!value || value.length <= 12) return value || '—';
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

export function ProofTheatre({ fixture, onClose }) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [settlementTx, setSettlementTx] = useState('');
  const [settlementInput, setSettlementInput] = useState('');
  const [verifyingSettlement, setVerifyingSettlement] = useState(false);
  const { mode } = useAudience();
  const leadStage = LEAD_STAGE[AUDIENCE_META[mode]?.dossierLead ?? 'decision'] ?? '03';
  const [call, setCall] = useState(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tx = params.get('settlementTx') || '';
    if (tx) {
      setSettlementTx(tx);
      setSettlementInput(tx);
    }
  }, []);

  const [openStages, setOpenStages] = useState(() => new Set([leadStage]));
  const toggleStage = useCallback((index) => {
    setOpenStages((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const stageKeys = ['01', '02', '03', '04', '05', '06', '07'];
  const openIndexList = stageKeys.filter((k) => openStages.has(k)).map((k) => stageKeys.indexOf(k));
  const maxOpenIndex = openIndexList.length ? Math.max(...openIndexList) : -1;
  const spineFill = maxOpenIndex >= 0 ? (maxOpenIndex + 1) / stageKeys.length : 0;

  const load = useCallback(async (txOverride = undefined) => {
    if (!fixture?.id) return;
    const activeTx = txOverride !== undefined ? txOverride : settlementTx;
    const isRefetch = txOverride !== undefined;
    if (isRefetch) setVerifyingSettlement(true);
    try {
      const qs = new URLSearchParams({ fixtureId: String(fixture.id) });
      if (activeTx) qs.set('settlementTx', activeTx);
      const res = await fetch(`/api/txline/verify?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Verification unavailable');
      setState({ loading: false, data, error: null });
    } catch (error) {
      setState({ loading: false, data: null, error: error.message });
    } finally {
      if (isRefetch) setVerifyingSettlement(false);
    }
  }, [fixture?.id, settlementTx]);

  useEffect(() => { load(); }, [load]);

  const handleVerifySettlement = useCallback((txSig) => {
    const clean = (txSig || '').trim();
    setSettlementInput(clean);
    setSettlementTx(clean);
    setOpenStages((prev) => new Set([...prev, '06']));
    load(clean);
  }, [load]);

  const receipt = state.data?.receipt || {};
  const decision = receipt.decision || {};
  const simulation = receipt.simulation || {};
  const forecast = receipt.decisions?.[0]?.forecast || {};
  const integrity = receipt.integrity || {};
  const reconciliation = state.data?.reconciliation || {};
  const verification = state.data?.verification || {};
  const settlementVerification = state.data?.settlementVerification || null;
  const timeline = state.data?.evidenceTimeline || null;
  const timelineStages = timeline?.stages || [];
  const timelineGaps = timeline?.gaps || [];
  const settlementStage = timelineStages.find((s) => s.id === 'settlement') || null;
  const proof = state.data?.proof || {};
  const outcome = reconciliation.outcome || {};
  const comparison = reconciliation.decisionVsOutcome || {};
  const adherence = reconciliation.adherence || {};
  const recIntegrity = reconciliation.integrity || {};

  const verdict = (decision.verdict || 'REVIEW').toUpperCase();
  const reconciled = reconciliation.status === 'reconciled';
  const completeStagesCount = timelineStages.filter((s) => s.state === 'complete').length;

  const settlementColor =
    settlementStage?.state === 'complete'
      ? 'var(--mc-reconciled)'
      : settlementStage?.state === 'failed'
        ? 'var(--mc-breach)'
        : 'var(--mc-sealed)';

  const stages = [
    { key: 'evidence', label: 'Pre-match evidence', detail: 'TxLINE consensus + cross-venue prices recorded pre-match' },
    { key: 'simulation', label: 'Seeded simulation', detail: 'Monte Carlo over the agent fair probability' },
    { key: 'policy', label: 'Versioned policy gates', detail: 'every gate must clear before capital moves' },
    { key: 'receipt', label: 'Immutable decision receipt', detail: 'evidence + policy + simulation bound into one hash' },
    { key: 'proof', label: 'TxLINE Merkle proof + Solana validation', detail: 'on-chain anchor of the finalised stat' },
    { key: 'settlement', label: 'Escrow settlement effect', detail: 'independent Solana match-escrow & txoracle CPI verification' },
    { key: 'reconcile', label: 'Reconciliation', detail: 'decision quality, policy adherence, calibration' },
  ];

  return (
    <section className="mc-panel relative overflow-hidden" aria-labelledby="proof-theatre-heading">
      <div className="pointer-events-none absolute inset-0 mc-grid--sparse opacity-[0.3]" aria-hidden="true" />

      {/* Header */}
      <div className="relative flex flex-wrap items-start justify-between gap-3 border-b border-[var(--mc-rule)] px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <span className="mc-kicker">Decision receipt · {fixture?.id}</span>
          <h2 id="proof-theatre-heading" className="fc-display mt-2 font-display text-xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-2xl">
            {fixture ? `${fixture.home?.name} v ${fixture.away?.name}` : 'Selected fixture'}
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-[var(--color-ink-faint)]">
            Sealed evidence → independently verifiable outcome. Recompute the receipt — don&apos;t trust a chart.
          </p>
          <ReceiptCall fixtureId={fixture?.id} onVote={setCall} />
        </div>
        <div className="flex shrink-0 items-start gap-2">
          {!state.loading && !state.error && (
            <ShareReceiptButton
              fixtureId={fixture?.id}
              home={fixture?.home?.name}
              away={fixture?.away?.name}
              verdict={verdict}
              score={outcome?.homeScore != null ? `${outcome.homeScore}–${outcome.awayScore}` : null}
              receiptHash={integrity?.contentHash || outcome?.proofRef?.receiptHash}
              call={call}
              label="Share proof chain"
            />
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center border border-[var(--mc-rule)] text-[var(--color-ink-faint)] transition hover:border-[var(--mc-rule-strong)] hover:text-[var(--color-ink)]"
              aria-label="Close proof theatre"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Canonical Evidence Timeline Strip (decision-evidence-timeline/v1) */}
      {!state.loading && !state.error && timeline && (
        <div className="relative border-b border-[var(--mc-rule)] bg-[var(--color-paper-deep)]/60 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="uppercase tracking-wider text-[var(--color-ink-muted)]">
                {timeline.schemaVersion}
              </span>
              <span className="text-[var(--color-ink-faint)]">·</span>
              <span className="text-[var(--mc-reconciled)]">
                {completeStagesCount}/{timelineStages.length} verified
              </span>
              <span className="text-[var(--color-ink-faint)]">·</span>
              <span className={timelineGaps.length > 0 ? 'text-[var(--mc-sealed)]' : 'text-[var(--mc-reconciled)]'}>
                {timelineGaps.length === 0 ? '0 visible gaps' : `${timelineGaps.length} visible ${timelineGaps.length === 1 ? 'gap' : 'gaps'}`}
              </span>
            </div>
            <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--color-ink-faint)]">
              absence stays visible
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" role="list" aria-label="Canonical evidence timeline stages">
            {timelineStages.map((item) => {
              const st = TIMELINE_STATE_STYLE[item.state] || TIMELINE_STATE_STYLE.missing;
              return (
                <span
                  key={item.id}
                  role="listitem"
                  title={item.summary}
                  className="inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
                  style={{ borderColor: st.border, color: st.color }}
                >
                  <span>{item.id}</span>
                  <span className="opacity-70">· {st.label}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="relative px-4 py-5 sm:px-6">
        {state.loading && (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="h-16 animate-pulse border border-[var(--mc-rule)] bg-[var(--mc-panel-ink)]" />
            ))}
          </div>
        )}

        {state.error && (
          <p className="border border-[var(--mc-breach)]/30 bg-[var(--mc-breach)]/10 p-3 font-mono text-[11px] text-[var(--mc-breach)]">
            {state.error}
          </p>
        )}

        {!state.loading && !state.error && (
          <ol className="relative">
            <span className="absolute left-[11px] top-2 bottom-2 w-px bg-[var(--mc-rule)]" aria-hidden="true" />
            <span
              className="absolute left-[11px] top-2 w-px origin-top bg-[var(--mc-reconciled)]/70 transition-transform duration-500 ease-out"
              style={{ height: 'calc(100% - 1rem)', transform: `scaleY(${spineFill})` }}
              aria-hidden="true"
            />

            {/* 1. Pre-match evidence */}
            <TheatreStage index="01" stage={stages[0]} color="var(--mc-evidence)" isLead={leadStage === '01'} isOpen={openStages.has('01')} onToggle={() => toggleStage('01')}>
              <div className="grid grid-cols-3 gap-px border border-[var(--mc-rule)] bg-[var(--mc-rule)]">
                <TheatreMetric label={fixture?.home?.code || 'HOME'} value={pct(receipt.evidence?.snapshot?.consensusOdds?.implied?.home)} />
                <TheatreMetric label="DRAW" value={pct(receipt.evidence?.snapshot?.consensusOdds?.implied?.draw)} />
                <TheatreMetric label={fixture?.away?.code || 'AWAY'} value={pct(receipt.evidence?.snapshot?.consensusOdds?.implied?.away)} />
              </div>
              <p className="mt-2 font-mono text-[10px] text-[var(--color-ink-faint)]">
                captured {formatTime(receipt.evidence?.snapshot?.capturedAt)} · sources {(receipt.evidence?.sources || ['txline']).join(' + ')}
              </p>
            </TheatreStage>

            {/* 2. Seeded simulation */}
            <TheatreStage index="02" stage={stages[1]} color="var(--mc-evidence)" isLead={leadStage === '02'} isOpen={openStages.has('02')} onToggle={() => toggleStage('02')}>
              <p className="font-mono text-[11px] text-[var(--color-ink-muted)]">
                {simulation.runs?.toLocaleString() || '—'} seeded paths · seed <span className="text-[var(--color-ink)]">{simulation.seed ?? '—'}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[10px] text-[var(--color-ink-faint)]">
                <span>win {pct(simulation.winProbability)}</span>
                <span>loss {pct(simulation.lossProbability)}</span>
                <span>fair {pct(forecast.probability)}</span>
                <span>edge {pct(forecast.edge)}</span>
              </div>
              <SimulationRange simulation={simulation} />
            </TheatreStage>

            {/* 3. Versioned policy gates */}
            <TheatreStage index="03" stage={stages[2]} color={verdict === 'ALLOCATE' ? 'var(--mc-reconciled)' : 'var(--mc-sealed)'} isLead={leadStage === '03'} isOpen={openStages.has('03')} onToggle={() => toggleStage('03')}>
              <p className="mb-2 font-mono text-[10px] text-[var(--color-ink-faint)]">
                policy {receipt.policy?.version || 'decision-policy/v1'} · max {(receipt.policy?.maxAllocationPct * 100).toFixed(1)}% · min edge {(receipt.policy?.minAbsoluteEdge * 100).toFixed(0)}% · tail ≤ {(receipt.policy?.maxLossProbability * 100).toFixed(0)}%
              </p>
              <ul className="space-y-1.5">
                {(decision.riskChecks || []).map((gate) => (
                  <li key={gate.id} className="flex items-start gap-2">
                    <span
                      className="mt-0.5 inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center border font-mono text-[8px]"
                      style={{
                        borderColor: gate.passed ? 'var(--mc-reconciled)' : 'var(--mc-breach)',
                        color: gate.passed ? 'var(--mc-reconciled)' : 'var(--mc-breach)',
                      }}
                    >
                      {gate.passed ? '✓' : '✕'}
                    </span>
                    <span className={`font-mono text-[10px] uppercase tracking-wider ${gate.passed ? 'text-[var(--color-ink-muted)]' : 'text-[var(--mc-breach)]'}`}>
                      {gate.label || gate.id}
                    </span>
                  </li>
                ))}
                {decision.riskChecks?.length === 0 && (
                  <li className="font-mono text-[10px] text-[var(--color-ink-faint)]">No risk checks recorded.</li>
                )}
              </ul>
            </TheatreStage>

            {/* 4. Immutable decision receipt */}
            <TheatreStage index="04" stage={stages[3]} color="var(--mc-sealed)" isLead={leadStage === '04'} isOpen={openStages.has('04')} onToggle={() => toggleStage('04')}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`mc-stamp mc-seal-animate ${verdict === 'ALLOCATE' ? 'mc-stamp--allocate' : verdict === 'PASS' ? 'mc-stamp--pass' : 'mc-stamp--review'}`}>{verdict}</span>
                {decision.allocationPct > 0 && <span className="font-mono text-[11px] text-[var(--color-ink-muted)]">{pct(decision.allocationPct)} of capital</span>}
              </div>
              <p className="mt-2 text-xs leading-5 text-[var(--color-ink-muted)]">{decision.rationale}</p>
              <div className="mt-2 flex items-start gap-2 font-mono text-[10px] text-[var(--color-ink-faint)]">
                <Lock className="mt-0.5 h-3 w-3 shrink-0 text-[var(--mc-sealed)]" />
                sealed {formatTime(receipt.createdAt)} — outcome locked until {formatTime(receipt.evidence?.historicalReplay?.outcomeAvailableAt)}
              </div>
              <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-[var(--color-ink-faint)]">
                <Fingerprint className="h-3 w-3 text-[var(--mc-reconciled)]/70" />
                <span className="break-all mc-seal-animate">{integrity.contentHash || recIntegrity.receiptHash || '—'}</span>
              </div>
            </TheatreStage>

            {/* 5. TxLINE Merkle proof + Solana validation */}
            <TheatreStage index="05" stage={stages[4]} color={verification.verdict === 'verified' || verification.verdict === 'proof-present' ? 'var(--mc-reconciled)' : 'var(--mc-sealed)'} isLead={leadStage === '05'} isOpen={openStages.has('05')} onToggle={() => toggleStage('05')}>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[10px] text-[var(--color-ink-faint)]">
                <span>Merkle root <span className="text-[var(--color-ink)]">{proof.merkleRoot ? `${proof.merkleRoot.slice(0, 16)}…` : '—'}</span></span>
                <span>seq <span className="text-[var(--color-ink)]">{proof.sequence ?? '—'}</span></span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`mc-stamp ${(verification.verdict === 'verified' || verification.verdict === 'proof-present') ? 'mc-signal-animate' : ''}`}
                  style={{
                    color: verification.verdict === 'verified' || verification.verdict === 'proof-present' ? 'var(--mc-reconciled)' : verification.verdict?.includes('error') ? 'var(--mc-breach)' : 'var(--mc-sealed)',
                    background: verification.verdict === 'verified' || verification.verdict === 'proof-present' ? 'color-mix(in oklab, var(--color-accent) 8%, transparent)' : 'color-mix(in oklab, var(--mc-sealed) 8%, transparent)',
                  }}
                >
                  Solana · {verification.verdict || 'pending'}
                </span>
                {verification.explorerUrl && (
                  <a href={verification.explorerUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--mc-reconciled)]/85 underline decoration-[var(--mc-reconciled)]/40 underline-offset-4 hover:text-[var(--color-ink)]">
                    <Database className="h-3 w-3" /> PDA <ArrowUpRight className="h-3 w-3" />
                  </a>
                )}
              </div>
              {(verification.checks || []).length > 0 && (
                <ul className="mt-2 space-y-1">
                  {verification.checks.map((c) => (
                    <li key={c.name} className="flex items-start gap-2 font-mono text-[10px]">
                      <span className={`mt-0.5 inline-block h-1.5 w-1.5 ${c.ok === true ? 'bg-[var(--mc-reconciled)]' : c.ok === false ? 'bg-[var(--mc-breach)]' : 'bg-[var(--color-ink-faint)]'}`} />
                      <span className="text-[var(--color-ink-muted)]">{c.name}</span>
                      {c.detail && <span className="text-[var(--color-ink-faint)]"> — {c.detail}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </TheatreStage>

            {/* 6. Escrow settlement effect verification */}
            <TheatreStage index="06" stage={stages[5]} color={settlementColor} isLead={leadStage === '06'} isOpen={openStages.has('06')} onToggle={() => toggleStage('06')}>
              <p className="text-xs leading-5 text-[var(--color-ink-muted)]">
                {settlementStage?.summary || 'No settlement transaction linked to this decision timeline.'}
              </p>

              {settlementVerification?.verified && (
                <div className="mt-2.5 space-y-2">
                  <div className="grid grid-cols-2 gap-px border border-[var(--mc-rule)] bg-[var(--mc-rule)] sm:grid-cols-4">
                    <TheatreMetric label="Payout" value={`${settlementVerification.payoutSol} SOL`} accent />
                    <TheatreMetric label="Slot" value={settlementVerification.slot?.toLocaleString() || '—'} />
                    <TheatreMetric label="Instruction" value={settlementVerification.settlementInstruction || 'SettlePolicy'} />
                    <TheatreMetric label="txoracle CPI" value={settlementVerification.txoracleCpiVerified ? 'verified' : 'not invoked'} accent={settlementVerification.txoracleCpiVerified} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-[var(--color-ink-faint)]">
                    <span>escrow <span className="text-[var(--color-ink)]">{shortAddr(settlementVerification.escrowAccount)}</span>{settlementVerification.escrowClosed ? ' (closed → 0)' : ''}</span>
                    <span>recipient <span className="text-[var(--color-ink)]">{shortAddr(settlementVerification.recipient)}</span></span>
                    {settlementVerification.explorerUrl && (
                      <a
                        href={settlementVerification.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--mc-reconciled)] underline decoration-[var(--mc-reconciled)]/40 underline-offset-4 hover:text-[var(--color-ink)]"
                      >
                        Solana Explorer <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {settlementVerification && !settlementVerification.verified && !settlementVerification.rpcUnavailable && (
                <p className="mt-2 border-l-2 border-[var(--mc-breach)] pl-2.5 font-mono text-[10px] text-[var(--mc-breach)]">
                  Verification rejected: {settlementVerification.reason}
                </p>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleVerifySettlement(settlementInput);
                }}
                className="mt-3 flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={settlementInput}
                  onChange={(e) => setSettlementInput(e.target.value)}
                  placeholder="Paste Solana devnet settlement tx signature…"
                  aria-label="Solana settlement transaction signature"
                  className="min-w-[220px] flex-1 border border-[var(--mc-rule)] bg-[var(--color-paper-deep)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--color-ink)] placeholder:text-[var(--color-ink-faint)] focus:border-[var(--color-accent)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={verifyingSettlement}
                  className="border border-[var(--mc-rule-strong)] px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--color-ink)] transition hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50"
                >
                  {verifyingSettlement ? 'Verifying…' : 'Verify on-chain'}
                </button>
                <button
                  type="button"
                  disabled={verifyingSettlement}
                  onClick={() => handleVerifySettlement(SAMPLE_DEVNET_SETTLEMENT_TX)}
                  className="border border-[var(--mc-rule)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--color-ink-muted)] transition hover:border-[var(--mc-reconciled)] hover:text-[var(--mc-reconciled)] disabled:opacity-50"
                >
                  Test devnet tx (4UE3YM9x…)
                </button>
              </form>
            </TheatreStage>

            {/* 7. Reconciliation */}
            <TheatreStage index="07" stage={stages[6]} color={reconciled ? 'var(--mc-reconciled)' : 'var(--mc-sealed)'} last isLead={leadStage === '07'} isOpen={openStages.has('07')} onToggle={() => toggleStage('07')}>
              {reconciled && <div className="mc-proof-flash mb-2" />}
              <div className="grid grid-cols-2 gap-px border border-[var(--mc-rule)] bg-[var(--mc-rule)] sm:grid-cols-4">
                <TheatreMetric label="Outcome" value={outcome.homeScore != null ? `${outcome.homeScore}–${outcome.awayScore}` : 'pending'} />
                <TheatreMetric label="Reconciliation" value={(reconciliation.status || 'pending').replace(/_/g, ' ')} accent={reconciled} />
                <TheatreMetric label="Policy" value={adherence.policyAdhered == null ? '—' : (adherence.policyAdhered ? 'adhered' : 'exception')} accent={adherence.policyAdhered === true} />
                <TheatreMetric label="Calibration" value={adherence.calibrationError != null ? adherence.calibrationError.toFixed(3) : '—'} />
              </div>
              {comparison.notes && <p className="mt-2 text-xs leading-5 text-[var(--color-ink-muted)]">{comparison.notes}</p>}
              {recIntegrity.receiptIntact !== undefined && (
                <p className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-[var(--color-ink-faint)]">
                  <ShieldCheck className={`h-3 w-3 ${recIntegrity.receiptIntact ? 'text-[var(--mc-reconciled)]/70' : 'text-[var(--mc-breach)]/70'}`} />
                  {recIntegrity.receiptIntact ? 'SHA-256 receipt intact — recompute it yourself.' : 'Receipt integrity check failed.'}
                </p>
              )}
            </TheatreStage>
          </ol>
        )}
      </div>
    </section>
  );
}

/* --------------------------------- atoms --------------------------------- */

function TheatreStage({ index, stage, color, last = false, children, isLead = false, isOpen = false, onToggle }) {
  const contentId = `proof-stage-${index}-content`;
  const badgeBg =
    color === 'var(--mc-reconciled)'
      ? 'color-mix(in oklab, var(--color-accent) 8%, transparent)'
      : color === 'var(--mc-evidence)'
        ? 'color-mix(in oklab, var(--mc-evidence) 8%, transparent)'
        : color === 'var(--mc-breach)'
          ? 'color-mix(in oklab, var(--mc-breach) 8%, transparent)'
          : 'color-mix(in oklab, var(--mc-sealed) 8%, transparent)';
  return (
    <li
      className={`relative pl-9 pb-6 last:pb-0 ${isLead ? 'border-l-2 border-[var(--color-accent)]/60 pl-4' : ''}`}
      data-lead={isLead ? 'true' : undefined}
    >
      <span
        aria-hidden="true"
        className="absolute left-0 top-0.5 inline-flex h-6 w-6 items-center justify-center border font-mono text-[10px]"
        style={{ borderColor: color, color, background: badgeBg }}
      >
        {index}
      </span>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className="group flex w-full items-start justify-between gap-3 text-left transition"
      >
        <span className="min-w-0 flex-1">
          <span className={`block text-[11px] font-semibold uppercase tracking-wider transition-colors ${isLead || isOpen ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink)]'} group-hover:text-[var(--color-ink)]`}>
            {stage.label}
          </span>
          <span className="mt-0.5 block text-[10px] leading-4 text-[var(--color-ink-faint)]">{stage.detail}</span>
        </span>
        <ChevronDown
          className={`mt-1 h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[var(--color-accent)]' : 'text-[var(--color-ink-faint)]'}`}
          aria-hidden="true"
        />
      </button>
      {isOpen && (
        <div id={contentId} className="mt-2.5 animate-page-enter">
          {children}
        </div>
      )}
    </li>
  );
}

function TheatreMetric({ label, value, accent = false }) {
  return (
    <div className="bg-[var(--color-paper-deep)] px-3 py-2.5">
      <p className="font-mono text-[9px] uppercase tracking-wider text-[var(--color-ink-faint)]">{label}</p>
      <p className={`mt-1 font-mono text-sm ${accent ? 'text-[var(--mc-reconciled)]' : 'text-[var(--color-ink)]'}`}>{value}</p>
    </div>
  );
}

function SimulationRange({ simulation }) {
  if (!simulation || simulation.valid === false || !simulation.interval) return null;
  const { p05, p50, p95 } = simulation.interval;
  return (
    <div className="mt-2">
      <div className="flex items-center gap-1 font-mono text-[10px]">
        <span className="text-[var(--mc-breach)]/80">{p05 > 0 ? '+' : ''}{p05?.toFixed(2)}</span>
        <div className="relative h-1 flex-1 bg-[var(--color-paper-soft)]">
          <div className="absolute inset-y-0 bg-gradient-to-r from-[var(--mc-breach)]/60 via-[var(--color-wash)] to-[var(--mc-reconciled)]/70" style={{ left: '15%', right: '10%' }} />
          <div className="absolute top-1/2 h-2.5 w-px -translate-y-1/2 bg-[var(--color-paper-raised)]" style={{ left: '50%' }} />
        </div>
        <span className="text-[var(--mc-reconciled)]/90">+{p95?.toFixed(2)}</span>
      </div>
      <p className="mt-0.5 font-mono text-[9px] text-[var(--color-ink-faint)]">p05 / median {p50 > 0 ? '+' : ''}{p50?.toFixed(2)} / p95 · per unit staked</p>
    </div>
  );
}
