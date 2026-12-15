// Ce qui sort de la fiche (#8) : cartes de chat de l'auteur MJ ou joueur, fenêtres de jet et de dialogue.
import { ITEMS, NEUTRAL_NAME } from './content';
import { expect, test } from './fixtures';
import { forbidden, leaks, STAGE_VEILS } from './leaks';
import { resetHeroes } from './seed';
import { openActor, readItems, showTab } from './sheets';
import type { Page } from '@playwright/test';

const KEYS = ['path', 'goal', 'inhale', 'lampcraft', 'spark'] as const;

const setStage = (gm: Page, uuid: string, stage: 1 | 2 | 3 | 4) =>
  gm.evaluate(
    ({ uuid, veils }) =>
      fromUuid(uuid).then((actor: any) => actor.setFlag('cosmere-veiled-paths', 'veils', veils)),
    { uuid, veils: STAGE_VEILS[stage] },
  );

/** L'item est utilisé par l'utilisateur de la page : la carte garde le texte vu par son auteur. */
const use = (page: Page, uuid: string, id: string) =>
  page.evaluate(
    async ({ uuid, id }) => {
      const actor: any = await fromUuid(uuid);
      await actor.useItem(actor.items.get(id));
    },
    { uuid, id },
  );

test('les cartes du MJ et du joueur sont neutres chez le joueur, avant et après la révélation', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, [...KEYS]);
  const before = (await readItems(gm, hero.uuid)).base;
  await setStage(gm, hero.uuid, 1);
  await use(gm, hero.uuid, hero.items.inhale);
  await use(player, hero.uuid, hero.items.inhale);
  await use(gm, hero.uuid, hero.items.path);

  const chat = (page: Page) => page.locator('#chat .chat-message');
  await expect(chat(player)).toHaveCount(3);
  await expect(chat(gm)).toHaveCount(3);
  const pattern = forbidden(STAGE_VEILS[1]);
  await expect.poll(() => leaks(player.locator('#chat'), pattern)).toEqual([]);
  expect(await leaks(player.locator('#chat'), /lantern bearers/i)).toEqual([]);
  // Le MJ lit l'original.
  await expect(gm.locator('#chat')).toContainText(ITEMS.inhale.name);
  await expect(player.locator('#chat')).not.toContainText(ITEMS.inhale.name);
  await expect(player.locator('#chat')).toContainText(NEUTRAL_NAME);

  // Dans les deux sens : les cartes déjà là suivent l'état des voiles.
  for (const stage of [4, 1] as const) {
    await setStage(gm, hero.uuid, stage);
    const revealed = stage === 4;
    if (revealed) {
      // La carte du joueur, enregistrée neutre, montre elle aussi l'original.
      await expect(
        player.locator('#chat .chat-message', { hasText: ITEMS.inhale.name }),
      ).toHaveCount(2);
      await expect(player.locator('#chat')).toContainText(/lantern bearers/i);
    } else {
      await expect(player.locator('#chat')).not.toContainText(ITEMS.inhale.name);
      await expect.poll(() => leaks(player.locator('#chat'), pattern)).toEqual([]);
      expect(await leaks(player.locator('#chat'), /lantern bearers/i)).toEqual([]);
    }
  }
  // Rien de neutre n'est enregistré dans les items.
  expect((await readItems(gm, hero.uuid)).base).toEqual(before);
});

test('une fenêtre de dialogue ne montre au joueur que ce que les voiles autorisent', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, [...KEYS]);
  const open = (page: Page) =>
    page.evaluate(() => {
      void foundry.applications.api.DialogV2.prompt({
        window: { title: 'Spren of the lamp' },
        content: '<p>Spend Stormlight to continue.</p>',
      });
    });
  await setStage(gm, hero.uuid, 1);
  await open(player);
  await open(gm);
  const dialog = (page: Page) => page.locator('.application.dialog').last();
  await expect(dialog(player)).toBeVisible();
  await expect.poll(() => leaks(dialog(player), forbidden(STAGE_VEILS[1]))).toEqual([]);
  await expect(dialog(gm)).toContainText('Stormlight');
  await dialog(player).locator('[data-action="ok"]').click();
  await dialog(gm).locator('[data-action="ok"]').click();
  await setStage(gm, hero.uuid, 4);
  await open(player);
  await expect(dialog(player)).toContainText('Stormlight');
});

// Fenêtres de jet du système (#20) : ouvertes par le geste du joueur, titre et contenu compris.
const WEAPON = 'Stormlight Lance';

async function giveWeapon(gm: Page, uuid: string): Promise<void> {
  await gm.evaluate(async (uuid) => {
    const actor: any = await fromUuid(uuid);
    await actor.createEmbeddedDocuments('Item', [
      {
        name: 'Stormlight Lance',
        type: 'weapon',
        system: {
          id: 'stormlight-lance',
          description: { value: '<p>A lance a spren once shaped.</p>' },
          equipped: true,
        },
      },
    ]);
  }, uuid);
}

const rollDialog = (page: Page) => page.locator('.application.dialog.roll-configuration').last();

/** La fenêtre de jet d'une compétence, ouverte depuis l'onglet Détails. */
async function openSkillRoll(page: Page) {
  const sheet = await openActor(page);
  await showTab(sheet, 'details');
  await sheet.locator('[data-id="lampcraft"] [data-action="roll-skill"]').click();
  await expect(rollDialog(page)).toBeVisible();
}

/** La fenêtre d'attaque de l'arme, ouverte par le dé de sa ligne d'action. */
async function openAttack(page: Page) {
  const sheet = await openActor(page);
  await showTab(sheet, 'actions');
  await sheet
    .locator('.tab[data-tab="actions"] .item.usable [data-action="use-item"]')
    .first()
    .click();
  await expect(rollDialog(page)).toBeVisible();
}

/** La formule affichée, et la fermeture de la fenêtre par « Roll ». */
async function formulaThenRoll(page: Page): Promise<string> {
  const formula = (
    await rollDialog(page)
      .locator('.roll-formula, .formula, [class*="formula"]')
      .first()
      .innerText()
  ).trim();
  await rollDialog(page).locator('[data-action="submit"]').first().click();
  await expect(rollDialog(page)).toHaveCount(0);
  return formula;
}

for (const [name, open] of [
  ['jet de compétence', openSkillRoll],
  ['jet d’attaque', openAttack],
] as const) {
  test(`${name} : la fenêtre du joueur est neutre à l’étape 1, le jet est le même qu’en MJ`, async ({
    gm,
    player,
  }) => {
    const hero = await resetHeroes(gm, ['path', 'lampcraft']);
    await giveWeapon(gm, hero.uuid);
    await setStage(gm, hero.uuid, 1);

    // Le MJ lit l'original ; le joueur, rien de ce que les voiles cachent.
    await open(gm);
    if (open === openAttack) await expect(rollDialog(gm)).toContainText(WEAPON);
    const gmFormula = await formulaThenRoll(gm);
    expect(gmFormula).toMatch(/d20/);

    await open(player);
    await expect.poll(() => leaks(rollDialog(player), forbidden(STAGE_VEILS[1]))).toEqual([]);
    await expect(rollDialog(player).locator('.window-title')).not.toContainText(/stormlight/i);
    if (open === openAttack) await expect(rollDialog(player)).not.toContainText(WEAPON);
    expect(await formulaThenRoll(player)).toBe(gmFormula);

    // La carte du jet, chez le joueur : rien non plus.
    await expect.poll(() => leaks(player.locator('#chat'), forbidden(STAGE_VEILS[1]))).toEqual([]);

    // Révélée, la fenêtre montre l'original.
    await setStage(gm, hero.uuid, 4);
    await open(player);
    if (open === openAttack) await expect(rollDialog(player)).toContainText(WEAPON);
    await rollDialog(player).locator('[data-action="close"]').click();
  });
}
