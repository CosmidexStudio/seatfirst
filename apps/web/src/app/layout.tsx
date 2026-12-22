import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { PageChange } from '../components/PageChange';
// Bricolage with all its axes: weight, width and optical size.
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/big-shoulders-display';
import '../styles/index.css';

export const metadata: Metadata = {
  title: { default: 'Seatfirst — by Cosmidex Studio', template: '%s | Seatfirst — by Cosmidex Studio' },
  description:
    'Seatfirst is a 3D seat picker for cinemas: moviegoers sit in any seat and watch the trailer from there before they book.',
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
};

export const viewport: Viewport = { themeColor: '#070505', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <PageChange />
      </body>
    </html>
  );
}
