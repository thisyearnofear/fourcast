import crypto from 'crypto';
import { saveEdgeThesis, listEdgeTheses } from '@/services/db';
import { summarizeEdgeReconciliation } from '@/services/edgeReconciler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/edge/thesis — list persisted SHA-256 sealed Social Edge theses.
 */
export async function GET() {
  try {
    const theses = await listEdgeTheses(24);
    const summary = summarizeEdgeReconciliation(theses);
    return Response.json({ theses, summary });
  } catch (err) {
    return Response.json({ theses: [], error: err?.message || 'Failed to read theses' }, { status: 500 });
  }
}

/**
 * POST /api/edge/thesis — seal a live Centaur smart-money-vs-crowd snapshot
 * with an authoritative server-side SHA-256 digest and persist to Turso.
 */
export async function POST(request) {
  try {
    const body = await request.json();
    const assetId = Number(body?.assetId);
    const symbol = String(body?.symbol || '').trim().slice(0, 24);
    if (!Number.isFinite(assetId) || !symbol) {
      return Response.json({ ok: false, error: 'assetId and symbol are required' }, { status: 400 });
    }

    const capturedAt = new Date().toISOString();
    const sourceUrls = Array.isArray(body?.sourceUrls)
      ? body.sourceUrls.filter((u) => typeof u === 'string' && u.startsWith('http')).slice(0, 6)
      : [];

    const snapshot = {
      schema: 'fourcast.social-edge.thesis.v1',
      source: 'centaur.v2',
      capturedAt,
      assetId,
      symbol,
      assetName: body?.assetName ? String(body.assetName).slice(0, 80) : null,
      gap: typeof body?.gap === 'number' ? body.gap : null,
      spotPrice: typeof body?.spotPrice === 'number' ? body.spotPrice : null,
      smart: {
        direction: body?.smart?.direction ?? null,
        openReturnPercent: typeof body?.smart?.openReturnPercent === 'number' ? body.smart.openReturnPercent : null,
        longs: typeof body?.smart?.longs === 'number' ? body.smart.longs : null,
        shorts: typeof body?.smart?.shorts === 'number' ? body.smart.shorts : null,
      },
      crowd: {
        direction: body?.crowd?.direction ?? null,
        openReturnPercent: typeof body?.crowd?.openReturnPercent === 'number' ? body.crowd.openReturnPercent : null,
        longs: typeof body?.crowd?.longs === 'number' ? body.crowd.longs : null,
        shorts: typeof body?.crowd?.shorts === 'number' ? body.crowd.shorts : null,
      },
      sourceUrls,
    };

    const snapshotJson = JSON.stringify(snapshot);
    const hash = crypto.createHash('sha256').update(snapshotJson).digest('hex');

    const record = {
      hash,
      assetId,
      symbol,
      assetName: snapshot.assetName,
      gap: snapshot.gap,
      spotPrice: snapshot.spotPrice,
      smartDirection: snapshot.smart.direction,
      smartOpenReturn: snapshot.smart.openReturnPercent,
      crowdDirection: snapshot.crowd.direction,
      crowdOpenReturn: snapshot.crowd.openReturnPercent,
      sourceUrls,
      snapshotJson,
      capturedAt,
    };

    await saveEdgeThesis(record);

    return Response.json({
      ok: true,
      thesis: {
        hash,
        assetId,
        symbol,
        assetName: record.assetName,
        gap: record.gap,
        spotPrice: record.spotPrice,
        smartDirection: record.smartDirection,
        smartOpenReturn: record.smartOpenReturn,
        crowdDirection: record.crowdDirection,
        crowdOpenReturn: record.crowdOpenReturn,
        sourceUrls,
        capturedAt,
      },
    });
  } catch (err) {
    return Response.json({ ok: false, error: err?.message || 'Failed to seal thesis' }, { status: 500 });
  }
}
