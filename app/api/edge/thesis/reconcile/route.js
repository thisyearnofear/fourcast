import { reconcileDueEdgeTheses } from '@/services/edgeReconciler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/edge/thesis/reconcile — Vercel Cron entry point (daily).
 * Protected by CRON_SECRET when invoked via scheduled GET.
 */
export async function GET(request) {
  const authHeader = request.headers.get('authorization') || '';
  const expected = `Bearer ${process.env.CRON_SECRET || ''}`;
  if (!process.env.CRON_SECRET || authHeader !== expected) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const result = await reconcileDueEdgeTheses();
    return Response.json(result);
  } catch (err) {
    console.error('[GET /api/edge/thesis/reconcile]', err);
    return Response.json({ ok: false, error: err?.message || 'Reconciliation failed' }, { status: 500 });
  }
}

/**
 * POST /api/edge/thesis/reconcile — Idempotent operator trigger to score any
 * persisted Social Edge theses whose 7D or 30D window has elapsed.
 */
export async function POST() {
  try {
    const result = await reconcileDueEdgeTheses();
    return Response.json(result);
  } catch (err) {
    console.error('[POST /api/edge/thesis/reconcile]', err);
    return Response.json({ ok: false, error: err?.message || 'Reconciliation failed' }, { status: 500 });
  }
}
