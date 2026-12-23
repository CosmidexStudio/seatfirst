import type { Metadata } from 'next';
import { HallSetupPage } from '../../../../cinema/HallSetupPage';
import { hallTitle, isSample } from '../../../../data/cinemaHalls';

type Props = PageProps<'/cinema/halls/[hallKey]'>;

/** An imported hall's name is only in the browser, which puts it in the title. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { hallKey } = await params;
  return { title: isSample(hallKey) ? `Prices, ${hallTitle(hallKey)}` : 'Prices' };
}

/** `?view=sales` opens on what sells. */
export default async function Page({ params, searchParams }: Props) {
  const { hallKey } = await params;
  const view = (await searchParams).view === 'sales' ? 'sales' : 'prices';
  return <HallSetupPage key={`${hallKey}|${view}`} hallKey={hallKey} view={view} />;
}
