import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const API = 'https://caqm.nic.in/website/api/Home/Getlatestdocumentpolicy?category=10&subcategory=18';
const UA = 'fourcast-evidence-miner/0.1';

function supportsCaqmGrapMarket(market) {
  return /CAQM/i.test(market.question || '') && /GRAP Stage (III|IV|3|4)/i.test(market.question || '') && /Delhi-NCR/i.test(market.question || '');
}

function orderDate(row) {
  return row.publishDate || row.updatedDatetimeString || row.blinkerStartDate || null;
}

function parseOrderDate(row) {
  const explicitTitleDate = String(row.title || '').match(/Order dated\s+(\d{1,2})\.(\d{1,2})\.\s*(\d{4})/i);
  if (explicitTitleDate) return Date.UTC(Number(explicitTitleDate[3]), Number(explicitTitleDate[2]) - 1, Number(explicitTitleDate[1]));
  const raw = orderDate(row);
  const parsed = Date.parse(raw || '');
  return Number.isFinite(parsed) ? parsed : null;
}

function isInvocation(row) {
  const title = String(row?.title || '').toLowerCase();
  return title.includes('invocation') && (title.includes('stage-iii') || title.includes('stage iv') || title.includes('stage-iv') || title.includes('stage iii'));
}

function isStageTwoOnly(row) {
  const title = String(row?.title || '').toLowerCase();
  return title.includes('stage-ii') || title.includes('stage ii');
}

export const caqmGrapOrdersScout = {
  id: 'caqm-grap-orders',
  supports: supportsCaqmGrapMarket,
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const res = await fetchImpl(API, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`CAQM GRAP orders API -> ${res.status}`);
    const body = await res.json();
    const rows = Array.isArray(body?.data) ? body.data : [];
    if (!rows.length) return [];

    const windowStart = Date.UTC(2026, 11, 2, 0, 0, 0);
    const windowEnd = Date.UTC(2026, 11, 11, 18, 30, 0);
    const invocations = rows
      .filter(isInvocation)
      .map((row) => ({ ...row, timestamp: parseOrderDate(row) }))
      .filter((row) => row.timestamp && row.timestamp >= windowStart && row.timestamp <= windowEnd)
      .sort((a, b) => b.timestamp - a.timestamp);

    if (invocations.length) {
      const row = invocations[0];
      return [createEvidenceCandidate({
        market,
        scout: this.id,
        note: `As of ${isoDateOnly(row.timestamp)}: the official CAQM GRAP orders feed lists "${row.title}", an invocation of GRAP Stage III or IV for Delhi-NCR inside the market window.`,
        links: [API],
        claimDate: isoDateOnly(row.timestamp),
        quote: JSON.stringify({ documentId: row.documentId, title: row.title, publishDate: row.publishDate, updatedDatetimeString: row.updatedDatetimeString }),
        confidence: 'HIGH',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'The official CAQM document feed explicitly labels the order as a Stage III/IV invocation.',
        extra: { evidenceNature: 'observation', extractedFacts: { invocationFound: true, documentId: row.documentId, title: row.title } },
      })];
    }

    const latest = rows
      .map((row) => ({ ...row, timestamp: parseOrderDate(row) }))
      .filter((row) => row.timestamp)
      .sort((a, b) => b.timestamp - a.timestamp)[0];
    if (!latest) return [];
    const stageTwo = isStageTwoOnly(latest);
    return [createEvidenceCandidate({
      market,
      scout: this.id,
      note: `As of ${isoDateOnly(now)}: the official CAQM GRAP orders feed currently has no new Stage III/IV invocation order in the Dec 2-11 market window; its latest listed GRAP order is "${latest.title}". This is current-feed evidence, not a guarantee that no order will be issued later.`,
      links: [API],
      claimDate: isoDateOnly(now),
      quote: JSON.stringify({ latest: { documentId: latest.documentId, title: latest.title, publishDate: latest.publishDate, updatedDatetimeString: latest.updatedDatetimeString }, stageTwo }),
      confidence: 'MEDIUM',
      sourceClass: 'official_api',
      exactExtraction: true,
      rationale: 'Absence evidence from the exact official orders feed; useful only as current-state evidence and must not overclaim the future window.',
      extra: { evidenceNature: 'current_state', extractedFacts: { invocationFound: false, latestTitle: latest.title, latestIsStageTwoOnly: stageTwo } },
    })];
  },
};
