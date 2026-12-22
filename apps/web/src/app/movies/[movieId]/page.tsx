import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findMovie, movies } from '../../../data/movies';
import { MoviePage } from '../../../screens/MoviePage';

export const generateStaticParams = () => movies.map((m) => ({ movieId: m.id }));

export async function generateMetadata({ params }: PageProps<'/movies/[movieId]'>): Promise<Metadata> {
  const movie = findMovie((await params).movieId);
  return movie ? { title: movie.title, description: movie.synopsis } : {};
}

export default async function Page({ params }: PageProps<'/movies/[movieId]'>) {
  const movie = findMovie((await params).movieId);
  if (!movie) notFound();
  return <MoviePage movie={movie} />;
}
