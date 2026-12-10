import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';
const OFFICIAL_BROADCASTS = 'https://lichess.org/api/broadcast?nb=30';
const TOUR_NAME = 'FIDE World Chess Championship 2026';
const TOUR_SLUG = 'fide-world-chess-championship-2026';
const LEGACY_TARGET_GAME = 8;
const LEGACY_MIN_GAME = 6;
const POINTS_TARGET_GAME = 14;
// Games 1-10 had completed before the points market was watched, so the first
// genuinely fresh evidence is Game 11's result.
const POINTS_MIN_GAME = 11;
const POINTS_THRESHOLD = 7.5;

function isPointsQuestion(question) {
  return /at least 7\.5 points after Game 14/i.test(question || '') && /Gukesh/i.test(question || '') && /Sindarov/i.test(question || '');
}

function supportsQuestion(question) {
  return (
    (/After Game 8/i.test(question || '') && /Sindarov/i.test(question || '') && /strictly more points/i.test(question || '')) ||
    isPointsQuestion(question)
  );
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
      .filter((r) => /^Game \d+$/.test(r.name || ''))
      .map((r) => ({ ...r, gameNumber: Number(r.name.match(/Game (\d+)/)[1]) }))
      .filter((r) => r.gameNumber <= POINTS_TARGET_GAME)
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
    const pointsQuestion = isPointsQuestion(market.question);
    // Results from before this scope started watching were broadly reported
    // already, so generate candidates only for genuinely fresh completed games.
    if (latest.round.gameNumber < (pointsQuestion ? POINTS_MIN_GAME : LEGACY_MIN_GAME)) return [];
    const totals = detailed.reduce((acc, row) => {
      acc.sindarov += row.points.sindarov;
      acc.gukesh += row.points.gukesh;
      return acc;
    }, { sindarov: 0, gukesh: 0 });
    const latestStatus = latest.game.status;
    const latestPlayers = latest.game.players.map((p) => p.name).join(' vs ');
    const completed = detailed.map((row) => `Game ${row.round.gameNumber} ${row.game.status}`).join(', ');
    const targetGame = pointsQuestion ? POINTS_TARGET_GAME : LEGACY_TARGET_GAME;
    const remainingGames = targetGame - latest.round.gameNumber;
    const clinched = pointsQuestion && (totals.sindarov >= POINTS_THRESHOLD || totals.gukesh >= POINTS_THRESHOLD);

    const note = pointsQuestion
      ? `As of ${isoDateOnly(now)}: the Lichess official broadcast for the FIDE World Championship shows Game ${latest.round.gameNumber} finished ${latestStatus} (${latestPlayers}). ` +
        `Completed results through Game ${latest.round.gameNumber}: ${completed}. That leaves Sindarov on ${totals.sindarov.toFixed(1)} points and Gukesh on ${totals.gukesh.toFixed(1)} ` +
        (clinched
          ? `so the market's 7.5-point condition is already met by one player whose total cannot fall in the remaining games. `
          : `and, with ${remainingGames} game${remainingGames === 1 ? '' : 's'} left before the Game 14 checkpoint, reaching 7.5 points still needs ${(POINTS_THRESHOLD - totals.sindarov).toFixed(1)} more points from Sindarov and ${(POINTS_THRESHOLD - totals.gukesh).toFixed(1)} from Gukesh. `) +
        `This is completed-game evidence, not a call on the remaining games.`
      : `As of ${isoDateOnly(now)}: the Lichess official broadcast for the FIDE World Championship shows Game ${latest.round.gameNumber} finished ${latestStatus} (${latestPlayers}). ` +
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
          targetGame,
          remainingGames,
          ...(pointsQuestion
            ? {
                pointsThreshold: POINTS_THRESHOLD,
                needed: {
                  sindarov: Number((POINTS_THRESHOLD - totals.sindarov).toFixed(1)),
                  gukesh: Number((POINTS_THRESHOLD - totals.gukesh).toFixed(1)),
                },
                clinched,
              }
            : {}),
        },
      },
    })];
  },
};
