import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const STATES = {
  oklahoma: { fips: '40', abbr: 'OK' },
  texas: { fips: '48', abbr: 'TX' },
  california: { fips: '06', abbr: 'CA' },
  nebraska: { fips: '31', abbr: 'NE' },
};

function stateForQuestion(question) {
  const q = String(question || '').toLowerCase();
  for (const [name, state] of Object.entries(STATES)) {
    if (q.includes(name)) return { name, ...state };
  }
  return null;
}

function extractThreshold(question) {
  const m = String(question || '').match(/(\d+(?:\.\d+)?)\s*%\+\s*of\s+([A-Za-z ]+)\s+in severe drought/i) ||
    String(question || '').match(/(\d+(?:\.\d+)?)\s*%\s*or\s+more\s+of\s+([A-Za-z ]+)/i);
  return m ? Number(m[1]) : null;
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((x) => x.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(',');
    return Object.fromEntries(headers.map((h, i) => [h, cols[i]?.trim() ?? '']));
  });
}

function apiUrl(state, startdate, enddate) {
  const params = new URLSearchParams({
    aoi: state.fips,
    startdate,
    enddate,
    statisticsType: '1',
  });
  return `https://usdmdataservices.unl.edu/api/StateStatistics/GetDroughtSeverityStatisticsByAreaPercent?${params.toString()}`;
}

function formatDateMMDDYYYY(d) {
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}/${d.getUTCFullYear()}`;
}

export const usdmStateDroughtScout = {
  id: 'usdm-state-drought',
  supports(market) {
    return /USDM|U\.S\. Drought Monitor|severe drought/i.test(market.question) && Boolean(stateForQuestion(market.question));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const state = stateForQuestion(market.question);
    const threshold = extractThreshold(market.question);
    if (!state || threshold == null) return [];

    const start = new Date(now.getTime() - 21 * 86_400_000);
    const url = apiUrl(state, formatDateMMDDYYYY(start), formatDateMMDDYYYY(now));
    const res = await fetchImpl(url, {
      headers: { Accept: 'text/csv', 'User-Agent': 'fourcast-evidence-miner/0.1' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`USDM statistics -> ${res.status}`);
    const rows = parseCsv(await res.text())
      .filter((r) => r.MapDate && r.D2 !== undefined)
      .sort((a, b) => Date.parse(a.ValidStart) - Date.parse(b.ValidStart));
    if (!rows.length) return [];

    const latest = rows[rows.length - 1];
    const prior = rows.length > 1 ? rows[rows.length - 2] : null;
    const d2 = Number(latest.D2);
    const priorD2 = prior ? Number(prior.D2) : null;
    const margin = d2 - threshold;
    const comparison = margin >= 0 ? `${margin.toFixed(2)} percentage points above` : `${Math.abs(margin).toFixed(2)} percentage points below`;
    const weekMove = priorD2 == null
      ? 'no prior-week comparison in the fetched window'
      : Math.abs(d2 - priorD2) < 0.005
        ? 'unchanged from the prior weekly map'
        : `${d2 > priorD2 ? 'up' : 'down'} ${Math.abs(d2 - priorD2).toFixed(2)} points from the prior weekly map`;

    const note =
      `As of ${isoDateOnly(now)}: the latest U.S. Drought Monitor statistics for ${state.name[0].toUpperCase()}${state.name.slice(1)} show ${d2.toFixed(2)}% of the state in D2-or-worse drought ` +
      `on the map valid ${latest.ValidStart} through ${latest.ValidEnd}, ${comparison} the market's ${threshold}% threshold. ` +
      `That is ${weekMove}. This is current-map evidence, not the target future weekly map.`;

    return [
      createEvidenceCandidate({
        market,
        scout: 'usdm-state-drought',
        note,
        links: [url, 'https://droughtmonitor.unl.edu/DmData/DataDownload/ComprehensiveStatistics.aspx'],
        claimDate: isoDateOnly(now),
        quote: rows.length ? `MapDate,StateAbbreviation,None,D0,D1,D2,D3,D4,ValidStart,ValidEnd,StatisticFormatID\n${Object.values(latest).join(',')}` : '',
        confidence: 'MEDIUM',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'Official USDM weekly cumulative state statistics provide current drought positioning relative to the market threshold.',
        extra: {
          evidenceNature: 'current_state',
          extractedFacts: {
            state: state.abbr,
            latestMapDate: latest.MapDate,
            validStart: latest.ValidStart,
            validEnd: latest.ValidEnd,
            d2PlusPercent: d2,
            thresholdPercent: threshold,
            marginPoints: margin,
            priorD2PlusPercent: priorD2,
          },
        },
      }),
    ];
  },
};
