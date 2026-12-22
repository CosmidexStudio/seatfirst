import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findShowtime } from '../../../data/showtimes';
import { SeatsPage } from '../../../screens/SeatsPage';

type Props = PageProps<'/seats/[showtimeId]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const showtime = findShowtime((await params).showtimeId);
  return showtime ? { title: `Seats for ${showtime.movie.title}` } : {};
}

/** `?seat=J7` opens that seat's view: the shared link. */
export default async function Page({ params, searchParams }: Props) {
  const { showtimeId } = await params;
  const { seat } = await searchParams;
  const shared = typeof seat === 'string' ? seat : undefined;
  if (!findShowtime(showtimeId)) notFound();
  // A new showing (or shared seat) gets a fresh picker.
  return <SeatsPage key={`${showtimeId}|${shared ?? ''}`} showtimeId={showtimeId} seat={shared} />;
}
