import zlib from 'node:zlib';
import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const OASIS_URL = 'https://oasis.caiso.com/oasisapi/SingleZip';
const LOAD_ITEMS = ['SYS_FCST_DA_MW', 'SYS_FCST_2DA_MW', 'SYS_FCST_7DA_MW'];
const ITEM_LABELS = {
  SYS_FCST_DA_MW: 'day-ahead',
  SYS_FCST_2DA_MW: 'two-day-ahead',
  SYS_FCST_7DA_MW: 'seven-day-ahead',
};
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function extractTarget(question) {
  const text = String(question || '');
  const utc = text.match(/\((\d{1,2}):(\d{2})\s*UTC\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\)/i);
  const threshold = text.match(/([\d,]{4,})\s*MW\b/i);
  const year = text.match(/\b(20\d{2})\b/);
  if (!utc || !threshold || !year) return null;
  const month = MONTHS[utc[3].toLowerCase()];
  if (month == null) return null;
  return {
    target: new Date(Date.UTC(Number(year[1]), month, Number(utc[4]), Number(utc[1]), Number(utc[2]))),
    thresholdMw: Number(threshold[1].replace(/,/g, '')),
  };
}

function oasisStamp(date) {
  return `${date.toISOString().slice(0, 10).replace(/-/g, '')}T${date.toISOString().slice(11, 16)}-0000`;
}

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

export function extractZipTexts(raw) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return [];
  const count = buf.readUInt16LE(eocd + 10);
  let cursor = buf.readUInt32LE(eocd + 16);
  const texts = [];
  for (let i = 0; i < count; i += 1) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== CENTRAL_SIG) break;
    const method = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const nameLength = buf.readUInt16LE(cursor + 28);
    const extraLength = buf.readUInt16LE(cursor + 30);
    const commentLength = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    cursor += 46 + nameLength + extraLength + commentLength;
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LOCAL_SIG) continue;
    const localNameLength = buf.readUInt16LE(localOffset + 26);
    const localExtraLength = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const data = buf.subarray(start, start + compressedSize);
    if (method === 0) texts.push(data.toString('utf8'));
    else if (method === 8) texts.push(zlib.inflateRawSync(data).toString('utf8'));
  }
  return texts;
}

export function parseOasisLoadForecast(xml) {
  const rows = [];
  for (const [, block] of String(xml).matchAll(/<REPORT_DATA>([\s\S]*?)<\/REPORT_DATA>/g)) {
    const field = (name) => (block.match(new RegExp(`<${name}>([^<]*)</${name}>`)) || [])[1];
    const value = Number(field('VALUE'));
    const startMs = Date.parse(field('INTERVAL_START_GMT') || '');
    const endMs = Date.parse(field('INTERVAL_END_GMT') || '');
    if (!Number.isFinite(value) || !Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
    rows.push({
      item: field('DATA_ITEM'),
      resource: field('RESOURCE_NAME'),
      intervalStart: field('INTERVAL_START_GMT'),
      intervalEnd: field('INTERVAL_END_GMT'),
      value,
      startMs,
      endMs,
    });
  }
  return rows;
}

export const caisoDemandScout = {
  id: 'caiso-oasis-demand-forecast',
  supports(market) {
    return /CAISO|California ISO/i.test(market.question || '') && /demand/i.test(market.question || '') && Boolean(extractTarget(market.question));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const parsed = extractTarget(market.question);
    if (!parsed || parsed.target.getTime() <= now.getTime()) return [];
    const { target, thresholdMw } = parsed;

    const url =
      `${OASIS_URL}?queryname=SLD_FCST&version=1` +
      `&startdatetime=${oasisStamp(new Date(target.getTime() - 24 * 3_600_000))}` +
      `&enddatetime=${oasisStamp(new Date(target.getTime() + 6 * 3_600_000))}`;
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/zip, application/xml', 'User-Agent': 'fourcast-evidence-miner/0.1' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`CAISO OASIS SLD_FCST -> ${res.status}`);
    const texts = extractZipTexts(Buffer.from(await res.arrayBuffer()));
    if (!texts.length) return [];

    const rows = texts
      .flatMap((text) => parseOasisLoadForecast(text))
      .filter((r) => r.resource === 'CA ISO-TAC' && r.startMs <= target.getTime() && target.getTime() < r.endMs);
    const byItem = new Map();
    for (const row of rows) if (!byItem.has(row.item)) byItem.set(row.item, row);
    const chosen = LOAD_ITEMS.map((item) => byItem.get(item)).filter(Boolean);
    if (!chosen.length) return [];

    const lead = chosen[0];
    const marginMw = lead.value - thresholdMw;
    const others = chosen
      .slice(1)
      .map((row) => `${ITEM_LABELS[row.item] || row.item} ${row.value.toFixed(0)} MW`)
      .join(' and ');
    const daPublished = lead.item === 'SYS_FCST_DA_MW';
    const note =
      `As of ${isoDateOnly(now)}: CAISO's OASIS system-load forecast for the ${lead.intervalStart} interval ` +
      `(the market's 17:00 Pacific slot) is ${lead.value.toFixed(0)} MW in the ${ITEM_LABELS[lead.item]} forecast, ` +
      `${Math.abs(marginMw).toFixed(0)} MW ${marginMw >= 0 ? 'above' : 'below'} the market's ${thresholdMw.toLocaleString('en-US')} MW threshold.` +
      (others ? ` The same interval shows ${others}.` : '') +
      (daPublished ? '' : ' The day-ahead forecast for that trade date is not published yet, so this is a multi-day-ahead projection.') +
      ' These are forecasts of the future interval, not the resolution reading.';

    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [url, 'https://www.caiso.com/todays-outlook'],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify(chosen.map(({ item, resource, intervalStart, value }) => ({ item, resource, intervalStart, value }))),
        confidence: daPublished ? 'HIGH' : 'MEDIUM',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale:
          'Official CAISO OASIS system-load forecast for the exact settlement interval, with lead time recorded so the reviewer can tell day-ahead from multi-day-ahead.',
        extra: {
          evidenceNature: 'forecast',
          extractedFacts: {
            thresholdMw,
            targetTime: target.toISOString(),
            leadItem: lead.item,
            leadForecastMw: lead.value,
            marginMw,
            dayAheadPublished: daPublished,
            forecasts: chosen.map((row) => ({ item: row.item, intervalStart: row.intervalStart, valueMw: row.value })),
          },
        },
      }),
    ];
  },
};
