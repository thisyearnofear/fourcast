import PodBoardClient from './PodBoardClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Trader Pods — Social Edge',
  description:
    'Build a pod of 3–5 verified traders, measure independence (position overlap), and see where the team — not just one star — agrees.',
};

export default async function PodPage({ searchParams }) {
  const params = await searchParams;
  const ids = params?.ids ? String(params.ids).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5) : null;
  return <PodBoardClient initialIds={ids} />;
}
