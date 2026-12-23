import { reconcileDueEdgeTheses } from '@/services/edgeReconciler';
import { sealCurrentVerdicts, reconcileDueVerdicts } from '@/services/edgeVerdictTracker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function runAll() {
  // Order matters: reconcile theses + due verdicts first (scores windows that
  // elapsed today), then seal today's fresh verdicts — a verdict sealed now
  // is never due, so sequencing never double-counts.
  const theses = await reconcileDueEdgeTheses();
  const verdictReconciliation = await reconcileDueVerdicts().catch((err) => ({ error: err?.message }));
  const verdictSealing = await sealCurrentVerdicts().catch((err) => ({ error: err?.message }));
  return { theses, verdictReconciliation, verdictSealing };
}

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
    return Response.json(await runAll());
  } catch (err) {
    console.error('[GET /api/edge/thesis/reconcile]', err);
    return Response.json({ ok: false, error: err?.message || 'Reconciliation failed' }, { status: 500 });
  }
}

/**
 * POST /api/edge/thesis/reconcile — Idempotent operator trigger to score any
 * persisted Social Edge theses/verdicts whose 7D or 30D window has elapsed.
 */
export async function POST() {
  try {
    return Response.json(await runAll());
  } catch (err) {
    console.error('[POST /api/edge/thesis/reconcile]', err);
    return Response.json({ ok: false, error: err?.message || 'Reconciliation failed' }, { status: 500 });
  }
}
