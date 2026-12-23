import { searchTraders, buildPod } from '@/services/edgePods';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' };

/**
 * GET /api/edge/pod
 *   ?q=<query>          → trader directory search (pod candidates)
 *   ?ids=1,2,3          → build pod consensus + independence + tape
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');
  const ids = searchParams.get('ids');

  if (q != null) {
    const result = await searchTraders(q);
    return Response.json(result, { headers: HEADERS });
  }
  if (ids != null) {
    const result = await buildPod(ids.split(',').map((s) => s.trim()).filter(Boolean));
    return Response.json(result, { headers: HEADERS });
  }
  return Response.json({ error: 'pass ?q=<query> or ?ids=<id,id,...>' }, { status: 400 });
}
