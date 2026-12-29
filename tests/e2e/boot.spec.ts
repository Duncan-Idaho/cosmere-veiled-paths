// Démarrage sans le module d'essai (#54), comme chez l'utilisateur : ni suivi de `repos.mjs`, ni règles fictives. Un
// item voilé à la main dit que le module agit dès la préparation des données, en joueur.
import type { Page } from '@playwright/test';
import { HERO, ITEMS, MODULE_ID, NEUTRAL_NAME, RULES_ID } from './content';
import { expect, test } from './fixtures';
import { attendrePret } from './kit/foundry.mjs';
import { STAGE_VEILS } from './leaks';
import { enableModules, resetHeroes } from './seed';
import { clickPanelEntry, openActor, showTab } from './sheets';

const reload = async (page: Page) => {
  await page.reload();
  await attendrePret(page);
};

test('le module démarre sans le module d’essai, en MJ et en joueur, sans erreur', async ({
  mj,
  joueur,
  consoleErrors,
}) => {
  const [gm, player] = [mj.page, joueur.page];
  const hero = await resetHeroes(gm, ['spark']);
  await gm.evaluate(
    async ({ uuid, id, moduleId, veils }) => {
      await (
        await fromUuid(uuid)
      ).update({ [`flags.${moduleId}`]: { veils, covered: { [id]: 'stormlight' } } });
    },
    { uuid: hero.uuid, id: hero.items.spark, moduleId: MODULE_ID, veils: STAGE_VEILS[1] },
  );
  try {
    await enableModules(gm, [RULES_ID], false);
    await reload(player);
    for (const page of [gm, player]) {
      expect(await page.evaluate((id) => !!game.modules.get(id)?.active, RULES_ID)).toBe(false);
      expect(await page.evaluate((id) => !!game.modules.get(id).api, MODULE_ID)).toBe(true);
    }
    const sheet = await openActor(player, HERO);
    await showTab(sheet, 'talents');
    await expect(sheet.getByText(NEUTRAL_NAME, { exact: true }).first()).toBeVisible();
    await expect(sheet.getByText(ITEMS.spark.name, { exact: true })).toHaveCount(0);
    await clickPanelEntry(gm, await openActor(gm, HERO));
    for (const session of [mj, joueur]) expect(consoleErrors(session)).toEqual([]);
  } finally {
    await enableModules(gm, [RULES_ID]);
    await reload(player);
  }
});
