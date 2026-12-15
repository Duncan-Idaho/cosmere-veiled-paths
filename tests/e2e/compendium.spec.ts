// Obtention des surges et arbre de talents, compendium visible puis masqué aux joueurs (#4).
import type { Locator, Page } from '@playwright/test';
import { ITEMS, NEUTRAL_NAME, PACK } from './content';
import { expect, test } from './fixtures';
import { resetHeroes, setPackVisible, type Hero } from './seed';
import { itemSheet, openActor, setVeiled, showTab } from './sheets';

const SURGES = [ITEMS.lampcraft.name, ITEMS.wickbinding.name];

/** Les trois coches, à la souris. */
async function completeGoal(page: Page, sheet: Locator, hero: Hero) {
  await showTab(sheet, 'goals');
  const goal = sheet.locator(`[data-id="${hero.items.goal}"]`);
  for (let step = 1; step <= 3; step++) {
    await goal.locator('[data-action="adjust-goal-progress"]').click();
    await expect(goal.locator('.pip.active')).toHaveCount(step);
  }
}

const powers = (page: Page, uuid: string): Promise<string[]> =>
  page.evaluate(
    async (uuid) =>
      (await fromUuid(uuid)).items
        .filter((item: any) => item.type === 'power')
        .map((item: any) => item._source.name)
        .sort(),
    uuid,
  );

for (const visible of [true, false]) {
  test.describe(visible ? 'compendium visible' : 'compendium masqué', () => {
    let hero: Hero;

    test.beforeEach(async ({ gm, player }) => {
      hero = await resetHeroes(gm, ['path', 'goal']);
      await setPackVisible(gm, player, visible);
      await setVeiled(gm, hero.uuid, true);
      expect(await player.evaluate((name) => game.packs.get(`world.${name}`).visible, PACK)).toBe(
        visible,
      );
    });

    for (const who of ['MJ', 'joueur'] as const) {
      test(`3e coche par le ${who}, les deux connectés`, async ({ gm, player }, info) => {
        const page = who === 'MJ' ? gm : player;
        await completeGoal(page, await openActor(page), hero);
        await expect
          .poll(async () => [...new Set(await powers(player, hero.uuid))])
          .toEqual(SURGES);
        // Le système exécute la récompense chez chaque client connecté : des doublons sont possibles
        // (course entre clients). On les note, on ne les exige pas.
        await page.waitForTimeout(1_500);
        const count = (await powers(gm, hero.uuid)).length;
        info.annotations.push({ type: 'pouvoirs obtenus', description: String(count) });
        console.log(`pouvoirs obtenus (${who}, compendium visible : ${visible}) : ${count}`);
      });
    }

    test('3e coche par le joueur seul connecté', async ({ gmSession, player }) => {
      await gmSession.context.close();
      await completeGoal(player, await openActor(player), hero);
      await expect.poll(() => powers(player, hero.uuid)).toEqual(SURGES);
    });

    test('arbre de talents : ouverture, survol, obtention', async ({ player }) => {
      const sheet = await openActor(player);
      await sheet.locator('.path .title').click();
      const path = itemSheet(player, hero.items.path);
      await expect(path).toBeVisible();
      await showTab(path, 'talents');
      const canvas = path.locator('canvas');
      await expect(canvas).toBeVisible();
      // La fiche prend la taille de l'arbre, puis le dessine : le survol est rejoué jusqu'à répondre.
      const tooltip = player.locator('#tooltip');
      const spark = async () => {
        const box = (await canvas.boundingBox())!;
        // Position du premier nœud de l'arbre semé, à l'échelle 1 ; sa taille est 60.
        return { x: box.x + 130, y: box.y + 130 };
      };
      await expect(async () => {
        await player.mouse.move(5, 5);
        const { x, y } = await spark();
        await player.mouse.move(x, y, { steps: 4 });
        // Limite constatée : l'arbre lit l'item d'origine, hors de l'acteur ; il faut le fermer (#7).
        await expect(tooltip).toContainText(ITEMS.spark.name, { timeout: 1_500 });
      }).toPass({ timeout: 30_000 });
      await expect(tooltip).toContainText(ITEMS.spark.description);

      const { x, y } = await spark();
      await player.mouse.click(x, y);
      const talents = () =>
        player.evaluate(
          async (uuid) =>
            (await fromUuid(uuid)).items
              .filter((item: any) => item.type === 'talent')
              .map((item: any) => [item.name, item._source.name]),
          hero.uuid,
        );
      await expect.poll(talents).toEqual([[NEUTRAL_NAME, ITEMS.spark.name]]);
    });
  });
}
