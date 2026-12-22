// Obtention des surges et arbre de talents, compendium visible puis masqué aux joueurs (#4).
import type { Page } from '@playwright/test';
import { ITEMS, PACK } from './content';
import { expect, settle, test } from './fixtures';
import { lireReglage } from './kit/foundry.mjs';
import { resetHeroes, setPackVisible, type Hero } from './seed';
import { completeGoal, itemSheet, openActor, powers, setVeiled, setVeils, showTab } from './sheets';

const SURGES = [ITEMS.lampcraft.name, ITEMS.wickbinding.name];

/** Les deux surges, une seule fois chacune (#13) : on laisse à un autre client le temps d'en ajouter. */
async function expectSurgesOnce(hero: Hero, ...pages: Page[]): Promise<void> {
  const [first] = pages as [Page];
  await expect.poll(async () => [...new Set(await powers(first, hero.uuid))]).toEqual(SURGES);
  await settle(...pages);
  for (const page of pages) expect(await powers(page, hero.uuid)).toEqual(SURGES);
}

for (const visible of [true, false]) {
  test.describe(visible ? 'compendium visible' : 'compendium masqué', () => {
    let hero: Hero;

    test.beforeEach(async ({ gm, player, reglages }) => {
      // La visibilité du compendium revient à sa valeur d'avant à la fin de l'essai.
      const packs = 'core.compendiumConfiguration';
      await reglages.poser(packs, await lireReglage(gm, packs));
      hero = await resetHeroes(gm, ['path', 'goal']);
      await setPackVisible(gm, player, visible);
      await setVeiled(gm, hero.uuid, true);
      expect(await player.evaluate((name) => game.packs.get(`world.${name}`).visible, PACK)).toBe(
        visible,
      );
    });

    for (const who of ['MJ', 'joueur'] as const) {
      test(`3e coche par le ${who}, les deux connectés`, async ({ gm, player }) => {
        await completeGoal(await openActor(who === 'MJ' ? gm : player), hero.items.goal);
        await expectSurgesOnce(hero, player, gm);
      });

      test(`3e coche par le ${who}, un joueur non propriétaire en plus`, async ({
        gm,
        player,
        bystanderSession,
        consoleErrors,
      }) => {
        await completeGoal(await openActor(who === 'MJ' ? gm : player), hero.items.goal);
        await expectSurgesOnce(hero, player, gm, bystanderSession.page);
        // Sans le contournement, sa console porte une erreur qui cite le nom original du goal.
        expect(consoleErrors(bystanderSession)).toEqual([]);
      });
    }

    test('3e coche par le joueur seul connecté', async ({ gm, player, disconnect }) => {
      await disconnect(gm);
      await completeGoal(await openActor(player), hero.items.goal);
      await expectSurgesOnce(hero, player);
    });

    test('3e coche par le MJ seul connecté', async ({ gm, player, disconnect }) => {
      await disconnect(player);
      await completeGoal(await openActor(gm), hero.items.goal);
      await expectSurgesOnce(hero, gm);
    });

    test('3e coche d’un personnage sans voile', async ({ gm, player }) => {
      await setVeiled(gm, hero.uuid, false);
      await completeGoal(await openActor(gm), hero.items.goal);
      await expectSurgesOnce(hero, player, gm);
    });

    test('arbre de talents (étape 3) : ouverture, survol, obtention', async ({ gm, player }) => {
      // Avant l'étape 3 l'arbre est fermé (`tree.spec.ts`) : on l'essaie à l'étape 3.
      await setVeils(gm, hero.uuid, ['lore']);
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
      await expect.poll(talents).toEqual([[ITEMS.spark.name, ITEMS.spark.name]]);
    });
  });
}
