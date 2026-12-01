/**
 * Keyless-first retrieval helpers for evidence mining.
 *
 * Firecrawl's anonymous search tier is used as the first rung. API keys are
 * optional and only increase limits; no paid search is required for dry runs.
 */

const FIRECRAWL_SEARCH_V2 = 'https://api.firecrawl.dev/v2/search';
const FIRECRAWL_SCRAPE_V1 = 'https://api.firecrawl.dev/v1/scrape';

function firecrawlHeaders() {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (process.env.FIRECRAWL_API_KEY) headers.Authorization = `Bearer ${process.env.FIRECRAWL_API_KEY}`;
  return headers;
}

export function normalizeFirecrawlResults(body, { maxCharacters = 900 } = {}) {
  const rows = Array.isArray(body?.data) ? body.data : body?.data?.web || [];
  return rows
    .map((r) => ({
      title: r.title || r.metadata?.title || '',
      url: r.url || '',
      publishedDate: r.publishedDate || r.metadata?.publishedTime || r.metadata?.date || null,
      text: (r.markdown || r.description || r.excerpt || r.metadata?.description || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxCharacters),
    }))
    .filter((r) => r.url && r.text.length > 40);
}

export async function firecrawlSearch(query, {
  limit = 5,
  timeoutMs = 20_000,
  fetchImpl = fetch,
  maxCharacters = 900,
} = {}) {
  const res = await fetchImpl(FIRECRAWL_SEARCH_V2, {
    method: 'POST',
    headers: firecrawlHeaders(),
    body: JSON.stringify({ query, limit }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`firecrawl search -> ${res.status}`);
  const body = await res.json();
  return normalizeFirecrawlResults(body, { maxCharacters });
}

export async function firecrawlScrape(url, {
  timeoutMs = 20_000,
  fetchImpl = fetch,
  maxCharacters = 12_000,
} = {}) {
  const res = await fetchImpl(FIRECRAWL_SCRAPE_V1, {
    method: 'POST',
    headers: firecrawlHeaders(),
    body: JSON.stringify({ url, formats: ['markdown'] }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`firecrawl scrape -> ${res.status}`);
  const body = await res.json();
  const markdown = body?.data?.markdown || '';
  return markdown.slice(0, maxCharacters);
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

export function sourceDomains(market) {
  return [...new Set((market.dataSources || []).map(hostOf).filter(Boolean))];
}

export function buildMarketSearchQuery(market) {
  const domains = sourceDomains(market).slice(0, 2);
  const domainHint = domains.length ? ` (${domains.join(' OR ')})` : '';
  return `${market.question} latest evidence data source${domainHint}`;
}

function significantTokens(text) {
  const stop = new Set(['will', 'the', 'and', 'for', 'with', 'that', 'this', 'per', 'its', 'are', 'was', 'were', 'from', 'into', 'report', 'show']);
  return (String(text || '').toLowerCase().match(/[a-z0-9][a-z0-9_-]{2,}/g) || []).filter((x) => !stop.has(x));
}

export function scoreSearchResultForMarket(result, market) {
  const text = `${result.title} ${result.text}`.toLowerCase();
  const questionTokens = significantTokens(market.question);
  const overlap = questionTokens.filter((t) => text.includes(t)).length;
  const overlapScore = Math.min(4, overlap) * 0.8;
  const numberScore = /-?\d+(?:\.\d+)?%?/.test(text) ? 1.4 : 0;
  const dateScore = /\b(20\d{2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(text) ? 0.8 : 0;
  const resultHost = hostOf(result.url);
  const officialScore = sourceDomains(market).some((d) => resultHost === d || resultHost.endsWith(`.${d}`)) ? 3 : 0;
  const badHostPenalty = /(facebook|x\.com|twitter|reddit|tiktok|instagram)/.test(resultHost) ? 2.5 : 0;
  return overlapScore + numberScore + dateScore + officialScore - badHostPenalty;
}

export function pickBestSearchResult(results, market, { minimumScore = 3.2 } = {}) {
  const scored = results
    .map((result) => ({ result, score: scoreSearchResultForMarket(result, market) }))
    .sort((a, b) => b.score - a.score);
  return scored.length && scored[0].score >= minimumScore ? scored[0] : null;
}
