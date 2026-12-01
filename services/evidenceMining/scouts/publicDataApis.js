import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';

async function fetchJson(url, fetchImpl) {
  const res = await fetchImpl(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

function parseVersion(text) {
  const m = String(text || '').match(/(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!m) return null;
  const version = [Number(m[1]), Number(m[2]), Number(m[3])];
  version.prerelease = m[4] ? m[4].split('.') : null;
  return version;
}

function comparePrerelease(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    if (a[i] == null) return -1;
    if (b[i] == null) return 1;
    const an = /^\d+$/.test(a[i]);
    const bn = /^\d+$/.test(b[i]);
    if (an && bn && Number(a[i]) !== Number(b[i])) return Number(a[i]) - Number(b[i]);
    if (an !== bn) return an ? -1 : 1;
    if (!an && !bn && a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function compareVersions(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if ((a?.[i] ?? 0) !== (b?.[i] ?? 0)) return (a?.[i] ?? 0) - (b?.[i] ?? 0);
  }
  return comparePrerelease(a?.prerelease, b?.prerelease);
}

const MONTHS = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function utcDate(monthName, day, year, endOfDay = false) {
  const month = MONTHS[String(monthName || '').toLowerCase()];
  if (month == null) return null;
  return new Date(Date.UTC(Number(year), month, Number(day), endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0));
}

function parseLongDate(text) {
  const m = String(text || '').match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),\s+(20\d{2})\b/i);
  if (!m) return null;
  return utcDate(m[1], m[2], m[3], true);
}

function parseReleaseWindow(question) {
  const m = String(question || '').match(/between\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\s+(\d{1,2})\s+and\s+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\s+(\d{1,2}),\s+(20\d{2})/i);
  if (!m) return null;
  const start = utcDate(m[1], m[2], m[5], false);
  const end = utcDate(m[3], m[4], m[5], true);
  if (!start || !end) return null;
  return { start, end };
}

function thresholdFromQuestion(question) {
  const m = String(question || '').match(/≥\s*([\d,]+)\s+articles/i) || String(question || '').match(/at least\s+([\d,]+)\s+articles/i);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

export const wikipediaArticleCountScout = {
  id: 'wikipedia-siteinfo-articles',
  supports(market) {
    return /wikipedia/i.test(market.question) && /siteinfo/i.test(market.question) && /articles/i.test(market.question) && Boolean(thresholdFromQuestion(market.question));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const threshold = thresholdFromQuestion(market.question);
    const apiUrl = (market.dataSources || []).find((u) => /wikipedia\.org\/w\/api\.php/i.test(u)) ||
      'https://en.wikipedia.org/w/api.php?action=query&meta=siteinfo&siprop=statistics&format=json';
    const body = await fetchJson(apiUrl, fetchImpl);
    const articles = Number(body?.query?.statistics?.articles);
    if (!Number.isFinite(articles)) return [];
    const margin = articles - threshold;
    const comparison = margin >= 0 ? `${margin.toLocaleString()} above` : `${Math.abs(margin).toLocaleString()} below`;
    const note =
      `As of ${isoDateOnly(now)}: the English Wikipedia siteinfo API reports ${articles.toLocaleString()} articles, ${comparison} the market's ${threshold.toLocaleString()} article threshold. ` +
      `This is current-count evidence, not the future 12:00 UTC resolution reading.`;
    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [apiUrl],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify(body.query.statistics),
        confidence: 'HIGH',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'The market names the exact siteinfo API; the current article count is directly machine-readable.',
        extra: {
          evidenceNature: 'observation',
          extractedFacts: { articles, threshold, margin },
        },
      }),
    ];
  },
};

export const nodeDistReleaseScout = {
  id: 'nodejs-dist-index',
  supports(market) {
    return /nodejs\.org\/dist\/index\.json/i.test((market.dataSources || []).join(' ')) && /Node\.js\s+v\d+\.\d+\.\d+\s+or\s+later/i.test(market.question);
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const target = parseVersion(market.question);
    const deadline = parseLongDate(market.question) || (market.closesAt ? new Date(market.closesAt) : null);
    const url = 'https://nodejs.org/dist/index.json';
    const rows = await fetchJson(url, fetchImpl);
    if (!Array.isArray(rows) || !target) return [];
    const releases = rows
      .map((row) => ({ version: String(row.version || '').replace(/^v/, ''), date: row.date, lts: row.lts }))
      .filter((row) => parseVersion(row.version) && row.date)
      .sort((a, b) => compareVersions(parseVersion(b.version), parseVersion(a.version)));
    const qualifying = releases.find((row) => compareVersions(parseVersion(row.version), target) >= 0 && (!deadline || Date.parse(`${row.date}T23:59:59Z`) <= deadline.getTime()));
    const latest = releases[0];
    if (!latest) return [];
    const qualifyingIsPrerelease = Boolean(qualifying && parseVersion(qualifying.version)?.prerelease && !target.prerelease);
    const status = qualifying
      ? qualifyingIsPrerelease
        ? `the current index lists pre-release v${qualifying.version}, released ${qualifying.date}, which is numerically above v${target.join('.')}; review whether the market criteria treat pre-releases as qualifying`
        : `the current index satisfies the version/date condition through v${qualifying.version}, released ${qualifying.date}`
      : `no listed release is v${target.join('.')} or later within the market window; latest listed is v${latest.version}, released ${latest.date}`;
    const note =
      `As of ${isoDateOnly(now)}: nodejs.org/dist/index.json shows that ${status}. ` +
      `This is current-release evidence${qualifying ? '' : ', not a guarantee that a later qualifying release will or will not appear before the deadline'}.`;
    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [url, 'https://nodejs.org/en/about/previous-releases'],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify((qualifying ? [qualifying] : releases.slice(0, 3)).map((row) => ({ version: row.version, date: row.date }))),
        confidence: qualifying && !qualifyingIsPrerelease ? 'HIGH' : 'MEDIUM',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'The market resolves against the official Node.js distribution index, which is directly machine-readable.',
        extra: {
          evidenceNature: 'current_state',
          requiresHumanReview: qualifyingIsPrerelease,
          extractedFacts: {
            targetVersion: target.join('.'),
            latestVersion: latest.version,
            latestDate: latest.date,
            qualifyingVersion: qualifying?.version || null,
            qualifyingDate: qualifying?.date || null,
            qualifyingIsPrerelease,
            prereleaseVersionExceedsTarget: Boolean(qualifyingIsPrerelease),
            conditionAlreadyMet: Boolean(qualifying && !qualifyingIsPrerelease),
          },
        },
      }),
    ];
  },
};

function githubRepoFromMarket(market) {
  const text = `${market.question} ${(market.dataSources || []).join(' ')}`;
  const m = text.match(/github\.com\/([^/\s]+)\/([^/\s]+)/i) || text.match(/\b([\w.-]+\/[\w.-]+)\s+publish a GitHub release/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2].replace(/\/releases.*$/i, '') };
}

export const githubReleaseWindowScout = {
  id: 'github-release-window',
  supports(market) {
    return /GitHub release/i.test(market.question) && Boolean(githubRepoFromMarket(market)) && Boolean(parseVersion(market.question));
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    const repo = githubRepoFromMarket(market);
    const target = parseVersion(market.question);
    const window = parseReleaseWindow(market.question);
    if (!repo || !target || !window) return [];
    const apiUrl = `https://api.github.com/repos/${repo.owner}/${repo.repo}/releases?per_page=100`;
    const rows = await fetchJson(apiUrl, fetchImpl);
    if (!Array.isArray(rows)) return [];
    const releases = rows
      .map((row) => ({ tag: row.tag_name, name: row.name, publishedAt: row.published_at, htmlUrl: row.html_url, draft: row.draft, prerelease: row.prerelease }))
      .filter((row) => row.tag && row.publishedAt && !row.draft)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const qualifying = releases.filter((row) => {
      const version = parseVersion(row.tag);
      const published = Date.parse(row.publishedAt);
      return version && compareVersions(version, target) >= 0 && published >= window.start.getTime() && published <= window.end.getTime();
    });
    const latest = releases[0];
    if (!latest) return [];
    const status = qualifying.length
      ? `${qualifying.length} qualifying release${qualifying.length === 1 ? ' currently exists' : 's currently exist'}; latest qualifying tag ${qualifying[0].tag} was published ${qualifying[0].publishedAt}`
      : `no qualifying release tag v${target.join('.')} or later appears in the market window among the ${releases.length} fetched releases; latest fetched release is ${latest.tag} published ${latest.publishedAt}`;
    const note =
      `As of ${isoDateOnly(now)}: the GitHub Releases API for ${repo.owner}/${repo.repo} shows ${status}. ` +
      `This is current-state release evidence${qualifying.length ? '' : ', not a guarantee that a qualifying release will not appear before the deadline'}.`;
    const quoteRows = qualifying.length ? qualifying.slice(0, 5) : releases.slice(0, 5);
    return [
      createEvidenceCandidate({
        market,
        scout: this.id,
        note,
        links: [apiUrl, `https://github.com/${repo.owner}/${repo.repo}/releases`],
        claimDate: isoDateOnly(now),
        quote: JSON.stringify(quoteRows.map((row) => ({ tag: row.tag, publishedAt: row.publishedAt }))),
        confidence: qualifying.length ? 'HIGH' : 'MEDIUM',
        sourceClass: 'official_api',
        exactExtraction: true,
        rationale: 'GitHub Releases API is the machine-readable counterpart to the market’s named releases page.',
        extra: {
          evidenceNature: 'current_state',
          extractedFacts: {
            repository: `${repo.owner}/${repo.repo}`,
            targetVersion: target.join('.'),
            windowStart: window.start.toISOString().slice(0, 10),
            windowEnd: window.end.toISOString().slice(0, 10),
            qualifyingCount: qualifying.length,
            latestTag: latest.tag,
            latestPublishedAt: latest.publishedAt,
            qualifyingTags: qualifying.map((row) => row.tag).slice(0, 10),
          },
        },
      }),
    ];
  },
};
