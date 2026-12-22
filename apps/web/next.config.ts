import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  // The seat picker ships as TypeScript source, compiled together with the site.
  transpilePackages: ['@seatfirst/seat-picker'],
  turbopack: {
    // The repository's root: the picker lives beside the site, in packages/.
    root: path.join(import.meta.dirname, '../..'),
    resolveAlias: {
      // @react-three/xr can start a headset emulator with sample rooms (several MB).
      // Seatfirst turns that off (emulate: false), so it isn't built in.
      '@iwer/devui': './src/stubs/no-xr-emulator.ts',
      '@iwer/sem': './src/stubs/no-xr-emulator.ts',
    },
  },
};

export default config;
