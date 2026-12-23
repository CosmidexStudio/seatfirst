import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'For cinemas',
  description: 'The cinema’s side of Seatfirst: watch the halls fill, find a booking, move people, and set what every seat costs.',
};

export { ProgramPage as default } from '../../cinema/ProgramPage';
