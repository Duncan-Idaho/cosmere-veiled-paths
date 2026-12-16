import { expect, test as base, type Page } from '@playwright/test';
import { BYSTANDER, GM, MODULE_ID, moduleErrors, PLAYER } from './content';
import { join, leave, type Session } from './foundry';

interface Fixtures {
  gmSession: Session;
  playerSession: Session;
  /** Second joueur, propriétaire d'aucun personnage : connecté seulement si l'essai le demande. */
  bystanderSession: Session;
  /** Page connectée en MJ. */
  gm: Page;
  /** Page connectée avec l'utilisateur joueur. */
  player: Page;
}

/** Chaque session vérifie à la fin qu'aucune erreur de console ne vient du module. */
async function session(
  browser: Parameters<typeof join>[0],
  baseURL: string,
  user: string,
  use: (session: Session) => Promise<void>,
) {
  const opened = await join(browser, baseURL, user);
  try {
    await use(opened);
    expect(moduleErrors(opened.errors, MODULE_ID), `erreurs du module (${user})`).toEqual([]);
  } finally {
    await leave(opened);
  }
}

export const test = base.extend<Fixtures>({
  gmSession: async ({ browser, baseURL }, use) => session(browser, baseURL!, GM, use),
  playerSession: async ({ browser, baseURL, gmSession }, use) => {
    void gmSession; // demandée pour l'ordre de connexion seulement
    await session(browser, baseURL!, PLAYER, use);
  },
  bystanderSession: async ({ browser, baseURL, playerSession }, use) => {
    void playerSession; // demandée pour l'ordre de connexion seulement
    await session(browser, baseURL!, BYSTANDER, use);
  },
  gm: async ({ gmSession }, use) => use(gmSession.page),
  player: async ({ playerSession }, use) => use(playerSession.page),
});

export { expect };
