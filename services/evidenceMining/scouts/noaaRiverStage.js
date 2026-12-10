import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const NWPS_BASE = 'https://api.water.noaa.gov/nwps/v1/gauges';
const HUMAN_BASE = 'https://water.noaa.gov/gauges';
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const FORECAST_MATCH_WINDOW_MS = 6 * 3_600_000;

function findGaugeId(market) {
  for (const source of market.dataSources || []) {
    const fromUrl = String(source).match(/water\.noaa\.gov\/gauges\/([a-z0-9]{4,8})\b/i);
    if (fromUrl) return fromUrl[1].toUpperCase();
  }
  const question = market.question || '';
  const parenthesized = question.match(/\((?:NWS\s+(?:gauge\s+)?)?([A-Z0-9]{4,6})\)/);
  if (parenthesized) return parenthesized[1];
  const named = question.match(/NWS\s+(?:gauge\s+)?([A-Z0-9]{4,6})\b/);
  return named ? named[1] : null;
}

function extractThreshold(question) {
  const m = String(question || '').match(
    /(≥|>=|at or above|at least|above|over|greater than|below|under|less than|at most)\s*(\d+(?:\.\d+)?)\s*(?:ft|feet)\b/i
  );
  if (!m) return null;
  const above = !/below|under|less than|at most/i.test(m[1]);
  return { thresholdFt: Number(m[2]), above };
}

function extractTargetTime(question) {
  const m = String(question || '').match(
    /(?:at|by)\s*(\d{1,2}):(\d{2})\s*UTC\s+on\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2}),?\s*(\d{4})/i
  );
  if (!m) return null;
  const month = MONTHS[m[3].toLowerCase()];
  if (month == null) return null;
  return new Date(Date.UTC(Number(m[5]), month, Number(m[4]), Number(m[1]), Number(m[2])));
}

function validPoints(series) {
  return (series?.data || [])
    .filter((p) => Number.isFinite(Number(p.primary)) && Number.isFinite(Date.parse(p.validTime)))
    .sort((a, b) => Date.parse(a.validTime) - Date.parse(b.validTime));
}

function nearestForecast(points, targetMs) {
  let best = null;
  for (const point of points) {
    const delta = Math.abs(Date.parse(point.validTime) - targetMs);
    if (delta > FORECAST_MATCH_WINDOW_MS) continue;
    if (!best || delta < best.delta) best = { point, delta };
  }
  return best?.point || null;
}

export const noaaRiverStageScout = {
  id: 'noaa-nwps-river-stage',
  supports(market) {
    const question = market.question || '';
    return /NWS|NWPS/i.test(question) && /\bft\b|feet/i.test(question) && Boolean(findGaugeId(market));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const gaugeId = findGaugeId(market);
    const threshold = extractThreshold(market.question);
    const target = extractTargetTime(market.question);
    if (!gaugeId || !threshold || !target || target.getTime() <= now.getTime()) return [];

    const url = `${NWPS_BASE}/${gaugeId}/stageflow`;
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'fourcast-evidence-miner/0.1' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`NWPS stageflow ${gaugeId} -> ${res.status}`);
    const body = await res.json();

    const observed = validPoints(body.observed);
    const forecastPoint = nearestForecast(validPoints(body.forecast), target.getTime());
    if (!observed.length || !forecastPoint) return [];

    const latest = observed[observed.length - 1];
    const forecastFt = Number(forecastPoint.primary);
    const observedFt = Number(latest.primary);
    const marginFt = forecastFt - threshold.thresholdFt;
    const side = marginFt >= 0 ? 'above' : 'below';
    const targetIso = target.toISOString().replace('.000Z', 'Z');
    const satisfied = threshold.above ? forecastFt >= threshold.thresholdFt : forecastFt <= threshold.thresholdFt;

    const note =
      `As of ${isoDateOnly(now)}: NWS NWPS gauge ${gaugeId} reports a latest observed stage of ${observedFt.toFixed(2)} ft ` +
      `at ${latest.validTime}, and the official forecast issued ${body.forecast?.issuedTime || forecastPoint.generatedTime || 'recently'} ` +
      `projects ${forecastFt.toFixed(1)} ft at ${forecastPoint.validTime} (${Math.abs(marginFt).toFixed(1)} ft ${side} the market's ` +
      `${threshold.thresholdFt} ft threshold). The target value is a future observation, so the forecast is directional evidence ` +
      `rather than the resolution reading.`;

    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [url, `${HUMAN_BASE}/${gaugeId}`],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify({ observed: latest, forecast: forecastPoint, forecastIssuedTime: body.forecast?.issuedTime || null }),
        confidence: 'HIGH',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale:
          'Official NWPS observation plus a forecast pinned to the market target time; the forecast margin is large enough to be decision-relevant.',
        extra: {
          evidenceNature: 'forecast',
          extractedFacts: {
            gaugeId,
            latestObservedFt: observedFt,
            latestObservedAt: latest.validTime,
            forecastFt,
            forecastValidTime: forecastPoint.validTime,
            forecastIssuedTime: body.forecast?.issuedTime || null,
            thresholdFt: threshold.thresholdFt,
            thresholdDirection: threshold.above ? 'above' : 'below',
            marginFt,
            forecastSatisfiesThreshold: satisfied,
            targetTime: targetIso,
          },
        },
      }),
    ];
  },
};
