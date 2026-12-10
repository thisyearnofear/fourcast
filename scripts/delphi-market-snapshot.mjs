import fs from 'node:fs';
import path from 'node:path';

const MARKETS_URL = 'https://competition.delphi.fyi/markets.json';
const OUT = path.resolve('.delphi-evidence-miner/market-snapshots.jsonl');
const UA = 'fourcast-evidence-miner/0.1';

function parseArgs(argv) {
  const args = { once: false, intervalSeconds: 300 };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--once') args.once = true;
    if (argv[i] === '--interval-seconds') args.intervalSeconds = Number(argv[i + 1]);
  }
  return args;
}

function compact(market) {
  return {
    a: market.address,
    y: Number(market.odds?.yes),
    pj: Number(market.potsRemaining?.judgement),
    ps: Number(market.potsRemaining?.settlement),
    st: market.status,
    eo: Boolean(market.evidenceOpen),
    cut: market.evidenceCutoffAt || null,
  };
}

function readPrevious() {
  if (!fs.existsSync(OUT)) return null;
  const lines = fs.readFileSync(OUT, 'utf8').trim().split('\n').filter(Boolean);
  if (!lines.length) return null;
  try {
    return JSON.parse(lines[lines.length - 1]);
  } catch {
    return null;
  }
}

async function snapshot() {
  const res = await fetch(MARKETS_URL, { headers: { Accept: 'application/json', 'User-Agent': UA } });
  if (!res.ok) throw new Error(`markets.json -> ${res.status}`);
  const body = await res.json();
  const markets = (Array.isArray(body) ? body : body.markets || []).map(compact);
  const prev = readPrevious();
  const row = { at: new Date().toISOString(), markets };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.appendFileSync(OUT, `${JSON.stringify(row)}\n`);

  if (!prev) return { at: row.at, markets: markets.length, moves: [], drains: [] };
  const before = new Map(prev.markets.map((m) => [m.a, m]));
  const moves = [];
  const drains = [];
  for (const m of markets) {
    const p = before.get(m.a);
    if (!p) continue;
    if (Number.isFinite(m.y) && Number.isFinite(p.y) && Math.abs(m.y - p.y) >= 0.02) {
      moves.push({ a: m.a, from: p.y, to: m.y });
    }
    if (Number.isFinite(m.pj) && Number.isFinite(p.pj) && p.pj - m.pj > 0) {
      drains.push({ a: m.a, drained: p.pj - m.pj });
    }
  }
  return { at: row.at, markets: markets.length, moves, drains };
}

const args = parseArgs(process.argv.slice(2));
do {
  try {
    const result = await snapshot();
    console.log(JSON.stringify(result));
  } catch (err) {
    console.log(JSON.stringify({ at: new Date().toISOString(), error: err?.message || String(err) }));
  }
  if (args.once) break;
  await new Promise((resolve) => setTimeout(resolve, args.intervalSeconds * 1000));
} while (true);
