import { createEvidenceCandidate, isoDateOnly, normalizeWhitespace } from '../candidates.js';
import { buildMarketSearchQuery, firecrawlSearch, hostOf, pickBestSearchResult, sourceDomains } from '../retrieval.js';

function clip(text, max = 650) {
  const clean = normalizeWhitespace(text);
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trim()}…`;
}

function isOfficialResult(market, url) {
  const host = hostOf(url);
  return sourceDomains(market).some((d) => host === d || host.endsWith(`.${d}`));
}

function numbersIn(text) {
  return new Set((String(text || '').match(/-?\d+(?:\.\d+)?%?/g) || []).map((x) => x.replace(/%$/, '')));
}

function significantTokens(text) {
  const stop = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'will', 'from', 'into', 'are', 'was', 'were', 'has', 'have', 'had', 'not', 'per', 'its', 'reports']);
  return new Set((String(text || '').toLowerCase().match(/[a-z0-9][a-z0-9_-]{3,}/g) || []).filter((x) => !stop.has(x)));
}

function corroborateResult(best, alternatives) {
  const bestText = `${best.title} ${best.text}`;
  const bestNumbers = numbersIn(bestText);
  const bestTokens = significantTokens(bestText);
  for (const other of alternatives) {
    if (!other?.url || other.url === best.url) continue;
    if (hostOf(other.url) === hostOf(best.url)) continue;
    const otherText = `${other.title} ${other.text}`;
    const sharedNumbers = [...bestNumbers].filter((n) => numbersIn(otherText).has(n));
    const sharedTokens = [...bestTokens].filter((t) => significantTokens(otherText).has(t));
    if (sharedNumbers.length >= 1 && sharedTokens.length >= 3) {
      return { corroborated: true, corroboratedBy: other.url, sharedNumbers, sharedTokenCount: sharedTokens.length };
    }
  }
  return { corroborated: false, corroboratedBy: null, sharedNumbers: [], sharedTokenCount: 0 };
}

export const webSearchScout = {
  id: 'keyless-web-search',
  supports() {
    return true;
  },
  async scout(market, { fetchImpl = fetch, now = new Date(), numResults = 5 } = {}) {
    const query = buildMarketSearchQuery(market);
    const results = await firecrawlSearch(query, { fetchImpl, limit: numResults });
    const best = pickBestSearchResult(results, market);
    if (!best) return [];

    const { result, score } = best;
    const official = isOfficialResult(market, result.url);
    const corroboration = corroborateResult(result, results);
    const published = result.publishedDate ? ` The retrieval metadata dates it ${result.publishedDate.slice(0, 10)}.` : '';
    const corroborationText = corroboration.corroborated ? ' A second independent retrieved source shares at least one numeric fact and key terminology.' : ' No independent corroborating retrieved source was established.';
    const note =
      `As of ${isoDateOnly(now)}: ${result.title || 'A retrieved source'} reports: "${clip(result.text)}".` +
      `${published}${corroborationText} This evidence bears on the market question "${market.question}" and requires human review before submission.`;

    return [
      createEvidenceCandidate({
        market,
        scout: 'keyless-web-search',
        note,
        links: corroboration.corroborated ? [result.url, corroboration.corroboratedBy] : [result.url],
        claimDate: isoDateOnly(now),
        quote: `${result.title || ''}\n${result.text}`,
        confidence: official ? 'MEDIUM' : corroboration.corroborated ? 'LOW_MEDIUM' : 'LOW',
        sourceClass: official ? 'official_page' : 'web',
        exactExtraction: false,
        rationale: `Best keyless web-search hit; deterministic relevance score ${score.toFixed(2)}.`,
        extra: {
          evidenceNature: 'web_mention',
          requiresHumanReview: true,
          retrieval: {
            query,
            score,
            title: result.title,
            publishedDate: result.publishedDate,
            corroborated: corroboration.corroborated,
            corroboratedBy: corroboration.corroboratedBy,
            sharedNumbers: corroboration.sharedNumbers,
            sharedTokenCount: corroboration.sharedTokenCount,
          },
        },
      }),
    ];
  },
};
