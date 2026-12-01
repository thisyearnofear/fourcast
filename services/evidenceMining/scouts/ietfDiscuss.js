import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const DT_API = 'https://datatracker.ietf.org/api/v1';
const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';

function draftSlug(question) {
  const m = String(question || '').match(/\b(draft-[a-z0-9][a-z0-9-]+)\b/i);
  return m ? m[1].toLowerCase() : null;
}

function posSlug(uri) {
  const clean = String(uri || '').replace(/\/+$/, '');
  return clean.split('/').pop() || 'unknown';
}

function posLabel(slug) {
  return { noobj: 'No Objection', yes: 'Yes', discuss: 'DISCUSS', abstain: 'Abstain', norecord: 'No record' }[slug] || slug;
}

async function fetchJson(url, fetchImpl) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`IETF Datatracker ${url} -> ${res.status}`);
  return res.json();
}

async function fetchPersonNames(urls, fetchImpl) {
  const names = new Map();
  await Promise.all([...new Set(urls)].slice(0, 20).map(async (url) => {
    try {
      const absolute = url.startsWith('http') ? url : `https://datatracker.ietf.org${url}`;
      const person = await fetchJson(absolute, fetchImpl);
      names.set(url, person.name || person.ascii || absolute.split('/').filter(Boolean).pop());
    } catch {
      names.set(url, url.split('/').filter(Boolean).pop());
    }
  }));
  return names;
}

export const ietfDiscussScout = {
  id: 'ietf-datatracker-ballot',
  supports(market) {
    return /IESG/i.test(market.question) && /DISCUSS/i.test(market.question) && Boolean(draftSlug(market.question));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const draft = draftSlug(market.question);
    if (!draft) return [];
    const positionsUrl = `${DT_API}/doc/ballotpositiondocevent/?doc__name=${encodeURIComponent(draft)}&limit=100`;
    const body = await fetchJson(positionsUrl, fetchImpl);
    const events = (body.objects || [])
      .filter((e) => e.type === 'changed_ballot_position' && e.balloter && e.time)
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));

    const latestByBalloter = new Map();
    for (const event of events) latestByBalloter.set(event.balloter, event);
    const latest = [...latestByBalloter.values()].sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
    if (!latest.length) return [];

    const names = await fetchPersonNames(latest.map((e) => e.balloter), fetchImpl);
    const counts = {};
    for (const event of latest) {
      const pos = posSlug(event.pos);
      counts[pos] = (counts[pos] || 0) + 1;
    }
    const discussCount = counts.discuss || 0;
    const countText = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([pos, count]) => `${count} ${posLabel(pos)}`)
      .join(', ');
    const examples = latest.slice(0, 4).map((event) => {
      const name = names.get(event.balloter) || event.balloter;
      return `${name}: ${posLabel(posSlug(event.pos))} at ${event.time}`;
    }).join('; ');

    const note =
      `As of ${isoDateOnly(now)}: the IETF Datatracker ballot-position API for ${draft} shows ${latest.length} recorded balloter positions (${countText}). ` +
      `The current DISCUSS count is ${discussCount}. Latest recorded positions include ${examples}. ` +
      `This is current-state evidence, not a guarantee that no DISCUSS will be recorded before the market deadline.`;

    return [
      createEvidenceCandidate({
        market,
        scout: 'ietf-datatracker-ballot',
        note,
        links: [positionsUrl, `https://datatracker.ietf.org/doc/${draft}/`],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify(latest.map((e) => ({ balloter: names.get(e.balloter) || e.balloter, pos: posSlug(e.pos), time: e.time }))),
        confidence: 'HIGH',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'Official IETF Datatracker API exposes current ballot positions for a niche standards market.',
        extra: {
          evidenceNature: 'current_state',
          extractedFacts: {
            draft,
            currentPositions: latest.length,
            counts,
            discussCount,
            latestPositions: latest.map((e) => ({ balloter: names.get(e.balloter) || e.balloter, pos: posSlug(e.pos), time: e.time })),
          },
        },
      }),
    ];
  },
};
