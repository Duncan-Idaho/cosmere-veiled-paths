// Écrit le catalogue des règles fictives, puis réserve un banc au service (module construit et règles fictives liés)
// et prépare le monde une fois ; la fonction rendue libère le banc, même en échec.
import { writeFileSync } from 'node:fs';
import { buildCatalogue, checkCatalogue } from '../../scripts/build-catalogue.ts';
import { RULES, SOURCES } from './catalogue.ts';
import { BYSTANDER, MODULE_ID, PLAYER, RULES_ID } from './content';
import { fetchEncounters } from './encounters';
import { miseEnPlace } from './kit/mise-en-place.mjs';
import { seedWorld } from './seed';

const reserve = (encounters: string[]) =>
  miseEnPlace({
    module: MODULE_ID,
    // Foundry 13 par défaut ; la 14 se joue avec FOUNDRY_BANCS_GENERATION=14.
    generation: process.env.FOUNDRY_BANCS_GENERATION ?? '13',
    // dist/ : le module construit (`npm run build`, fait par le script npm du banc).
    // Advanced Encounters n'est qu'installé : son essai l'active (`tracker.spec.ts`).
    liens: ['dist', 'tests/e2e/regles', ...encounters],
    modules: [RULES_ID],
    joueurs: [PLAYER, BYSTANDER],
    preparer: async (page) => {
      // L'instance peut contenir d'autres modules (contenu payant) : le banc n'en veut aucun d'actif.
      const active = await page.evaluate(() =>
        [...game.modules.values()].filter((m: any) => m.active).map((m: any) => m.id),
      );
      const others = active.filter((id: string) => id !== MODULE_ID && id !== RULES_ID);
      if (others.length) throw new Error(`modules actifs inattendus : ${others.join(', ')}`);
      await seedWorld(page);
    },
  });

export default async function globalSetup() {
  const catalogue = buildCatalogue(SOURCES, RULES);
  const problems = checkCatalogue(SOURCES, RULES, catalogue);
  if (problems.length) throw new Error(`catalogue du banc : ${problems.join(' ; ')}`);
  writeFileSync(
    'tests/e2e/regles/catalogue.js',
    `export default ${JSON.stringify(catalogue, null, 2)};\n`,
  );
  return reserve(await fetchEncounters())();
}
