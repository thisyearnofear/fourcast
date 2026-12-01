/**
 * Prediction-market settlement — the non-sports leg of EVENT_OUTCOME_RESOLUTION.
 *
 * The intent asks "did the event resolve, and which way?" For questions that
 * are not sports fixtures, settled prediction-market state is one oracle:
 * Polymarket's Gamma API (free text search + direct lookups) and Kalshi's
 * public API (direct ticker/event/series lookups — Kalshi has no public text
 * search, and this module says so rather than pretending).
 *
 * Settlement rules come from services/markets/outcomeSettlement.js —
 * `classifyOutcome` reads the venue's own terminal record into one of four
 * contract-switchable statuses: 'resolved' (one unambiguous winner), 'open'
 * (still trading — itself the useful answer for an escrow that has not
 * released), 'pending_resolution' (closed or halted, venue has not
 * finalized: UMA proposed/disputed, Kalshi determined-not-settled), and
 * 'void' (venue finalized a split or cancellation). A name that matches
 * nothing, or several markets at once, is absent — never a confident answer
 * about a different market.
 *
 * `verified` stays false on every market answer: a platform's own settlement
 * record is evidence, not a Merkle proof.
 */

import { track } from './observe.js';
import { classifyOutcome, parseMaybeJson } from '../../services/markets/outcomeSettlement.js';
import { RECONCILE_STATUS } from '../../services/txline/reconciliationService.js';

const GAMMA = 'https://gamma-api.polymarket.com';
// The intent's catalogue target is under 5 seconds end-to-end — a hanging
// upstream must never spend the whole budget.
const TIMEOUT_MS = Number(process.env.MARKET_LOOKUP_TIMEOUT_MS || 4000);
const SEARCH_EVENT_LIMIT = 10;
const CANDIDATE_LIMIT = 15;

const kalshiBase = () =>
  process.env.KALSHI_BASE_URL || 'https://api.elections.kalshi.com/trade-api/v2';

async function fetchJson(url, upstream, fetchImpl) {
  return track(upstream, async () => {
    const res = await fetchImpl(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`${upstream} ${res.status}`);
    return res.json();
  });
}

/** True when the ask names a specific market — one right answer, like fixture_id. */
export function hasMarketLookup(params = {}) {
  return Boolean(
    params.market_id || params.condition_id || params.slug || params.market_url ||
    params.ticker || params.event_ticker || params.series_ticker
  );
}

/** The text to search: an explicit question, or the team/opponent pair a sports ask carried. */
export function marketSearchText(params = {}) {
  const q = typeof params.question === 'string' ? params.question.trim() : '';
  if (q) return q;
  return [params.team, params.opponent].filter(Boolean).join(' ').trim();
}

function noResult(error, message, extra = {}) {
  return { answer: null, metadata: { error, message, ...extra } };
}

// ── Candidate normalisation ──────────────────────────────────────────────

function polyCandidate(market, event) {
  const slug = market?.slug || event?.slug || null;
  return {
    platform: 'polymarket',
    raw: market,
    market_id: market?.id != null ? String(market.id) : null,
    condition_id: market?.conditionId || null,
    question: market?.question || event?.title || null,
    event_title: event?.title || null,
    slug,
    url: slug ? `https://polymarket.com/event/${slug}` : null,
    end: market?.endDate || event?.endDate || null,
    // The venue's own resolution machinery, carried verbatim — the reader
    // reports how the venue settled the rules it wrote; it never reinterprets.
    resolution_source: market?.resolutionSource || event?.resolutionSource || null,
    rules: market?.description || event?.description || null,
  };
}

function kalshiCandidate(market, event) {
  return {
    platform: 'kalshi',
    raw: market,
    market_id: market?.ticker || null,
    question: market?.title || market?.subtitle || event?.title || null,
    url: market?.ticker ? `https://kalshi.com/markets/${market.ticker}` : null,
    end: market?.close_time || market?.expected_expiration_time || null,
    resolution_source: event?.settlement_sources?.[0]?.url || market?.settlement_source || null,
    rules: market?.rules_primary || market?.rules_secondary || null,
  };
}

function slugFromUrl(url) {
  const m = /polymarket\.com\/event\/([A-Za-z0-9-]+)/.exec(String(url || ''));
  return m ? m[1] : null;
}

// ── Relevance: never answer a question other than the one asked ──────────

const STOP = new Set([
  'did', 'will', 'the', 'and', 'for', 'from', 'was', 'were', 'are', 'has',
  'have', 'had', 'not', 'yes', 'win', 'won', 'beat', 'who', 'what', 'how',
  'outcome', 'resolve', 'resolved', 'event', 'market', 'this', 'that',
]);

const MONTH_PATTERN = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/gi;
const MONTH_ALIASES = {
  jan: 'january', feb: 'february', mar: 'march', apr: 'april', jun: 'june',
  jul: 'july', aug: 'august', sep: 'september', sept: 'september', oct: 'october',
  nov: 'november', dec: 'december',
};

function normalizeQuestionText(text) {
  return String(text)
    .toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\b(\d{1,2})\s*(am|pm)\b/g, '$1$2');
}

function rawTokens(text) {
  return normalizeQuestionText(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function askedTokens(text) {
  return rawTokens(text).filter((t) => t.length >= 3 && !STOP.has(t));
}

function canonicalMonths(text) {
  return new Set((String(text).toLowerCase().match(MONTH_PATTERN) || []).map((m) => MONTH_ALIASES[m] || m));
}

function timeTermsCompatible(asked, title) {
  const askedText = String(asked).toLowerCase();
  const titleText = String(title || '').toLowerCase();
  const askedYears = askedText.match(/\b(?:19|20)\d{2}\b/g) || [];
  if (askedYears.some((year) => !titleText.includes(year))) return false;
  const months = canonicalMonths(askedText);
  if (!months.size) return true;
  const titleMonths = canonicalMonths(titleText);
  return [...months].every((month) => titleMonths.has(month));
}

function questionScore(asked, title) {
  const tokens = askedTokens(asked);
  if (!tokens.length || !title) return 0;
  const hay = new Set(rawTokens(title));
  return tokens.reduce((n, t) => n + (hay.has(t) ? 1 : 0), 0);
}

function numericTokens(text) {
  return rawTokens(text).filter((t) => /\d/.test(t));
}

function actionCompatible(asked, title) {
  const a = normalizeQuestionText(asked);
  const c = normalizeQuestionText(title);
  const askedFinal = /\b(final|finals|championship|title)\b/.test(a);
  const candidateFinal = /\b(final|finals|championship|title)\b/.test(c);
  const askedProgression = /\b(advance|advances|qualify|qualifies|reach|reaches|round of)\b/.test(a);
  const candidateProgression = /\b(advance|advances|qualify|qualifies|reach|reaches|round of)\b/.test(c);
  const askedVictory = /\b(win|won|winner|beat|defeat|champion|title)\b/.test(a);
  const candidateVictory = /\b(win|won|winner|beat|defeat|champion|title)\b/.test(c);
  // A tournament-progression market is not the proposition "X won the final".
  // Shared sport/team/year vocabulary otherwise makes these dangerous near-matches.
  const awardTerms = /\b(best director|dga awards?|award|awards|mvp|most watched|ratings|viewership)\b/;
  if (awardTerms.test(c) && !awardTerms.test(a)) return false;
  if (askedVictory && !candidateVictory) return false;
  if ((askedFinal || /\b(win|won|winner|beat|defeat|champion)\b/.test(a)) && candidateProgression && !/\b(win|won|winner|beat|defeat|champion)\b/.test(c)) return false;
  if (askedFinal && !candidateFinal) return false;
  if (candidateProgression && !askedProgression && !/\b(advance|advances|qualify|qualifies|reach|reaches|round of)\b/.test(a)) return false;
  return true;
}

function questionRelevant(asked, title) {
  const tokens = askedTokens(asked);
  if (!tokens.length || !title || !timeTermsCompatible(asked, title) || !actionCompatible(asked, title)) return false;
  const candidateTokens = new Set(rawTokens(title));
  if (numericTokens(asked).some((token) => !candidateTokens.has(token))) return false;
  return questionScore(asked, title) / tokens.length >= 0.7;
}

function candidateSearchText(c) {
  return [c.question, c.event_title, c.slug, c.market_id].filter(Boolean).join(' ');
}

// ── Answer construction ──────────────────────────────────────────────────

const platformName = (p) => (p === 'polymarket' ? 'Polymarket' : 'Kalshi');

function marketBlock(c) {
  const raw = c.raw || {};
  return {
    platform: c.platform,
    market_id: c.market_id,
    condition_id: c.condition_id ?? null,
    question: c.question,
    url: c.url,
    end: c.end,
    closed: raw.closed ?? (['settled', 'finalized'].includes(raw.status) ? true : raw.status ?? null),
    uma_resolution_status: raw.umaResolutionStatus ?? null,
    kalshi_result: raw.result ?? null,
    resolution_source: c.resolution_source ?? null,
    rules_excerpt: c.rules ? clip(c.rules, 240) : null,
  };
}

function intentOutcomeFields(c, outcome, resolvedYes) {
  return {
    event: c.question,
    outcome,
    resolved_yes: resolvedYes,
    resolved_at: c.end,
    sources: [c.url, c.resolution_source].filter(Boolean),
  };
}

function resolvedAnswer(c, decision) {
  const label = decision.label ?? (decision.outcome === 1 ? 'Yes' : 'No');
  const lc = String(label).toLowerCase();
  const outcome = lc === 'yes' ? 'yes' : lc === 'no' ? 'no' : 'unresolved';
  const outcomes =
    c.platform === 'polymarket' ? parseMaybeJson(c.raw.outcomes) : ['yes', 'no'];
  return {
    status: 'resolved',
    resolved: true,
    winner: label,
    result: lc === 'yes' ? 'yes' : lc === 'no' ? 'no' : label,
    ...intentOutcomeFields(c, outcome, outcome === 'yes'),
    outcome_index: decision.outcome,
    outcomes,
    market: marketBlock(c),
    source: c.platform,
    verified: false,
    proof_available: false,
    proof: null,
    summary: `"${c.question}" resolved ${label} on ${platformName(c.platform)}.`,
  };
}

function openAnswer(c) {
  const prices =
    c.platform === 'polymarket'
      ? parseMaybeJson(c.raw.outcomePrices)?.map(Number) ?? null
      : {
          yes_bid: c.raw.yes_bid ?? null,
          yes_ask: c.raw.yes_ask ?? null,
          last: c.raw.last_price ?? null,
        };
  const yesLead =
    c.platform === 'polymarket' && Array.isArray(prices) && prices.length === 2
      ? ` — last traded ${Math.round(prices[0] * 100)}% YES`
      : '';
  return {
    status: 'open',
    resolved: false,
    winner: null,
    result: null,
    ...intentOutcomeFields(c, 'unresolved', false),
    market: marketBlock(c),
    prices,
    source: c.platform,
    verified: false,
    proof_available: false,
    proof: null,
    summary: `"${c.question}" has not resolved on ${platformName(c.platform)}${yesLead}.`,
  };
}

function pendingAnswer(c, verdict) {
  return {
    status: 'pending_resolution',
    resolved: false,
    winner: null,
    result: null,
    ...intentOutcomeFields(c, 'unresolved', false),
    reason: verdict.reason,
    market: marketBlock(c),
    source: c.platform,
    verified: false,
    proof_available: false,
    proof: null,
    summary: `"${c.question}" is not yet settled on ${platformName(c.platform)} (${verdict.reason}).`,
  };
}

function voidAnswer(c, verdict) {
  return {
    status: 'void',
    resolved: false,
    winner: null,
    result: 'void',
    ...intentOutcomeFields(c, 'unresolved', false),
    reason: verdict.reason,
    market: marketBlock(c),
    source: c.platform,
    verified: false,
    proof_available: false,
    proof: null,
    summary: `"${c.question}" was voided or settled as a split on ${platformName(c.platform)} (${verdict.reason}).`,
  };
}

function answerFor(candidate, verdict) {
  if (verdict.status === 'resolved') return resolvedAnswer(candidate, verdict);
  if (verdict.status === 'open') return openAnswer(candidate);
  if (verdict.status === 'void') return voidAnswer(candidate, verdict);
  return pendingAnswer(candidate, verdict);
}

function marketEnvelope(answer, upstreamErrors) {
  const status =
    answer.status === 'resolved'
      ? RECONCILE_STATUS.SETTLED
      : answer.status === 'void'
        ? 'void'
        : RECONCILE_STATUS.PENDING;
  answer.resolution = {
    status,
    expected_winner: null,
    actual_winner: answer.winner,
    outcome_matches_consensus: null,
    consensus: null,
    cross_venue: null,
    settlement: answer.market,
  };
  return {
    answer,
    metadata: {
      source: answer.source,
      verification: 'none',
      resolution_status: status,
      settlement_source: answer.source,
      expectation_source: null,
      ...(upstreamErrors?.length ? { upstream_errors: upstreamErrors } : {}),
    },
  };
}

// ── Lookups ──────────────────────────────────────────────────────────────

async function kalshiLookups(params, fetchImpl, push, fail) {
  const base = kalshiBase();
  // Each handle is independent — a 404 on one must not silence the others.
  const tryOne = (label, fn) => fn().catch((err) => fail(`kalshi ${label}: ${err.message}`));
  if (params.ticker) {
    await tryOne(`ticker ${params.ticker}`, async () => {
      const d = await fetchJson(`${base}/markets/${encodeURIComponent(params.ticker)}`, 'kalshi', fetchImpl);
      const m = d?.market || d;
      if (m && typeof m === 'object') push(kalshiCandidate(m));
    });
  }
  if (params.event_ticker) {
    await tryOne(`event ${params.event_ticker}`, async () => {
      const d = await fetchJson(`${base}/events/${encodeURIComponent(params.event_ticker)}?with_nested_markets=true`, 'kalshi', fetchImpl);
      const ev = d?.event || null;
      for (const m of d?.markets || ev?.markets || []) push(kalshiCandidate(m, ev));
    });
  }
  if (params.series_ticker) {
    await tryOne(`series ${params.series_ticker}`, async () => {
      const d = await fetchJson(`${base}/markets?series_ticker=${encodeURIComponent(params.series_ticker)}&status=settled&limit=25`, 'kalshi', fetchImpl);
      for (const m of d?.markets || []) push(kalshiCandidate(m));
    });
  }
}

async function polymarketLookups(params, fetchImpl, push, fail) {
  const tryOne = (label, fn) => fn().catch((err) => fail(`polymarket ${label}: ${err.message}`));
  if (params.market_id) {
    await tryOne(`market ${params.market_id}`, async () => {
      const m = await fetchJson(`${GAMMA}/markets/${encodeURIComponent(params.market_id)}`, 'polymarket', fetchImpl);
      if (m && typeof m === 'object') push(polyCandidate(m));
    });
  }
  if (params.condition_id) {
    await tryOne(`condition ${clip(params.condition_id, 20)}`, async () => {
      // Gamma's condition_ids filter defaults to open markets only; closed=true
      // selects only closed ones. Query both so a named *settled* market (the
      // settlement reader's primary case) is found as well as an open one.
      const cid = encodeURIComponent(params.condition_id);
      const [openRows, closedRows] = await Promise.all([
        fetchJson(`${GAMMA}/markets?condition_ids=${cid}`, 'polymarket', fetchImpl),
        fetchJson(`${GAMMA}/markets?condition_ids=${cid}&closed=true`, 'polymarket', fetchImpl),
      ]);
      for (const m of [...(Array.isArray(openRows) ? openRows : []), ...(Array.isArray(closedRows) ? closedRows : [])].slice(0, 3)) push(polyCandidate(m));
    });
  }
  const slug = params.slug || slugFromUrl(params.market_url);
  if (slug) {
    await tryOne(`slug ${slug}`, async () => {
      const events = await fetchJson(`${GAMMA}/events?slug=${encodeURIComponent(slug)}`, 'polymarket', fetchImpl);
      for (const ev of Array.isArray(events) ? events : []) {
        for (const m of ev?.markets || []) push(polyCandidate(m, ev));
      }
    });
  }
}

function searchVariants(text) {
  const variants = [];
  const add = (value) => {
    const v = String(value || '').replace(/\s+/g, ' ').trim();
    if (v && !variants.includes(v)) variants.push(v);
  };
  add(askedTokens(text).join(' '));
  add(text);
  add(String(text).replace(/[?!.]/g, ''));
  return variants.slice(0, 3);
}

async function polymarketSearch(text, fetchImpl, push) {
  const variants = searchVariants(text);
  const searches = await Promise.allSettled(variants.map((variant) =>
    fetchJson(`${GAMMA}/public-search?q=${encodeURIComponent(variant)}&limit_per_type=${SEARCH_EVENT_LIMIT}`, 'polymarket', fetchImpl)
  ));
  let n = 0;
  const failures = [];
  for (const result of searches) {
    if (result.status === 'rejected') {
      failures.push(result.reason);
      continue;
    }
    for (const ev of result.value?.events || []) {
      for (const m of ev?.markets || []) {
        if (n >= CANDIDATE_LIMIT) break;
        push(polyCandidate(m, ev));
        n++;
      }
    }
  }
  if (failures.length === searches.length && failures.length) throw failures[0];
}

/**
 * Resolve an ask through settled prediction-market state.
 *
 * @returns {{ answer: object|null, metadata: object }} — a market that was
 *   found always yields an answer carrying `status` in
 *   {resolved, open, pending_resolution, void}; `answer` is null only for
 *   absence (error 'absent'), ambiguity (error 'ambiguous_market', with a
 *   candidate list), or an ask this leg cannot service (error
 *   'kalshi_needs_ticker').
 */
export async function resolveFromMarkets(params = {}, { fetchImpl = fetch } = {}) {
  const platform = typeof params.platform === 'string' ? params.platform.toLowerCase() : null;
  const candidates = [];
  const errors = [];
  const push = (c) => { if (c?.raw) candidates.push(c); };

  const fail = (e) => errors.push(e);
  if (platform !== 'polymarket' && (params.ticker || params.event_ticker || params.series_ticker)) {
    await kalshiLookups(params, fetchImpl, push, fail);
  }
  if (platform !== 'kalshi' && (params.market_id || params.condition_id || params.slug || params.market_url)) {
    await polymarketLookups(params, fetchImpl, push, fail);
  }

  const named = candidates.length > 0;
  const text = marketSearchText(params);

  if (!named && text && platform !== 'kalshi') {
    try { await polymarketSearch(text, fetchImpl, push); }
    catch (err) { errors.push(`polymarket-search: ${err.message}`); }
  }

  if (!candidates.length) {
    if (platform === 'kalshi' && text) {
      return noResult(
        'kalshi_needs_ticker',
        'Kalshi has no public text search — pass a ticker, event_ticker, or series_ticker to settle a Kalshi question.',
        { upstream_errors: errors },
      );
    }
    return noResult(
      'absent',
      `No settled or open market matched${text ? ` "${clip(text)}"` : ' the named market'}.`,
      { upstream_errors: errors },
    );
  }

  // One market, the one named. Two handles can point at the same market —
  // dedupe first — but a name that resolves to several different markets is
  // ambiguous: return the candidate list and refuse to pick a winner.
  const seen = new Set();
  const deduped = [];
  for (const c of candidates) {
    const key = `${c.platform}:${c.market_id || c.condition_id || c.question}`;
    if (!seen.has(key)) { seen.add(key); deduped.push(c); }
  }

  if (named && deduped.length > 1) {
    return noResult(
      'ambiguous_market',
      `The name matched ${deduped.length} markets — name one (a Polymarket condition_id or a Kalshi ticker) instead of a family.`,
      {
        candidates: deduped.map((c) => ({
          platform: c.platform,
          market_id: c.market_id,
          condition_id: c.condition_id ?? null,
          question: c.question,
          url: c.url,
        })),
        upstream_errors: errors,
      },
    );
  }

  // Search hits must share real vocabulary with the ask; a direct lookup is
  // taken on faith because the caller named it.
  const pool = named
    ? deduped
    : deduped
        .map((c) => ({ c, s: questionScore(text, candidateSearchText(c)) }))
        .filter((x) => x.s > 0 && questionRelevant(text, candidateSearchText(x.c)))
        .sort((a, b) => b.s - a.s)
        .map((x) => x.c);

  if (!pool.length) {
    return noResult(
      'absent',
      `Search returned ${deduped.length} market(s) but none matched "${clip(text)}".`,
      { upstream_errors: errors },
    );
  }

  // Search hits are sibling markets of one event: the most decisive verdict
  // answers first. A contract still releases only on 'resolved'.
  const verdicts = pool.map((c) => ({ c, v: classifyOutcome(c.platform, c.raw) }));
  for (const status of ['resolved', 'void', 'pending_resolution', 'open']) {
    const hit = verdicts.find((x) => x.v.status === status);
    if (hit) return marketEnvelope(answerFor(hit.c, hit.v), errors);
  }

  return noResult('absent', 'Markets found but none carried a readable payload.', {
    upstream_errors: errors,
  });
}

function clip(s, n = 120) {
  const str = String(s || '');
  return str.length > n ? `${str.slice(0, n)}…` : str;
}
