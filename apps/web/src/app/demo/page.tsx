import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Demo cinema',
  description: 'Lumen Picture House, a made-up cinema that sells its tickets with Seatfirst. Pick a film, sit in a seat and check out.',
};

export { DemoPage as default } from '../../screens/DemoPage';
