// Connexion à Foundry, sur le modèle des tests Playwright du système Cosmere
// (the-metalworks/cosmere-rpg, src/tests/playwright, licence MIT, copyright (c) 2025 The Metalworks)
// et du banc de Duncan-Idaho/cosmere-encounter-hud.
import type { Browser, BrowserContext, Page } from '@playwright/test';

/** Foundry refuse les écrans trop petits. */
export const VIEWPORT = { width: 1600, height: 900 };

export interface Session {
  context: BrowserContext;
  page: Page;
  /** Erreurs de console et exceptions de la page, depuis la connexion. */
  errors: string[];
}

export async function waitForReady(page: Page): Promise<void> {
  await page.waitForFunction(() => typeof game !== 'undefined' && game.ready === true, null, {
    timeout: 90_000,
  });
}

/** Ouvre un navigateur séparé (donc une session Foundry séparée) et rejoint le monde, sans canvas. */
export async function join(
  browser: Browser,
  baseURL: string,
  userName: string,
  viewport = VIEWPORT,
): Promise<Session> {
  const context = await browser.newContext({ baseURL, viewport });
  // Réglage client : posé avant le chargement, il évite un rechargement.
  await context.addInitScript(() => localStorage.setItem('core.noCanvas', 'true'));
  const page = await context.newPage();

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.stack ?? error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const { url } = message.location();
      errors.push(url ? `${message.text()} (${url})` : message.text());
    }
  });

  await page.goto('/join');
  // `userid` en V13, `userId` en V14.
  await page.selectOption('select[name="userid" i]', { label: userName });
  await page.click('button[name="join"]');
  await waitForReady(page);
  return { context, page, errors };
}

/** Quitte proprement : sans fermeture, l'utilisateur reste « pris » sur la page de connexion. */
export async function leave({ context }: Session): Promise<void> {
  await context.close();
}
