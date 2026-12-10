import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';
const DRAFT_UUID = '776c8e2a-5c25-469a-863f-f1abcb5470b8';
const API_URL = `https://api.riigikogu.ee/api/volumes/drafts/${DRAFT_UUID}?lang=ET`;
const PUBLIC_URL = `https://www.riigikogu.ee/tegevus/eelnoud/${DRAFT_UUID}/2027-aasta-riigieelarve-seadus/`;
// Baseline observed 2026-12-08: queued for third reading, proceedings open.
const BASELINE_STAGE = 'KOLMAS_LUGEMINE';
const BASELINE_STATUS = 'SAADETUD_III_LUGEMISELE';

const STATUS_GLOSS = {
  VASTU_VOETUD: 'adopted',
  TAGASI_LUKATUD: 'rejected',
  MENETLUS_LOPETATUD: 'proceedings terminated',
  TAGASTATUD: 'returned',
};

function supportsQuestion(question) {
  return /Riigikogu/i.test(question || '') && /1037\s*SE/i.test(question || '') && /third reading/i.test(question || '');
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function readApi(fetchImpl) {
  const res = await fetchImpl(API_URL, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Riigikogu draft API -> ${res.status}`);
  const draft = await res.json();
  return {
    source: 'api',
    stage: draft.activeDraftStage || null,
    status: draft.activeDraftStatus || null,
    statusDate: draft.activeDraftStatusDate || null,
    proceeding: draft.proceedingStatus || null,
  };
}

async function readPage(fetchImpl) {
  const res = await fetchImpl(PUBLIC_URL, {
    headers: { Accept: 'text/html', 'User-Agent': UA },
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Riigikogu draft page -> ${res.status}`);
  const text = stripHtml(await res.text());
  return {
    source: 'page',
    stage: text.match(/Etapp:\s*([A-ZÕÄÖÜ][^]{2,40}?)\s*Staatus:/)?.[1]?.trim() || null,
    status: text.match(/Staatus:\s*([A-ZÕÄÖÜ][^]{2,80}?)\s*(?:Muudatusettepanekute|Algataja|$)/)?.[1]?.trim() || null,
    statusDate: null,
    proceeding: null,
  };
}

export const riigikoguBudgetScout = {
  id: 'riigikogu-1037-se-third-reading',
  supports(market) {
    return supportsQuestion(market.question);
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    if (!supportsQuestion(market.question)) return [];
    let facts;
    try {
      facts = await readApi(fetchImpl);
    } catch {
      facts = await readPage(fetchImpl);
    }
    if (!facts.stage && !facts.status) return [];
    // Still exactly where it was on 2026-12-08: nothing new to report. The
    // detail endpoint omits proceedingStatus, so a missing value means open.
    const stillQueued = facts.stage === BASELINE_STAGE && facts.status === BASELINE_STATUS
      && (facts.proceeding === null || facts.proceeding === 'IN_PROCESS');
    if (stillQueued) return [];

    const gloss = facts.status && STATUS_GLOSS[facts.status] ? ` (${STATUS_GLOSS[facts.status]})` : '';
    const note =
      `As of ${isoDateOnly(now)}: the Riigikogu's official record for draft 1037 SE, the 2027 State Budget Act, shows stage "${facts.stage || 'unstated'}" ` +
      `and status "${facts.status || 'unstated'}"${gloss}` +
      (facts.statusDate ? `, with the status dated ${facts.statusDate}` : '') +
      (facts.proceeding ? `, and proceeding status "${facts.proceeding}"` : '') +
      `. On 2026-12-08 the same record showed stage "${BASELINE_STAGE}" and status "${BASELINE_STATUS}", so this reflects subsequent movement on the bill in the Riigikogu. ` +
      `The status field records the chamber's handling of the draft; it does not on its own state a vote tally.`;

    return [createEvidenceCandidate({
      market,
      scout: 'riigikogu-1037-se-third-reading',
      note,
      links: [PUBLIC_URL, API_URL],
      claimDate: isoDateOnly(now),
      quote: JSON.stringify({ source: facts.source, stage: facts.stage, status: facts.status, statusDate: facts.statusDate, proceeding: facts.proceeding, baseline: { stage: BASELINE_STAGE, status: BASELINE_STATUS } }),
      confidence: 'HIGH',
      sourceClass: facts.source === 'api' ? 'official_api' : 'official_page',
      exactExtraction: true,
      rationale: 'The Riigikogu draft record is the authoritative status for 1037 SE; a change from the third-reading queue is a decisive update on the budget vote.',
      extra: {
        evidenceNature: 'observation',
        extractedFacts: {
          source: facts.source,
          stage: facts.stage,
          status: facts.status,
          statusDate: facts.statusDate,
          proceeding: facts.proceeding,
          baselineStage: BASELINE_STAGE,
          baselineStatus: BASELINE_STATUS,
        },
      },
    })];
  },
};
