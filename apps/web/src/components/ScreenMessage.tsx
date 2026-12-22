import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageShell } from './SiteHeader';

/** A page with nothing to show: a lit screen in a dark hall that says so, and the way on. */
export function ScreenMessage({ title, children, href, action }: { title: string; children: ReactNode; href: string; action: string }) {
  return (
    <PageShell>
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <div className="relative w-full max-w-4xl">
          {/* The light it throws into the hall. */}
          <div className="absolute inset-x-[4%] top-[20%] h-full rounded-full bg-projector/25 blur-[90px]" aria-hidden="true" />
          <div className="@container relative grid aspect-[2.39] place-items-center rounded-[3px] bg-[radial-gradient(90%_110%_at_50%_45%,#fffaf0,#f4e2c0)] px-[8%]">
            <h1 tabIndex={-1} className="font-display text-[clamp(2.5rem,15cqw,8.5rem)] leading-[0.86] font-extrabold tracking-[-0.012em] text-auditorium outline-none">
              {title}
            </h1>
          </div>
        </div>
        <p className="relative mt-12 max-w-[46ch] text-lg leading-relaxed text-screen sm:mt-16">{children}</p>
        <Link href={href} className="btn btn-primary btn-lg relative mt-7">
          {action}
        </Link>
      </div>
    </PageShell>
  );
}
