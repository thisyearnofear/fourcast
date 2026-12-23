import { listEdgeVerdicts } from '@/services/db';
import { summarizeVerdictTrackRecord } from '@/services/edgeVerdictTracker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/edge/verdicts — sealed Edge Verdict calls + their reconciliation
 * track record. This is the answer to "should anyone trust the verdict?":
 * hit rates over decided 7D/30D outcomes, split by label.
 */
export async function GET() {
  try {
    const verdicts = await listEdgeVerdicts(100);
    const trackRecord = summarizeVerdictTrackRecord(verdicts);
    return Response.json(
      { verdicts: verdicts.slice(0, 30), trackRecord },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' } }
    );
  } catch (err) {
    return Response.json({ verdicts: [], error: err?.message || 'Failed to read verdicts' }, { status: 500 });
  }
}
