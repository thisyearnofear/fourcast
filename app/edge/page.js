import { getEdgePayload } from '@/services/edgeAggregator';
import { listEdgeTheses } from '@/services/db';
import EdgeBoardClient from './EdgeBoardClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Social Edge — Fourcast × Centaur',
  description:
    'Live smart-money vs crowd divergences, source-linked trader calls, and audited 1D/7D/30D track records powered by Centaur.',
  openGraph: {
    title: 'Social Edge — Smart money vs the crowd',
    description:
      'Every call traced to its source post and verified 30D track record. Built on Centaur Position Intelligence.',
    images: [{ url: '/api/og?type=route&name=edge', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Social Edge — Smart money vs the crowd',
    description:
      'Live smart-money vs crowd divergences + audited 30D trader receipts.',
    images: ['/api/og?type=route&name=edge'],
  },
};

export default async function EdgePage() {
  const [initialData, initialTheses] = await Promise.all([
    getEdgePayload().catch(() => null),
    listEdgeTheses(8).catch(() => []),
  ]);
  return <EdgeBoardClient initialData={initialData} initialTheses={initialTheses} />;
}
