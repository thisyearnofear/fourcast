import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

// WSV's stable Kaub gauge id; markets that name Kaub often link only the
// human-readable gauge pages, so derive the REST measurements URL from it.
const KAUB_STATION_ID = '1d26e504-7f9e-480a-b52c-5932be6549ab';
const KAUB_MEASUREMENTS_URL = `https://pegelonline.wsv.de/webservices/rest-api/v2/stations/${KAUB_STATION_ID}/W/measurements.json`;

function findMeasurementsUrl(market) {
  const direct = (market.dataSources || []).find((u) => /pegelonline\.wsv\.de\/webservices\/rest-api\/v2\/stations\/.*\/W\/measurements\.json/i.test(u));
  if (direct) return direct;
  const namesKaub = /kaub/i.test(market.question || '');
  const linksPegel = (market.dataSources || []).some((u) => /pegelonline\.wsv\.de/i.test(u));
  return namesKaub && linksPegel ? KAUB_MEASUREMENTS_URL : undefined;
}

function extractThresholdCm(question) {
  const m = String(question || '').match(/(?:above|over|greater than|at least|below|under|less than|at most)\s*(\d+(?:\.\d+)?)\s*cm/i);
  return m ? Number(m[1]) : null;
}

function hoursBetween(a, b) {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 3_600_000;
}

export const rhineKaubScout = {
  id: 'rhine-kaub-wsv',
  supports(market) {
    return /rhine/i.test(market.question) && /kaub/i.test(market.question) && Boolean(findMeasurementsUrl(market));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const url = findMeasurementsUrl(market);
    const threshold = extractThresholdCm(market.question);
    if (!url || threshold == null) return [];

    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'fourcast-evidence-miner/0.1' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`WSV measurements -> ${res.status}`);
    const rows = await res.json();
    const measurements = (Array.isArray(rows) ? rows : [])
      .filter((r) => Number.isFinite(Number(r.value)) && Number.isFinite(Date.parse(r.timestamp)))
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    if (!measurements.length) return [];

    const latest = measurements[measurements.length - 1];
    const last24h = measurements.filter((r) => hoursBetween(r.timestamp, latest.timestamp) <= 24);
    const values = last24h.map((r) => Number(r.value));
    const min24 = Math.min(...values);
    const max24 = Math.max(...values);
    const first24 = last24h[0] ? Number(last24h[0].value) : null;
    const delta24 = first24 == null ? null : Number(latest.value) - first24;
    const comparison = Number(latest.value) > threshold ? 'above' : Number(latest.value) === threshold ? 'at' : 'below';
    const trend = delta24 == null ? 'trend unavailable' : delta24 > 0 ? `up ${delta24.toFixed(0)} cm over the trailing 24h` : delta24 < 0 ? `down ${Math.abs(delta24).toFixed(0)} cm over the trailing 24h` : 'flat over the trailing 24h';

    const note =
      `As of ${isoDateOnly(now)}: WSV PEGELONLINE's latest Kaub Rhine water-level reading was ${Number(latest.value).toFixed(0)} cm ` +
      `at ${latest.timestamp}, ${comparison} the market's ${threshold} cm threshold. ` +
      `The trailing 24h range was ${min24.toFixed(0)}-${max24.toFixed(0)} cm (${trend}). ` +
      `This is current-condition evidence, not the future resolution reading.`;

    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [url],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify(latest),
        confidence: 'MEDIUM',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'Official gauge API provides current level and recent trend for a future water-level threshold market.',
        extra: {
          evidenceNature: 'observation',
          extractedFacts: {
            latestValueCm: Number(latest.value),
            latestTimestamp: latest.timestamp,
            thresholdCm: threshold,
            trailing24hMinCm: min24,
            trailing24hMaxCm: max24,
            trailing24hDeltaCm: delta24,
          },
        },
      }),
    ];
  },
};
