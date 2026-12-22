import type { Metadata } from 'next';
import { HallPage } from '../../../screens/HallPage';

export const metadata: Metadata = { title: 'Your hall', robots: { index: false } };

export default async function Page({ params }: PageProps<'/halls/[hallId]'>) {
  const { hallId } = await params;
  return <HallPage key={hallId} hallId={hallId} />;
}
