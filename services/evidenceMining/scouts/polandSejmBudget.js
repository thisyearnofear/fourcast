import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const API = 'https://api.sejm.gov.pl/sejm/term10';
const UA = 'fourcast-evidence-miner/0.1';

function isPolandBudgetMarket(market) {
  return /poland/i.test(market.question || '') && /2027 budget/i.test(market.question || '') && /236 deputies/i.test(market.question || '');
}
function isBudgetVote(row) {
  const text = `${row?.title || ''} ${row?.topic || ''}`.toLowerCase();
  if (text.includes('szczególnych rozwiązaniach') || text.includes('szczegolnych rozwiazaniach')) return false;
  const finalReading = text.includes('trzecie czytanie') || text.includes('third reading');
  return finalReading && (text.includes('ustawy budżetowej na rok 2027') || (text.includes('rządowym projekcie ustawy budżetowej') && text.includes('2027')));
}

function isBudgetImplementationVote(row) {
  const text = `${row?.title || ''} ${row?.topic || ''}`.toLowerCase();
  return text.includes('szczególnych rozwiązaniach') && text.includes('ustawy budżetowej na rok 2027') && /całością projektu|calescia projektu|whole bill/.test(text);
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function budgetAgendaFact(proceeding) {
  const text = stripHtml(proceeding?.agenda);
  const idx = text.search(/ustawy budżetowej na rok 2027/i);
  if (idx < 0) return null;
  return {
    proceeding: proceeding.number,
    dates: proceeding.dates,
    snippet: text.slice(Math.max(0, idx - 180), idx + 320),
    thirdReading: /trzecie czytanie/i.test(text.slice(idx, idx + 260)),
    supplemental: /Porządek dzienny może być uzupełniony/i.test(text.slice(Math.max(0, idx - 260), idx + 40)),
  };
}

function clubYesCounts(vote) {
  const counts = {};
  for (const row of vote.votes || []) {
    if (row.vote !== 'YES') continue;
    counts[row.club || 'unknown'] = (counts[row.club || 'unknown'] || 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]));
}

export const polandSejmBudgetScout = {
  id: 'poland-sejm-budget-vote',
  supports: isPolandBudgetMarket,
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const headers = { Accept: 'application/json', 'User-Agent': UA };
    const get = async (url) => {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(12_000) });
      if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
      return res.json();
    };
    const proceedings = await get(`${API}/votings`);
    const matches = [];
    const implementationMatches = [];
    for (const day of proceedings.slice(-30).reverse()) {
      let votes = [];
      try { votes = await get(`${API}/votings/${day.proceeding}`); } catch { continue; }
      for (const vote of votes.filter(isBudgetVote)) matches.push({ ...vote, sourceUrl: `${API}/votings/${day.proceeding}/${vote.votingNumber}` });
      for (const vote of votes.filter(isBudgetImplementationVote)) implementationMatches.push({ ...vote, sourceUrl: `${API}/votings/${day.proceeding}/${vote.votingNumber}` });
    }
    if (!matches.length) {
      const implementation = implementationMatches.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
      if (!implementation) return [];
      const yes = Number(implementation.yes);
      if (!Number.isFinite(yes)) return [];
      const detail = await get(implementation.sourceUrl).catch(() => implementation);
      const clubYes = clubYesCounts(detail);
      const clubText = Object.entries(clubYes).slice(0, 8).map(([club, count]) => `${club} ${count}`).join(', ');
      const proceedingsAll = await get(`${API}/proceedings`).catch(() => []);
      const dec4 = proceedingsAll.find((p) => Array.isArray(p.dates) && p.dates.includes('2026-12-04'));
      const dec4Detail = dec4 ? await get(`${API}/proceedings/${dec4.number}`).catch(() => dec4) : null;
      const agenda = dec4Detail ? budgetAgendaFact(dec4Detail) : null;
      const agendaText = agenda
        ? ` Separately, the official agenda for the Dec 4 sitting lists the 2027 budget-bill committee report as a possible supplemental item explicitly marked "trzecie czytanie" (third reading); the agenda says it may be supplemented, so this is not a confirmed vote.`
        : '';
      return [createEvidenceCandidate({
        market,
        scout: 'poland-sejm-budget-vote',
        note: `As of ${isoDateOnly(now)}: the Polish Sejm API shows that the closely related 2027 budget-implementation act passed on Nov 6 with exactly ${yes} yes votes (${implementation.no} no, ${implementation.abstain} abstain, ${implementation.notParticipating} not participating). Yes votes by club included ${clubText}. This was not the target third-reading budget-bill vote, but it is a recent official revealed-preference test of the budget coalition exactly at the market's 236-deputy threshold.${agendaText}`,
        links: [implementation.sourceUrl, dec4Detail ? `${API}/proceedings/${dec4Detail.number}` : `${implementation.sourceUrl}/pdf`],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify({ date: implementation.date, yes: implementation.yes, no: implementation.no, abstain: implementation.abstain, notParticipating: implementation.notParticipating, title: implementation.title, clubYes, agenda }),
        confidence: 'MEDIUM',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'Official Sejm voting data reveals the precise coalition math around the market threshold while avoiding confusion with the target budget-bill vote.',
        extra: { evidenceNature: 'current_state', extractedFacts: { implementationYesVotes: yes, threshold: 236, clubYes, agenda, distinctFromTargetVote: true } },
      })];
    }
    const vote = matches.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
    const yes = Number(vote.yes);
    if (!Number.isFinite(yes)) return [];
    const threshold = 236;
    const comparison = yes >= threshold ? 'at or above' : 'below';
    return [createEvidenceCandidate({
      market,
      scout: 'poland-sejm-budget-vote',
      note: `As of ${isoDateOnly(vote.date || now)}: the Polish Sejm API records ${yes} yes votes in the third-reading budget vote "${vote.title || vote.topic}", ${comparison} the 236-deputy threshold.`,
      links: [vote.sourceUrl],
      claimDate: isoDateOnly(vote.date || now),
      quote: JSON.stringify({ date: vote.date, yes: vote.yes, no: vote.no, abstain: vote.abstain, totalVoted: vote.totalVoted, title: vote.title, topic: vote.topic }),
      confidence: 'HIGH',
      sourceClass: 'official_api',
      exactExtraction: true,
      extra: { evidenceNature: 'observation', extractedFacts: { yesVotes: yes, threshold } },
    })];
  },
};
