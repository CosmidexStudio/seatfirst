import js from '@eslint/js';
import next from '@next/eslint-plugin-next';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules', '**/.next', '**/next-env.d.ts'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { '@next/next': next },
    settings: { next: { rootDir: 'apps/web' } },
    rules: {
      ...next.configs.recommended.rules,
      ...next.configs['core-web-vitals'].rules,
      // The site's few pictures are already sized and compressed for their place.
      '@next/next/no-img-element': 'off',
    },
  },
  {
    // Route files export metadata and the like beside their page.
    files: ['apps/web/src/app/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // Architecture rule: the seat picker is a standalone, embeddable package.
    // It must never reach into the website, or depend on its framework.
    files: ['packages/seat-picker/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@seatfirst/web', '**/apps/**', 'next', 'next/**'],
              message: 'The seat picker must not import from the website or Next.js (it ships as a standalone widget).',
            },
          ],
        },
      ],
    },
  },
);
