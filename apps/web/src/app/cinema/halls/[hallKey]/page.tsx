import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HallSetupPage } from '../../../../cinema/HallSetupPage';
import { HALL_KEYS, hallTitle } from '../../../../data/showtimes';

type Props = PageProps<'/cinema/halls/[hallKey]'>;

const findHall = async (params: Props['params']) => {
  const { hallKey } = await params;
  return HALL_KEYS.find((key) => key === hallKey);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const hallKey = await findHall(params);
  return hallKey ? { title: `Prices, ${hallTitle(hallKey)}` } : {};
}

/** `?view=sales` opens on what sells. */
export default async function Page({ params, searchParams }: Props) {
  const hallKey = await findHall(params);
  if (!hallKey) notFound();
  const view = (await searchParams).view === 'sales' ? 'sales' : 'prices';
  return <HallSetupPage key={`${hallKey}|${view}`} hallKey={hallKey} view={view} />;
}
