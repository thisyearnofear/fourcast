import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const PDF_URL = 'https://www.mof.go.jp/pri/reference/ssc/results/r8.7-9.pdf';
const ESRI_FIRST_PRELIM_URL = 'https://www.esri.cao.go.jp/en/sna/data/sokuhou/files/2026/qe263/pdf/gaiyou2631_e.pdf';
const UA = 'fourcast-evidence-miner/0.1';

function numericValue(str) {
  return /^-?\d+(?:\.\d+)?$/.test(str) ? Number(str) : null;
}

function seriesAtX(items, xMin, xMax) {
  return items
    .filter((it) => it.x >= xMin && it.x <= xMax && it.y > 180 && it.y < 500 && (numericValue(it.str) !== null || it.str === '▲'))
    .sort((a, b) => b.y - a.y);
}

function latestSignedValue(series) {
  const first = series.find((it) => numericValue(it.str) !== null && /\./.test(it.str));
  if (!first) return null;
  const minus = series.some((it) => it.str === '▲' && Math.abs(it.x - first.x) < 3 && first.y - it.y > 7 && first.y - it.y < 22);
  return { value: numericValue(first.str) * (minus ? -1 : 1), x: first.x, y: first.y, negative: minus };
}

export function parseCapexPdfTextItems(items) {
  const normalized = items
    .map((it) => ({ str: String(it.str || '').trim(), x: it.transform?.[4] ?? it.x, y: it.transform?.[5] ?? it.y }))
    .filter((it) => it.str && Number.isFinite(it.x) && Number.isFinite(it.y));
  const qoqAll = latestSignedValue(seriesAtX(normalized, 486, 494.5));
  const qoqManufacturing = latestSignedValue(seriesAtX(normalized, 498, 507));
  const qoqNonManufacturing = latestSignedValue(seriesAtX(normalized, 510, 519));
  const yoyAll = latestSignedValue(seriesAtX(normalized, 267, 273.5));
  return { qoqAll, qoqManufacturing, qoqNonManufacturing, yoyAll };
}

async function fetchPdf(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { Accept: 'application/pdf', 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`MoF corporate statistics PDF -> ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export const japanCorporateCapexScout = {
  id: 'japan-mof-corporate-capex-q3-2026',
  supports(market) {
    return /Japan's ESRI second preliminary/i.test(market.question || '') && /Jul-Sep 2026/i.test(market.question || '') && /annualized growth/i.test(market.question || '');
  },
  async scout(market, { fetchImpl = fetch, now = new Date(), pdfUrl = PDF_URL } = {}) {
    const data = await fetchPdf(pdfUrl, fetchImpl);
    if (!data) return [];
    const pdf = await getDocument({ data, useSystemFonts: true }).promise;
    const page = await pdf.getPage(1);
    const textContent = await page.getTextContent();
    await pdf.destroy();
    const parsed = parseCapexPdfTextItems(textContent.items);
    if (!parsed.qoqAll) return [];
    const claimDate = isoDateOnly(now);
    const direction = parsed.qoqAll.value >= 1.6 ? 'at or above' : 'below';
    const note =
      `As of ${claimDate}: Japan Ministry of Finance's newly released Q3 2026 Financial Statements Statistics of Corporations show seasonally adjusted all-industry investment in plant and equipment at ${parsed.qoqAll.value}% quarter-on-quarter` +
      `${parsed.yoyAll ? `, with year-on-year investment at ${parsed.yoyAll.value}%` : ''}. ` +
      `This capex series is a key input incorporated into Japan's second preliminary GDP estimate. The first preliminary GDP release showed real GDP at -0.1% annualized and private non-residential investment at +1.6% quarter-on-quarter, so the new corporate-statistics capex reading is ${direction} that initial investment pace. ` +
      `This is input evidence for the Dec 8 second preliminary GDP revision, not the revised GDP result itself.`;
    return [createEvidenceCandidate({
      market,
      scout: this.id,
      note,
      links: [pdfUrl, ESRI_FIRST_PRELIM_URL],
      claimDate,
      quote: JSON.stringify({ parsed, source: 'MoF Q3 2026 Financial Statements Statistics of Corporations, page 1 positional extraction' }),
      confidence: 'HIGH',
      sourceClass: 'official_feed',
      exactExtraction: true,
      rationale: 'Fresh official Japanese corporate-capex data is the key revision input for the second preliminary GDP market and can be captured minutes after release.',
      extra: { evidenceNature: 'observation', extractedFacts: { ...parsed, firstPrelimGdpAnnualizedPct: -0.1, firstPrelimCapexQoqPct: 1.6 } },
    })];
  },
};
