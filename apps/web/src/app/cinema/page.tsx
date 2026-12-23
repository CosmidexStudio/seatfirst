import type { Metadata } from 'next';
import { ProgramPage } from '../../cinema/ProgramPage';

export const metadata: Metadata = {
  title: 'For cinemas',
  description: 'The cinema’s side of Seatfirst: choose what’s on, watch the halls fill, find a booking, move people, and set what every seat costs.',
};

/** `?add=<hall>` opens with a film ready to put in that hall. */
export default async function Page({ searchParams }: PageProps<'/cinema'>) {
  const { add } = await searchParams;
  const hallKey = typeof add === 'string' ? add : undefined;
  return <ProgramPage key={hallKey ?? ''} addTo={hallKey} />;
}
