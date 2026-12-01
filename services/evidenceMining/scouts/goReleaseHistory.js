import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const URL = 'https://go.dev/doc/devel/release';
const UA = 'fourcast-evidence-miner/0.1';

function targetVersion(question) {
  return String(question || '').match(/Go\s+(\d+\.\d+\.\d+)\s+be\s+listed/i)?.[1] || null;
}

function decodeHtml(text) {
  return String(text || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function releaseEntry(html, version) {
  const id = `go${version}`;
  const idx = html.indexOf(`id="${id}"`);
  if (idx < 0) return null;
  const fragment = html.slice(idx, idx + 1200);
  const text = decodeHtml(fragment);
  const match = text.match(new RegExp(`${id.replaceAll('.', '\\.')}\\s*\\(released\\s+(\\d{4}-\\d{2}-\\d{2})\\)`, 'i'));
  return match ? { version, date: match[1], extraction: text.slice(0, 360) } : null;
}

export const goReleaseHistoryScout = {
  id: 'go-release-history',
  supports(market) {
    return /go\.dev\/doc\/devel\/release/i.test((market.dataSources || []).join(' ')) && Boolean(targetVersion(market.question));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const version = targetVersion(market.question);
    if (!version) return [];
    const res = await fetchImpl(URL, { headers: { Accept: 'text/html', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`Go release history -> ${res.status}`);
    const html = await res.text();
    const entry = releaseEntry(html, version);
    if (entry) {
      return [createEvidenceCandidate({
        market,
        scout: this.id,
        note: `As of ${isoDateOnly(now)}: the official Go release history lists go${version} with release date ${entry.date}, so the market's named release-listing condition is currently satisfied.`,
        links: [URL],
        claimDate: isoDateOnly(now),
        quote: entry.extraction,
        confidence: 'HIGH',
        sourceClass: 'official_page',
        exactExtraction: true,
        rationale: 'Exact version and release date are present on the official page named by the market.',
        extra: { evidenceNature: 'current_state', extractedFacts: { version, releaseDate: entry.date, releaseListed: true } },
      })];
    }

    const minorSection = html.match(new RegExp(`id="go${version.split('.').slice(0, 2).join('.')}\\.minor"[\\s\\S]{0,6000}`, 'i'))?.[0] || html.slice(0, 6000);
    const visible = decodeHtml(minorSection).slice(0, 700);
    return [createEvidenceCandidate({
      market,
      scout: this.id,
      note: `As of ${isoDateOnly(now)}: the official Go release history does not yet list go${version} with a release date. This is current-page evidence, not a guarantee that it will remain unlisted before the deadline.`,
      links: [URL],
      claimDate: isoDateOnly(now),
      quote: visible,
      confidence: 'MEDIUM',
      sourceClass: 'official_page',
      exactExtraction: true,
      rationale: 'Current absence on the exact official release-history page; must not overclaim the future outcome.',
      extra: { evidenceNature: 'current_state', extractedFacts: { version, releaseListed: false } },
    })];
  },
};
