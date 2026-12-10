import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const CALENDAR_URL = 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
const STATEMENT_BASE = 'https://www.federalreserve.gov/newsevents/pressreleases';
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const MAX_STATEMENTS = 3;

function extractTarget(question) {
  const m = String(question || '').match(/([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})/);
  if (!m) return null;
  const month = MONTHS[m[1].toLowerCase()];
  if (month == null) return null;
  return new Date(Date.UTC(Number(m[3]), month, Number(m[2])));
}

function statementLinks(html, target) {
  const seen = new Set();
  const links = [];
  for (const m of String(html).matchAll(/monetary(20\d{2})(\d{2})(\d{2})a\.htm/g)) {
    const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    if (!Number.isFinite(date.getTime()) || date.getTime() >= target.getTime()) continue;
    const href = `${STATEMENT_BASE}/monetary${m[1]}${m[2]}${m[3]}a.htm`;
    if (seen.has(href)) continue;
    seen.add(href);
    links.push({ date, href });
  }
  return links.sort((a, b) => b.date - a.date);
}

function parseVoting(html) {
  const text = String(html).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const against = text.match(/Voting against the monetary policy action (?:were|was) (.{1,400}?)(?:,?\s+who preferred|\s+at this meeting)/);
  if (!against) return null;
  const preferred = text.match(/who preferred to (raise|lower|maintain) the target range[^.]{0,160}\./);
  const names = against[1]
    .split(/,| and /)
    .map((x) => x.replace(/^(and|who)\s+/i, '').trim())
    .filter((x) => /^[A-Z][A-Za-z.\- ]+$/.test(x) && x.length < 40);
  return { names, preferred: preferred ? preferred[0].trim().replace(/^who\s+/i, '') : null };
}

export const fomcDissentScout = {
  id: 'fomc-prior-statement-dissents',
  supports(market) {
    const q = market.question || '';
    return /FOMC/.test(q) && /dissenting vote|dissent/i.test(q) && Boolean(extractTarget(q));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const target = extractTarget(market.question);
    if (!target || target.getTime() <= now.getTime()) return [];

    const calendarRes = await fetchImpl(CALENDAR_URL, {
      headers: { Accept: 'text/html', 'User-Agent': 'fourcast-evidence-miner/0.1' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!calendarRes.ok) throw new Error(`FOMC calendar -> ${calendarRes.status}`);
    const candidates = statementLinks(await calendarRes.text(), target).slice(0, MAX_STATEMENTS + 2);

    const reviewed = [];
    for (const link of candidates) {
      if (reviewed.filter((r) => r.dissent).length >= MAX_STATEMENTS) break;
      const res = await fetchImpl(link.href, {
        headers: { Accept: 'text/html', 'User-Agent': 'fourcast-evidence-miner/0.1' },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) continue;
      const parsed = parseVoting(await res.text());
      if (parsed) reviewed.push({ ...link, ...parsed });
    }
    if (!reviewed.length) return [];

    const [latest, ...older] = reviewed;
    const olderText = older
      .map((r) => `${r.date.toISOString().slice(0, 10)} (${r.names.length} dissent${r.names.length === 1 ? '' : 's'})`)
      .join(', ');
    const note =
      `As of ${isoDateOnly(now)}: the most recent FOMC statement listing a dissent is ${latest.date.toISOString().slice(0, 10)}, ` +
      `where ${latest.names.length} policymaker${latest.names.length === 1 ? '' : 's'} (${latest.names.join(', ')}) voted against the action` +
      (latest.preferred ? ` and ${latest.preferred.replace(/\.$/, '')}` : '') +
      `.` +
      (olderText ? ` The preceding dissenting statements were ${olderText}.` : '') +
      ' This is a dated count of actual votes in prior statements, not a prediction of the upcoming vote.';

    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [latest.href, CALENDAR_URL],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify({
          statementDate: latest.date.toISOString().slice(0, 10),
          dissenters: latest.names,
          preferred: latest.preferred,
          priorStatements: older.map((r) => ({ date: r.date.toISOString().slice(0, 10), dissenters: r.names })),
        }),
        confidence: 'MEDIUM',
        sourceClass: 'official_page',
        exactExtraction: true,
        rationale:
          'Recent FOMC statements are the best public signal for whether the next statement will again record a dissent; the extraction is a verbatim vote count.',
        extra: {
          evidenceNature: 'observation',
          extractedFacts: {
            latestDissentStatement: latest.date.toISOString().slice(0, 10),
            latestDissenters: latest.names,
            latestPreferredAction: latest.preferred,
            priorDissentCounts: older.map((r) => ({ date: r.date.toISOString().slice(0, 10), count: r.names.length })),
            targetStatementDate: target.toISOString().slice(0, 10),
          },
        },
      }),
    ];
  },
};
