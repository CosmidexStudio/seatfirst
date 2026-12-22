import type { Metadata } from 'next';
import { ConfirmationPage } from '../../../screens/ConfirmationPage';

export const metadata: Metadata = { title: 'Your tickets', robots: { index: false } };

export default async function Page({ params }: PageProps<'/tickets/[reference]'>) {
  return <ConfirmationPage reference={(await params).reference} />;
}
