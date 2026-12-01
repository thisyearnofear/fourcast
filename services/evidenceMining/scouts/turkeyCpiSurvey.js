import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const AA_URL = 'https://www.aa.com.tr/tr/ekonomi/aa-finansin-kasim-ayi-enflasyon-beklenti-anketi-sonuclandi/4140463';
const CNBC_URL = 'https://www.cnbce.com/haberler/cnbc-e-enflasyon-anketi-ekonomistlerin-kasim-ayi-beklentisi-belli-oldu-h42699';
const UA = 'fourcast-evidence-miner/0.1';

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&#8217;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchText(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Turkey CPI survey ${url} -> ${res.status}`);
  return res.text();
}

function parseAA(html) {
  const text = stripHtml(html);
  const has20 = /20 ekonomist/i.test(text);
  const monthly = text.match(/ortalaması yüzde 1,13/i) || text.match(/yüzde 1,13 artacağını/i);
  const annual = text.match(/yüzde 30,10['’a-z]*\s+(?:çıkması|seviyesine)/i) || text.match(/30,10/i);
  if (!has20 || !monthly || !annual) return null;
  const idx = text.search(/20 ekonomist|ortalaması yüzde 1,13/i);
  return { monthlyPct: 1.13, annualPct: 30.10, economists: 20, extraction: text.slice(Math.max(0, idx - 200), idx + 700) };
}

function parseCNBC(html) {
  const text = stripHtml(html);
  const has20 = /20 ekonomist/i.test(text);
  const annualMedian = text.match(/Yıllık enflasyon beklentisi medyanda yüzde 30,01/i) || text.match(/medyanda yüzde 30,01/i);
  const annualMean = text.match(/ortalamada yüzde 30,04/i) || text.match(/30,04/);
  const monthlyMedian = text.match(/aylık bazda yüzde 1,05/i) || text.match(/medyanda yüzde 1,05/i);
  if (!has20 || !annualMedian || !annualMean || !monthlyMedian) return null;
  const idx = text.search(/20 ekonomist|Yıllık enflasyon beklentisi/i);
  return { annualMedianPct: 30.01, annualMeanPct: 30.04, monthlyMedianPct: 1.05, economists: 20, extraction: text.slice(Math.max(0, idx - 200), idx + 700) };
}

export const turkeyCpiSurveyScout = {
  id: 'turkey-cpi-economist-surveys-2026-11',
  supports(market) {
    return /TurkStat/i.test(market.question || '') && /November 2026/i.test(market.question || '') && /30\.00%/i.test(market.question || '');
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const [aaHtml, cnbcHtml] = await Promise.all([fetchText(AA_URL, fetchImpl), fetchText(CNBC_URL, fetchImpl)]);
    const aa = parseAA(aaHtml);
    const cnbc = parseCNBC(cnbcHtml);
    if (!aa || !cnbc) return [];
    const claimDate = isoDateOnly(now);
    const note =
      `As of ${claimDate}: two independent Turkish economist surveys put November annual CPI just above the market's 30.00% threshold. ` +
      `AA Finans' survey of ${aa.economists} economists averaged ${aa.monthlyPct.toFixed(2)}% monthly inflation, implying ${aa.annualPct.toFixed(2)}% annual inflation versus 29.77% in October. ` +
      `CNBC-e's separate survey of ${cnbc.economists} economists produced a ${cnbc.annualMedianPct.toFixed(2)}% median and ${cnbc.annualMeanPct.toFixed(2)}% mean annual forecast (monthly median ${cnbc.monthlyMedianPct.toFixed(2)}%). ` +
      `These are pre-release economist expectations for the Dec 3 TurkStat print, not the official result.`;
    return [createEvidenceCandidate({
      market,
      scout: this.id,
      note,
      links: [AA_URL, CNBC_URL],
      claimDate,
      quote: `${aa.extraction}\n---\n${cnbc.extraction}`,
      confidence: 'HIGH',
      sourceClass: 'web',
      exactExtraction: true,
      rationale: 'Corroborating local-language economist surveys quantify inflation expectations relative to the exact 30% threshold.',
      extra: {
        evidenceNature: 'forecast',
        extractedFacts: { aa, cnbc: { annualMedianPct: cnbc.annualMedianPct, annualMeanPct: cnbc.annualMeanPct, monthlyMedianPct: cnbc.monthlyMedianPct, economists: cnbc.economists }, thresholdPct: 30.0 },
      },
    })];
  },
};
