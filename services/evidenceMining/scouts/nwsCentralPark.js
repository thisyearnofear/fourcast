import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const CENTRAL_PARK_POINT = '40.7794,-73.9692';
const NWS_UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';

function parseCentralParkQuestion(question) {
  const q = String(question || '');
  if (!/Central Park/i.test(q) || !/minimum temperature/i.test(q)) return null;
  const threshold = q.match(/(?:be\s*)?(\d+(?:\.\d+)?)°?F\s+or\s+higher/i);
  const date = q.match(/on\s+(Dec(?:ember)?\s+\d{1,2},\s+20\d{2})/i);
  if (!threshold || !date) return null;
  const parsedDate = new Date(date[1]);
  if (!Number.isFinite(parsedDate.getTime())) return null;
  const yyyy = parsedDate.getFullYear();
  const mm = String(parsedDate.getMonth() + 1).padStart(2, '0');
  const dd = String(parsedDate.getDate()).padStart(2, '0');
  return { thresholdF: Number(threshold[1]), targetDate: `${yyyy}-${mm}-${dd}`, dateText: date[1] };
}

async function fetchJson(url, fetchImpl) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/geo+json, application/json', 'User-Agent': NWS_UA },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`NWS ${url} -> ${res.status}`);
  return res.json();
}

export const nwsCentralParkScout = {
  id: 'nws-central-park-hourly-forecast',
  supports(market) {
    return Boolean(parseCentralParkQuestion(market.question));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const parsed = parseCentralParkQuestion(market.question);
    if (!parsed) return [];

    const pointUrl = `https://api.weather.gov/points/${CENTRAL_PARK_POINT}`;
    const point = await fetchJson(pointUrl, fetchImpl);
    const hourlyUrl = point?.properties?.forecastHourly;
    if (!hourlyUrl) return [];
    const hourly = await fetchJson(hourlyUrl, fetchImpl);
    const periods = (hourly?.properties?.periods || []).filter((p) => p.startTime?.startsWith(parsed.targetDate) && Number.isFinite(Number(p.temperature)));
    if (periods.length < 12) return [];

    const temps = periods.map((p) => Number(p.temperature));
    const minTemp = Math.min(...temps);
    const maxTemp = Math.max(...temps);
    const coldest = periods.filter((p) => Number(p.temperature) === minTemp).map((p) => p.startTime).slice(0, 3);
    const comparison = minTemp >= parsed.thresholdF ? 'at or above' : 'below';
    const margin = minTemp - parsed.thresholdF;

    const note =
      `As of ${isoDateOnly(now)}: the NWS hourly gridpoint forecast for Central Park shows a forecast minimum of ${minTemp}°F on ${parsed.targetDate}, ` +
      `${comparison} the market's ${parsed.thresholdF}°F threshold by ${Math.abs(margin).toFixed(0)}°F. ` +
      `The coldest forecast hours include ${coldest.join(', ')}. This is an official forecast, not the later climatological observation.`;

    return [
      createEvidenceCandidate({
        market,
        scout: 'nws-central-park-hourly-forecast',
        note,
        links: [hourlyUrl, pointUrl],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify(periods.filter((p) => Number(p.temperature) === minTemp).slice(0, 3)),
        confidence: 'MEDIUM',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'Official NWS hourly forecast provides the currently forecast minimum for the exact target local date.',
        extra: {
          evidenceNature: 'forecast',
          requiresHumanReview: true,
          extractedFacts: {
            targetDate: parsed.targetDate,
            thresholdF: parsed.thresholdF,
            forecastMinimumF: minTemp,
            forecastMaximumF: maxTemp,
            coldestHours: coldest,
            gridpoint: hourlyUrl,
          },
        },
      }),
    ];
  },
};
