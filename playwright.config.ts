import { defineConfig } from '@playwright/test';

// Banc e2e sur une instance de test, sur le poste seulement (licence de Foundry) : voir CLAUDE.md.
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  // Un seul monde partagé : les essais passent un par un, chacun refait ses personnages.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  outputDir: 'test-results',
  use: {
    // Posée par global-setup avant le démarrage des processus d'essai.
    baseURL: process.env.E2E_BASE_URL,
    trace: 'retain-on-failure',
    actionTimeout: 30_000,
  },
});
