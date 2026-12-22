'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { dateOf, firstShowtime, type HallKey } from '../data/showtimes';
import { useToday } from '../hooks';
import { paths } from '../paths';

/** Straight into a hall, at its first showing today. "Today" is the visitor's, so the browser fills it in. */
export function TodaysSeatsLink({ hallKey, className, children }: { hallKey: HallKey; className: string; children: ReactNode }) {
  const today = useToday();
  return (
    <Link href={today ? paths.seats(firstShowtime(hallKey, dateOf(today)).id) : paths.demo()} className={className}>
      {children}
    </Link>
  );
}
