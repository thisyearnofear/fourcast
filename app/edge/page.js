import { getEdgePayload } from '@/services/edgeAggregator';
import { listEdgeTheses } from '@/services/db';
import EdgeBoardClient from './EdgeBoardClient';

export const dynamic = 'force-dynamic';

const DEFAULT_OG_IMAGE = '/api/og?type=route&name=edge';

function assetMatches(row, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return false;
  const symbol = String(row?.asset?.symbol || '').toLowerCase();
  const name = String(row?.asset?.name || '').toLowerCase();
  return symbol === q || name === q || symbol.startsWith(q) || name.startsWith(q);
}

async function resolveFocus(payload, query) {
  if (!payload?.configured || !query) return null;
  const rows = payload.views?.smartMoney?.results || [];
  const row = rows.find((r) => assetMatches(r, query));
  return row?.assetId ?? null;
}

async function resolveVerdictOG(payload, focusAssetId) {
  if (focusAssetId == null) return null;
  const verdict = (payload?.verdicts || []).find((v) => v.assetId === focusAssetId);
  if (!verdict) return null;
  const asset = payload?.assets?.[focusAssetId];
  const symbol = asset?.symbol || asset?.name || `Asset ${focusAssetId}`;
  const params = new URLSearchParams({
    type: 'edge-verdict',
    asset: symbol,
    label: verdict.label,
  });
  if (verdict.side) params.set('side', verdict.side);
  params.set('score', String(verdict.score));
  params.set('confidence', verdict.confidence);
  if (verdict.drivers?.[0]) params.set('driver', verdict.drivers[0]);
  if (verdict.stats?.avgWinRate30d != null) params.set('win', String(verdict.stats.avgWinRate30d));
  return `/api/og?${params.toString()}`;
}

export async function generateMetadata({ searchParams }) {
  const query = (await searchParams)?.a;
  const payload = await getEdgePayload().catch(() => null);
  const focusAssetId = await resolveFocus(payload, query);
  const ogImage = (await resolveVerdictOG(payload, focusAssetId)) || DEFAULT_OG_IMAGE;

  const verdict = focusAssetId != null
    ? (payload?.verdicts || []).find((v) => v.assetId === focusAssetId)
    : null;
  const asset = focusAssetId != null ? payload?.assets?.[focusAssetId] : null;
  const symbol = asset?.symbol || asset?.name;

  if (verdict && symbol) {
    const headline =
      verdict.label === 'NO EDGE'
        ? `${symbol}: no edge — smart-money signals conflict`
        : `${symbol}: ${verdict.label} ${verdict.side} (score ${verdict.score > 0 ? '+' : ''}${verdict.score})`;
    return {
      title: `${headline} — Social Edge`,
      description:
        verdict.drivers?.[0] ||
        'Live smart-money vs crowd divergences powered by Centaur Position Intelligence.',
      openGraph: {
        title: headline,
        description:
          verdict.drivers?.slice(0, 2).join(' · ') ||
          'Every call traced to its source post and verified 30D track record.',
        images: [{ url: ogImage, width: 1200, height: 630 }],
      },
      twitter: {
        card: 'summary_large_image',
        title: headline,
        description: verdict.drivers?.[0] || 'Audited trader positioning via Centaur.',
        images: [ogImage],
      },
    };
  }

  return {
    title: 'Social Edge — Fourcast × Centaur',
    description:
      'Live smart-money vs crowd divergences, source-linked trader calls, and audited 1D/7D/30D track records powered by Centaur.',
    openGraph: {
      title: 'Social Edge — Smart money vs the crowd',
      description:
        'Every call traced to its source post and verified 30D track record. Built on Centaur Position Intelligence.',
      images: [{ url: ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'Social Edge — Smart money vs the crowd',
      description:
        'Live smart-money vs crowd divergences + audited 30D trader receipts.',
      images: [ogImage],
    },
  };
}

export default async function EdgePage({ searchParams }) {
  const query = (await searchParams)?.a;
  const [initialData, initialTheses] = await Promise.all([
    getEdgePayload().catch(() => null),
    listEdgeTheses(8).catch(() => []),
  ]);
  const focusAssetId = await resolveFocus(initialData, query);
  return (
    <EdgeBoardClient
      initialData={initialData}
      initialTheses={initialTheses}
      focusAssetId={focusAssetId}
    />
  );
}
