import CurveBoardClient from './CurveBoardClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Basket Equity — Social Edge',
  description:
    'Audited fixed-window returns for any trader cohort: equal-weight basket curve across 1D/7D/30D plus per-trader PnL attribution.',
};

export default async function CurvePage({ searchParams }) {
  const params = await searchParams;
  const ids = params?.ids ? String(params.ids).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200) : null;
  return <CurveBoardClient initialIds={ids} />;
}
