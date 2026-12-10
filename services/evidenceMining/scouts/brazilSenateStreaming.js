import { createEvidenceCandidate, isoDateOnly } from '../candidates.js';

const UA = 'fourcast-evidence-miner/0.1 (https://github.com/thisyearnofear/fourcast)';
const MATTER_URL = 'https://www25.senado.leg.br/web/atividade/materias/-/materia/171663';
// Baseline observed 2026-12-08: plenary inclusion recorded 04/12/2026, no vote yet.
const BASELINE_STATE_TEXT = 'INCLUÍDA EM ORDEM DO DIA';

function supportsQuestion(question) {
  return /Brazil/i.test(question || '') && /PL 2\.331/i.test(question || '') && /streaming/i.test(question || '');
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

function field(text, regex) {
  const m = text.match(regex);
  return m ? m[1].trim() : null;
}

export const brazilSenateStreamingScout = {
  id: 'brazil-senate-pl-2331-matter-state',
  supports(market) {
    return supportsQuestion(market.question);
  },
  async scout(market, { fetchImpl = fetch, now = new Date() } = {}) {
    if (!supportsQuestion(market.question)) return [];
    const res = await fetchImpl(MATTER_URL, {
      headers: { Accept: 'text/html', 'User-Agent': UA },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw new Error(`Senado matter page -> ${res.status}`);
    const text = stripHtml(await res.text());

    const estadoAtualData = field(text, /Estado atual:\s*(\d{2}\/\d{2}\/\d{4})/);
    const estadoAtual = field(text, /Estado atual:\s*\d{2}\/\d{2}\/\d{4}\s*-\s*([^]{3,160}?)(?=Participe|Relator atual|Último local|$)/);
    const atualizadoEm = field(text, /Última atualização de dados legislativos:\s*(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2})/);
    const relator = field(text, /Relator atual:\s*([^]{3,80}?)(?=Último local|Estado atual|Participe|$)/);
    const ultimoLocal = field(text, /Último local:\s*([^]{3,120}?)(?=Estado atual|Relator atual|Participe|$)/);

    if (!estadoAtual || !estadoAtualData) return [];
    // Only a change away from the pre-vote plenary queue is new information;
    // re-dating the same inclusion status carries nothing.
    if (estadoAtual.toUpperCase().includes(BASELINE_STATE_TEXT)) return [];

    const note =
      `As of ${isoDateOnly(now)}: the Brazilian Senate's official legislative record for the PL 2.331 streaming bill (Substitutivo-CD) shows the current situation as "${estadoAtual}", recorded ${estadoAtualData}. ` +
      `The record's legislative data was last updated ${atualizadoEm || 'at an unstated time'}` +
      (relator ? `, the current rapporteur is recorded as ${relator}` : '') +
      (ultimoLocal ? `, and the last recorded location is ${ultimoLocal}` : '') +
      `. Before this change the same record showed the bill "INCLUÍDA EM ORDEM DO DIA" dated 04/12/2026, so the situation above reflects subsequent movement on the bill. ` +
      `The record does not itself state a plenary vote tally.`;

    return [createEvidenceCandidate({
      market,
      scout: 'brazil-senate-pl-2331-matter-state',
      note,
      links: [MATTER_URL],
      claimDate: isoDateOnly(now),
      quote: JSON.stringify({ estadoAtual, estadoAtualData, atualizadoEm, relator, ultimoLocal, baseline: `${'04/12/2026'} - ${BASELINE_STATE_TEXT}` }),
      confidence: 'HIGH',
      sourceClass: 'official_page',
      exactExtraction: true,
      rationale: 'The Senate matter record is the authoritative machine-readable status for PL 2.331/2022; a change from the pre-vote queue is a decisive update on plenary progress.',
      extra: {
        evidenceNature: 'observation',
        extractedFacts: {
          estadoAtual,
          estadoAtualData,
          atualizadoEm,
          relator,
          ultimoLocal,
          baselineStateText: BASELINE_STATE_TEXT,
        },
      },
    })];
  },
};
