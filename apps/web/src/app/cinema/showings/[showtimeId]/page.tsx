import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShowingPage } from '../../../../cinema/ShowingPage';
import { findShowtime } from '../../../../data/showtimes';

type Props = PageProps<'/cinema/showings/[showtimeId]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const showtime = findShowtime((await params).showtimeId);
  return showtime ? { title: `Bookings for ${showtime.movie.title}`, robots: { index: false } } : {};
}

/** `?booking=SF-7KQ2MF` opens that booking. */
export default async function Page({ params, searchParams }: Props) {
  const { showtimeId } = await params;
  const { booking } = await searchParams;
  const reference = typeof booking === 'string' ? booking : undefined;
  if (!findShowtime(showtimeId)) notFound();
  return <ShowingPage key={`${showtimeId}|${reference ?? ''}`} showtimeId={showtimeId} booking={reference} />;
}
