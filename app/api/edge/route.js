import { isCentaurConfigured } from '@/services/centaurService';
import { getEdgePayload, getAssetEvidence } from '@/services/edgeAggregator';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EDGE_CDN_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600',
};

/**
 * GET /api/edge — Social Edge board (or on-demand ?assetId=<id> receipts).
 *
 * Joins Centaur Position Intelligence views (smart money vs crowd, crowd
 * fade, early opportunities, trending) with source-linked feed evidence and
 * per-trader verified 1D/7D/30D track records.
 */
export async function GET(request) {
  if (!isCentaurConfigured()) {
    return Response.json({ configured: false }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const assetId = searchParams.get('assetId');
  if (assetId) {
    const result = await getAssetEvidence(assetId);
    return Response.json(result, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  }

  const payload = await getEdgePayload();
  return Response.json(payload, { headers: EDGE_CDN_HEADERS });
}
