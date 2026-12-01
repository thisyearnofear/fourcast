import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';
const OFFICIAL_BROADCASTS = 'https://lichess.org/api/broadcast?nb=30';
const TOUR_NAME = 'FIDE World Chess Championship 2026';
const TOUR_SLUG = 'fide-world-chess-championship-2026';
const MAX_TARGET_GAME = 8;

function supportsQuestion(question) {
  return /After Game 8/i.test(question || '') && /Sindarov/i.test(question || '') && /strictly more points/i.test(question || '');
}

function statusPoints(status) {
  if (status === '1-0') return [1, 0];
  if (status === '0-1') return [0, 1];
  if (status === '½-½' || status === '1/2-1/2') return [0.5, 0.5];
  return null;
}

function pointsForSindarov(game) {
  const pts = statusPoints(game.status);
  if (!pts) return null;
  const names = (game.players || []).map((p) => p?.name || '');
  const firstIsSindarov = /Sindarov/i.test(names[0] || '');
  const secondIsSindarov = /Sindarov/i.test(names[1] || '');
  if (!firstIsSindarov && !secondIsSindarov) return null;
  const sindarov = firstIsSindarov ? pts[0] : pts[1];
  return { sindarov, gukesh: pts[0] + pts[1] - sindarov };
}

async function fetchText(url, fetchImpl) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Lichess broadcast ${url} -> ${res.status}`);
  return res.text();
}

async function fetchJson(url, fetchImpl) {
  return JSON.parse(await fetchText(url, fetchImpl));
}

export const fideChessMatchScout = {
  id: 'fide-chess-match-lichess-broadcast',
  supports(market) {
    return supportsQuestion(market.question);
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    if (!supportsQuestion(market.question)) return [];
    const ndjson = await fetchText(OFFICIAL_BROADCASTS, fetchImpl);
    const broadcasts = ndjson.trim().split(/\n+/).filter(Boolean).map((line) => JSON.parse(line));
    const tour = broadcasts.find((b) => b?.tour?.name === TOUR_NAME && Array.isArray(b.rounds));
    if (!tour) return [];

    const rounds = tour.rounds
      .filter((r) => /^Game [1-8]$/.test(r.name || ''))
      .map((r) => ({ ...r, gameNumber: Number(r.name.match(/Game (\d+)/)[1]) }))
      .sort((a, b) => a.gameNumber - b.gameNumber);
    const detailed = [];
    for (const round of rounds) {
      const endpoint = `https://lichess.org/api/broadcast/${TOUR_SLUG}/${round.slug}/${round.id}`;
      const body = await fetchJson(endpoint, fetchImpl);
      const game = body.games?.[0];
      const points = game ? pointsForSindarov(game) : null;
      if (game && points) detailed.push({ round, endpoint, game, points });
    }
    if (!detailed.length) return [];

    const latest = detailed[detailed.length - 1];
    // Game 5's result was broadly reported before this scout existed. The timing edge starts
    // when Game 6 or later completes, so do not generate a candidate for stale Game 1-5 state.
    if (latest.round.gameNumber < 6) return [];
    const totals = detailed.reduce((acc, row) => {
      acc.sindarov += row.points.sindarov;
      acc.gukesh += row.points.gukesh;
      return acc;
    }, { sindarov: 0, gukesh: 0 });
    const latestStatus = latest.game.status;
    const latestPlayers = latest.game.players.map((p) => p.name).join(' vs ');
    const completed = detailed.map((row) => `Game ${row.round.gameNumber} ${row.game.status}`).join(', ');
    const remainingGames = MAX_TARGET_GAME - latest.round.gameNumber;

    const note =
      `As of ${isoDateOnly(now)}: the Lichess official broadcast for the FIDE World Championship shows Game ${latest.round.gameNumber} finished ${latestStatus} (${latestPlayers}). ` +
      `Completed results through Game ${latest.round.gameNumber}: ${completed}. This gives Sindarov ${totals.sindarov} points and Gukesh ${totals.gukesh} points, ` +
      `${remainingGames} game${remainingGames === 1 ? '' : 's'} before the market's after-Game-8 checkpoint. ` +
      `This is completed-game evidence, not a prediction of Games ${latest.round.gameNumber + 1}-8.`;

    return [createEvidenceCandidate({
      market,
      scout: 'fide-chess-match-lichess-broadcast',
      note,
      links: [latest.round.url || latest.endpoint, 'https://gukeshvssindarov.com/en/games/'],
      claimDate: isoDateOnly(now),
      quote: JSON.stringify({ latestStatus, latestPlayers, totals, completed }),
      confidence: 'HIGH',
      sourceClass: 'official_feed',
      exactExtraction: true,
      rationale: 'Machine-readable live broadcast results provide time-sensitive completed-game evidence for the chess checkpoint market.',
      extra: {
        evidenceNature: 'observation',
        extractedFacts: {
          latestGame: latest.round.gameNumber,
          latestStatus,
          latestPlayers,
          totals,
          completedGames: detailed.map((row) => ({ game: row.round.gameNumber, status: row.game.status, sindarovPoints: row.points.sindarov })),
        },
      },
    })];
  },
};
