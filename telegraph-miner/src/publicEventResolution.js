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
  // Quantity phrases ("more than 2,000") are verification constraints, not
  // topical content — keeping them in the search query starves the index.
  const contentOnly = stripped
    .replace(/(?:more than|over|at least|exceeding|approximately|nearly|about|around)\s+[\d,]+(?:\.\d+)?\s*(?:million|billion|thousand)?/gi, ' ')
    .replace(/\b(?:more than|over|at least|exceeding)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const contentTokensList = tokens(contentOnly);
  // Verbose propositions dilute the search index: "2022 medibank data breach
  // expose customer health information" matches nothing, while its head tokens
  // identify the event exactly. Truncated prefixes recover the right page.
  const prefixes = [8, 5].map((n) => contentTokensList.slice(0, n).join(' ')).filter((v) => v.length >= 12);
  // Entity-directed retrieval: for incidents documented as sections inside a
  // parent article, token-soup searches surface sibling-event articles (the
  // Optus breach outranks everything for Medibank phrasings) while the parent
  // article is the top hit for its own name. The anchor entity is the highest-
  // precision query available — but cap total variants since the wiki API
  // rate-limits bursts.
  const entityVariants = propositionEntities(stripped)
    .flatMap((entity) => {
      const year = (stripped.match(/\b(?:19|20)\d{2}\b/) || [])[0];
      return [year ? `${entity} ${year}` : null, entity];
    })
    .filter(Boolean);
  return unique([...entityVariants, ...prefixes, stripped, contentOnly]).slice(0, 5);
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

const OCCURRENCE_AUX = /^(?:did|does|do|was|were|is|are|has|have|had)\s+/i;
const CONTEST_MARKERS = /\b(?:win|won|wins|beat|beats|defeat|defeats|defeated|claim|claims|claimed|secure|secures|secured|capture|captured|retain|retained|champion|champions|championship|winner|victorious|victory|pole position|finalist|runner-up|title)\b/i;
const OCCURRENCE_NEGATION = /\b(?:not|never|no)\b/i;

/**
 * Occurrence-style propositions ask whether something happened ("Did the CL0P
 * group exploit the MOVEit vulnerability?") rather than who won a contest.
 * They are only eligible when no contest marker is present: winner-style
 * questions must stay on the strict winner/loser path, because a loser's name
 * also appears in the outcome sentence and a token-coverage test cannot tell
 * the winner from the runner-up. Returns null whenever in doubt.
 */
function occurrenceProposition(event) {
  const text = String(event || '').replace(/\s+/g, ' ').trim().replace(/[?!.]+$/g, '');
  if (!OCCURRENCE_AUX.test(text)) return null;
  if (CONTEST_MARKERS.test(text)) return null;
  if (OCCURRENCE_NEGATION.test(text)) return null;
  const stripped = text.replace(OCCURRENCE_AUX, '').trim();
  if (stripped.length < 12) return null;
  return stripped;
}

function stemMatch(token, haySet) {
  if (haySet.has(token)) return true;
  if (token.length < 4) return false;
  for (const candidate of haySet) {
    if (candidate.length < 4) continue;
    if (candidate.startsWith(token) || token.startsWith(candidate)) return true;
  }
  return false;
}


/**
 * Small curated verb families for occurrence coverage. Stemming already
 * approximates morphology; these families approximate the one remaining
 * lexical gap that decides real cases: the record says "paralysed" where the
 * question says "disrupt", "exfiltrated" where it says "expose". Membership is
 * deliberately narrow and symmetric within a family — severity-distinct verbs
 * (destroy, publish) stay out so fabrication cannot ride the expansion.
 */
const VERB_FAMILIES = [
  ['disrupt', 'paralyse', 'paralyze', 'halt', 'suspend', 'shutdown', 'shut', 'block', 'interrupt', 'cripple', 'disable'],
  ['expose', 'exfiltrate', 'steal', 'stole', 'compromise'],
];

function familyTokens(token) {
  for (const family of VERB_FAMILIES) {
    if (family.some((member) => token.startsWith(member) || member.startsWith(token))) return family;
  }
  return [token];
}

function stemMatchAny(token, haySet) {
  if (stemMatch(token, haySet)) return true;
  for (const member of familyTokens(token)) {
    if (member !== token && stemMatch(member, haySet)) return true;
  }
  return false;
}

function parseScaledNumber(raw, scale) {
  const value = Number(String(raw || '').replace(/,/g, ''));
  if (!Number.isFinite(value)) return null;
  const multiplier = /million/i.test(scale || '') ? 1e6 : /billion/i.test(scale || '') ? 1e9 : /thousand/i.test(scale || '') ? 1e3 : 1;
  return value * multiplier;
}

/**
 * Comparative numeric claims ("more than 2,000 organizations") must verify
 * arithmetically against an explicit number with the same unit in the extract.
 * Returns true when every such claim is confirmed, false when any claim cannot
 * be confirmed — the proposition then stays unresolved rather than guessed.
 */
function numericClaimsConfirmed(proposition, head) {
  const claims = [];
  const claimRe = /\b(more than|over|at least|exceeding)\s+([\d,]+(?:\.\d+)?)\s*(million|billion|thousand)?\s+([a-z]+)/gi;
  let match;
  while ((match = claimRe.exec(proposition))) {
    claims.push({ inclusive: match[1].toLowerCase() === 'at least', threshold: parseScaledNumber(match[2], match[3]), unit: match[4].toLowerCase() });
  }
  if (!claims.length) return true;

  const numbers = [];
  const numRe = /\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(million|billion|thousand)?\s+([a-z]+)/gi;
  while ((match = numRe.exec(head))) {
    const prefix = head.slice(0, match.index).trimEnd();
    const bounded = /(?:\b(?:under|below|up to|at most|fewer than|less than|no more than|not more than|not over|not exceeding|nearly|almost|about|around|roughly|approximately|estimated|between|from|not|only up to)|[<>~≤≥–-])$/i.test(prefix);
    const strict = /\b(?:more than|over|exceeding)$/i.test(prefix);
    numbers.push({ value: parseScaledNumber(match[1], match[2]), unit: match[3].toLowerCase(), strict, bounded });
  }

  return claims.every((claim) => {
    // Do not pick the biggest same-unit number from an ambiguous passage.
    const matching = numbers.filter((row) => row.unit.replace(/s$/, '') === claim.unit.replace(/s$/, ''));
    if (matching.length !== 1 || claim.threshold == null) return false;
    const [row] = matching;
    if (row.value == null || row.bounded) return false;
    return row.value > claim.threshold || (row.value === claim.threshold && (claim.inclusive || row.strict));
  });
}

/**
 * Confirm an occurrence proposition against an article extract. Conservative
 * by construction: every content token of the proposition must be visible in
 * the extract head (stem-tolerant), years must match exactly, numeric claims
 * must verify arithmetically, and anything short of that is unresolved rather
 * than "no" — absence of evidence is not evidence of absence.
 */
function occurrenceConfirmation(proposition, extract, title = '') {
  // Incidents are often covered in sections deep inside a parent article
  // (the Medibank cyberattack lives inside the Medibank article), so the scan
  // window is wider than the lede-focused contest window. Precision is
  // unaffected: the exact-year, coverage, quote-window and arithmetic guards
  // apply unchanged. Section headers stay in the text — they are the article's
  // own framing of the event ("2022 cyberattack") and part of the record.
  const head = compactWhitespace(String(extract || '')).slice(0, 12000);
  if (!head) return null;
  // Comparative quantity phrases are question phrasing, not content: they are
  // verified arithmetically by numericClaimsConfirmed instead of by coverage.
  const contentText = String(proposition)
    .replace(/(?:more than|over|at least|exceeding|approximately|nearly|about|around)\s+[\d,]+(?:\.\d+)?\s*(?:million|billion|thousand)?/gi, ' ')
    .replace(/\b(?:more than|over|at least|exceeding)\b/gi, ' ');
  // Calendar scaffolding (months, weekdays) is excluded from required coverage
  // for the same reason comparative quantities are: a sentence confirming the
  // event rarely restates the month, while the exact-year check above already
  // anchors the proposition in time. "Did the July 2024 outage affect airlines?"
  // is confirmed by evidence about airlines in the 2024 outage, not by the word
  // "july" reappearing.
  const CALENDAR = new Set([
    'january', 'february', 'march', 'april', 'may', 'june', 'july',
    'august', 'september', 'october', 'november', 'december',
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  ]);
  const propTokens = tokens(contentText).filter((token) => !/^\d+$/.test(token) && !CALENDAR.has(token));
  if (propTokens.length < 3) return null;

  const years = proposition.match(/\b(?:19|20)\d{2}\b/g) || [];
  const titleYears = new Set(String(title || '').match(/\b(?:19|20)\d{2}\b/g) || []);
  const articleYears = new Set([...(head.match(/\b(?:19|20)\d{2}\b/g) || []), ...titleYears]);
  if (years.some((year) => !articleYears.has(year))) return null;
  // A year-scoped article title is part of the public record. It anchors the
  // claim even when later timeline/background sections mention other years;
  // without this, the confirming sentence itself has to restate the year and
  // exact propositions fail against their own canonical articles.
  const yearAnchoredByTitle = years.length > 0 && years.every((year) => titleYears.has(year));
  const competingYear = years.length > 0 && !yearAnchoredByTitle && [...articleYears].some((year) => !years.includes(year));

  const hayTokens = new Set(tokens(head));
  const hits = propTokens.filter((token) => stemMatchAny(token, hayTokens));
  const coverage = hits.length / propTokens.length;
  if (coverage < 0.85) return null;

  // Section headers are hard boundaries: a quote window never spans one, so the
  // quote stays verbatim contiguous text and header markup never bleeds into it.
  // The blocks must stay separate all the way through windowing — flattening
  // them into one array re-joins the boundary and a two-sentence window ends up
  // concatenating unrelated sections (the outage lede with the founding history),
  // which is exactly the non-verbatim assembly the boundary exists to prevent.
  const blocks = head
    .split(/={2,}\s*[^=]+?\s*={2,}/g)
    .map((block) => block
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence.length > 0))
    .filter((block) => block.length > 0);
  const sentences = blocks.flat().slice(0, 80);
  const blockOf = [];
  {
    let index = 0;
    for (const block of blocks) {
      for (let k = 0; k < block.length; k += 1) blockOf.push(index);
      index += 1;
    }
  }
  // Weight tokens by inverse sentence frequency so the quote prefers the
  // proposition's discriminative terms ("healthcare") over ubiquitous ones.
  const df = new Map();
  const sentenceTokenSets = sentences.map((sentence) => new Set(tokens(sentence)));
  for (const token of propTokens) {
    df.set(token, sentenceTokenSets.filter((set) => stemMatchAny(token, set)).length || 1);
  }
  // Confirming evidence is often distributed across two adjacent sentences
  // ("X was caused by Y. Many industries were affected — airlines …"), so the
  // quote window is one or two consecutive sentences, still verbatim and
  // contiguous, with token hits counted once per window.
  // Geographic qualifiers are claim semantics, not scenery: "disrupt port
  // operations in New Zealand" cannot be confirmed by evidence about Australia.
  // Geo tokens in the proposition must be restated inside the confirming
  // window itself — generic token hits anywhere in the article prove nothing
  // about the place the claim is scoped to.
  const geoTokens = propTokens.filter((token) => GEOGRAPHIC_ENTITY_TOKENS.has(token));
  const minHits = Math.min(3, propTokens.length);
  const quantitative = /\b(?:more than|over|at least|exceeding)\s+\d/i.test(proposition);
  const scoreWindow = (i, width) => {
    // An article can describe several incidents. Neither a date nor a count elsewhere in it supports this quote.
    const windowText = sentences.slice(i, i + width).join(' ');
    if (competingYear) {
      const dates = windowText.match(/\b(?:19|20)\d{2}\b/g) || [];
      if (dates.some((d) => !years.includes(d)) || years.some((y) => !dates.includes(y))) return null;
    }
    if (quantitative) {
      // The figure needs its own supporting sentence, not just an adjacent reference to the incident.
      if (!numericClaimsConfirmed(proposition, windowText)) return null;
      const supports = sentences.slice(i, i + width).some((sentence, offset) =>
        numericClaimsConfirmed(proposition, sentence)
        && propTokens.filter((token) => stemMatchAny(token, sentenceTokenSets[i + offset])).length >= minHits);
      if (!supports) return null;
    }
    const windowSet = new Set();
    for (let k = i; k < i + width; k += 1) {
      for (const token of sentenceTokenSets[k]) windowSet.add(token);
    }
    if (geoTokens.some((token) => !stemMatchAny(token, windowSet))) return null;
    let score = 0;
    let hits = 0;
    for (const token of propTokens) {
      if (!stemMatchAny(token, windowSet)) continue;
      hits += 1;
      score += 1 / df.get(token);
    }
    if (competingYear && hits < Math.ceil(propTokens.length * 0.85)) return null;
    return { score, hits };
  };
  // A second sentence is evidence distributed across the window, or it is padding.
  // Padding wins cheaply by restating the entity name ("CrowdStrike was co-founded…"
  // behind the outage sentence), so a two-sentence window is eligible only when it
  // outscores every overlapping single sentence by a clear margin: the extension
  // must carry real additional proposition content, not just ride along.
  const WIDTH2_MARGIN = 1.25;
  let quote = null;
  let quoteScore = 0;
  let quoteHits = 0;
  for (let i = 0; i < sentenceTokenSets.length; i += 1) {
    for (const width of [1, 2]) {
      if (i + width > sentenceTokenSets.length) continue;
      // never across a section boundary: the joined text would not be verbatim
      if (width === 2 && blockOf[i] !== blockOf[i + 1]) continue;
      const got = scoreWindow(i, width);
      if (!got || got.hits < minHits) continue;
      if (width === 2) {
        const first = scoreWindow(i, 1);
        const second = scoreWindow(i + 1, 1);
        const bestSingle = Math.max(
          first && first.hits >= minHits ? first.score : 0,
          second && second.hits >= minHits ? second.score : 0,
        );
        if (bestSingle > 0 && got.score < bestSingle * WIDTH2_MARGIN) continue;
      }
      if (got.score > quoteScore) {
        quoteScore = got.score;
        quoteHits = got.hits;
        quote = sentences.slice(i, i + width).join(' ');
      }
    }
  }
  if (!quote || quoteHits < minHits) return null;
  return { quote, coverage };
}



const GEOGRAPHIC_ENTITY_TOKENS = new Set([
  'australia', 'australian', 'russia', 'russian', 'united', 'states', 'america', 'american',
  'china', 'chinese', 'britain', 'british', 'england', 'english', 'uk', 'europe', 'european',
  'india', 'indian', 'japan', 'japanese', 'germany', 'german', 'france', 'french',
  'canada', 'canadian', 'ukraine', 'ukrainian', 'israel', 'israeli', 'zealand',
  'south', 'north', 'korea', 'korean', 'iran', 'iranian', 'us', 'usa',
]);

/**
 * Proper-noun anchor phrases in a proposition ("Medibank", "DP World", "MOVEit").
 * These are the subject entities the evidence must actually be about. Pure
 * geographic/nationality phrases are excluded: they appear in evidence about
 * almost anything and anchor nothing ("Australia imposed sanctions" — the
 * discriminative entity is the incident, not the country).
 */
function propositionEntities(proposition) {
  const CALENDAR_PROPER = new Set([
    'January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December',
    'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  ]);
  const matches = String(proposition || '').matchAll(/(?:^|\s)([A-Z][A-Za-z0-9'.&-]*(?:\s+(?:of\s+|the\s+)?[A-Z][A-Za-z0-9'.&-]*)*)/g);
  const entities = [];
  for (const match of matches) {
    const phrase = match[1].trim();
    if (!phrase || CALENDAR_PROPER.has(phrase)) continue;
    if (/^(?:Did|Does|Do|Was|Were|Is|Are|Has|Have|Had|The|A|An|In|On|At)$/.test(phrase)) continue;
    const normalized = normalizeText(phrase);
    if (normalized.length < 3) continue;
    const phraseTokens = normalized.split(' ');
    if (phraseTokens.every((token) => GEOGRAPHIC_ENTITY_TOKENS.has(token))) continue;
    entities.push(normalized);
  }
  return unique(entities);
}

/**
 * Entity prominence: the evidence article must be substantially about at least
 * one anchor entity — named in the title, or recurring in the scanned text.
 * Token coverage alone cannot carry this: at the 0.85 threshold the subject
 * entity itself can be the missing token, which is exactly how the 2022 Optus
 * breach article "confirmed" propositions about the 2022 Medibank breach —
 * same country, same year, same event type, zero mentions of the actual entity.
 */
function entityProminentIn(title, head, anchors) {
  if (!anchors.length) return true;
  const titleNorm = normalizeText(title);
  const headNorm = normalizeText(head);
  for (const anchor of anchors) {
    if (titleNorm.includes(anchor)) return true;
    let count = 0;
    let index = 0;
    while ((index = headNorm.indexOf(anchor, index)) !== -1) {
      count += 1;
      index += anchor.length;
      if (count >= 3) return true;
    }
  }
  return false;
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
  // List articles are indexes, not evidence: their adjacent sentences are about
  // other events entirely, so token overlap in a listicle proves nothing about
  // the proposition asked. Verification of the 2022 Optus breach must not be
  // "confirmed" by a List-of-cyberattacks paragraph on the DNC hack.
  if (/^list of\b/i.test(String(title).trim())) return 0;
  const hay = new Set(contentTokens(`${title} ${String(extract || '').slice(0, 12000)}`));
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
      srlimit: 10,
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

  const proposition = occurrenceProposition(question);
  if (proposition && !claimedSubject(question)) {
    const anchors = propositionEntities(proposition);
    const relevant = pages
      .map((page) => ({ ...page, relevance: pageRelevance(question, page.title, page.extract) }))
      .filter((page) => page.relevance >= 0.34)
      .sort((a, b) => b.relevance - a.relevance);

    for (const page of relevant) {
      if (!entityProminentIn(page.title, compactWhitespace(String(page.extract || '')).slice(0, 12000), anchors)) continue;
      const confirmation = occurrenceConfirmation(proposition, page.extract, page.title);
      if (!confirmation) continue;
      return {
        outcome: 'yes',
        resolved: true,
        resolved_yes: true,
        winner: null,
        resolved_at: null,
        sources: [`https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`],
        summary: `${confirmation.quote} Source: English Wikipedia article "${page.title}".`,
        evidence: {
          type: 'wikipedia_explicit_occurrence',
          title: page.title,
          quote: confirmation.quote,
          quote_verified: compactWhitespace(page.extract).includes(compactWhitespace(confirmation.quote)),
          relevance: Number(page.relevance.toFixed(3)),
          coverage: Number(confirmation.coverage.toFixed(3)),
        },
      };
    }
    return null;
  }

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

const PARALLEL_API = 'https://api.parallel.ai/v1beta/search';

/**
 * Objective-driven web retrieval (Parallel). The search backend does its own
 * query formulation from the proposition itself, which is the recall gap the
 * Wikipedia path cannot close: incidents documented in primary sources
 * (company newsroom statements, wire reporting) rather than in encyclopedia
 * articles. Results arrive with verbatim excerpts and publish dates, so the
 * same coverage, entity-anchor, quote-window and arithmetic guards apply
 * unchanged — the retrieval changes, the verification does not.
 */
async function parallelSearch(objective, key, fetchImpl = fetch) {
  if (!key) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetchImpl(PARALLEL_API, {
      method: 'POST',
      headers: { 'x-api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ objective, max_results: 5 }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`parallel http ${res.status}`);
    const body = await res.json();
    return Array.isArray(body?.results) ? body.results : null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolve an occurrence proposition against Parallel-retrieved primary
 * sources. Every guard of the Wikipedia path applies: relevance, entity
 * prominence, exact years, coverage, arithmetic, geographic scoping. Each
 * excerpt is verified on its own so a quote is always verbatim contiguous
 * text of one real chunk, never assembled across excerpt boundaries.
 */
export async function resolveFromParallel(event, { key = process.env.PARALLEL_API_KEY, fetchImpl = fetch } = {}) {
  const question = String(event || '').trim();
  if (question.length < 12) return null;
  const proposition = occurrenceProposition(question);
  if (!proposition || claimedSubject(question)) return null;

  const results = await parallelSearch(question, key, fetchImpl);
  if (!results?.length) return null;

  const anchors = propositionEntities(proposition);
  for (const result of results) {
    const title = String(result?.title || '');
    const url = String(result?.url || '');
    const excerpts = (Array.isArray(result?.excerpts) ? result.excerpts : [])
      .map((excerpt) =>
        compactWhitespace(
          String(excerpt || '')
            // Excerpts arrive as markdown: link syntax is markup noise in a
            // verbatim quote, so keep the link text and drop the target. The
            // quote then matches the page's rendered text, which is what a
            // reader following the source URL actually sees.
            .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1'),
        ),
      )
      .filter((excerpt) => excerpt.length > 80);
    if (!url || !excerpts.length) continue;
    const joined = excerpts.join(' ');
    const relevance = pageRelevance(question, title, joined);
    if (relevance < 0.34) continue;
    if (!entityProminentIn(title, joined.slice(0, 12000), anchors)) continue;
    for (const excerpt of excerpts) {
      const confirmation = occurrenceConfirmation(proposition, excerpt, title);
      if (!confirmation) continue;
      return {
        outcome: 'yes',
        resolved: true,
        resolved_yes: true,
        winner: null,
        resolved_at: null,
        sources: [url],
        summary: `${confirmation.quote} Source: ${title || url}.`,
        evidence: {
          type: 'parallel_primary_source_occurrence',
          title,
          url,
          publish_date: result.publish_date || null,
          quote: confirmation.quote,
          quote_verified: excerpt.includes(compactWhitespace(confirmation.quote)),
          relevance: Number(relevance.toFixed(3)),
          coverage: Number(confirmation.coverage.toFixed(3)),
        },
      };
    }
  }
  return null;
}

/**
 * Resolve a broad public-event proposition and shape it like the miner's other
 * EVENT_OUTCOME_RESOLUTION answers. This remains evidence, not cryptographic
 * verification: `verified` is always false and the source URL is carried with
 * the answer.
 */
export async function resolvePublicEvent(question, { fetchImpl = fetch, parallelKey = process.env.PARALLEL_API_KEY } = {}) {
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

  let source = 'wikipedia';
  if (!outcome && parallelKey) {
    // Wikipedia draws blank exactly where its corpus is thin: incidents covered
    // by primary sources but not yet (or never) encyclopedically. Retrieval
    // failure here is not an error of the resolution — fall through to the
    // same fail-closed outcome as before rather than erroring the request.
    try {
      const parallelOutcome = await resolveFromParallel(question, { key: parallelKey, fetchImpl });
      if (parallelOutcome) {
        outcome = parallelOutcome;
        source = 'parallel';
      }
    } catch {
      // retrieval backend unreachable — fail closed as before
    }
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
    source,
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
      source,
      verification: 'none',
      resolution_status: RECONCILE_STATUS.SETTLED,
      settlement_source: `${source}_public_record`,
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
  occurrenceProposition,
  occurrenceConfirmation,
  numericClaimsConfirmed,
  propositionEntities,
  entityProminentIn,
  stemMatchAny,
};
