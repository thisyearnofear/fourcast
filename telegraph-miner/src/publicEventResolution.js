/**
 * Public-event outcome evidence from English Wikipedia.
 *
 * This resolver is deliberately narrow: it only answers winner-style public
 * propositions when the article text states a winner defeating a loser (or an
 * equivalent explicit result) near the top of the best-matching page. It is
 * not a generative model and it does not infer outcomes from vibes. If the
 * page, proposition or participant mapping is ambiguous, it returns null so
 * the caller remains unresolved.
 */

import { RECONCILE_STATUS } from '../../services/txline/reconciliationService.js';

const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const USER_AGENT = 'FourcastMiner/1.0 (https://github.com/thisyearnofear/fourcast)';
const STOP = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'by', 'with',
  'did', 'does', 'do', 'was', 'were', 'is', 'are', 'has', 'have', 'had', 'will',
  'won', 'win', 'beat', 'defeat', 'defeated', 'against', 'versus', 'vs', 'title',
  'championship', 'champion', 'final', 'winner', 'event', 'question', 'their', 'his', 'her',
]);

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(value) {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token.length >= 3 && !STOP.has(token));
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function searchVariants(event) {
  const clean = String(event || '').replace(/\s+/g, ' ').trim();
  const stripped = clean
    .replace(/[?!.]+$/g, '')
    .replace(/^(did|does|do|was|were|is|are|has|have|had)\s+/i, '');
  return unique([tokens(clean).join(' '), stripped, clean]).slice(0, 3);
}

async function wikiApi(params, fetchImpl = fetch) {
  const url = `${WIKI_API}?${new URLSearchParams({ ...params, format: 'json' })}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetchImpl(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`wikipedia http ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function cleanEntity(text) {
  let value = String(text || '').replace(/\s+/g, ' ').trim();
  const comma = value.lastIndexOf(',');
  if (comma >= 0 && value.length - comma < 160) value = value.slice(comma + 1).trim();
  value = value
    .replace(/^(?:in|on|at|during|after|before)\s+/i, '')
    .replace(/^(?:the|a|an)\s+/i, '')
    .replace(/^(?:(?:two-time\s+)?defending champion|teammate|championship leader)\s+/i, '')
    .trim();
  return value.replace(/[.;:]+$/g, '').trim();
}

function cleanLoser(text) {
  let value = String(text || '').replace(/\s+/g, ' ').trim();
  value = value.split(/\s+(?:in|at|to win|for|during|on)\s+/i)[0];
  value = value.split(/\s+\d+[–-]\d+/)[0];
  value = value.split(/[,.;]/)[0];
  return cleanEntity(value);
}

function finalContestants(text) {
  const value = String(text || '');
  const match = value.match(/contested by\s+([^,.]{2,80}?)(?:,\s*in their[^,.]+)?,\s*and\s+([^,.]{2,80}?)(?=,\s*in their|,\s*but\b|\.)/i);
  if (match) return [cleanEntity(match[1]), cleanEntity(match[2])].filter(Boolean);
  const between = value.match(/\bbetween\s+(?:[A-Za-z]+\s+club\s+)?([^,.]{2,80}?)\s+and\s+(?:[A-Za-z]+\s+club\s+)?([^,.]{2,80}?)(?=,\s+with\b|\.)/i);
  if (!between) return null;
  return [cleanEntity(between[1]), cleanEntity(between[2])].filter(Boolean);
}

function cleanRaceWinner(text) {
  return cleanEntity(String(text || '').replace(/\s+of\s+[A-Z][A-Za-z0-9 .'&-]+$/u, ''));
}

function ticketPerson(text) {
  const value = String(text || '');
  const match = value.match(/(?:vice president\s+|president\s+)?([A-Z][A-Za-z'.-]+(?:\s+[A-Z][A-Za-z'.-]+){0,2})\s+and\s+/i);
  return match ? cleanEntity(match[1]) : null;
}

function outcomeFromExtract(extract) {
  const text = String(extract || '').replace(/\s+/g, ' ').slice(0, 2600);
  const sentences = text.split(/(?<=[.!?])\s+/).slice(0, 8);
  const clauses = sentences.flatMap((sentence) => sentence.split(/;\s+/));

  for (const sentence of clauses) {
    if (/(?:democratic|republican) ticket of/i.test(sentence) && /\sdefeated\s/i.test(sentence)) {
      const sides = sentence.split(/\s+defeated\s+/i);
      const winner = ticketPerson(sides[0]);
      const loser = ticketPerson(sides.slice(1).join(' defeated '));
      if (winner && loser) return { winner, loser, sentence };
    }
  }

  for (const sentence of clauses) {
    const match = sentence.match(/^(.{2,220}?)\s+defeated\s+(.{2,220}?)(?:[.!?]|$)/i);
    if (match) {
      return {
        winner: cleanEntity(match[1]),
        loser: cleanLoser(match[2]),
        sentence,
      };
    }
  }

  for (const sentence of clauses) {
    const match = sentence.match(/^(.{2,120}?)\s+(?:went on to\s+)?(?:won|win)\s+.{2,160}?\s+after defeating\s+(.{2,160}?)(?:[.!?]|$)/i);
    if (match) {
      return {
        winner: cleanEntity(match[1]),
        loser: cleanLoser(match[2]),
        sentence,
      };
    }
  }

  for (const sentence of clauses) {
    const match = sentence.match(/^(.{2,100}?)\s+took pole position\b.{2,160}?\bconverted to a victory(?:[.!?]|$)/i);
    if (match) {
      return {
        winner: cleanRaceWinner(match[1]),
        loser: null,
        sentence,
      };
    }
  }

  for (const sentence of clauses) {
    const crowned = sentence.match(/^(.{2,140}?)\s+(?:were|was)\s+crowned\s+champions?\b/i);
    if (crowned) {
      return {
        winner: cleanEntity(crowned[1]),
        loser: null,
        sentence,
      };
    }
    const passive = sentence.match(/(?:^|[,.]\s+)with\s+(.{2,120}?)\s+winning\s+.{2,160}?(?:[.!?]|$)/i);
    if (passive) {
      const winner = cleanEntity(passive[1]);
      let loser = null;
      const contestants = finalContestants(text);
      if (contestants?.length === 2) {
        loser = contestants.find((contestant) => !namesMatch(contestant, winner)) || null;
      }
      return { winner, loser, sentence };
    }
  }

  for (const sentence of clauses) {
    const match = sentence.match(/^(.{2,120}?)\s+(?:won|claimed|secured|retained|captured)\b/i);
    if (match) {
      const winner = cleanEntity(match[1]);
      let loser = null;
      const contestants = finalContestants(text);
      if (contestants?.length === 2) {
        loser = contestants.find((contestant) => !namesMatch(contestant, winner)) || null;
      }
      return {
        winner,
        loser,
        sentence,
      };
    }
  }

  return null;
}


function compactWhitespace(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function contentTokens(value) {
  return tokens(value).filter((token) => !/^(?:mr|ms|dr)$/.test(token));
}

function normalizedContains(container, containee) {
  const a = normalizeText(container);
  const b = normalizeText(containee);
  return Boolean(a && b && (a.includes(b) || b.includes(a)));
}

function namesMatch(claim, entity) {
  if (!claim || !entity) return false;
  if (normalizedContains(claim, entity)) return true;
  const a = contentTokens(claim);
  const b = contentTokens(entity);
  if (!a.length || !b.length) return false;
  const bSet = new Set(b);
  const overlap = a.filter((token) => bSet.has(token));
  const shortest = Math.min(a.length, b.length);
  const lastA = a[a.length - 1];
  const lastB = b[b.length - 1];
  return overlap.length / shortest >= 0.6 && (lastA === lastB || shortest === 1);
}

const EVENT_CONTEXT_TERMS = new Set([
  'wimbledon', 'french', 'open', 'roland', 'garros', 'super', 'bowl', 'election',
  'presidential', 'olympic', 'olympics', 'world', 'cup', 'formula', 'bundesliga',
  'nba', 'nfl', 'nhl', 'mlb', 'singles', 'doubles', 'championship', 'championships',
  'tournament', 'final', 'finals', 'race', 'grand', 'prix',
]);

function contextCompatible(event, title, outcomeSentence) {
  const eventTokens = new Set(tokens(event));
  const context = new Set(tokens(`${title} ${outcomeSentence}`));
  for (const term of EVENT_CONTEXT_TERMS) {
    if (eventTokens.has(term) && !context.has(term)) return false;
  }
  const years = String(event).match(/\b(?:19|20)\d{2}\b/g) || [];
  const contextText = `${title} ${outcomeSentence}`;
  if (years.some((year) => !contextText.includes(year))) return false;
  return true;
}

function claimedSubject(event) {
  const text = String(event || '').replace(/\s+/g, ' ').trim();
  const patterns = [
    /^(?:did|does|do)\s+(.+?)\s+(?:win|beat|defeat|defeated|claim|secure|capture|take|retain)\b/i,
    /^(?:was|were|is|are)\s+(.+?)\s+(?:the winner|winner|victorious|champion|champions)\b/i,
    /^(?:has|have|had)\s+(.+?)\s+(?:won|beaten|defeated|claimed|secured|captured|taken|retained)\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return cleanEntity(match[1]);
  }
  return null;
}

function pageRelevance(event, title, extract) {
  const asked = contentTokens(event);
  if (!asked.length) return 0;
  const hay = new Set(contentTokens(`${title} ${String(extract || '').slice(0, 1200)}`));
  const overlap = asked.filter((token) => hay.has(token)).length;
  let score = overlap / asked.length;
  const years = String(event).match(/\b(?:19|20)\d{2}\b/g) || [];
  if (years.some((year) => !`${title} ${extract}`.includes(year))) return 0;
  if (years.some((year) => String(title).includes(year))) score += 0.12;
  if (/\b(?:wimbledon|french open|super bowl|election|olympics|world cup|championships?)\b/i.test(title)) score += 0.2;
  if (/\b(?:19|20)\d{2}\b/.test(title) && /\b(?:singles|doubles|election|super bowl|grand prix|championships?)\b/i.test(title)) score += 0.15;
  if (/\b(?:19|20)\d{2}\b.*\bseason\b/i.test(title)) score -= 0.25;
  return score;
}

async function searchTitles(event, fetchImpl) {
  const variants = searchVariants(event);
  const results = await Promise.allSettled(variants.map((variant) =>
    wikiApi({
      action: 'query',
      list: 'search',
      srsearch: variant,
      srlimit: 6,
    }, fetchImpl)
  ));
  const titles = [];
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const row of result.value?.query?.search || []) titles.push(row.title);
  }
  return unique(titles).slice(0, 10);
}

async function fetchExtracts(titles, fetchImpl) {
  // The extracts API is unreliable for mixed multi-title batches: a long
  // season article can leave event pages with empty extracts. Fetch the small
  // candidate set individually, in parallel, so one page cannot starve another.
  const results = await Promise.allSettled(titles.slice(0, 10).map(async (title) => {
    const data = await wikiApi({
      action: 'query',
      prop: 'extracts',
      explaintext: '1',
      titles: title,
    }, fetchImpl);
    const page = Object.values(data?.query?.pages || {})[0];
    return page?.title && page?.extract ? { title: page.title, extract: page.extract } : null;
  }));
  return results.map((result) => result.status === 'fulfilled' ? result.value : null).filter(Boolean);
}

/**
 * Resolve a winner-style public event proposition from Wikipedia.
 * Returns null when no sufficiently precise outcome sentence is found.
 */
export async function resolveFromWikipedia(event, fetchImpl = fetch) {
  const question = String(event || '').trim();
  if (question.length < 12) return null;

  const titles = await searchTitles(question, fetchImpl);
  const pages = await fetchExtracts(titles, fetchImpl);
  const candidates = [];

  for (const page of pages) {
    const outcome = outcomeFromExtract(page.extract);
    if (!outcome?.winner) continue;
    const relevance = pageRelevance(question, page.title, page.extract);
    if (relevance < 0.34) continue;
    if (!contextCompatible(question, page.title, outcome.sentence)) continue;
    const rank = relevance + Math.min(0.12, outcome.sentence.length / 5000);
    candidates.push({ ...page, ...outcome, relevance, rank });
  }

  candidates.sort((a, b) => b.rank - a.rank);
  const claim = claimedSubject(question);

  for (const best of candidates) {
    let outcome = null;
    if (claim) {
      if (namesMatch(claim, best.winner)) outcome = 'yes';
      else if (best.loser && namesMatch(claim, best.loser)) outcome = 'no';
    } else if (namesMatch(question, best.winner)) {
      outcome = 'yes';
    } else if (best.loser && namesMatch(question, best.loser) && !namesMatch(question, best.winner)) {
      outcome = 'no';
    }

    if (!outcome) continue;

    return {
      outcome,
      resolved: true,
      resolved_yes: outcome === 'yes',
      winner: best.winner,
      resolved_at: null,
      sources: [`https://en.wikipedia.org/wiki/${encodeURIComponent(best.title.replace(/ /g, '_'))}`],
      summary: `${best.sentence} Source: English Wikipedia article "${best.title}".`,
      evidence: {
        type: 'wikipedia_explicit_outcome',
        title: best.title,
        quote: best.sentence,
        quote_verified: compactWhitespace(best.extract).includes(compactWhitespace(best.sentence)),
        relevance: Number(best.relevance.toFixed(3)),
      },
    };
  }

  return null;
}

/**
 * Resolve a broad public-event proposition and shape it like the miner's other
 * EVENT_OUTCOME_RESOLUTION answers. This remains evidence, not cryptographic
 * verification: `verified` is always false and the source URL is carried with
 * the answer.
 */
export async function resolvePublicEvent(question, { fetchImpl = fetch } = {}) {
  let outcome;
  try {
    outcome = await resolveFromWikipedia(question, fetchImpl);
  } catch (err) {
    return {
      answer: null,
      metadata: {
        error: 'public_record_lookup_error',
        message: `Public-record outcome lookup failed closed: ${err.message}`,
      },
    };
  }

  if (!outcome) {
    return {
      answer: null,
      metadata: {
        error: 'absent_public_record',
        message: `No explicit public-record outcome evidence matched "${String(question || '').slice(0, 120)}".`,
      },
    };
  }

  const answer = {
    status: 'resolved',
    resolved: true,
    winner: outcome.winner,
    result: outcome.outcome,
    event: question,
    outcome: outcome.outcome,
    resolved_yes: outcome.resolved_yes,
    resolved_at: outcome.resolved_at,
    sources: outcome.sources,
    source: 'wikipedia',
    verified: false,
    proof_available: false,
    proof: null,
    summary: outcome.summary,
    evidence: outcome.evidence,
    resolution: {
      status: RECONCILE_STATUS.SETTLED,
      expected_winner: null,
      actual_winner: outcome.winner,
      outcome_matches_consensus: null,
      consensus: null,
      cross_venue: null,
      settlement: null,
    },
  };

  return {
    answer,
    metadata: {
      source: 'wikipedia',
      verification: 'none',
      resolution_status: RECONCILE_STATUS.SETTLED,
      settlement_source: 'wikipedia_public_record',
      expectation_source: null,
    },
  };
}

export const __testing = {
  outcomeFromExtract,
  claimedSubject,
  namesMatch,
  pageRelevance,
  contextCompatible,
  searchVariants,
};
