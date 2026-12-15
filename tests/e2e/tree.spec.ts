// Arbre de talents d'un Path fermé au joueur avant l'étape 3 (#7), en MJ et en joueur.
import type { Locator, Page } from '@playwright/test';
import { ITEMS, SENSITIVE } from './content';
import { expect, test } from './fixtures';
import { resetHeroes } from './seed';
import { itemSheet, openActor, setVeils, showTab } from './sheets';

const NEUTRAL_TREE = 'You cannot make sense of this yet.';
const STAGE = { 1: ['stormlight', 'spren', 'radiant', 'lore'], 2: ['spren', 'radiant', 'lore'] };

/** Ouvre la fiche du Path depuis la fiche du personnage, sur l'onglet Talents. */
async function openTree(page: Page, id: string): Promise<Locator> {
  const sheet = await openActor(page);
  await sheet.locator('.path .title').click();
  const path = itemSheet(page, id);
  await expect(path).toBeVisible();
  await showTab(path, 'talents');
  return path;
}

const talents = (path: Locator) => path.locator('.tab[data-tab="talents"]');

async function expectClosed(path: Locator) {
  await expect(talents(path)).toContainText(NEUTRAL_TREE);
  await expect(path.locator('canvas')).toHaveCount(0);
  expect(await talents(path).textContent()).not.toMatch(SENSITIVE);
}

async function expectOpen(page: Page, path: Locator) {
  await expect(path.locator('canvas')).toBeVisible();
  await expect(talents(path)).not.toContainText(NEUTRAL_TREE);
  // Survol du premier nœud, rejoué jusqu'à ce que l'arbre soit dessiné.
  const tooltip = page.locator('#tooltip');
  await expect(async () => {
    await page.mouse.move(5, 5);
    const box = (await path.locator('canvas').boundingBox())!;
    await page.mouse.move(box.x + 130, box.y + 130, { steps: 4 });
    await expect(tooltip).toContainText(ITEMS.spark.name, { timeout: 1_500 });
  }).toPass({ timeout: 30_000 });
}

test('joueur : l’arbre suit les voiles sans recharger, dans les deux sens', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path']);
  await setVeils(gm, hero.uuid, STAGE[1]);
  await player.evaluate(() => ((window as any).sameLoad = true));
  const path = await openTree(player, hero.items.path);
  await expectClosed(path);
  // Fermé aussi quand on change d'onglet et qu'on revient.
  await showTab(path, 'details');
  await showTab(path, 'talents');
  await expectClosed(path);

  await setVeils(gm, hero.uuid, STAGE[2]);
  await expectClosed(path);

  // Étape 3 : l'arbre s'ouvre.
  await setVeils(gm, hero.uuid, ['lore']);
  await expectOpen(player, path);

  // Voiles un par un : un seul rebaissé referme l'arbre ; lore seul ne l'affecte pas.
  await setVeils(gm, hero.uuid, ['spren', 'lore']);
  await expectClosed(path);
  await setVeils(gm, hero.uuid, []);
  await expectOpen(player, path);
  await setVeils(gm, hero.uuid, ['lore']);
  await expectOpen(player, path);
  await setVeils(gm, hero.uuid, ['stormlight']);
  await expectClosed(path);
  await setVeils(gm, hero.uuid, []);
  await expectOpen(player, path);

  expect(await player.evaluate(() => (window as any).sameLoad)).toBe(true);
});

test('joueur : fiche ouverte après coup, voilé avant son arrivée', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, ['path']);
  await setVeils(gm, hero.uuid, STAGE[1]);
  await player.reload();
  await (await import('./foundry')).waitForReady(player);
  await expectClosed(await openTree(player, hero.items.path));
});

test('MJ : l’arbre marche à toute étape', async ({ gm }) => {
  const hero = await resetHeroes(gm, ['path']);
  for (const lowered of [STAGE[1], STAGE[2], ['lore'], []]) {
    await setVeils(gm, hero.uuid, lowered);
    const path = await openTree(gm, hero.items.path);
    await expectOpen(gm, path);
    await path.locator('[data-action="close"]').click();
    await expect(path).toHaveCount(0);
  }
});

test('joueur : l’arbre d’un Path héroïque ne change pas', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, ['path']);
  // Un Path héroïque sans mot sensible, qui porte le même arbre.
  const id = await gm.evaluate(async (uuid) => {
    const actor = await fromUuid(uuid);
    const radiant = actor.items.find((item: any) => item.type === 'path');
    const [created] = await actor.createEmbeddedDocuments('Item', [
      {
        name: 'Order of the Plain Lamp',
        type: 'path',
        system: { id: 'plain-lamp', type: 'heroic', talentTree: radiant.system.talentTree },
      },
    ]);
    await radiant.delete();
    return created.id as string;
  }, hero.uuid);
  await setVeils(gm, hero.uuid, STAGE[1]);
  const path = await openTree(player, id);
  await expectOpen(player, path);
});
