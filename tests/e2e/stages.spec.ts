// Affichage du joueur (#6) : à chaque étape, rien de ce que les voiles baissés cachent n'est lisible.
import { ITEMS, VEILED } from './content';
import { expect, test } from './fixtures';
import { forbidden, leaksInTabs, STAGE_VEILS, VEIL_IDS } from './leaks';
import { resetHeroes } from './seed';
import {
  actorSheet,
  editItem,
  itemSheet,
  openActor,
  readItems,
  setVeils,
  showTab,
  type Tab,
} from './sheets';
import type { Page } from '@playwright/test';

/** La fiche d'un Path ou d'un talent n'a pas de ligne à menu dans l'onglet : on l'ouvre par l'API. */
async function openByApi(page: Page, uuid: string, id: string) {
  await page.evaluate(
    async ({ uuid, id }) => (await fromUuid(uuid)).items.get(id).sheet.render(true),
    { uuid, id },
  );
  const opened = itemSheet(page, id);
  await expect(opened).toBeVisible();
  return opened;
}

const KEYS = ['path', 'goal', 'inhale', 'lampcraft', 'spark'] as const;

test('à chaque étape, fiche, fiches d’items et infobulles ne montrent que ce que les voiles autorisent', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, [...KEYS]);
  const before = (await readItems(gm, hero.uuid)).base;
  const sheet = await openActor(player);
  const opened: [Tab, string][] = [
    ['talents', hero.items.path],
    ['talents', hero.items.spark],
    ['actions', hero.items.inhale],
    ['goals', hero.items.goal],
  ];

  // Dans les deux sens, par les quatre étapes.
  for (const stage of [1, 2, 3, 4, 3, 2, 1] as const) {
    const veils = STAGE_VEILS[stage];
    await gm.evaluate(
      ({ uuid, veils }) =>
        fromUuid(uuid).then((actor: any) => actor.setFlag('cosmere-veiled-paths', 'veils', veils)),
      { uuid: hero.uuid, veils },
    );
    const pattern = forbidden(veils);
    await expect
      .poll(() => leaksInTabs(actorSheet(player), pattern), { message: `fiche, étape ${stage}` })
      .toEqual([]);
    for (const [tab, id] of opened) {
      const item =
        tab === 'talents'
          ? await openByApi(player, hero.uuid, id)
          : await editItem(player, sheet, tab, id);
      expect(await leaksInTabs(item, pattern), `item ${id}, étape ${stage}`).toEqual([]);
      await item.locator('[data-action="close"]').click();
    }
    // Ce qui reste visible l'est vraiment : « Inhale Stormlight » ne relève que du voile Stormlight.
    const inhale = await editItem(player, sheet, 'actions', hero.items.inhale);
    await expect(inhale.locator('.sheet-header input[name="name"]')).toHaveValue(
      veils.stormlight ? VEILED.inhale.name : ITEMS.inhale.name,
    );
    await inhale.locator('[data-action="close"]').click();
  }
  expect((await readItems(gm, hero.uuid)).base).toEqual(before);
});

test('le MJ voit le repère « veiled » sur ce qui est caché, et lui seul', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, [...KEYS]);
  const gmSheet = await openActor(gm);
  const playerSheet = await openActor(player);
  const mark = '.cvp-veiled';
  for (const stage of [1, 4, 1] as const) {
    await gm.evaluate(
      ({ uuid, veils }) =>
        fromUuid(uuid).then((actor: any) => actor.setFlag('cosmere-veiled-paths', 'veils', veils)),
      { uuid: hero.uuid, veils: STAGE_VEILS[stage] },
    );
    const shown = stage === 1;
    await showTab(gmSheet, 'actions');
    await expect(gmSheet.locator(`[data-item-id="${hero.items.inhale}"] ${mark}`)).toHaveCount(
      shown ? 1 : 0,
    );
    await expect(gmSheet.locator(`[data-section-id="test-light"] > .header ${mark}`)).toHaveCount(
      shown ? 1 : 0,
    );
    const item = await editItem(gm, gmSheet, 'actions', hero.items.inhale);
    await expect(item.locator(mark)).toHaveCount(shown ? 1 : 0);
    await expect(item.locator('.sheet-header input[name="name"]')).toHaveValue(ITEMS.inhale.name);
    await item.locator('[data-action="close"]').click();
    await expect(playerSheet.locator(mark)).toHaveCount(0);
  }
});

test('le type du Path se lit « Path » chez le joueur voilé, et son vrai nom chez le MJ', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path']);
  await setVeils(gm, hero.uuid, [...VEIL_IDS]);
  // La 3.2.0 coupe l'étiquette en deux lignes : `toHaveText` réduit les blancs.
  const type = async (page: Page) => (await openActor(page)).locator('.path .item-type');
  await expect(await type(player)).toHaveText('Path');
  await expect(await type(gm)).toHaveText('Radiant Path');
  await setVeils(gm, hero.uuid, []);
  await expect(await type(player)).toHaveText('Radiant Path');
});

test('identifiant verrouillé, et éditeur déjà ouvert quand le voile tombe ou revient', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, [...KEYS]);
  const before = (await readItems(gm, hero.uuid)).base;
  const veil = (veils: (typeof STAGE_VEILS)[1]) =>
    gm.evaluate(
      ({ uuid, veils }) =>
        fromUuid(uuid).then((actor: any) => actor.setFlag('cosmere-veiled-paths', 'veils', veils)),
      { uuid: hero.uuid, veils },
    );
  const sheet = await openActor(player);

  // Voile levé : l'éditeur s'ouvre, puis le voile tombe sous lui.
  const goal = await editItem(player, sheet, 'goals', hero.items.goal);
  await showTab(goal, 'description');
  await goal.locator('[data-action="edit-description"]').first().click();
  await expect(goal.locator('prose-mirror')).toBeVisible();
  await veil(STAGE_VEILS[1]);
  await expect(goal.locator('prose-mirror')).toHaveCount(0);
  await expect(goal.locator('[data-action="edit-description"]')).toHaveCount(0);
  expect(await leaksInTabs(goal, forbidden(STAGE_VEILS[1]))).toEqual([]);

  // Voilé : l'identifiant d'un Path est neutre et désactivé.
  const path = await openByApi(player, hero.uuid, hero.items.path);
  await showTab(path, 'details');
  const id = path.locator('[name="system.id"]').first();
  await expect(id).toHaveValue('Unfamiliar');
  await expect(path.locator('app-id-input input').first()).toBeDisabled();
  await path.locator('[data-action="close"]').click();

  // Une modification du goal n'enregistre ni nom, ni identifiant, ni description neutres.
  await showTab(goal, 'details');
  const level = goal.locator('[name="system.level"] input[type="number"]');
  await level.fill('1');
  await level.press('Tab');
  await expect
    .poll(
      async () =>
        (await readItems(gm, hero.uuid)).base.find((i) => i._id === hero.items.goal)?.system.level,
    )
    .toBe(1);
  const after = (await readItems(gm, hero.uuid)).base.find((i) => i._id === hero.items.goal);
  const original = before.find((i) => i._id === hero.items.goal);
  expect(after.name).toBe(original.name);
  expect(after.system.id).toBe(original.system.id);
  expect(after.system.description).toEqual(original.system.description);

  // Le voile revient sur un éditeur ouvert dans l'autre sens : tout se lève, rien ne reste neutre.
  await veil(STAGE_VEILS[4]);
  await expect(goal.locator('.sheet-header input[name="name"]')).toHaveValue(ITEMS.goal.name);
  await expect(goal.locator('[name="system.id"]')).toBeEnabled();
});
