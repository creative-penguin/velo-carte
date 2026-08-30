// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import importPlugin from 'eslint-plugin-import';
import i18next from 'eslint-plugin-i18next';
import eslintConfigPrettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/.expo/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/*.d.ts',
      'apps/mobile/.expo/**',
      'pnpm-lock.yaml',
    ],
  },
  js.configs.recommended,
  // Plain .js/.cjs config files (babel/metro/jest configs) run under Node/CommonJS.
  {
    files: ['**/*.js', '**/*.cjs'],
    languageOptions: {
      globals: { ...globals.node, ...globals.commonjs },
    },
  },
  // Type-aware TypeScript rules apply only to .ts/.tsx — plain .js/.mjs/.cjs config files
  // (babel/metro/jest configs, this file itself) get only the base recommended JS rules.
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            'eslint.config.mjs',
            'apps/api/drizzle.config.ts',
            'apps/api/vitest.config.ts',
            'apps/api/vitest.integration.config.ts',
            'packages/geo/vitest.config.ts',
            'packages/shared/vitest.config.ts',
          ],
        },
        tsconfigRootDir: import.meta.dirname,
      },
      globals: { ...globals.node },
    },
    plugins: { import: importPlugin },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      'import/order': [
        'error',
        {
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  },
  // apps/api may not import from apps/mobile.
  {
    files: ['apps/api/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/apps/mobile/**'],
              message: 'apps/api may not import from apps/mobile. Communicate only through @velo/shared.',
            },
          ],
        },
      ],
    },
  },
  // apps/mobile may not import from apps/api, must not call fetch() outside src/lib/api/,
  // and must not hardcode user-facing strings (i18n is Phase 0 infrastructure, see I18N.md).
  {
    files: ['apps/mobile/**/*.{ts,tsx}'],
    plugins: { i18next },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/apps/api/**'],
              message: 'apps/mobile may not import from apps/api. Communicate only through @velo/shared.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='fetch']",
          message: 'Do not call fetch() directly. Use the typed client in src/lib/api/.',
        },
        {
          selector: "CallExpression[callee.property.name='fetch']",
          message: 'Do not call fetch() directly. Use the typed client in src/lib/api/.',
        },
      ],
      'i18next/no-literal-string': [
        'error',
        {
          markupOnly: true,
          ignoreAttribute: ['testID', 'accessibilityRole', 'style', 'source', 'name', 'contentFit'],
          words: { exclude: ['[0-9!-/:-@[-`{-~]+', '^[A-Z_]+$'] },
        },
      ],
    },
  },
  // The typed API client is the one place fetch() is allowed to live.
  {
    files: ['apps/mobile/src/lib/api/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  eslintConfigPrettier,
);
