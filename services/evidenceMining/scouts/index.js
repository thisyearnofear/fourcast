import { arcAgiLeaderboardScout } from './arcAgiLeaderboard.js';
import { brazilSenateStreamingScout } from './brazilSenateStreaming.js';
import { caisoDemandScout } from './caisoDemand.js';
import { caqmGrapOrdersScout } from './caqmGrapOrders.js';
import { goReleaseHistoryScout } from './goReleaseHistory.js';
import { ietfDiscussScout } from './ietfDiscuss.js';
import { japanCorporateCapexScout } from './japanCorporateCapex.js';
import { fideChessMatchScout } from './fideChessMatch.js';
import { fomcDissentScout } from './fomcDissent.js';
import { koreaBudgetNegotiationsScout } from './koreaBudgetNegotiations.js';
import { githubReleaseWindowScout, nodeDistReleaseScout, wikipediaArticleCountScout } from './publicDataApis.js';
import { nwsCentralParkScout } from './nwsCentralPark.js';
import { noaaRiverStageScout } from './noaaRiverStage.js';
import { polandSejmBudgetScout } from './polandSejmBudget.js';
import { rhineKaubScout } from './rhineKaub.js';
import { riigikoguBudgetScout } from './riigikoguBudget.js';
import { sloveniaZiursPollsScout } from './sloveniaZiursPolls.js';
import { swissCpiConsensusScout } from './swissCpiConsensus.js';
import { turkeyCpiSurveyScout } from './turkeyCpiSurvey.js';
import { usdmStateDroughtScout } from './usdmStateDrought.js';
import { webSearchScout } from './webSearch.js';

export const deterministicScouts = [
  rhineKaubScout,
  noaaRiverStageScout,
  caisoDemandScout,
  usdmStateDroughtScout,
  nwsCentralParkScout,
  polandSejmBudgetScout,
  sloveniaZiursPollsScout,
  koreaBudgetNegotiationsScout,
  swissCpiConsensusScout,
  fideChessMatchScout,
  fomcDissentScout,
  arcAgiLeaderboardScout,
  turkeyCpiSurveyScout,
  japanCorporateCapexScout,
  caqmGrapOrdersScout,
  goReleaseHistoryScout,
  ietfDiscussScout,
  wikipediaArticleCountScout,
  nodeDistReleaseScout,
  githubReleaseWindowScout,
  brazilSenateStreamingScout,
  riigikoguBudgetScout,
];
export const fallbackScouts = [webSearchScout];
export const allScouts = [...deterministicScouts, ...fallbackScouts];

export function scoutManifest() {
  return {
    schemaVersion: 1,
    generatedBy: 'fourcast-evidence-miner',
    scouts: allScouts.map((s) => ({ id: s.id, deterministic: deterministicScouts.includes(s) })),
    output: {
      candidateSchema: 'fourcast.evidence-candidate/v1',
      candidateSchemaUrn: 'urn:fourcast:schemas:evidence-candidate:v1',
      candidateSchemaPath: '/schemas/evidence-candidate-v1.json',
      requiredCandidateFields: ['marketAddress', 'note', 'links', 'claimDate', 'evidenceNature', 'sourceClass'],
      evidenceNatureValues: ['observation', 'current_state', 'forecast', 'web_mention'],
      sourceClassValues: ['official_api', 'official_page', 'official_feed', 'web'],
      submissionPreviewShape: '{ marketAddress, note, links }',
      liveSubmissionShape: '{ marketAddress, note, links, idempotencyKey }',
      maxItemsPerSubmission: 3,
      minerMode: 'dry-run',
      submissionMode: 'gated-live-available',
    },
  };
}
