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
    assert.equal(got.winner, 'Defending champion Carlos Alcaraz');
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
