'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';

/**
 * On every page change (not the first load): the new page comes up out of the dark
 * (see "changing pages" in styles/index.css), and its heading gets the focus, so
 * screen readers say where they are.
 *
 * Not React's <ViewTransition>: it pictures the whole page before letting the new one
 * in, which takes seconds when a 3D hall is on it.
 */
export function PageChange() {
  const pathname = usePathname();
  const last = useRef(pathname);
  useLayoutEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    document.documentElement.dataset.navigated = '';
    const heading = document.querySelector<HTMLElement>('main h1');
    if (!heading) return;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}
