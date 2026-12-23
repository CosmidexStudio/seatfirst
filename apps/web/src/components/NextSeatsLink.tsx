'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { HallKey } from '../data/cinemaHalls';
import { paths } from '../paths';
import { useOnSale } from '../state/cinema';

/** Straight into a hall, at its next showing. The time is the visitor's, so the browser fills it in. */
export function NextSeatsLink({ hallKey, className, children }: { hallKey: HallKey; className: string; children: ReactNode }) {
  const next = useOnSale()?.find((s) => s.hallKey === hallKey);
  return (
    <Link href={next ? paths.seats(next.id) : paths.demo()} className={className}>
      {children}
    </Link>
  );
}
