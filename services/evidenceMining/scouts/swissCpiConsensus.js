import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const ARTICLE_URL = 'https://www.swissinfo.ch/ita/inflazione-verso-il-2%25-in-svizzera%3f-grande-attesa-per-nuovi-dati/92460412';
const CALENDAR_URL = 'https://statistik.admin.ch/en/agenda/2026-0060';
const UA = 'fourcast-evidence-miner/0.1';

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8217;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseArticle(html) {
  const text = stripHtml(html);
  const anchor = text.indexOf('Le stime per novembre non sono concordi');
  if (anchor < 0) return null;
  const extraction = text.slice(anchor, anchor + 1050);
  const range = extraction.match(/oscillano tra l'1,2% e l'1,6%, con una media attesa di poco superiore all'1,4%/i);
  const oil = extraction.match(/diminuzione dei prezzi del petrolio/i);
  const published = String(html).match(/(?:datePublished|article:published_time)["']?\s*[:=]\s*["']([^"']+)/i)?.[1] || null;
  return range ? { extraction, meanSlightlyAbovePct: 1.4, rangeLowPct: 1.2, rangeHighPct: 1.6, oilDisinflation: Boolean(oil), published } : null;
}

export const swissCpiConsensusScout = {
  id: 'swiss-cpi-awp-consensus-2026-11-30',
  supports(market) {
    return /Swiss FSO/i.test(market.question || '') && /Nov 2026 CPI YoY/i.test(market.question || '') && /1\.6%/i.test(market.question || '');
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const res = await fetchImpl(ARTICLE_URL, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`Swissinfo CPI article -> ${res.status}`);
    const parsed = parseArticle(await res.text());
    if (!parsed) return [];
    const claimDate = parsed.published ? isoDateOnly(new Date(parsed.published)) : isoDateOnly(now);
    return [createEvidenceCandidate({
      market,
      scout: this.id,
      note: `As of ${claimDate}: Swissinfo/Keystone-SDA reports that economist forecasts collected by AWP for November Swiss CPI range from 1.2% to 1.6% YoY, with a mean expectation only slightly above 1.4%, below the market's 1.6% threshold; the article attributes the expected slight slowdown mainly to falling oil, gasoline and heating-oil prices. This is survey/forecast evidence ahead of the official FSO release, not the release itself.`,
      links: [ARTICLE_URL, CALENDAR_URL],
      claimDate,
      quote: parsed.extraction,
      confidence: 'HIGH',
      sourceClass: 'web',
      exactExtraction: true,
      rationale: 'Fresh local-language economist-survey evidence directly bearing on the exact CPI threshold before the evidence cutoff.',
      extra: { evidenceNature: 'forecast', extractedFacts: { awpForecastLowPct: parsed.rangeLowPct, awpForecastHighPct: parsed.rangeHighPct, awpMeanDescription: 'slightly above 1.4%', thresholdPct: 1.6, oilDisinflationCited: parsed.oilDisinflation } },
    })];
  },
};
