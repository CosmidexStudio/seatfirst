import type { Metadata } from 'next';
import { FindSeatPage } from '../../../../screens/FindSeatPage';

export const metadata: Metadata = { title: 'Find my seat', robots: { index: false } };

export default async function Page({ params }: PageProps<'/tickets/[reference]/seat'>) {
  return <FindSeatPage reference={(await params).reference} />;
}
