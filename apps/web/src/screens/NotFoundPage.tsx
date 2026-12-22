'use client';

import { ScreenMessage } from '../components/ScreenMessage';
import { usePageTitle } from '../hooks';
import { paths } from '../paths';

const TEXT = {
  page: { title: 'This page isn’t showing', body: 'The link may be old or mistyped.' },
  movie: { title: 'This film isn’t showing', body: 'It may have left the program, or the link is mistyped.' },
  showtime: { title: 'This showing isn’t in the program', body: 'The link may be old or mistyped. Pick a time from the film’s page.' },
  hall: { title: 'This hall isn’t saved here', body: 'Imported halls are kept only in the browser they were saved in.' },
  ticket: {
    title: 'This ticket isn’t in this browser',
    body: 'Tickets in this demo are kept only in the browser tab they were booked in.',
  },
};

export function NotFoundPage({ what = 'page' }: { what?: keyof typeof TEXT }) {
  const text = TEXT[what];
  usePageTitle(text.title);
  return (
    <ScreenMessage title={text.title} href={paths.demo()} action="See what’s showing">
      {text.body}
    </ScreenMessage>
  );
}
