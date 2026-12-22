import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/',
      '.cache/',
      'test-results/',
      'playwright-report/',
      'tests/e2e/kit/',
      'tests/e2e/regles/catalogue.js',
      // Copie du kit, telle quelle.
      'tests/e2e/regles/repos.mjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Le code des `page.evaluate` tourne dans Foundry, dont les globales restent non typées côté banc.
    files: ['tests/e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
);
