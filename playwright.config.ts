import { defineConfig } from '@playwright/test';

// Banc e2e par le service de bancs du poste (`tests/e2e/kit/BANCS.md`) : voir CLAUDE.md.
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  // Un monde par banc : essais en série.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['./tests/e2e/kit/reporter.mjs']],
  outputDir: 'test-results',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 30_000,
    // La carte graphique du poste, pour les canevas.
    launchOptions:
      process.platform === 'win32'
        ? {
            args: [
              '--use-angle=d3d11',
              '--enable-gpu',
              '--ignore-gpu-blocklist',
              '--enable-gpu-rasterization',
            ],
          }
        : {},
  },
});
