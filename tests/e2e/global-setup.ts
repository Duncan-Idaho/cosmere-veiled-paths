// Instance neuve, module construit et règles fictives liés, monde semé.
// La fonction rendue arrête l'instance (par pid) ; E2E_KEEP=1 la laisse en marche, E2E_URL=<adresse> la reprend.
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { buildCatalogue, checkCatalogue } from '../../scripts/build-catalogue.ts';
import { RULES, SOURCES } from './catalogue.ts';
import { GM, MODULE_ID, PLAYER, RULES_ID } from './content';
import { join, leave } from './foundry';
import { startInstance } from './instance';
import { enableModules, seedWorld } from './seed';

export default async function globalSetup(): Promise<() => void> {
  if (process.env.E2E_URL) {
    process.env.E2E_BASE_URL = process.env.E2E_URL;
    return () => undefined;
  }
  const catalogue = buildCatalogue(SOURCES, RULES);
  const problems = checkCatalogue(SOURCES, RULES, catalogue);
  if (problems.length) throw new Error(`catalogue du banc : ${problems.join(' ; ')}`);
  writeFileSync(
    'tests/e2e/regles/catalogue.js',
    `export default ${JSON.stringify(catalogue, null, 2)};\n`,
  );
  // dist/ : le module construit (`npm run build`, fait par le script npm du banc).
  const instance = startInstance(['dist', 'tests/e2e/regles']);
  try {
    // Lu par la configuration dans les processus des essais.
    process.env.E2E_BASE_URL = instance.url;
    const browser = await chromium.launch();
    try {
      const gm = await join(browser, instance.url, GM);
      await enableModules(gm.page, [MODULE_ID, RULES_ID]);
      await seedWorld(gm.page);
      await leave(gm);
    } finally {
      await browser.close();
    }
  } catch (error) {
    instance.stop();
    throw error;
  }

  return () => {
    if (process.env.E2E_KEEP) {
      console.log(
        `\nInstance « ${instance.name} » laissée en marche : ${instance.url}/join\n` +
          `Utilisateurs sans mot de passe : ${GM}, ${PLAYER}.\n`,
      );
    } else {
      instance.stop();
    }
  };
}
