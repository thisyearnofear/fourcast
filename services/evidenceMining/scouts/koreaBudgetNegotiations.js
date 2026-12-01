import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const AJU_URL = 'https://www.ajupress.com/view/20261130175270040';
const CHOSUN_URL = 'https://biz.chosun.com/en/en-policy/2026/11/29/DRUWOCHOZFBHHLF7GNG2GANUCI/';
const UA = 'fourcast-evidence-miner/0.1';

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAju(html) {
  const text = stripHtml(html);
  const published = String(html).match(/article:published_time"\s+content="([^"]+)/i)?.[1] || null;
  const start = text.indexOf('The Democratic Party (DP) and the People Power Party (PPP) failed');
  const end = text.indexOf('In addition to the budget proposal');
  if (start < 0) return null;
  return {
    published,
    extraction: text.slice(start, end > start ? end : start + 1500).slice(0, 1400),
    failedAgreement: /failed to reach an agreement/i.test(text),
    plenaryDec2: /plenary session scheduled for December 2/i.test(text),
  };
}

function parseChosun(html) {
  const text = stripHtml(html);
  const fragments = [
    'The National Assembly has decided to hold a plenary session on the 2nd',
    'A plenary session will be held at 2 p.m. on the 2nd',
    'If budget negotiations do not proceed smoothly',
  ];
  const positions = fragments.map((f) => text.indexOf(f)).filter((i) => i >= 0);
  if (!positions.length) return null;
  const start = Math.min(...positions);
  return {
    extraction: text.slice(start, start + 1050),
    plenary2pm: /2 p\.m\. on the 2nd/i.test(text),
    dec3Possible: /may also be convened on Dec\. 3/i.test(text),
  };
}

export const koreaBudgetNegotiationsScout = {
  id: 'korea-budget-negotiations-2026-11-30',
  supports(market) {
    return /Korean National Assembly/i.test(market.question || '') && /2027 budget bill/i.test(market.question || '') && /plenary vote/i.test(market.question || '');
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const [ajuRes, chosunRes] = await Promise.all([
      fetchImpl(AJU_URL, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) }),
      fetchImpl(CHOSUN_URL, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) }),
    ]);
    if (!ajuRes.ok) throw new Error(`Aju Press budget article -> ${ajuRes.status}`);
    if (!chosunRes.ok) throw new Error(`Chosun budget article -> ${chosunRes.status}`);
    const aju = parseAju(await ajuRes.text());
    const chosun = parseChosun(await chosunRes.text());
    if (!aju?.failedAgreement || !aju.plenaryDec2 || !chosun?.plenary2pm) return [];
    const publishedDate = aju.published ? isoDateOnly(new Date(aju.published)) : isoDateOnly(now);
    return [createEvidenceCandidate({
      market,
      scout: this.id,
      note: `As of ${publishedDate}: Aju Press reported at 17:52 KST that Korea's DP and PPP failed to agree on key 2027 budget issues, including the Future Response Fund, by the budget committee deadline; the government proposal therefore goes to the Dec 2 plenary as-is while negotiations continue. Chosun separately reports the plenary is scheduled for 2 p.m. on Dec 2 and that a Dec 3 session may be convened if negotiations do not proceed smoothly. This is current negotiation-status evidence, not the eventual vote result.`,
      links: [AJU_URL, CHOSUN_URL],
      claimDate: publishedDate,
      quote: `${aju.extraction}\n---\n${chosun.extraction}`.slice(0, 1800),
      confidence: 'HIGH',
      sourceClass: 'web',
      exactExtraction: true,
      rationale: 'Fresh same-day political reporting on the exact negotiation bottleneck and plenary schedule before the evidence cutoff.',
      extra: { evidenceNature: 'current_state', extractedFacts: { negotiationAgreementReached: false, plenaryDate: '2026-12-02', plenaryTimeKst: '14:00', dec3FallbackPossible: chosun.dec3Possible, articlePublishedAt: aju.published } },
    })];
  },
};
