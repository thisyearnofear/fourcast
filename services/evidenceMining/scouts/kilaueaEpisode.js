import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const VONA_LIST = 'https://volcanoes.usgs.gov/hans-public/vonas/';
const HVO_MESSAGES = 'https://www.usgs.gov/volcanoes/kilauea/volcano-updates/volcano-messages';
const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';
const MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
// HST is UTC-10 year round.
const HST_OFFSET_MS = 10 * 3_600_000;
const ABSENCE_WINDOW_MS = 90 * 60_000;

function supportsQuestion(question) {
  return /episode 58/i.test(question || '') && /HVO|Hawaiian Volcano Observatory/i.test(question || '');
}

function parseNotices(html) {
  const notices = [];
  for (const [, url, title] of String(html).matchAll(/<a href="(https:\/\/volcanoes\.usgs\.gov\/hans-public\/vona\/[^"]+)">([^<]+)<\/a>/g)) {
    notices.push({ url, title: title.trim() });
  }
  return notices;
}

function parseOnset(title) {
  const m = String(title).match(
    /began at (\d{1,2}):(\d{2})\s*(a\.m\.|p\.m\.) HST on ([A-Z][a-z]+) (\d{1,2}), (\d{4})/i
  );
  if (!m) return null;
  const month = MONTHS[m[4].toLowerCase()];
  if (month == null) return null;
  let hour = Number(m[1]) % 12;
  if (/p\.m\./i.test(m[3])) hour += 12;
  const local = Date.UTC(Number(m[6]), month, Number(m[5]), hour, Number(m[2]));
  return new Date(local + HST_OFFSET_MS);
}

// The notice list is occasionally slow; a single attempt per minute would leave
// a real onset unread for that scan, so try twice before giving up.
async function fetchText(url, fetchImpl) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetchImpl(url, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HVO ${url} -> ${res.status}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

export const kilaueaEpisodeScout = {
  id: 'hvo-kilauea-episode-onset',
  supports(market) {
    return supportsQuestion(market.question);
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    if (!supportsQuestion(market.question)) return [];
    const cutoffMs = Date.parse(market.evidenceCutoffAt || '');
    const notices = parseNotices(await fetchText(VONA_LIST, fetchImpl));
    const episode58 = notices.filter((n) => /episode\s*58/i.test(n.title));

    if (episode58.length) {
      const onsetNotice = episode58.find((n) => /began at/i.test(n.title)) || episode58[0];
      const onset = parseOnset(onsetNotice.title);
      const onsetIso = onset ? onset.toISOString() : null;
      const inWindow =
        onset && Number.isFinite(cutoffMs)
          ? onset.getTime() > Date.parse('2026-12-02T12:11:04Z') && onset.getTime() < Date.parse('2026-12-09T10:00:00Z')
          : null;
      const note =
        `As of ${isoDateOnly(now)}: the Hawaiian Volcano Observatory's official VONA notice "${onsetNotice.title}" ` +
        `(${onsetNotice.url}) reports episode 58 of the ongoing Halemaʻumaʻu eruption.` +
        (onsetIso
          ? ` The notice's onset time converts to ${onsetIso}, which is ${inWindow ? 'inside' : 'outside'} the market's window ` +
            `(strictly after 2026-12-02T12:11:04Z and strictly before 2026-12-09T10:00:00Z).`
          : ' The notice title does not state an onset time in the form this scout parses, so the onset reading should be read from the notice itself.') +
        ' This is the observatory\'s own report, quoted from its notice list.';
      return [
        createEvidenceCandidate({
          market,
          scout: this.id,
          note,
          links: [onsetNotice.url, HVO_MESSAGES],
          claimDate: isoDateOnly(now),
          quote: JSON.stringify({ title: onsetNotice.title, url: onsetNotice.url, onsetUtc: onsetIso }),
          confidence: onsetIso ? 'HIGH' : 'MEDIUM',
          sourceClass: 'official_feed',
          exactExtraction: true,
          rationale: 'HVO publishes episode onsets as VONA notices within minutes; the notice page is human-verifiable and is the resolution source named by the market.',
          extra: {
            evidenceNature: 'observation',
            extractedFacts: {
              episode: 58,
              noticeTitle: onsetNotice.title,
              noticeUrl: onsetNotice.url,
              onsetUtc: onsetIso,
              onsetWithinMarketWindow: inWindow,
              episode58NoticeCount: episode58.length,
            },
          },
        }),
      ];
    }

    // No episode 58 notice yet. Close to the cutoff that absence is itself
    // decision-relevant, and it is a statement about feed state that a
    // retrieval pipeline cannot hold.
    if (!Number.isFinite(cutoffMs) || cutoffMs - now.getTime() > ABSENCE_WINDOW_MS || cutoffMs <= now.getTime()) return [];
    const minutesLeft = Math.round((cutoffMs - now.getTime()) / 60_000);
    const latestOther = notices[0]?.title || 'no notices listed';
    const note =
      `As of ${isoDateOnly(now)}: ${minutesLeft} minutes before this market's evidence cutoff, HVO's official VONA notice list ` +
      `(${VONA_LIST}) contains no notice reporting an onset for lava fountaining episode 58. The most recent notice is "${latestOther}". ` +
      ' The market still resolves Yes if HVO reports an onset before 2026-12-09T10:00:00Z, so this is current-state evidence rather than a resolution reading.';
    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [VONA_LIST, HVO_MESSAGES],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify({ episode58Notices: 0, latestNotice: latestOther, checkedAt: now.toISOString() }),
        confidence: 'MEDIUM',
        sourceClass: 'official_feed',
        exactExtraction: true,
        rationale: 'Absence of an onset notice on the resolution source, checked inside the final 90 minutes of the evidence window.',
        extra: {
          evidenceNature: 'current_state',
          extractedFacts: {
            episode: 58,
            episode58NoticeCount: 0,
            latestNotice: latestOther,
            minutesBeforeCutoff: minutesLeft,
          },
        },
      }),
    ];
  },
};
