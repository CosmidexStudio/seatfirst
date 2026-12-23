import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { PageChange } from '../components/PageChange';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/big-shoulders-display';
import '../styles/index.css';

export const metadata: Metadata = {
  title: { default: 'Seatfirst — by Cosmidex Studio', template: '%s | Seatfirst — by Cosmidex Studio' },
  description:
    'Seatfirst is a 3D seat picker for cinemas: moviegoers sit in any seat and watch the trailer from there before they book.',
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
};

export const viewport: Viewport = { themeColor: '#070505' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="btn btn-primary fixed top-3 left-3 z-50 not-focus:sr-only">
          Skip to the page
        </a>
        {children}
        <PageChange />
      </body>
    </html>
  );
}
