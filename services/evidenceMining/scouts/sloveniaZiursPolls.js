import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const NINAMEDIA_URL = 'http://ninamedia.si/arhivi/category/vox';
const COMPARISON_URL = 'https://siol.net/novice/slovenija/primerjava-javnomnenjskih-raziskav-pred-referendumom-o-interventnem-zakonu-707201';
const UA = 'fourcast-evidence-miner/0.1';

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8211;/g, '–')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function slovenianNumber(text) {
  return Number(String(text || '').replace(',', '.'));
}

function parseNinamedia(html) {
  const text = stripHtml(html);
  const turnout = text.match(/vsekakor se bom udeležil referenduma\s+(\d+,\d)/i);
  const likelyTurnout = text.match(/verjetno se bom udeležil referenduma\s+(\d+,\d)/i);
  const voteSection = text.match(/Ali ste za to, da se uvell?javi Zakon o interventnih ukrepih[\s\S]{0,500}?za\s+(\d+,\d)\s+proti\s+(\d+,\d)\s+ne vem\s+(\d+,\d)/i) ||
    text.match(/Ali ste za to, da se uveljavi Zakon o interventnih ukrepih[\s\S]{0,500}?za\s+(\d+,\d)\s+proti\s+(\d+,\d)\s+ne vem\s+(\d+,\d)/i);
  if (!turnout || !voteSection) return null;
  const certainTurnout = slovenianNumber(turnout[1]);
  const probableTurnout = likelyTurnout ? slovenianNumber(likelyTurnout[1]) : null;
  const forPct = slovenianNumber(voteSection[1]);
  const againstPct = slovenianNumber(voteSection[2]);
  const undecidedPct = slovenianNumber(voteSection[3]);
  const validForShare = (forPct / (forPct + againstPct)) * 100;
  return {
    certainTurnout,
    probableTurnout,
    forPct,
    againstPct,
    undecidedPct,
    validForShare,
    extraction: text.slice(Math.max(0, text.indexOf('Kako verjetno se boste udeležili') - 20), text.indexOf('Ali bi bil pred dokončno')).slice(0, 900),
  };
}

function parseComparison(html) {
  const text = stripHtml(html);
  const mediana = text.match(/Mediana[\s\S]{0,500}?podpira\s+39\s+odstotkov[\s\S]{0,180}?proti\s+interventnemu\s+zakonu\s+pa\s+bi\s+glasovalo\s+36,8\s+odstotka[\s\S]{0,160}?22,3\s+odstotka/i);
  const againstCorrection = text.match(/Proti zakonu je namreč\s+38,6\s+odstotka/i);
  if (!mediana) return null;
  return {
    medianaForPct: 39,
    medianaAgainstPct: againstCorrection ? 38.6 : 36.8,
    medianaUndecidedPct: 22.3,
    extraction: text.slice(Math.max(0, text.indexOf('Enako vprašanje') - 20), text.indexOf('Javnomnenjski raziskavi')).slice(0, 900),
  };
}

export const sloveniaZiursPollsScout = {
  id: 'slovenia-ziurs-november-polls',
  supports(market) {
    return /DVK/i.test(market.question || '') && /ZIURS/i.test(market.question || '') && /(valid votes FOR|turnout)/i.test(market.question || '');
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const [ninRes, cmpRes] = await Promise.all([
      fetchImpl(NINAMEDIA_URL, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) }),
      fetchImpl(COMPARISON_URL, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) }),
    ]);
    if (!ninRes.ok) throw new Error(`Ninamedia archive -> ${ninRes.status}`);
    if (!cmpRes.ok) throw new Error(`Siol comparison -> ${cmpRes.status}`);
    const nin = parseNinamedia(await ninRes.text());
    const cmp = parseComparison(await cmpRes.text());
    if (!nin) return [];
    const claimDate = '2026-11-25';
    const quote = [nin.extraction, cmp?.extraction].filter(Boolean).join('\n---\n').slice(0, 1600);

    if (/turnout/i.test(market.question)) {
      return [createEvidenceCandidate({
        market,
        scout: this.id,
        note: `As of ${claimDate}: Ninamedia's Nov 16-18 Vox Populi survey reports 59.3% of respondents said they would definitely vote in Slovenia's Dec 6 ZIURS referendum and another ${nin.probableTurnout}% said they would probably vote. These are stated turnout intentions, not actual DVK turnout.`,
        links: [NINAMEDIA_URL],
        claimDate,
        quote: nin.extraction,
        confidence: 'HIGH',
        sourceClass: 'web',
        exactExtraction: true,
        rationale: 'Direct pollster publication with exact question wording and sample-period context; useful pre-cutoff local-language evidence.',
        extra: { evidenceNature: 'observation', extractedFacts: { certainTurnoutIntentPct: nin.certainTurnout, probableTurnoutIntentPct: nin.probableTurnout, surveyStart: '2026-11-16', surveyEnd: '2026-11-18', sampleSize: 700 } },
      })];
    }

    const normalized = nin.validForShare.toFixed(1);
    const medianaText = cmp ? ` A Siol comparison reports the near-contemporaneous Mediana/POP TV poll at 39.0% FOR and ${cmp.medianaAgainstPct}% against with ${cmp.medianaUndecidedPct}% undecided.` : '';
    return [createEvidenceCandidate({
      market,
      scout: this.id,
      note: `As of ${claimDate}: Ninamedia's Nov 16-18 survey of 700 respondents reports ${nin.forPct}% FOR and ${nin.againstPct}% against ZIURS, with ${nin.undecidedPct}% undecided; excluding undecided respondents, FOR is ${normalized}% of decided responses.${medianaText} These are survey responses, not the later DVK result.`,
      links: cmp ? [NINAMEDIA_URL, COMPARISON_URL] : [NINAMEDIA_URL],
      claimDate,
      quote,
      confidence: 'HIGH',
      sourceClass: 'web',
      exactExtraction: true,
      rationale: 'Direct pollster publication plus an independent Slovenian comparison of the two November polls; useful pre-cutoff local-language evidence.',
      extra: { evidenceNature: 'observation', extractedFacts: { ninamediaForPct: nin.forPct, ninamediaAgainstPct: nin.againstPct, ninamediaUndecidedPct: nin.undecidedPct, decidedForSharePct: Number(normalized), medianaForPct: cmp?.medianaForPct, medianaAgainstPct: cmp?.medianaAgainstPct, medianaUndecidedPct: cmp?.medianaUndecidedPct } },
    })];
  },
};
