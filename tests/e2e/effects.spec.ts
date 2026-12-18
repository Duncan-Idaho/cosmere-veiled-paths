// Effets portés par un item du catalogue : fiche de l'effet chez le joueur, repères du MJ.
import type { Page } from '@playwright/test';
import { MODULE_ID } from './content';
import { expect, test } from './fixtures';
import { forbidden, leaks, STAGE_VEILS } from './leaks';
import { resetHeroes } from './seed';
import { itemSheet, openActor, readItems } from './sheets';

const NAME = 'Spren glow';
const OWN = 'Radiant blessing of the GM';

const setStage = (gm: Page, uuid: string, stage: keyof typeof STAGE_VEILS) =>
  gm.evaluate(
    async ({ uuid, veils, id }) => void (await (await fromUuid(uuid)).setFlag(id, 'veils', veils)),
    { uuid, veils: STAGE_VEILS[stage], id: MODULE_ID },
  );

/** Ouvre la fiche d'un effet par le menu de sa ligne. */
async function editEffect(page: Page, id: string) {
  const sheet = await openActor(page);
  await sheet.locator('[data-action="tab"][data-tab="effects"], nav a[data-tab="effects"]').click();
  const row = sheet.locator(`.effect[data-item-id="${id}"]`);
  await row.hover();
  await row.locator('[data-action="toggle-effect-controls"]').click();
  await sheet.locator('menu.controls-dropdown button:visible', { hasText: /^\s*Edit\s*$/ }).click();
  const opened = page.locator('.application.active-effect-config');
  await expect(opened).toBeVisible();
  return { sheet, row, opened };
}

test('fiche d’un effet : réécrite chez le joueur, repérée chez le MJ, jamais enregistrée neutre', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path', 'spark']);
  const ids = await gm.evaluate(
    async ({ uuid, spark, own }) => {
      const actor = await fromUuid(uuid);
      // Un effet posé par le MJ sur un item hors catalogue.
      const [item] = await actor.createEmbeddedDocuments('Item', [
        { name: 'Plain charm', type: 'equipment', effects: [{ name: own }] },
      ]);
      return {
        spark: actor.items.get(spark).effects.contents[0].id,
        own: item.effects.contents[0].id,
      };
    },
    { uuid: hero.uuid, spark: hero.items.spark, own: OWN },
  );
  const stored = async () =>
    (await readItems(gm, hero.uuid)).base.find((i) => i._id === hero.items.spark).effects[0];
  const before = await stored();

  await setStage(gm, hero.uuid, 1);
  const { sheet, row, opened } = await editEffect(player, ids.spark);
  const name = opened.locator('input[name="name"]');
  // Dans les deux sens, la fiche restant ouverte.
  for (const stage of [1, 2, 3, 4, 1] as const) {
    await setStage(gm, hero.uuid, stage);
    const pattern = forbidden(STAGE_VEILS[stage]);
    if (stage >= 3) {
      await expect(name).toHaveValue(NAME);
      await expect(name).toBeEnabled();
      await expect(opened.locator('.window-title')).toContainText(NAME);
      await expect(opened.locator('prose-mirror[name="description"]')).toHaveCount(1);
    } else {
      await expect(name).not.toHaveValue(NAME);
      await expect(name).toBeDisabled();
      await expect(opened.locator('prose-mirror[name="description"]')).toHaveCount(0);
    }
    await expect.poll(() => leaks(opened, pattern), { message: `étape ${stage}` }).toEqual([]);
    await expect.poll(() => leaks(row, pattern), { message: `ligne, étape ${stage}` }).toEqual([]);
  }
  await expect(sheet.locator(`.effect[data-item-id="${ids.own}"]`)).toContainText(OWN);

  // Le joueur enregistre la fiche voilée : seul ce qu'il a changé est écrit.
  await opened.locator('input[name="disabled"]').check();
  await opened.locator('button[type="submit"]').click();
  await expect.poll(async () => (await stored()).disabled).toBe(true);
  // Le formulaire de Foundry enregistre aussi les durées vides (`null`).
  const saved = await stored();
  expect(saved).toEqual({ ...before, disabled: true, duration: saved.duration });

  // Le MJ lit l'original partout, avec le repère, qui part quand tout est révélé.
  const mark = '.cvp-veiled';
  const seen = await editEffect(gm, ids.spark);
  await gm.evaluate(
    async ({ uuid, id }) => (await fromUuid(uuid)).items.get(id).sheet.render(true),
    { uuid: hero.uuid, id: hero.items.spark },
  );
  const inItem = itemSheet(gm, hero.items.spark).locator(`.effect[data-id="${ids.spark}"]`);
  await expect(inItem).toHaveCount(1);
  for (const stage of [1, 4, 1] as const) {
    await setStage(gm, hero.uuid, stage);
    const count = stage === 1 ? 1 : 0;
    await expect(seen.row.locator(mark)).toHaveCount(count);
    await expect(seen.opened.locator(mark)).toHaveCount(count);
    await expect(inItem.locator(mark)).toHaveCount(count);
    await expect(seen.row).toContainText(NAME);
    await expect(seen.opened.locator('input[name="name"]')).toHaveValue(NAME);
  }
  await expect(seen.sheet.locator(`.effect[data-item-id="${ids.own}"] ${mark}`)).toHaveCount(0);
  await expect(player.locator(mark)).toHaveCount(0);
});
