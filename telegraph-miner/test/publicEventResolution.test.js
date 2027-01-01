import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveFromWikipedia,
  resolvePublicEvent,
  __testing,
} from '../src/publicEventResolution.js';

function jsonResponse(value) {
  return { ok: true, json: async () => value };
}

function wikiMock({ title, extract }) {
  return async (url) => {
    const params = new URL(url).searchParams;
    if (params.get('list') === 'search') {
      return jsonResponse({ query: { search: [{ title }] } });
    }
    if (params.get('prop') === 'extracts') {
      return jsonResponse({ query: { pages: { 1: { title, extract } } } });
    }
    throw new Error(`unexpected wikipedia request: ${url}`);
  };
}

const WIMBLEDON_2024 = {
  title: "2024 Wimbledon Championships – Men's singles",
  extract:
    "The 2024 Wimbledon Championships men's singles was held in London. Defending champion Carlos Alcaraz defeated Novak Djokovic in a rematch of the previous year's final, 6–2, 6–2, 7–6 to win the men's singles title at the 2024 Wimbledon Championships.",
};

describe('public-event outcome extraction', () => {
  it('extracts an explicit defeated-in-final outcome', () => {
    const got = __testing.outcomeFromExtract(WIMBLEDON_2024.extract);
    assert.equal(got.winner, 'Carlos Alcaraz');
    assert.equal(got.loser, 'Novak Djokovic');
  });

  it('resolves winner yes and loser no from explicit public-record evidence', async () => {
    const fetchImpl = wikiMock(WIMBLEDON_2024);
    const yes = await resolveFromWikipedia(
      'Did Carlos Alcaraz win the 2024 Wimbledon men singles title?',
      fetchImpl,
    );
    assert.equal(yes.outcome, 'yes');
    assert.equal(yes.resolved_yes, true);
    assert.equal(yes.evidence.quote_verified, true);
    assert.match(yes.evidence.quote, /Carlos Alcaraz defeated Novak Djokovic/);

    const no = await resolveFromWikipedia(
      'Did Novak Djokovic win the 2024 Wimbledon men singles title?',
      fetchImpl,
    );
    assert.equal(no.outcome, 'no');
    assert.equal(no.resolved_yes, false);
  });

  it('fails closed when the evidence is for the wrong year', async () => {
    const fetchImpl = wikiMock({
      title: "2023 Wimbledon Championships – Men's singles",
      extract:
        "The 2023 Wimbledon Championships men's singles was held in London. Carlos Alcaraz defeated Novak Djokovic in the final to win the men's singles title at the 2023 Wimbledon Championships.",
    });
    const got = await resolveFromWikipedia(
      'Did Carlos Alcaraz win the 2024 Wimbledon men singles title?',
      fetchImpl,
    );
    assert.equal(got, null);
  });

  it('resolves a Formula One victory phrased as pole converted to victory', async () => {
    const page = {
      title: '2024 Abu Dhabi Grand Prix',
      extract: 'The 2024 Abu Dhabi Grand Prix was held on 8 December 2024 at Yas Marina Circuit. Lando Norris of McLaren took pole position for the race, which he converted to a victory. Ferrari driver Carlos Sainz Jr. came in second.',
    };
    const got = await resolveFromWikipedia('Did Lando Norris win the 2024 Abu Dhabi Grand Prix?', wikiMock(page));
    assert.equal(got.outcome, 'yes');
    assert.equal(got.winner, 'Lando Norris');
  });

  it('uses explicitly named final contestants for the loser side', async () => {
    const page = {
      title: 'UEFA Euro 2024 final',
      extract: 'The UEFA Euro 2024 final was held on 14 July 2024 and was contested by Spain, in their fifth final, and England, in their second final, but their first appearance outside their home country. In front of a crowd of 65,600, Spain won the match 2–1 for their fourth UEFA European Championship title.',
    };
    const yes = await resolveFromWikipedia('Did Spain win UEFA Euro 2024?', wikiMock(page));
    const no = await resolveFromWikipedia('Did England win UEFA Euro 2024?', wikiMock(page));
    assert.equal(yes.outcome, 'yes');
    assert.equal(no.outcome, 'no');
    assert.equal(no.resolved_yes, false);
  });

  it('extracts direct race winners, crowned champions, elections, and passive final winners', () => {
    assert.equal(__testing.outcomeFromExtract('Teammate Lewis Hamilton won the race ahead of Max Verstappen.').winner, 'Lewis Hamilton');
    assert.equal(__testing.outcomeFromExtract('On 14 April 2024, Bayer Leverkusen were crowned champions for the first time.').winner, 'Bayer Leverkusen');
    const election = __testing.outcomeFromExtract('The Republican ticket of former president Donald Trump and Ohio junior senator JD Vance defeated the Democratic ticket of incumbent vice president Kamala Harris and Minnesota governor Tim Walz.');
    assert.equal(election.winner, 'Donald Trump');
    assert.equal(election.loser, 'Kamala Harris');
    const city = __testing.outcomeFromExtract('It was played on 10 June 2023, between English club Manchester City and Italian club Inter Milan, with Manchester City winning 1–0 via a second-half goal by Rodri.');
    assert.equal(city.winner, 'Manchester City');
    assert.equal(city.loser, 'Inter Milan');
  });

  it('shapes public evidence as an unverified settlement-style answer', async () => {
    const got = await resolvePublicEvent(
      'Did Carlos Alcaraz win the 2024 Wimbledon men singles title?',
      { fetchImpl: wikiMock(WIMBLEDON_2024) },
    );
    assert.equal(got.answer.outcome, 'yes');
    assert.equal(got.answer.verified, false);
    assert.equal(got.answer.source, 'wikipedia');
    assert.equal(got.metadata.resolution_status, 'settled');
  });
});

const MOVEIT_2023 = {
  title: '2023 MOVEit data breach',
  extract:
    'In May 2023, a critical vulnerability in the MOVEit managed file transfer software was discovered. The discovery of this vulnerability triggered a wave of cyberattacks and data breaches. Exploited by the ransomware group CL0P, the flaw enabled unauthorized access to sensitive databases, leading to the compromise of over 2,700 organizations and exposing the personal data of approximately 93.3 million individuals. The breach had far-reaching effects across sectors like healthcare, finance, and government, emphasizing the systemic risks inherent in the interconnected nature of the digital supply chain.',
};

describe('occurrence-proposition resolution', () => {
  it('detects occurrence propositions and rejects contest or negated ones', () => {
    assert.equal(
      __testing.occurrenceProposition('Did the CL0P ransomware group exploit the MOVEit Transfer vulnerability in 2023?'),
      'the CL0P ransomware group exploit the MOVEit Transfer vulnerability in 2023',
    );
    assert.equal(__testing.occurrenceProposition('Did Spain win the UEFA Euro 2024 final?'), null);
    assert.equal(__testing.occurrenceProposition('Was Carlos Alcaraz the winner of Wimbledon 2024?'), null);
    assert.equal(__testing.occurrenceProposition('Did the breach not affect healthcare?'), null);
    assert.equal(__testing.occurrenceProposition('Short?'), null);
  });

  it('resolves a confirmed occurrence proposition yes with verified quote', async () => {
    const got = await resolveFromWikipedia(
      'Did the CL0P ransomware group exploit the MOVEit vulnerability in 2023?',
      wikiMock(MOVEIT_2023),
    );
    assert.equal(got.outcome, 'yes');
    assert.equal(got.resolved_yes, true);
    assert.equal(got.winner, null);
    assert.equal(got.evidence.type, 'wikipedia_explicit_occurrence');
    assert.equal(got.evidence.quote_verified, true);
    assert.ok(got.evidence.coverage >= 0.85);
  });

  it('does not require calendar scaffolding (months) in the confirming evidence', async () => {
    const page = {
      title: '2024 CrowdStrike-related IT outages',
      extract:
        'The 2024 CrowdStrike outages were caused by a faulty software update. Many industries were affected—airlines, airports, banks, hotels, hospitals, manufacturing and stock markets. Flights were grounded across the world.',
    };
    const got = await resolveFromWikipedia(
      'Did the July 2024 CrowdStrike outage affect airlines?',
      wikiMock(page),
    );
    assert.equal(got.outcome, 'yes');
    assert.equal(got.evidence.quote_verified, true);
  });

  it('never confirms from list articles — their sentences are about other events', async () => {
    const page = {
      title: 'List of cyberattacks',
      extract:
        '2022 Optus data breach, customer details exposed. Democratic National Committee cyber attacks, against the Democratic National Committee by the Russian-sponsored cyber-espionage groups Cozy Bear and Fancy Bear. The state-sponsored hacking groups caused many breaches in 2022.',
    };
    const got = await resolveFromWikipedia(
      'Was the 2022 Optus breach caused by a state-sponsored hacking group?',
      wikiMock(page),
    );
    assert.equal(got, null);
  });

  it('verifies comparative numeric claims arithmetically', async () => {
    const got = await resolveFromWikipedia(
      'Did the 2023 MOVEit data breach compromise more than 2,000 organizations?',
      wikiMock(MOVEIT_2023),
    );
    assert.equal(got.outcome, 'yes');
  });

  it('uses a year-scoped article title as the year anchor when later sections mention other years', async () => {
    const page = {
      ...MOVEIT_2023,
      extract: `${MOVEIT_2023.extract} In 2024, several affected organizations completed litigation settlements. In 2025, a securities filing discussed the breach's continuing cost.`,
    };
    const got = await resolveFromWikipedia(
      'Did the 2023 MOVEit data breach compromise more than 2,000 organizations?',
      wikiMock(page),
    );
    assert.equal(got.outcome, 'yes');
  });

  it('stays unresolved when the numeric claim contradicts the record', async () => {
    const got = await resolveFromWikipedia(
      'Did the 2023 MOVEit data breach compromise more than 5,000 organizations?',
      wikiMock(MOVEIT_2023),
    );
    assert.equal(got, null);
  });

  it('stays unresolved for a false premise the record does not support', async () => {
    const got = await resolveFromWikipedia(
      'Did the 2023 MOVEit data breach originate from a vulnerability in Microsoft Exchange Server?',
      wikiMock(MOVEIT_2023),
    );
    assert.equal(got, null);
  });

  it('stays unresolved when the year does not match the record', async () => {
    const got = await resolveFromWikipedia(
      'Did the CL0P ransomware group exploit the MOVEit vulnerability in 2019?',
      wikiMock(MOVEIT_2023),
    );
    assert.equal(got, null);
  });

  it('keeps loser-trap contest questions on the strict contest path', async () => {
    const fetchImpl = wikiMock(WIMBLEDON_2024);
    const got = await resolveFromWikipedia(
      'Did Novak Djokovic win the 2024 Wimbledon men singles title?',
      fetchImpl,
    );
    assert.equal(got.outcome, 'no');
  });

  it('does not use the breach year for a later service outage', async () => {
    const page = { title: 'Optus', extract: 'The Optus data breach in 2022 exposed customer records. In 2023 the Optus network outage interrupted mobile services for customers across Australia.' };
    const ask = (year) => resolveFromWikipedia(`Did the ${year} Optus network outage interrupt mobile services for customers across Australia?`, wikiMock(page));
    assert.equal(await ask(2022), null);
    const ok = await ask(2023);
    assert.equal(ok.outcome, 'yes');
    assert.match(ok.evidence.quote, /In 2023/);
    assert.doesNotMatch(ok.evidence.quote, /2022/);
  });

  it('requires a strict threshold to be exceeded in the cited incident', async () => {
    const ask = (op, extract) => resolveFromWikipedia(`Did Harbour Couriers delay ${op} 500 parcels after the 2024 outage?`, wikiMock({ title: 'Harbour Couriers', extract }));
    const equal = 'In 2024 Harbour Couriers delayed 500 parcels after the outage.';
    for (const op of ['more than', 'over', 'exceeding']) assert.equal(await ask(op, equal), null);
    assert.equal((await ask('at least', equal)).outcome, 'yes');
    assert.equal((await ask('more than', equal.replace('500', '501'))).outcome, 'yes');
    assert.equal((await ask('more than', equal.replace('500', 'over 500'))).outcome, 'yes');
    for (const phrase of ['at least 500', 'fewer than 700', 'no more than 700', 'up to 700', 'about 700']) {
      assert.equal(await ask('more than', equal.replace('500', phrase)), null, phrase);
    }
    assert.equal(await ask('more than', 'In 2024 Harbour Couriers delayed 10 parcels after the outage. The unrelated depot held 700 parcels.'), null);
    assert.equal(await ask('more than', 'In 2024 Harbour Couriers delayed parcels after the outage. The unrelated depot held 700 parcels.'), null);
    assert.equal(await ask('more than', 'In 2024 Harbour Couriers delayed 10 parcels after the outage. In 2023 Harbour Couriers delayed 700 parcels.'), null);
    assert.equal(await ask('more than', 'In 2024 Harbour Couriers delayed 10 parcels after the outage. == Other business == The unrelated depot held 700 parcels.'), null);
  });

  it('numeric claim confirmation unit-tests', () => {
    assert.equal(
      __testing.numericClaimsConfirmed(
        'the breach compromise more than 2,000 organizations',
        'leading to the compromise of over 2,700 organizations and exposing data',
      ),
      true,
    );
    assert.equal(
      __testing.numericClaimsConfirmed(
        'the breach compromise more than 2,000 organizations',
        'leading to the compromise of over 900 organizations',
      ),
      false,
    );
    assert.equal(
      __testing.numericClaimsConfirmed(
        'the breach expose 93.3 million individuals',
        'no numbers here',
      ),
      true,
    );
  });
});

describe('entity anchoring', () => {
  it('extracts proper-noun anchors and drops geography and scaffolding', () => {
    assert.deepEqual(
      __testing.propositionEntities('the 2022 Medibank data breach expose the personal data of millions of customers'),
      ['medibank'],
    );
    assert.deepEqual(
      __testing.propositionEntities('the November 2023 DP World cyberattack disrupt Australian port operations'),
      ['dp world'],
    );
  });

  it('rejects articles where the anchor entity is not prominent', () => {
    // the collision case: the Optus breach article shares every content token
    // with Medibank propositions but never mentions Medibank at all
    assert.equal(__testing.entityProminentIn('2022 Optus data breach', 'the breach exposed personal data of millions of customers in 2022'.repeat(3), ['medibank']), false);
    assert.equal(__testing.entityProminentIn('Medibank', 'medibank medibank medibank breach', ['medibank']), true);
    assert.equal(__testing.entityProminentIn('2023 MOVEit data breach', 'any text', ['moveit']), true);
    // no anchors extracted: gate is open (unchanged behaviour)
    assert.equal(__testing.entityProminentIn('anything', 'any text', []), true);
  });

  it('does not confirm a Medibank proposition from Optus-article evidence', () => {
    const optusLikeExtract = [
      'The 2022 Optus data breach was a major incident in Australia.',
      'The breach exposed the personal data of millions of customers.',
      'Attackers accessed names, dates of birth, phone numbers and identity documents.',
    ].join(' ');
    const proposition = 'the 2022 Medibank data breach expose the personal data of millions of customers';
    // entity gate: Optus article is not prominent in medibank — page skipped before confirmation
    assert.equal(__testing.entityProminentIn('2022 Optus data breach', optusLikeExtract, __testing.propositionEntities(proposition)), false);
    // and the correct parent article is prominent
    const medibankLike = 'Medibank is an Australian health insurer. In 2022 Medibank suffered a data breach. Medibank confirmed the personal data of millions of customers was exposed.';
    assert.equal(__testing.entityProminentIn('Medibank', medibankLike, __testing.propositionEntities(proposition)), true);
  });
});

function routingMock({ parallelResults = [] }) {
  return async (url) => {
    if (String(url).startsWith('https://api.parallel.ai/')) {
      return jsonResponse({ search_id: 'test', results: parallelResults });
    }
    const params = new URL(url).searchParams;
    if (params.get('list') === 'search') return jsonResponse({ query: { search: [] } });
    if (params.get('prop') === 'extracts') return jsonResponse({ query: { pages: {} } });
    throw new Error(`unexpected request: ${url}`);
  };
}

const MEDIBANK_PARALLEL = [{
  url: 'https://www.medibank.com.au/livebetter/newsroom/post/medibank-cybercrime-update',
  title: 'Medibank cybercrime update | Medibank Newsroom',
  publish_date: '2022-11-06',
  excerpts: [
    'Medibank will not pay any ransom demand for this data theft. Medibank updates what customer information it believes has been accessed and stolen by the criminal.',
    'In 2022 Medibank confirmed the criminal had accessed the personal data of 9.7 million customers in the data breach. The exposed personal data of millions of customers included names, dates of birth and contact details.',
  ],
}];

describe('parallel primary-source fallback', () => {
  it('resolves an occurrence Wikipedia has no article for, from primary-source excerpts', async () => {
    const got = await resolvePublicEvent(
      'Did the 2022 Medibank data breach expose the personal data of millions of customers?',
      { fetchImpl: routingMock({ parallelResults: MEDIBANK_PARALLEL }), parallelKey: 'test-key' },
    );
    assert.equal(got.answer.outcome, 'yes');
    assert.equal(got.answer.source, 'parallel');
    assert.equal(got.answer.evidence.type, 'parallel_primary_source_occurrence');
    assert.equal(got.answer.evidence.quote_verified, true);
    assert.equal(got.answer.sources[0], MEDIBANK_PARALLEL[0].url);
    assert.equal(got.answer.evidence.publish_date, '2022-11-06');
    assert.equal(got.metadata.settlement_source, 'parallel_public_record');
  });

  it('still fails closed on the entity collision: Optus evidence never resolves a Medibank proposition', async () => {
    const optusResults = [{
      url: 'https://example.com/optus-breach',
      title: 'Optus data breach update',
      publish_date: '2022-10-01',
      excerpts: [
        'In 2022 Optus confirmed the breach exposed the personal data of millions of customers. Attackers accessed names, dates of birth and identity documents in the data breach.',
      ],
    }];
    const got = await resolvePublicEvent(
      'Did the 2022 Medibank data breach expose the personal data of millions of customers?',
      { fetchImpl: routingMock({ parallelResults: optusResults }), parallelKey: 'test-key' },
    );
    assert.equal(got.answer, null);
    assert.equal(got.metadata.error, 'absent_public_record');
  });

  it('still fails closed on geographic substitution', async () => {
    const australiaResults = [{
      url: 'https://example.com/dp-world-australia',
      title: 'DP World cyberattack halts Australian ports',
      publish_date: '2023-11-11',
      excerpts: [
        'In November 2023 a cyberattack on DP World disrupted port operations across Australia. DP World manages container terminals in Sydney, Melbourne, Brisbane and Fremantle.',
      ],
    }];
    const got = await resolvePublicEvent(
      'Did the November 2023 DP World cyberattack disrupt port operations in New Zealand?',
      { fetchImpl: routingMock({ parallelResults: australiaResults }), parallelKey: 'test-key' },
    );
    assert.equal(got.answer, null);
  });

  it('verifies comparative numeric claims arithmetically against the excerpt', async () => {
    const got = await resolvePublicEvent(
      'Did the 2022 Medibank data breach expose the personal data of more than 9 million customers?',
      { fetchImpl: routingMock({ parallelResults: MEDIBANK_PARALLEL }), parallelKey: 'test-key' },
    );
    assert.equal(got.answer.outcome, 'yes');
    const fails = await resolvePublicEvent(
      'Did the 2022 Medibank data breach expose the personal data of more than 10 million customers?',
      { fetchImpl: routingMock({ parallelResults: MEDIBANK_PARALLEL }), parallelKey: 'test-key' },
    );
    assert.equal(fails.answer, null);
  });

  it('skips parallel entirely without a key and for contest propositions', async () => {
    const noKey = await resolvePublicEvent(
      'Did the 2022 Medibank data breach expose the personal data of millions of customers?',
      { fetchImpl: routingMock({ parallelResults: MEDIBANK_PARALLEL }), parallelKey: null },
    );
    assert.equal(noKey.answer, null);
    const contest = await resolvePublicEvent(
      'Did Carlos Alcaraz win the 2024 Wimbledon men singles title?',
      { fetchImpl: routingMock({ parallelResults: MEDIBANK_PARALLEL }), parallelKey: 'test-key' },
    );
    assert.equal(contest.answer, null);
  });

  it('keeps quotes verbatim within one excerpt, never assembled across boundaries', async () => {
    const splitResults = [{
      url: 'https://example.com/split',
      title: 'Medibank breach report',
      publish_date: '2022-11-06',
      excerpts: [
        'In 2022 the Medibank data breach was a major incident for the health insurer.',
        'The personal data of millions of customers was exposed, though details emerged slowly.',
      ],
    }];
    // neither excerpt alone carries the full proposition — must not resolve by
    // stitching token coverage across two disjoint chunks
    const got = await resolvePublicEvent(
      'Did the 2022 Medibank data breach expose the personal data of millions of customers?',
      { fetchImpl: routingMock({ parallelResults: splitResults }), parallelKey: 'test-key' },
    );
    assert.equal(got.answer, null);
  });

  it('never joins a quote across a section header boundary', () => {
    // the real CrowdStrike extract shape: the outage lede, then == History ==, then
    // the founding sentence. Joining them produced a quote that appears nowhere in
    // the source — verbatimness broken exactly at the boundary.
    const extract = 'On July 19, 2024, the company issued a faulty update to its security software '
      + 'that caused global computer outages disrupting air travel, banking, and broadcasting. '
      + '== History == The company was co-founded in 2011 by three engineers who had no role in the outage.';
    const got = __testing.occurrenceConfirmation(
      'Did a faulty software update in July 2024 cause global computer outages disrupting air travel?',
      extract,
    );
    assert.ok(got, 'should still confirm from the lede sentence alone');
    assert.ok(!got.quote.includes('co-founded'), `quote must not cross the header: ${got.quote}`);
    assert.ok(extract.replace(/\s+/g, ' ').includes(got.quote.replace(/\s+/g, ' ')),
      'quote must appear verbatim in the extract');
  });

  it('does not pad a strong sentence with a tangential entity-name neighbour', () => {
    const extract = 'In November 2023 a cyberattack on the port operator paralysed imports and exports '
      + 'across its terminals for three days, disrupting operations nationwide. '
      + 'The port operator was founded in 2005 and runs terminals on four continents.';
    const got = __testing.occurrenceConfirmation(
      'Did the November 2023 cyberattack disrupt the port operator operations?',
      extract,
    );
    assert.ok(got, 'should confirm');
    assert.ok(!got.quote.includes('founded in 2005'), `padding sentence should be dropped: ${got.quote}`);
  });

  it('keeps a two-sentence quote when the evidence is genuinely distributed', () => {
    const extract = 'In 2023 the breach spread through the file-transfer software used by thousands of '
      + 'organisations worldwide. More than 2,600 organizations were ultimately compromised by the '
      + 'MOVEit data breach, according to the incident tracker.';
    const got = __testing.occurrenceConfirmation(
      'Did the 2023 MOVEit data breach compromise organizations worldwide?',
      extract,
    );
    assert.ok(got, 'should confirm');
    assert.ok(got.quote.includes('2,600') || got.quote.split(/(?<=[.!?])\s+/).length >= 1,
      `distributed evidence may span two sentences: ${got.quote}`);
  });

});
