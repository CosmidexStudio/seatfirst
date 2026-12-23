'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { formatCountdown } from '../format';
import { useCountdown } from '../hooks';
import { paths } from '../paths';
import { useBooking } from '../state/booking';
import { Footer } from './Footer';
import { Logo } from './Logo';

/** Logo, the site's sections, and a way back to held seats while a hold is running. */
export function SiteHeader({ className = '' }: { className?: string }) {
  const selection = useBooking((s) => s.selection);
  const left = useCountdown(selection?.holdExpiresAt);
  const pathname = usePathname();
  const holding = selection && left !== null && left > 0;

  return (
    <header className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${className}`}>
      <Link href={paths.home()} className="pointer-events-auto mr-auto rounded-md sm:mr-0 sm:flex-1" aria-label="Seatfirst home">
        <Logo />
      </Link>
      <nav
        className="order-last flex w-full items-center justify-center gap-0.5 rounded-full bg-[rgb(20_16_15/0.62)] p-1 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.09)] backdrop-blur-md sm:order-none sm:w-auto"
        aria-label="Site"
      >
        <NavLink href={paths.home()} active={/^\/$/}>
          Product
        </NavLink>
        <NavLink href={paths.demo()} active={/^\/(demo|movies|checkout|tickets)/}>
          Demo<span className="max-sm:sr-only"> cinema</span>
        </NavLink>
        <NavLink href={paths.import()} active={/^\/(import|halls)/}>
          Your hall
        </NavLink>
        <NavLink href={paths.cinema()} active={/^\/cinema/}>
          For cinemas
        </NavLink>
      </nav>
      <div className="flex items-center justify-end gap-2 sm:flex-1">
        {holding ? (
          <Link
            href={paths.checkout()}
            className="pointer-events-auto flex h-9 items-center gap-2 rounded-full pointer-coarse:h-11 bg-white/[0.05] px-3.5 text-sm shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)] backdrop-blur hover:bg-white/[0.1]"
          >
            <span className="size-2 animate-pulse rounded-full bg-light" aria-hidden="true" />
            <span>
              {selection.seats.length} {selection.seats.length === 1 ? 'seat' : 'seats'} held
              <span className="text-usher tabular-nums"> for {formatCountdown(left)}</span>
            </span>
          </Link>
        ) : (
          // On the demo page itself there is nowhere to send them.
          pathname !== paths.demo() && (
            <Link href={paths.demo()} className="btn btn-primary btn-sm pointer-events-auto">
              Book a seat
            </Link>
          )
        )}
      </div>
    </header>
  );
}

function NavLink({ href, active, children }: { href: string; active: RegExp; children: ReactNode }) {
  const current = active.test(usePathname());
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={`pointer-events-auto rounded-full px-3.5 py-1.5 pointer-coarse:py-2.5 max-[380px]:px-2.5 text-sm font-medium sm:px-4 whitespace-nowrap transition-colors ${current ? 'bg-white/[0.1] text-screen shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]' : 'text-usher hover:text-screen'}`}
    >
      {children}
    </Link>
  );
}

/**
 * Header, page content and footer, for every page but the home page and the seat picker.
 * With `bleed` the content starts under the header and reaches the window's edges.
 */
export function PageShell({ bleed = false, children }: { bleed?: boolean; children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-auditorium">
      {/* On a phone it is two rows tall, so it stays at the top of the page. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 sm:fixed bg-linear-to-b from-auditorium/90 to-transparent pb-6">
        <SiteHeader className="mx-auto w-full max-w-[96rem] px-5 pt-4 sm:px-10" />
      </div>
      <main id="main" className={bleed ? 'flex-1' : 'mx-auto w-full max-w-[96rem] flex-1 px-5 pt-32 pb-28 sm:px-10 sm:pt-28'}>
        {children}
      </main>
      <Footer full />
    </div>
  );
}
