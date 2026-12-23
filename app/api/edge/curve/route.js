import { buildBasketCurve } from '@/services/edgeCurve';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' };

/**
 * GET /api/edge/curve?ids=1,2,3 — basket equity step-curve (1D/7D/30D audited
 * returns) + per-trader PnL attribution for a trader cohort (3–200 ids).
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get('ids');
  if (!ids) {
    return Response.json({ error: 'pass ?ids=<id,id,...>' }, { status: 400 });
  }
  const result = await buildBasketCurve(ids.split(',').map((s) => s.trim()).filter(Boolean));
  return Response.json(result, { headers: HEADERS });
}
