import { getEdgePayload, getAssetEvidence } from '@/services/edgeAggregator';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EDGE_CDN_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600',
};

/**
 * GET /api/edge — Social Edge board (or on-demand ?assetId=<id> receipts).
 *
 * Provider-agnostic: Centaur Position Intelligence views when keyed, with
 * Socialscan and a committed preview fixture as fallbacks. `payload.provider`
 * and `payload.preview` tell clients which source produced the board.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const assetId = searchParams.get('assetId');
  if (assetId) {
    const result = await getAssetEvidence(assetId);
    return Response.json(result, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  }

  const payload = await getEdgePayload();
  if (!payload.configured) {
    return Response.json(payload, { status: 503 });
  }
  return Response.json(payload, { headers: EDGE_CDN_HEADERS });
}
