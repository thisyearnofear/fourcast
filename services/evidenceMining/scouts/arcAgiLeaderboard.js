import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const URL = 'https://arc.markbarney.net/kaggle-leaderboard';
const KAGGLE_URL = 'https://www.kaggle.com/competitions/arc-prize-2026-arc-agi-3/leaderboard';
const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';
const TARGET_TEAM = 'Yi-Chia Chen @ Fields Model';

function decodeEntities(text) {
  return String(text || '')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function parseAsOf(asOf) {
  const m = String(asOf || '').match(/(\d{1,2}) ([A-Za-z]+) (\d{4}) at (\d{2}):(\d{2}) UTC/);
  if (!m) return null;
  const months = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const month = months[m[2].toLowerCase()];
  if (!month) return null;
  return `${m[3]}-${String(month).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
}

function parseTopRows(html) {
  const table = String(html).match(/ARC-AGI-3 leaderboard: top 10 as of ([^<]+)<\/h2><table>.*?<tbody>(.*?)<\/tbody>/s);
  if (!table) return null;
  const rows = [...table[2].matchAll(/<tr><td>(\d+)<\/td><td>(.*?)<\/td><td>([0-9.]+)<\/td><\/tr>/g)]
    .map((m) => ({ rank: Number(m[1]), team: decodeEntities(m[2]), score: Number(m[3]) }));
  return rows.length ? { asOf: table[1].trim(), rows } : null;
}

export const arcAgiLeaderboardScout = {
  id: 'arc-agi3-kaggle-public-leaderboard',
  supports(market) {
    return /ARC-AGI-3/i.test(market.question || '') && /Yi-Chia Chen/i.test(market.question || '') && /private leaderboard/i.test(market.question || '');
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const res = await fetchImpl(URL, {
      headers: { Accept: 'text/html', 'User-Agent': UA },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`ARC leaderboard ${res.status}`);
    const html = await res.text();
    const parsed = parseTopRows(html);
    if (!parsed) return [];
    const target = parsed.rows.find((r) => r.team === TARGET_TEAM);
    const second = parsed.rows.find((r) => r.rank === 2);
    if (!target || target.rank !== 1 || !second) return [];
    const teamCount = Number((html.match(/(\d+) teams are on the public board/) || [])[1] || 0);
    const asOfDate = parseAsOf(parsed.asOf) || isoDateOnly(now);
    const gap = Number((target.score - second.score).toFixed(2));
    const note =
      `As of ${asOfDate}: the ARC-AGI-3 public Kaggle leaderboard tracker timestamped ${parsed.asOf}, sourced from the official Kaggle public leaderboard and refreshed every half hour, ` +
      `ranks ${TARGET_TEAM} first with ${target.score}, ahead of ${second.team} at ${second.score} — a ${gap}-point lead. ` +
      `${teamCount ? `The public board lists ${teamCount} teams. ` : ''}` +
      `Kaggle submissions closed on Nov 2, so the remaining uncertainty is private-leaderboard re-evaluation rather than further public-board improvement. ` +
      `This is public-leaderboard evidence; the market resolves on the final private leaderboard.`;

    return [createEvidenceCandidate({
      market,
      scout: 'arc-agi3-kaggle-public-leaderboard',
      note,
      links: [URL, KAGGLE_URL],
      claimDate: asOfDate,
      quote: html.match(/<section><h2>ARC-AGI-3 leaderboard: top 10 as of.*?<\/section>/s)?.[0]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 1000) || '',
      confidence: 'MEDIUM',
      sourceClass: 'web',
      exactExtraction: true,
      rationale: 'Structured niche-community leaderboard evidence quantifies the exact public-board gap for a high-value ARC-AGI market.',
      extra: {
        evidenceNature: 'current_state',
        extractedFacts: { asOf: parsed.asOf, targetRank: target.rank, targetScore: target.score, secondTeam: second.team, secondScore: second.score, gapPoints: gap, teamCount },
      },
    })];
  },
};
