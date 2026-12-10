import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { autoEventAlreadyHandled, autoEventIdentity, hasSubmittedAutoEventForMarket, markAutoEventHandled } from '../services/evidenceMining/autoEventIdentity.js';
import { auditEvidenceCandidate, createEvidenceCandidate, dedupeCandidates, toEvidenceSubmission } from '../services/evidenceMining/candidates.js';
import { isMarketEvidenceEligible, normalizeCompetitionMarket, selectEvidenceMarkets, strategicCategoryWeight } from '../services/evidenceMining/markets.js';
import { mineEvidenceCandidates } from '../services/evidenceMining/miner.js';
import { normalizeSubmissionOutcome, outcomeFingerprint, summarizeSubmissionOutcomes } from '../services/evidenceMining/results.js';
import { normalizeFirecrawlResults, pickBestSearchResult } from '../services/evidenceMining/retrieval.js';
import {
  makeEvidenceIdempotencyKey,
  preflightEvidenceSubmission,
  toLiveEvidencePayload,
  validateApprovedSubmissionCandidate,
} from '../services/evidenceMining/submission.js';
import { arcAgiLeaderboardScout } from '../services/evidenceMining/scouts/arcAgiLeaderboard.js';
import { brazilSenateStreamingScout } from '../services/evidenceMining/scouts/brazilSenateStreaming.js';
import { caqmGrapOrdersScout } from '../services/evidenceMining/scouts/caqmGrapOrders.js';
import { goReleaseHistoryScout } from '../services/evidenceMining/scouts/goReleaseHistory.js';
import { fideChessMatchScout } from '../services/evidenceMining/scouts/fideChessMatch.js';
import { ietfDiscussScout } from '../services/evidenceMining/scouts/ietfDiscuss.js';
import { parseCapexPdfTextItems } from '../services/evidenceMining/scouts/japanCorporateCapex.js';
import { kilaueaEpisodeScout } from '../services/evidenceMining/scouts/kilaueaEpisode.js';
import { koreaBudgetNegotiationsScout } from '../services/evidenceMining/scouts/koreaBudgetNegotiations.js';
import { nwsCentralParkScout } from '../services/evidenceMining/scouts/nwsCentralPark.js';
import { noaaRiverStageScout } from '../services/evidenceMining/scouts/noaaRiverStage.js';
import { caisoDemandScout, extractZipTexts, parseOasisLoadForecast } from '../services/evidenceMining/scouts/caisoDemand.js';
import { githubReleaseWindowScout, nodeDistReleaseScout, wikipediaArticleCountScout } from '../services/evidenceMining/scouts/publicDataApis.js';
import { rhineKaubScout } from '../services/evidenceMining/scouts/rhineKaub.js';
import { riigikoguBudgetScout } from '../services/evidenceMining/scouts/riigikoguBudget.js';
import { sloveniaZiursPollsScout } from '../services/evidenceMining/scouts/sloveniaZiursPolls.js';
import { swissCpiConsensusScout } from '../services/evidenceMining/scouts/swissCpiConsensus.js';
import { usdmStateDroughtScout } from '../services/evidenceMining/scouts/usdmStateDrought.js';

const NOW = new Date('2026-11-29T21:00:00.000Z');

function mockResponse(body, { status = 200 } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

function makeStoredZip(name, text) {
  const data = Buffer.from(text, 'utf8');
  const fileName = Buffer.from(name, 'utf8');
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(fileName.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(fileName.length, 28);
  central.writeUInt32LE(0, 42);
  const centralOffset = 30 + fileName.length + data.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + fileName.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, fileName, data, central, fileName, eocd]);
}

function market(overrides = {}) {
  return normalizeCompetitionMarket({
    address: '0xmarket',
    question: 'Will example happen?',
    category: 'official_statistics',
    marketTier: 'A',
    status: 'open',
    odds: { yes: 0.5, no: 0.5 },
    closesAt: '2026-12-03T00:00:00.000Z',
    evidenceCutoffAt: '2026-12-02T00:00:00.000Z',
    evidenceOpen: true,
    dataSources: ['https://example.org/data'],
    resolutionCriteria: 'Resolution criteria',
    potsRemaining: { judgement: '20000000', settlement: '30000000' },
    ...overrides,
  });
}

describe('competition market discovery', () => {
  it('normalizes the public market export', () => {
    const m = market();
    expect(m.address).toBe('0xmarket');
    expect(m.odds.yes).toBe(0.5);
    expect(m.evidenceOpen).toBe(true);
    expect(m.dataSources).toEqual(['https://example.org/data']);
  });

  it('requires open status, evidenceOpen, and a future evidence cutoff', () => {
    expect(isMarketEvidenceEligible(market(), NOW)).toBe(true);
    expect(isMarketEvidenceEligible(market({ status: 'settled' }), NOW)).toBe(false);
    expect(isMarketEvidenceEligible(market({ evidenceOpen: false }), NOW)).toBe(false);
    expect(isMarketEvidenceEligible(market({ evidenceCutoffAt: '2026-11-29T20:00:00.000Z' }), NOW)).toBe(false);
  });

  it('ranks eligible markets and applies category filters', () => {
    const rows = selectEvidenceMarkets([
      market({ address: '0xa', category: 'weather_energy_crops' }),
      market({ address: '0xb', category: 'votes_government' }),
    ], { now: NOW, categories: ['weather_energy_crops'] });
    expect(rows).toHaveLength(1);
    expect(rows[0].address).toBe('0xa');
    expect(rows[0].evidenceScore).toBeGreaterThan(0);
    expect(strategicCategoryWeight('votes_government')).toBeGreaterThan(strategicCategoryWeight('controls'));
  });
});

describe('evidence candidate audit', () => {
  it('passes a dated, source-backed candidate with traceable extraction', () => {
    const m = market();
    const candidate = createEvidenceCandidate({
      market: m,
      scout: 'test',
      note: 'As of 2026-11-29: the official example feed reports 61.63% coverage.',
      links: ['https://example.org/data'],
      claimDate: '2026-11-29',
      quote: 'coverage,61.63%',
      sourceClass: 'official_api',
      exactExtraction: true,
      extra: { evidenceNature: 'observation' },
    });
    const audit = auditEvidenceCandidate(candidate, { now: NOW });
    expect(audit.status).toBe('pass');
  });

  it('keeps the public evidence-candidate schema aligned with emitted candidates', () => {
    const schema = JSON.parse(readFileSync(new URL('../public/schemas/evidence-candidate-v1.json', import.meta.url), 'utf8'));
    const candidate = createEvidenceCandidate({
      market: market(),
      scout: 'test',
      note: 'As of 2026-11-29: the official example feed reports 61.63% coverage.',
      links: ['https://example.org/data'],
      claimDate: '2026-11-29',
      quote: 'coverage,61.63%',
      sourceClass: 'official_api',
      exactExtraction: true,
      extra: { evidenceNature: 'observation' },
    });
    expect(schema.$id).toBe('urn:fourcast:schemas:evidence-candidate:v1');
    for (const field of schema.required) expect(candidate[field], field).not.toBeUndefined();
    expect(schema.properties.evidenceNature.enum).toContain(candidate.evidenceNature);
    expect(schema.properties.sourceClass.enum).toContain(candidate.sourceClass);
  });

  it('fails candidates without a dated note or valid source link', () => {
    const candidate = createEvidenceCandidate({
      market: market(),
      scout: 'test',
      note: 'The official feed reports 61.63% coverage.',
      links: ['not-a-url'],
      claimDate: '2026-11-29',
      quote: 'coverage,61.63%',
    });
    const audit = auditEvidenceCandidate(candidate, { now: NOW });
    expect(audit.status).toBe('fail');
    expect(audit.failedChecks).toContain('schema.links');
    expect(audit.failedChecks).toContain('schema.date-prefix');
  });

  it('dedupes and exports the exact submission preview shape', () => {
    const candidate = createEvidenceCandidate({
      market: market(),
      scout: 'test',
      note: 'As of 2026-11-29: source says x.',
      links: ['https://example.org/data'],
      claimDate: '2026-11-29',
      quote: 'source says x with enough retained text for review',
    });
    expect(dedupeCandidates([candidate, candidate])).toHaveLength(1);
    expect(toEvidenceSubmission(candidate)).toEqual({
      marketAddress: '0xmarket',
      note: candidate.note,
      links: candidate.links,
    });
  });

  it('keeps auto-event identity stable when only the note date changes', () => {
    const facts = {
      latestGame: 6,
      latestStatus: '0-1',
      totals: { sindarov: 4, gukesh: 2 },
    };
    const make = (claimDate) => createEvidenceCandidate({
      market: market(),
      scout: 'fide-chess-match-lichess-broadcast',
      note: `As of ${claimDate}: Game 6 finished 0-1.`,
      links: ['https://example.org/game-6'],
      claimDate,
      quote: 'Game 6 finished 0-1.',
      extra: { evidenceNature: 'observation', extractedFacts: facts },
    });
    const first = make('2026-11-30');
    const nextDay = make('2026-12-01');
    expect(first.candidateKey).not.toBe(nextDay.candidateKey);
    expect(autoEventIdentity(first, 'chess')).toBe(autoEventIdentity(nextDay, 'chess'));

    const state = { submitted: {}, skipped: {} };
    markAutoEventHandled(state, first, 'chess', 'submitted', { at: '2026-11-30T17:30:00.000Z' });
    expect(autoEventAlreadyHandled(state, nextDay, 'chess')).toBe(true);
    expect(hasSubmittedAutoEventForMarket(state, 'chess', '0xMARKET')).toBe(true);
    expect(hasSubmittedAutoEventForMarket(state, 'japan-capex', '0xMARKET')).toBe(false);
  });

  it('keeps Rhine auto-event identity per market regardless of the reading value', () => {
    const make = (valueCm, claimDate) => createEvidenceCandidate({
      market: market(),
      scout: 'rhine-kaub-wsv',
      note: `As of ${claimDate}: Kaub reading was ${valueCm} cm.`,
      links: ['https://pegelonline.wsv.de/webservices/rest-api/v2/stations/station/W/measurements.json'],
      claimDate,
      quote: `{"value":${valueCm}}`,
      extra: {
        evidenceNature: 'observation',
        extractedFacts: { latestValueCm: valueCm, thresholdCm: 85 },
      },
    });
    const low = make(84, '2026-12-04');
    const high = make(97, '2026-12-05');
    expect(low.candidateKey).not.toBe(high.candidateKey);
    expect(autoEventIdentity(low, 'rhine-kaub')).toBe(autoEventIdentity(high, 'rhine-kaub'));

    const state = { submitted: {}, skipped: {} };
    markAutoEventHandled(state, low, 'rhine-kaub', 'submitted', { at: '2026-12-04T12:00:00.000Z' });
    expect(autoEventAlreadyHandled(state, high, 'rhine-kaub')).toBe(true);
    expect(hasSubmittedAutoEventForMarket(state, 'rhine-kaub', '0xMARKET')).toBe(true);
    expect(hasSubmittedAutoEventForMarket(state, 'sejm-budget-vote', '0xMARKET')).toBe(false);
  });

  it('identifies Sejm auto-events only for the actual third-reading vote result', () => {
    const voteResult = createEvidenceCandidate({
      market: market(),
      scout: 'poland-sejm-budget-vote',
      note: 'As of 2026-12-04: the Polish Sejm API records 241 yes votes in the third-reading budget vote.',
      links: ['https://api.sejm.gov.pl/sejm/term10/votings/68/73'],
      claimDate: '2026-12-04',
      quote: '{"yes":241,"no":180}',
      extra: { evidenceNature: 'observation', extractedFacts: { yesVotes: 241, threshold: 236 } },
    });
    const implementationFallback = createEvidenceCandidate({
      market: market(),
      scout: 'poland-sejm-budget-vote',
      note: 'As of 2026-12-02: the related budget-implementation act passed with 236 yes votes.',
      links: ['https://api.sejm.gov.pl/sejm/term10/votings/59/12'],
      claimDate: '2026-12-02',
      quote: '{"yes":236}',
      extra: { evidenceNature: 'current_state', extractedFacts: { implementationYesVotes: 236, threshold: 236 } },
    });
    expect(autoEventIdentity(implementationFallback, 'sejm-budget-vote')).toBeNull();
    expect(autoEventIdentity(voteResult, 'sejm-budget-vote')).toBe('sejm-budget-vote:0xmarket:241');

    const state = { submitted: {}, skipped: {} };
    markAutoEventHandled(state, voteResult, 'sejm-budget-vote', 'submitted', { at: '2026-12-04T20:00:00.000Z' });
    expect(autoEventAlreadyHandled(state, voteResult, 'sejm-budget-vote')).toBe(true);
    expect(hasSubmittedAutoEventForMarket(state, 'sejm-budget-vote', '0xMARKET')).toBe(true);
  });
});

describe('deterministic scouts', () => {
  it('extracts current evidence from the Rhine gauge API', async () => {
    const m = market({
      question: 'Will the Rhine water level at Kaub (WSV Pegelonline, W) be above 115 cm at 12:00 UTC on Dec 3, 2026?',
      category: 'weather_energy_crops',
      dataSources: ['https://pegelonline.wsv.de/webservices/rest-api/v2/stations/station/W/measurements.json'],
    });
    const rows = [
      { timestamp: '2026-11-28T22:00:00+01:00', value: 150 },
      { timestamp: '2026-11-29T21:45:00+01:00', value: 151 },
    ];
    const fetchImpl = async () => mockResponse(rows);
    expect(rhineKaubScout.supports(m)).toBe(true);
    const candidates = await rhineKaubScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('151 cm');
    expect(candidates[0].note).toContain('current-condition evidence');
    expect(candidates[0].sourceClass).toBe('official_api');
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('parses below-style Kaub thresholds and derives the gauge API URL', async () => {
    const m = market({
      question: 'Will the Rhine gauge at Kaub read below 85 cm at 12:00 UTC on Dec 7, 2026?',
      category: 'weather_energy_crops',
      dataSources: ['https://pegelonline.wsv.de/gast/pegelinformationen'],
    });
    const rows = [
      { timestamp: '2026-12-04T21:30:00+01:00', value: 98 },
      { timestamp: '2026-12-05T21:30:00+01:00', value: 92 },
    ];
    const urls = [];
    const fetchImpl = async (url) => {
      urls.push(String(url));
      return mockResponse(rows);
    };
    expect(rhineKaubScout.supports(m)).toBe(true);
    const candidates = await rhineKaubScout.scout(m, { fetchImpl, now: NOW });
    expect(urls[0]).toContain('/stations/1d26e504-7f9e-480a-b52c-5932be6549ab/W/measurements.json');
    expect(candidates).toHaveLength(1);
    expect(candidates[0].extractedFacts.thresholdCm).toBe(85);
    expect(candidates[0].extractedFacts.latestValueCm).toBe(92);
  });

  it('extracts a forecast pinned to the target time from the NWPS gauge feed', async () => {
    const m = market({
      question: 'Will NWS gauge CIRI2 (Ohio R. at Cairo, IL) read ≥17.5 ft at 12:00 UTC on Dec 8, 2026?',
      category: 'weather_energy_crops',
      dataSources: ['https://water.noaa.gov/gauges/ciri2'],
    });
    const stageflow = {
      observed: {
        issuedTime: '2026-11-29T21:00:00Z',
        data: [
          { validTime: '2026-11-29T18:00:00Z', generatedTime: '2026-11-29T18:24:00Z', primary: 23.0 },
          { validTime: '2026-11-29T21:00:00Z', generatedTime: '2026-11-29T21:24:00Z', primary: 23.25 },
        ],
      },
      forecast: {
        issuedTime: '2026-11-29T16:54:00Z',
        data: [
          { validTime: '2026-12-08T06:00:00Z', generatedTime: '2026-11-29T17:09:00Z', primary: 25.2 },
          { validTime: '2026-12-08T12:00:00Z', generatedTime: '2026-11-29T17:09:00Z', primary: 26.4 },
          { validTime: '2026-12-08T18:00:00Z', generatedTime: '2026-11-29T17:09:00Z', primary: 26.9 },
        ],
      },
    };
    const fetchImpl = async () => mockResponse(stageflow);
    expect(noaaRiverStageScout.supports(m)).toBe(true);
    const candidates = await noaaRiverStageScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('23.25 ft');
    expect(candidates[0].note).toContain('26.4 ft at 2026-12-08T12:00:00Z');
    expect(candidates[0].extractedFacts.marginFt).toBeCloseTo(8.9, 5);
    expect(candidates[0].evidenceNature).toBe('forecast');
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('reads the exact CAISO interval from an OASIS SLD_FCST zip', async () => {
    const m = market({
      question: 'Will CAISO current demand at 17:00 Pacific (01:00 UTC Dec 9) on Dec 8, 2026 be 27,000 MW or higher?',
      category: 'weather_energy_crops',
      dataSources: ['https://www.caiso.com/todays-outlook'],
    });
    const row = (item, value) =>
      `<REPORT_DATA><DATA_ITEM>${item}</DATA_ITEM><RESOURCE_NAME>CA ISO-TAC</RESOURCE_NAME>` +
      `<INTERVAL_START_GMT>2026-12-09T01:00:00-00:00</INTERVAL_START_GMT>` +
      `<INTERVAL_END_GMT>2026-12-09T02:00:00-00:00</INTERVAL_END_GMT><VALUE>${value}</VALUE></REPORT_DATA>`;
    const xml =
      '<?xml version="1.0"?><OASISReport>' +
      row('SYS_FCST_2DA_MW', '27923.13') +
      row('SYS_FCST_7DA_MW', '27763.05') +
      '<REPORT_DATA><DATA_ITEM>SYS_FCST_2DA_MW</DATA_ITEM><RESOURCE_NAME>PGE-TAC</RESOURCE_NAME>' +
      '<INTERVAL_START_GMT>2026-12-09T01:00:00-00:00</INTERVAL_START_GMT>' +
      '<INTERVAL_END_GMT>2026-12-09T02:00:00-00:00</INTERVAL_END_GMT><VALUE>25711</VALUE></REPORT_DATA>' +
      '</OASISReport>';
    const zip = makeStoredZip('report.xml', xml);
    const urls = [];
    const fetchImpl = async (url) => {
      urls.push(String(url));
      return { ok: true, status: 200, arrayBuffer: async () => zip };
    };
    expect(extractZipTexts(zip).join('')).toContain('CA ISO-TAC');
    expect(parseOasisLoadForecast(xml)).toHaveLength(3);
    expect(caisoDemandScout.supports(m)).toBe(true);
    const candidates = await caisoDemandScout.scout(m, { fetchImpl, now: NOW });
    expect(urls[0]).toContain('startdatetime=20261208T01:00-0000');
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('27923 MW');
    expect(candidates[0].note).toContain('923 MW above');
    expect(candidates[0].extractedFacts).toMatchObject({ thresholdMw: 27000, dayAheadPublished: false, leadForecastMw: 27923.13 });
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts current evidence from official USDM state statistics', async () => {
    const m = market({
      question: 'Will the USDM map valid Dec 1, 2026 show 61.5%+ of Oklahoma in severe drought (D2+)?',
      category: 'weather_energy_crops',
      dataSources: ['https://droughtmonitor.unl.edu/CurrentMap/StateDroughtMonitor.aspx?OK'],
    });
    const csv = 'MapDate,StateAbbreviation,None,D0,D1,D2,D3,D4,ValidStart,ValidEnd,StatisticFormatID\n20261117,OK,3.14,96.86,84.59,61.63,20.05,2.87,2026-11-17,2026-11-23,1\n20261124,OK,3.14,96.86,84.56,61.63,20.05,2.92,2026-11-24,2026-11-30,1\n';
    const fetchImpl = async () => mockResponse(csv);
    expect(usdmStateDroughtScout.supports(m)).toBe(true);
    const candidates = await usdmStateDroughtScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('61.63%');
    expect(candidates[0].note).toContain('0.13 percentage points above');
    expect(candidates[0].extractedFacts.d2PlusPercent).toBe(61.63);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts an exact-date forecast minimum from the NWS hourly gridpoint feed', async () => {
    const m = market({
      question: "Will Central Park's minimum temperature on Dec 4, 2026 be 46°F or higher per the NWS Daily Climatological Report for NYC?",
      category: 'weather_energy_crops',
      dataSources: ['https://forecast.weather.gov/product.php?site=NWS&product=CLI&issuedby=NYC'],
    });
    const periods = Array.from({ length: 24 }, (_, i) => ({
      startTime: `2026-12-04T${String(i).padStart(2, '0')}:00:00-05:00`,
      temperature: i === 5 ? 47 : 50,
      temperatureUnit: 'F',
    }));
    const fetchImpl = async (url) => {
      if (String(url).includes('/points/')) return mockResponse({ properties: { forecastHourly: 'https://api.weather.gov/gridpoints/OKX/34,45/forecast/hourly' } });
      if (String(url).includes('/forecast/hourly')) return mockResponse({ properties: { periods } });
      throw new Error(`unexpected fetch ${url}`);
    };
    expect(nwsCentralParkScout.supports(m)).toBe(true);
    const candidates = await nwsCentralParkScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('minimum of 47°F');
    expect(candidates[0].note).toContain('official forecast');
    expect(candidates[0].extractedFacts.forecastMinimumF).toBe(47);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts current IETF ballot positions without claiming the future outcome', async () => {
    const m = market({
      question: 'Will any IESG member record a DISCUSS on draft-ietf-mpls-mna-ioam in the IETF Datatracker by 2026-12-03 23:59 UTC?',
      category: 'releases_standards',
      dataSources: ['https://datatracker.ietf.org/doc/draft-ietf-mpls-mna-ioam/'],
    });
    const events = [
      { type: 'changed_ballot_position', pos: '/api/v1/name/ballotpositionname/yes/', balloter: '/api/v1/person/person/1/', time: '2026-11-09T13:13:50Z' },
      { type: 'changed_ballot_position', pos: '/api/v1/name/ballotpositionname/noobj/', balloter: '/api/v1/person/person/2/', time: '2026-11-26T13:21:59Z' },
    ];
    const fetchImpl = async (url) => {
      const u = String(url);
      if (u.includes('ballotpositiondocevent')) return mockResponse({ objects: events });
      if (u.includes('/person/person/1/')) return mockResponse({ name: 'Person One' });
      if (u.includes('/person/person/2/')) return mockResponse({ name: 'Person Two' });
      throw new Error(`unexpected fetch ${u}`);
    };
    expect(ietfDiscussScout.supports(m)).toBe(true);
    const candidates = await ietfDiscussScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('current DISCUSS count is 0');
    expect(candidates[0].note).toContain('not a guarantee');
    expect(candidates[0].extractedFacts.discussCount).toBe(0);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts the Wikipedia article count from the named siteinfo API', async () => {
    const m = market({
      question: 'Will English Wikipedia siteinfo API show ≥7,275,500 articles at 12:00 UTC on Dec 10, 2026?',
      category: 'niche_communities',
      dataSources: ['https://en.wikipedia.org/w/api.php?action=query&meta=siteinfo&siprop=statistics&format=json'],
    });
    const fetchImpl = async () => mockResponse({ query: { statistics: { articles: 7275123, pages: 60000000 } } });
    expect(wikipediaArticleCountScout.supports(m)).toBe(true);
    const candidates = await wikipediaArticleCountScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('7,275,123 articles');
    expect(candidates[0].note).toContain('current-count evidence');
    expect(candidates[0].extractedFacts.margin).toBe(-377);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts Node.js release status from dist/index.json', async () => {
    const m = market({
      question: 'Will nodejs.org/dist/index.json list Node.js v26.14.0 or later with a release date on or before Dec 11, 2026?',
      category: 'releases_standards',
      dataSources: ['https://nodejs.org/dist/index.json'],
    });
    const rows = [
      { version: 'v26.13.0', date: '2026-11-25', lts: false },
      { version: 'v26.14.0', date: '2026-12-01', lts: false },
    ];
    const candidates = await nodeDistReleaseScout.scout(m, { fetchImpl: async () => mockResponse(rows), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('current index satisfies the version/date condition through v26.14.0');
    expect(candidates[0].extractedFacts.conditionAlreadyMet).toBe(true);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');

    const prereleaseMarket = market({
      question: 'Will nodejs.org/dist/index.json list Node.js v27.0.0 or later with a release date on or before Dec 11, 2026?',
      category: 'releases_standards',
      dataSources: ['https://nodejs.org/dist/index.json'],
    });
    const prereleaseRows = [{ version: 'v27.0.0-alpha.0.2.0', date: '2026-11-25', lts: false }];
    const prereleaseCandidates = await nodeDistReleaseScout.scout(prereleaseMarket, { fetchImpl: async () => mockResponse(prereleaseRows), now: NOW });
    expect(prereleaseCandidates[0].extractedFacts.conditionAlreadyMet).toBe(false);

    const alphaAboveTarget = await nodeDistReleaseScout.scout(m, { fetchImpl: async () => mockResponse(prereleaseRows), now: NOW });
    expect(alphaAboveTarget[0].requiresHumanReview).toBe(true);
    expect(alphaAboveTarget[0].extractedFacts.prereleaseVersionExceedsTarget).toBe(true);
    expect(alphaAboveTarget[0].extractedFacts.conditionAlreadyMet).toBe(false);
  });

  it('extracts Slovenian ZIURS polling evidence for vote-share and turnout markets', async () => {
    const ninamedia = `<p><strong>Kako verjetno se boste udeležili referenduma o Zakonu o interventnih ukrepih, 6. decembra?</strong></p><table><tr><td>vsekakor se bom udeležil referenduma</td><td>59,3</td></tr><tr><td>verjetno se bom udeležil referenduma</td><td>21,3</td></tr></table><p><strong>Ali ste za to, da se uveljavi Zakon o interventnih ukrepih za razvoj Slovenije (ZIURS)?</strong></p><table><tr><td>za</td><td>36,8</td></tr><tr><td>proti</td><td>48,3</td></tr><tr><td>ne vem</td><td>14,9</td></tr></table><p>Ali bi bil pred dokončno odločitvijo</p>`;
    const comparison = '<p>Enako vprašanje so 721 anketirancem zastavili na inštitutu Mediana. Uveljavitev zakona podpira 39 odstotkov vprašanih, proti interventnemu zakonu pa bi glasovalo 36,8 odstotka vprašanih. Tistih, ki še ne vedo, je 22,3 odstotka.</p><p>Proti zakonu je namreč 38,6 odstotka vprašanih.</p><p>Javnomnenjski raziskavi</p>';
    const fetchImpl = async (url) => mockResponse(String(url).includes('ninamedia') ? ninamedia : comparison);
    const voteMarket = market({ question: "Will DVK's election-night results show >50% of valid votes FOR in Slovenia's Dec 6, 2026 referendum on the intervention law (ZIURS)?", category: 'votes_government' });
    const voteCandidates = await sloveniaZiursPollsScout.scout(voteMarket, { fetchImpl, now: NOW });
    expect(voteCandidates).toHaveLength(1);
    expect(voteCandidates[0].extractedFacts.decidedForSharePct).toBe(43.2);
    expect(voteCandidates[0].note).toContain('Mediana/POP TV poll at 39.0% FOR and 38.6% against');
    expect(auditEvidenceCandidate(voteCandidates[0], { now: NOW }).status).toBe('pass');

    const turnoutMarket = market({ question: "Will DVK's election-night results show turnout of at least 50.0% in Slovenia's Dec 6, 2026 ZIURS referendum?", category: 'votes_government' });
    const turnoutCandidates = await sloveniaZiursPollsScout.scout(turnoutMarket, { fetchImpl, now: NOW });
    expect(turnoutCandidates).toHaveLength(1);
    expect(turnoutCandidates[0].note).toContain('59.3%');
    expect(turnoutCandidates[0].note).toContain('stated turnout intentions');
    expect(auditEvidenceCandidate(turnoutCandidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts fresh Korean budget negotiation status from corroborating reports', async () => {
    const aju = '<meta property="article:published_time" content="2026-11-30T17:52:00+09:00"><p>The Democratic Party (DP) and the People Power Party (PPP) failed to reach an agreement on key issues, including the Future Response Fund, by the deadline. As a result, the government proposal will be submitted as is to the plenary session scheduled for December 2. In addition to the budget proposal</p>';
    const chosun = '<p>The National Assembly has decided to hold a plenary session on the 2nd of next month.</p><p>A plenary session will be held at 2 p.m. on the 2nd, the statutory deadline for passing the budget.</p><p>If budget negotiations do not proceed smoothly, a plenary session may also be convened on Dec. 3.</p>';
    const m = market({ question: 'Will the Korean National Assembly pass the 2027 budget bill in a plenary vote by Dec 2, 2026 23:59 KST?', category: 'local_language' });
    const candidates = await koreaBudgetNegotiationsScout.scout(m, { fetchImpl: async (url) => mockResponse(String(url).includes('ajupress') ? aju : chosun), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].extractedFacts.negotiationAgreementReached).toBe(false);
    expect(candidates[0].note).toContain('failed to agree');
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts Swiss CPI economist-survey evidence from the local-language report', async () => {
    const html = "<p>Le stime per novembre non sono concordi: secondo un sondaggio dell'agenzia Awp le previsioni degli economisti oscillano tra l'1,2% e l'1,6%, con una media attesa di poco superiore all'1,4%. A favorire questo rallentamento dovrebbe essere soprattutto la diminuzione dei prezzi del petrolio.</p>";
    const m = market({ question: 'Will Swiss FSO report Nov 2026 CPI YoY inflation ≥1.6% in its Dec 2 release?', category: 'official_statistics' });
    const candidates = await swissCpiConsensusScout.scout(m, { fetchImpl: async () => mockResponse(html), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('slightly above 1.4%');
    expect(candidates[0].extractedFacts.awpForecastHighPct).toBe(1.6);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('computes the chess match score from Lichess broadcast game results', async () => {
    const rounds = [1, 2, 3, 4, 5, 6].map((n) => ({ id: `round${n}x`, name: `Game ${n}`, slug: `game-${n}`, url: `https://lichess.org/broadcast/test/game-${n}/round${n}x` }));
    const ndjson = `${JSON.stringify({ tour: { name: 'FIDE World Chess Championship 2026' }, rounds })}\n`;
    const statuses = { 1: '½-½', 2: '½-½', 3: '½-½', 4: '½-½', 5: '1-0', 6: '½-½' };
    const names = { 1: ['Sindarov, Javokhir', 'Gukesh D'], 5: ['Sindarov, Javokhir', 'Gukesh D'], 6: ['Gukesh D', 'Sindarov, Javokhir'] };
    const fetchImpl = async (url) => {
      if (String(url).includes('api/broadcast?')) return mockResponse(ndjson);
      const n = Number(String(url).match(/game-(\d+)/)[1]);
      const pair = names[n] || (n % 2 ? ['Sindarov, Javokhir', 'Gukesh D'] : ['Gukesh D', 'Sindarov, Javokhir']);
      return mockResponse({ games: [{ name: pair.join(' - '), players: pair.map((name) => ({ name })), status: statuses[n] || '½-½' }] });
    };
    const m = market({ question: 'After Game 8 (Dec 3, 2026), will Sindarov have strictly more points than Gukesh in the 2026 FIDE World Championship?', category: 'niche_community' });
    const candidates = await fideChessMatchScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].extractedFacts.totals).toEqual({ sindarov: 3.5, gukesh: 2.5 });
    expect(candidates[0].note).toContain('Game 6 finished ½-½');
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('surfaces the Game 14 points-market state only after Game 11 completes', async () => {
    const rounds = Array.from({ length: 11 }, (_, i) => ({ id: `round${i + 1}x`, name: `Game ${i + 1}`, slug: `game-${i + 1}`, url: `https://lichess.org/broadcast/test/game-${i + 1}/round${i + 1}x` }));
    const ndjson = `${JSON.stringify({ tour: { name: 'FIDE World Chess Championship 2026' }, rounds })}\n`;
    const statuses = { 5: '1-0', 6: '0-1' };
    const fetchImpl = async (url) => {
      if (String(url).includes('api/broadcast?')) return mockResponse(ndjson);
      const n = Number(String(url).match(/game-(\d+)/)[1]);
      const pair = n % 2 ? ['Sindarov, Javokhir', 'Gukesh D'] : ['Gukesh D', 'Sindarov, Javokhir'];
      return mockResponse({ games: [{ name: pair.join(' - '), players: pair.map((name) => ({ name })), status: statuses[n] || '½-½' }] });
    };
    const m = market({ question: 'Will either Gukesh or Sindarov have at least 7.5 points after Game 14 (Dec 11, 2026), making tiebreaks unnecessary, per fide.com?', category: 'niche_community' });
    const candidates = await fideChessMatchScout.scout(m, { fetchImpl, now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].extractedFacts.latestGame).toBe(11);
    expect(candidates[0].extractedFacts.totals).toEqual({ sindarov: 6.5, gukesh: 4.5 });
    expect(candidates[0].extractedFacts.needed).toEqual({ sindarov: 1, gukesh: 3 });
    expect(candidates[0].extractedFacts.clinched).toBe(false);
    expect(candidates[0].note).toContain('1.0 more points');
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('surfaces an HVO episode 58 onset notice with the onset converted to UTC', async () => {
    const html =
      '<a href="https://volcanoes.usgs.gov/hans-public/vona/DOI-USGS-HVO-2026-12-08T05:12:00+00:00">' +
      'HVO Kilauea ORANGE/WATCH - Episode 58 of the ongoing Halemaʻumaʻu eruption began at 7:10 p.m. HST on December 7, 2026</a>';
    const m = market({
      question: 'Will Kīlauea lava fountaining episode 58 begin before Dec 9, 2026 00:00 HST (10:00 UTC), per the onset time HVO reports?',
      category: 'niche_community',
      evidenceCutoffAt: '2026-12-08T12:00:00.000Z',
      closesAt: '2026-12-09T12:00:00.000Z',
    });
    const candidates = await kilaueaEpisodeScout.scout(m, { fetchImpl: async () => mockResponse(html), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].extractedFacts.onsetUtc).toBe('2026-12-08T05:10:00.000Z');
    expect(candidates[0].extractedFacts.onsetWithinMarketWindow).toBe(true);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('reports the absence of an episode 58 onset notice inside the final 90 minutes', async () => {
    const html =
      '<a href="https://volcanoes.usgs.gov/hans-public/vona/DOI-USGS-HVO-2026-11-23T12:00:58+00:00">' +
      'HVO Kilauea YELLOW/ADVISORY - Episode 57 of the ongoing Halemaʻumaʻu eruption ended abruptly at 6:00 a.m. HST on November 23, 2026</a>';
    const m = market({
      question: 'Will Kīlauea lava fountaining episode 58 begin before Dec 9, 2026 00:00 HST (10:00 UTC), per the onset time HVO reports?',
      category: 'niche_community',
      evidenceCutoffAt: '2026-11-29T22:00:00.000Z',
      closesAt: '2026-12-09T12:00:00.000Z',
    });
    const candidates = await kilaueaEpisodeScout.scout(m, { fetchImpl: async () => mockResponse(html), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].extractedFacts.episode58NoticeCount).toBe(0);
    expect(candidates[0].evidenceNature).toBe('current_state');
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('holds the Brazil Senate streaming record until the plenary state moves', async () => {
    const m = market({
      question: "Will Brazil's Federal Senate approve the streaming bill (PL 2.331/2022, Câmara substitute) in plenary by Dec 9, 2026 23:59 Brasília time?",
      category: 'politics_elections',
      evidenceCutoffAt: '2026-12-09T02:59:00.000Z',
      closesAt: '2026-12-10T02:59:00.000Z',
    });
    const page = (estado) =>
      '<html><body>' +
      `<p>Estado atual: 04/12/2026 - ${estado} Participe</p>` +
      '<p>Relator atual: Senador Eduardo Gomes</p>' +
      '<p>Último local: 08/05/2026 - Plenário do Senado Federal</p>' +
      '<p>Última atualização de dados legislativos: 07/12/2026 10:50</p>' +
      '</body></html>';
    const now = new Date('2026-12-08T04:00:00.000Z');
    expect(brazilSenateStreamingScout.supports(m)).toBe(true);
    const queued = await brazilSenateStreamingScout.scout(m, { fetchImpl: async () => mockResponse(page('INCLUÍDA EM ORDEM DO DIA')), now });
    expect(queued).toHaveLength(0);
    const moved = await brazilSenateStreamingScout.scout(m, { fetchImpl: async () => mockResponse(page('APROVADA')), now });
    expect(moved).toHaveLength(1);
    expect(moved[0].extractedFacts.estadoAtual).toBe('APROVADA');
    expect(moved[0].sourceClass).toBe('official_page');
    expect(auditEvidenceCandidate(moved[0], { now }).status).toBe('pass');
  });

  it('holds the Riigikogu budget record until the third-reading status moves', async () => {
    const m = market({
      question: "Will the Riigikogu pass Estonia's 2027 State Budget Act (1037 SE) in its third reading vote by Dec 11, 2026 06:00 UTC?",
      category: 'politics_elections',
      evidenceCutoffAt: '2026-12-10T06:00:00.000Z',
      closesAt: '2026-12-11T06:00:00.000Z',
    });
    const api = (status, proceeding) => ({
      activeDraftStage: 'KOLMAS_LUGEMINE',
      activeDraftStatus: status,
      activeDraftStatusDate: '2026-11-17',
      proceedingStatus: proceeding,
    });
    const now = new Date('2026-12-08T04:00:00.000Z');
    expect(riigikoguBudgetScout.supports(m)).toBe(true);
    const queued = await riigikoguBudgetScout.scout(m, { fetchImpl: async () => mockResponse(api('SAADETUD_III_LUGEMISELE', undefined)), now });
    expect(queued).toHaveLength(0);
    const voted = await riigikoguBudgetScout.scout(m, { fetchImpl: async () => mockResponse(api('VASTU_VOETUD', 'PROCESSED')), now });
    expect(voted).toHaveLength(1);
    expect(voted[0].extractedFacts.status).toBe('VASTU_VOETUD');
    expect(voted[0].note).toContain('(adopted)');
    expect(auditEvidenceCandidate(voted[0], { now }).status).toBe('pass');
  });

  it('parses Japanese corporate-capex PDF positional text items', () => {
    const item = (str, x, y) => ({ str, transform: [0, 0, 0, 0, x, y] });
    const items = [
      item('1.5', 489.0, 473.2), item('0.4', 501.1, 473.2), item('2.0', 513.2, 473.2), item('1.6', 270.8, 473.2),
      item('1.8', 489.0, 410.2), item('▲', 489.0, 396.9),
    ];
    expect(parseCapexPdfTextItems(items)).toMatchObject({
      qoqAll: { value: 1.5 },
      qoqManufacturing: { value: 0.4 },
      qoqNonManufacturing: { value: 2 },
      yoyAll: { value: 1.6 },
    });
  });

  it('extracts the ARC-AGI-3 public leaderboard gap', async () => {
    const html = '<section><h2>ARC-AGI-3 leaderboard: top 10 as of 30 November 2026 at 11:38 UTC</h2><table><thead></thead><tbody><tr><td>1</td><td>Yi-Chia Chen @ Fields Model</td><td>75.56</td></tr><tr><td>2</td><td>Tufa Labs</td><td>70.24</td></tr></tbody></table></section><p>4923 teams are on the public board.</p>';
    const m = market({ question: 'Will "Yi-Chia Chen @ Fields Model" rank 1st on the ARC-AGI-3 Kaggle final private leaderboard (ARC Prize 2026), announced Dec 4, 2026?', category: 'niche_community' });
    const candidates = await arcAgiLeaderboardScout.scout(m, { fetchImpl: async () => mockResponse(html), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].extractedFacts.gapPoints).toBe(5.32);
    expect(candidates[0].note).toContain('private-leaderboard re-evaluation');
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });

  it('extracts CAQM GRAP order status from the official document feed', async () => {
    const m = market({
      question: 'Will CAQM invoke GRAP Stage III or IV for Delhi-NCR at any point from Dec 2 to Dec 11, 2026?',
      category: 'cities_local',
      dataSources: ['https://caqm.nic.in/landingpage/pages/grap/grap-orders'],
    });
    const rows = { data: [
      { documentId: 25831, title: "Order dated 02.11. 2026 - Implementation of actions under Stage-II ('Very Poor' Air Quality, AQI: 301-400) of extant schedule of GRAP in Delhi-NCR", publishDate: '2026-11-02T00:00:00' },
    ] };
    const candidates = await caqmGrapOrdersScout.scout(m, { fetchImpl: async () => mockResponse(rows), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('no new Stage III/IV invocation order');
    expect(candidates[0].extractedFacts.invocationFound).toBe(false);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');

    const invoked = { data: [
      { documentId: 1, title: 'Order dated 03.12.2026 - Invocation of actions under Stage-III (Severe category, AQI range 401-450) of schedule of GRAP - steps to be taken', publishDate: '2026-12-03T00:00:00' },
    ] };
    const positive = await caqmGrapOrdersScout.scout(m, { fetchImpl: async () => mockResponse(invoked), now: NOW });
    expect(positive[0].extractedFacts.invocationFound).toBe(true);
    expect(positive[0].note).toContain('Invocation of actions under Stage-III');
  });

  it('extracts Go minor release status from the official release-history page', async () => {
    const m = market({
      question: 'Will Go 1.27.5 be listed on go.dev/doc/devel/release with a release date on or before Dec 7, 2026?',
      category: 'releases_standards',
      dataSources: ['https://go.dev/doc/devel/release'],
    });
    const html = '<p id="go1.27.4">go1.27.4 (released 2026-11-10) includes fixes.</p>';
    const candidates = await goReleaseHistoryScout.scout(m, { fetchImpl: async () => mockResponse(html), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('does not yet list go1.27.5');
    expect(candidates[0].extractedFacts.releaseListed).toBe(false);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');

    const positiveHtml = '<p id="go1.27.5">go1.27.5 (released 2026-12-01) includes fixes.</p>';
    const positive = await goReleaseHistoryScout.scout(m, { fetchImpl: async () => mockResponse(positiveHtml), now: NOW });
    expect(positive[0].note).toContain('release date 2026-12-01');
    expect(positive[0].extractedFacts.releaseListed).toBe(true);
  });

  it('extracts qualifying GitHub releases inside the market window', async () => {
    const m = market({
      question: 'Will oven-sh/bun publish a GitHub release tagged bun-v1.4.6 or later between Nov 28 and Dec 11, 2026 (UTC)?',
      category: 'releases_standards',
      dataSources: ['https://github.com/oven-sh/bun/releases'],
    });
    const rows = [
      { tag_name: 'bun-v1.4.6', published_at: '2026-11-29T12:00:00Z', draft: false, html_url: 'https://github.com/oven-sh/bun/releases/tag/bun-v1.4.6' },
      { tag_name: 'bun-v1.4.5', published_at: '2026-11-20T12:00:00Z', draft: false, html_url: 'https://github.com/oven-sh/bun/releases/tag/bun-v1.4.5' },
    ];
    const candidates = await githubReleaseWindowScout.scout(m, { fetchImpl: async () => mockResponse(rows), now: NOW });
    expect(candidates).toHaveLength(1);
    expect(candidates[0].note).toContain('1 qualifying release currently exists');
    expect(candidates[0].extractedFacts.qualifyingCount).toBe(1);
    expect(auditEvidenceCandidate(candidates[0], { now: NOW }).status).toBe('pass');
  });
});

describe('web retrieval helpers', () => {
  it('normalizes both Firecrawl result shapes and ranks official numeric results', () => {
    const rows = normalizeFirecrawlResults({
      success: true,
      data: {
        web: [
          { title: 'Official release', url: 'https://example.org/release', markdown: 'November inflation was 1.8% in 2026 according to the office.' },
          { title: 'Social post', url: 'https://facebook.com/post', markdown: 'Inflation discussion without any detailed data or linked evidence in the post text.' },
        ],
      },
    });
    expect(rows).toHaveLength(2);
    const m = market({ dataSources: ['https://example.org'] , question: 'Will inflation be 1.8% in November 2026?' });
    const best = pickBestSearchResult(rows, m, { minimumScore: 1 });
    expect(best.result.url).toBe('https://example.org/release');
  });
});

describe('gated evidence submission', () => {
  function submittableCandidate() {
    const candidate = createEvidenceCandidate({
      market: market(),
      scout: 'test',
      note: 'As of 2026-11-29: the official example feed reports 61.63% coverage.',
      links: ['https://example.org/data'],
      claimDate: '2026-11-29',
      quote: 'coverage,61.63%',
      sourceClass: 'official_api',
      exactExtraction: true,
      extra: { evidenceNature: 'observation' },
    });
    return { ...candidate, audit: auditEvidenceCandidate(candidate, { now: NOW }) };
  }

  function mockEvidenceClient({ termsAccepted = true, canSubmit = true, existing = [] } = {}) {
    return {
      getTerms: async () => ({ data: { version: '2026-11-29', url: 'https://delphi.fyi/terms', acceptedAt: termsAccepted ? '2026-11-29T00:00:00Z' : null }, meta: {} }),
      getLimits: async () => ({ data: { submitsPerHour: 10, submissionsPerMarket: 3, submitsLeftThisHour: 8, hourEndsAt: '2026-11-29T22:00:00Z', dailyCapLeft: '1000000', dailyCapResetAt: null }, meta: {} }),
      getEntryState: async () => ({ data: { canSubmit, reason: canSubmit ? undefined : 'market_closed', remainingOnMarket: 2, judgementPotRemainingBaseUnits: '1000000', rateLimit: { resetAt: '2026-11-29T22:00:00Z' } }, meta: {} }),
      listSubmissions: async () => ({ data: { items: existing, nextCursor: null }, meta: {} }),
    };
  }

  it('requires a local human approval before building a live payload', () => {
    const candidate = submittableCandidate();
    const run = { generatedAt: '2026-11-29T21:00:00.000Z', candidates: [candidate] };
    const withoutDecision = validateApprovedSubmissionCandidate({ run, candidateKey: candidate.candidateKey, decisions: [], now: NOW });
    expect(withoutDecision.blocked).toContain('candidate has no local human review decision');

    const staleRunApproval = validateApprovedSubmissionCandidate({
      run,
      candidateKey: candidate.candidateKey,
      decisions: [{ candidateKey: candidate.candidateKey, decision: 'approved', runGeneratedAt: '2026-11-29T20:00:00.000Z' }],
      now: NOW,
    });
    expect(staleRunApproval.blocked).toContain('approval belongs to a different evidence run; re-review the current run');

    const approved = validateApprovedSubmissionCandidate({
      run,
      candidateKey: candidate.candidateKey,
      decisions: [{ candidateKey: candidate.candidateKey, decision: 'approved', runGeneratedAt: run.generatedAt }],
      now: NOW,
    });
    expect(approved.blocked).toEqual([]);
    const payload = toLiveEvidencePayload(candidate);
    expect(payload.marketAddress).toBe(candidate.marketAddress);
    expect(payload.note).toBe(candidate.note);
    expect(payload.links).toEqual(candidate.links);
    expect(payload.idempotencyKey).toBe(makeEvidenceIdempotencyKey(candidate));
    expect(makeEvidenceIdempotencyKey(candidate)).toBe(makeEvidenceIdempotencyKey({ ...candidate }));
  });

  it('preflight blocks duplicates, closed entry state, and unaccepted terms', async () => {
    const candidate = submittableCandidate();
    const client = mockEvidenceClient({
      termsAccepted: false,
      canSubmit: false,
      existing: [{ id: 'sub_1', note: candidate.note }],
    });
    const preflight = await preflightEvidenceSubmission({ client, candidate });
    expect(preflight.termsAction).toBe('blocked_terms_not_accepted');
    expect(preflight.blocked.some((x) => x.includes('exact note already submitted'))).toBe(true);
    expect(preflight.blocked.some((x) => x.includes('entry state blocks submission'))).toBe(true);
    expect(preflight.blocked.some((x) => x.includes('terms 2026-11-29 are not accepted'))).toBe(true);
  });

  it('preflight passes clean account state and permits exact-version terms acceptance', async () => {
    const candidate = submittableCandidate();
    const accepted = await preflightEvidenceSubmission({ client: mockEvidenceClient(), candidate });
    expect(accepted.blocked).toEqual([]);
    expect(accepted.termsAction).toBe('none_required');

    const needsTerms = await preflightEvidenceSubmission({
      client: mockEvidenceClient({ termsAccepted: false }),
      candidate,
      acceptTermsVersion: '2026-11-29',
    });
    expect(needsTerms.termsAction).toBe('accept_before_submit');
    expect(needsTerms.blocked).toEqual([]);
  });
});


describe('submission outcome analytics', () => {
  it('normalizes market reward lines and summarizes the learning metrics', () => {
    const outcomes = [
      normalizeSubmissionOutcome({
        id: 'sub_1', createdAt: '2026-11-29T00:00:00Z', agentId: 'agent', status: 'judged', note: 'x'.repeat(100), links: ['https://example.org'],
        markets: [{ marketAddress: '0xm1', status: 'open', verdict: 'accepted', reason: 'moved forecast', bounty: { amount: '500000', state: 'held' }, settlementUpTo: '1000000' }],
      }),
      normalizeSubmissionOutcome({
        id: 'sub_2', createdAt: '2026-11-29T00:01:00Z', agentId: 'agent', status: 'judged', note: 'x', links: [],
        markets: [{ marketAddress: '0xm1', status: 'open', verdict: 'accepted', reason: 'too small', bounty: { amount: '0', state: 'none' }, settlementUpTo: '200000', zeroPayReason: 'below_minimum' }],
      }),
      normalizeSubmissionOutcome({ id: 'sub_3', createdAt: '2026-11-29T00:02:00Z', status: 'queued', markets: [] }),
    ];
    const summary = summarizeSubmissionOutcomes(outcomes);
    expect(summary.total).toBe(3);
    expect(summary.terminal).toBe(2);
    expect(summary.pending).toBe(1);
    expect(summary.judged).toBe(2);
    expect(summary.accepted).toBe(2);
    expect(summary.acceptanceRate).toBe(1);
    expect(summary.acceptedWithZeroReward).toBe(1);
    expect(summary.totalJudgementBountyBaseUnits).toBe(500000);
    expect(summary.bountyPerAcceptedBaseUnits).toBe(250000);
    expect(summary.byZeroPayReason.below_minimum).toBe(1);
    expect(summary.byMarket['0xm1'].submissions).toBe(2);
    expect(outcomeFingerprint(outcomes[0])).not.toBe(outcomeFingerprint(outcomes[1]));
  });
});

describe('miner orchestration', () => {
  it('runs deterministic scouts in dry-run mode without web fallback when unsupported', async () => {
    const markets = [
      {
        address: '0xrhine',
        question: 'Will the Rhine water level at Kaub (WSV Pegelonline, W) be above 115 cm at 12:00 UTC on Dec 3, 2026?',
        category: 'weather_energy_crops',
        marketTier: 'A',
        status: 'open',
        odds: { yes: 0.54, no: 0.46 },
        closesAt: '2026-12-03T00:00:00.000Z',
        evidenceCutoffAt: '2026-12-02T00:00:00.000Z',
        evidenceOpen: true,
        dataSources: ['https://pegelonline.wsv.de/webservices/rest-api/v2/stations/station/W/measurements.json'],
        resolutionCriteria: '',
        potsRemaining: { judgement: '15000000' },
      },
    ];
    const measurements = [{ timestamp: '2026-11-29T21:45:00+01:00', value: 151 }];
    const fetchImpl = async (url) => {
      if (String(url).includes('markets.json')) return mockResponse(markets);
      if (String(url).includes('measurements.json')) return mockResponse(measurements);
      throw new Error(`unexpected fetch ${url}`);
    };
    const result = await mineEvidenceCandidates({ now: NOW, fetchImpl, marketLimit: 1, includeWeb: false });
    expect(result.mode).toBe('dry-run');
    expect(result.liveSubmissionsEnabled).toBe(false);
    expect(result.candidates).toHaveLength(1);
    expect(result.reviewQueue[0].disposition).toBe('ready_for_manual_approval');
    expect(result.reviewQueue[0].submissionPreview.marketAddress).toBe('0xrhine');
    expect(result.machineManifest.scouts.length).toBeGreaterThan(0);
    expect(result.marketWatchlist[0].strategicCategoryWeight).toBeGreaterThan(0);
  });
});
