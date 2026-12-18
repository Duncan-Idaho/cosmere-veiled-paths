// Voiles et panneau du MJ (#5) : gestes du MJ dans le panneau, effet chez le joueur, rien d'enregistré sur les items.
import type { Locator, Page } from '@playwright/test';
import { HERO, ITEMS, MODULE_ID, OTHER_HERO, VEILED, type ItemKey } from './content';
import { expect, test } from './fixtures';
import { waitForReady } from './foundry';
import { STAGE_VEILS } from './leaks';
import { resetHeroes } from './seed';
import { completeGoal, editItem, openActor, powers, readItems, showTab } from './sheets';

const KEYS: ItemKey[] = ['path', 'goal', 'inhale', 'lampcraft', 'spark', 'flame'];
const { 1: ALL, 2: SECOND, 4: NONE } = STAGE_VEILS;
const SURGES = [ITEMS.lampcraft.name, ITEMS.wickbinding.name];

const panel = (page: Page) => page.locator('.cvp-panel');
const proposal = (page: Page) => page.locator('.cvp-proposal');
const menuEntry = (sheet: Locator) =>
  sheet.locator('.controls-dropdown [data-action="cvpOpenPanel"]');

async function openPanel(page: Page, name = HERO): Promise<Locator> {
  const sheet = await openActor(page, name);
  await sheet.locator('.window-header [data-action="toggleControls"]').click();
  await menuEntry(sheet).click();
  await expect(panel(page)).toBeVisible();
  return panel(page);
}

const stage = (opened: Locator, number: number) =>
  opened.locator(`[data-action="setStage"][data-stage="${number}"]`);
const veil = (opened: Locator, id: string) => opened.locator(`input[value="${id}"]`);

/** L'état des voiles tel que le serveur le donne à un nouvel arrivant. */
const stored = (page: Page, uuid: string): Promise<unknown> =>
  page.evaluate(
    async ({ uuid, id }) => {
      const world: any = await new Promise((resolve) => game.socket.emit('world', resolve));
      const actorId = uuid.split('.')[1];
      return world.actors.find(({ _id }: any) => _id === actorId).flags[id]?.veils;
    },
    { uuid, id: MODULE_ID },
  );

/** Noms affichés au client, par nom du banc. */
const names = (page: Page, uuid: string, ids: Record<string, string>) =>
  page.evaluate(
    async ({ uuid, ids }) => {
      const { items } = await fromUuid(uuid);
      return Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, items.get(id).name]));
    },
    { uuid, ids },
  );

test('étapes et voiles se changent dans les deux sens, pour ce personnage seulement', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, KEYS);
  const before = (await readItems(gm, hero.uuid)).base;
  const sheet = await openActor(player);
  await showTab(sheet, 'actions');
  const inhale = sheet.locator(`[data-item-id="${hero.items.inhale}"] .name`);

  const opened = await openPanel(gm);
  await expect(stage(opened, 4)).toHaveAttribute('aria-pressed', 'true');

  const expected = {
    1: ALL,
    2: SECOND,
    3: { ...NONE, lore: true },
    4: NONE,
  };
  for (const number of [1, 2, 3, 4, 3, 2, 1] as const) {
    await stage(opened, number).click();
    await expect(stage(opened, number)).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => stored(gm, hero.uuid)).toEqual(expected[number]);
    await expect(inhale).toContainText(number === 1 ? VEILED.inhale.name : ITEMS.inhale.name);
    await expect
      .poll(async () => (await names(player, hero.uuid, hero.items)).spark)
      .toBe(number <= 2 ? VEILED.spark.name : ITEMS.spark.name);
  }

  // Un voile seul : l'étape n'est plus aucune des quatre, puis le redevient.
  await veil(opened, 'stormlight').click();
  await veil(opened, 'philosophy').click();
  await expect.poll(() => stored(gm, hero.uuid)).toEqual(expected[2]);
  await expect(stage(opened, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(inhale).toContainText(ITEMS.inhale.name);
  await veil(opened, 'lore').click();
  await expect(opened.locator('.cvp-custom')).toBeVisible();
  await expect(opened.locator('[aria-pressed="true"]')).toHaveCount(0);
  await veil(opened, 'stormlight').click();
  await expect(veil(opened, 'stormlight')).toBeChecked();
  await expect(inhale).toContainText(VEILED.inhale.name);

  // Rechargement des deux clients : même état.
  const custom = { ...ALL, lore: false, philosophy: false };
  await expect.poll(() => stored(gm, hero.uuid)).toEqual(custom);
  for (const page of [gm, player]) {
    await page.reload();
    await waitForReady(page);
  }
  const again = await openPanel(gm);
  for (const [id, lowered] of Object.entries(custom)) {
    await expect(veil(again, id)).toBeChecked({ checked: lowered });
  }
  expect((await names(player, hero.uuid, hero.items)).inhale).toBe(VEILED.inhale.name);

  expect(await stored(gm, hero.otherUuid)).toBeUndefined();
  for (const page of [gm, player]) {
    const { client, base } = await readItems(page, hero.uuid);
    expect(client).toEqual(before);
    expect(base).toEqual(before);
  }
});

test('le panneau liste les items concernés, actions portées par un pouvoir comprises', async ({
  gm,
}) => {
  const hero = await resetHeroes(gm, KEYS);
  const opened = await openPanel(gm);
  const row = (name: string) => opened.locator('.cvp-items li', { hasText: name });
  await expect(opened.locator('.cvp-items li')).toHaveCount(KEYS.length + 1);
  await expect(row(ITEMS.flare.name)).toContainText('Stormlight');
  await expect(row(ITEMS.spark.name).locator('.cvp-topics')).toHaveText('Spren, Radiant');
  await expect(row(ITEMS.path.name).locator('.cvp-topics')).toHaveText(
    'Spren, Radiant, Philosophy, Order lore',
  );
  await expect(row(ITEMS.spark.name).locator('.cvp-state')).toHaveText('Shown');
  await stage(opened, 2).click();
  await expect(row(ITEMS.spark.name).locator('.cvp-state')).toHaveText('Hidden');
  await expect(row(ITEMS.inhale.name).locator('.cvp-state')).toHaveText('Shown');

  // La liste suit les items du personnage, et ouvre leur fiche.
  await gm.evaluate(async ({ uuid, id }) => (await fromUuid(uuid)).items.get(id).delete(), {
    uuid: hero.uuid,
    id: hero.items.flame,
  });
  await expect(row(ITEMS.flame.name)).toHaveCount(0);
  await row(ITEMS.flare.name).locator('a').click();
  await expect(gm.locator('.application.sheet.item input[name="name"]').first()).toHaveValue(
    ITEMS.flare.name,
  );
});

test('le joueur n’a ni bouton, ni panneau, ni liste de mots', async ({ gm, player }) => {
  await resetHeroes(gm, KEYS);
  const sheet = await openActor(player);
  await expect(menuEntry(sheet)).toHaveCount(0);

  for (const [page, count] of [
    [gm, 3],
    [player, 0],
  ] as const) {
    await page.evaluate(() => void game.settings.sheet.render(true));
    const settings = page.locator('#settings-config');
    await expect(settings).toBeVisible();
    await expect(settings.locator(`[name^="${MODULE_ID}.words"]`)).toHaveCount(count);
  }
  await expect(player.locator('#settings-config')).not.toContainText('Words about');
});

test('un paragraphe du MJ reste tel quel chez le joueur, et ses mots voilés lui sont signalés', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, KEYS);
  const own = '<p>Your spren waits for an answer.</p>';
  await gm.evaluate(
    async ({ uuid, id, own }) => {
      const item = (await fromUuid(uuid)).items.get(id);
      await item.update({ 'system.description.value': item.system.description.value + own });
    },
    { uuid: hero.uuid, id: hero.items.goal, own },
  );
  const opened = await openPanel(gm);
  await stage(opened, 1).click();
  const goal = () =>
    player.evaluate(
      async ({ uuid, id }) => (await fromUuid(uuid)).items.get(id).system.description.value,
      { uuid: hero.uuid, id: hero.items.goal },
    );
  await expect.poll(goal).toBe(`<p>${VEILED.goal.description}</p>${own}`);
  const sheet = await openActor(player);
  const item = await editItem(player, sheet, 'goals', hero.items.goal);
  await expect(item.locator('[description-type="value"] .wrapper')).toContainText(
    'Your spren waits for an answer.',
  );

  // Au MJ : le mot encore lisible, dans le panneau et sur la ligne de la fiche ; plus rien une fois le voile levé.
  const review = opened.locator('.cvp-reviews li');
  await expect(review).toHaveCount(1);
  await expect(review).toContainText('“spren”');
  const gmSheet = await openActor(gm);
  await showTab(gmSheet, 'goals');
  await expect(gmSheet.locator(`[data-id="${hero.items.goal}"] .cvp-review`)).toHaveCount(1);
  await gmSheet.locator('[data-action="close"]').first().click();
  await veil(opened, 'spren').click();
  await expect(review).toHaveCount(0);
  await veil(opened, 'spren').click();

  // Les mots à chercher se règlent, sans recharger.
  try {
    await gm.evaluate((id) => game.settings.set(id, 'words.spren', 'answer'), MODULE_ID);
    await expect(review).toContainText('“answer”');
    await gm.evaluate((id) => game.settings.set(id, 'words.spren', 'moth'), MODULE_ID);
    await expect(review).toHaveCount(0);
  } finally {
    await gm.evaluate((id) => game.settings.set(id, 'words.spren', 'spren, Nahel'), MODULE_ID);
  }
});

test('un item hors catalogue garde son texte, même s’il contient un mot voilé', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path']);
  const id = await gm.evaluate(async (uuid) => {
    const [item] = await (
      await fromUuid(uuid)
    ).createEmbeddedDocuments('Item', [
      {
        name: 'Spren Net',
        type: 'equipment',
        system: { description: { value: '<p>Catches a spren.</p>' } },
      },
    ]);
    return item.id as string;
  }, hero.uuid);
  await stage(await openPanel(gm), 1).click();
  await expect.poll(() => stored(gm, hero.uuid)).toEqual(ALL);
  await expect
    .poll(() =>
      player.evaluate(
        async ({ uuid, id }) => {
          const item = (await fromUuid(uuid)).items.get(id);
          return [item.name, item.system.description.value];
        },
        { uuid: hero.uuid, id },
      ),
    )
    .toEqual(['Spren Net', '<p>Catches a spren.</p>']);
});

for (const who of ['MJ', 'joueur'] as const) {
  test(`3e coche par le ${who} : l’étape suivante est proposée au MJ, pas appliquée`, async ({
    gm,
    player,
  }) => {
    const hero = await resetHeroes(gm, ['path', 'goal']);
    await stage(await openPanel(gm), 1).click();
    await expect.poll(() => stored(gm, hero.uuid)).toEqual(ALL);
    await panel(gm).locator('[data-action="close"]').click();

    const page = who === 'MJ' ? gm : player;
    await completeGoal(await openActor(page), hero.items.goal);
    await expect(proposal(gm)).toBeVisible();
    await expect(proposal(gm)).toContainText('Stormlight, Philosophy');
    await expect.poll(() => powers(gm, hero.uuid)).toEqual(SURGES);
    expect(await stored(gm, hero.uuid)).toEqual(ALL);
    await expect(proposal(player)).toHaveCount(0);

    await proposal(gm).locator('[data-action="move"]').click();
    await expect(proposal(gm)).toHaveCount(0);
    await expect.poll(() => stored(gm, hero.uuid)).toEqual(SECOND);
  });
}

test('proposition refusée, réglage voile par voile, et goals sans proposition', async ({ gm }) => {
  const hero = await resetHeroes(gm, ['path', 'goal']);
  const sheet = await openActor(gm);
  const reset = (veils: object, level = 0) =>
    gm.evaluate(
      async ({ uuid, id, goal, veils, level }) => {
        const actor = await fromUuid(uuid);
        await actor.setFlag(id, 'veils', veils);
        await actor.items.get(goal).update({ 'system.level': level });
      },
      { uuid: hero.uuid, id: MODULE_ID, goal: hero.items.goal, veils, level },
    );

  await reset(ALL);
  await completeGoal(sheet, hero.items.goal);
  await proposal(gm).locator('[data-action="later"]').click();
  await expect(proposal(gm)).toHaveCount(0);
  expect(await stored(gm, hero.uuid)).toEqual(ALL);

  // Voiles réglés un par un : aucune étape imposée, seulement le panneau.
  const custom = { ...ALL, radiant: false };
  await reset(custom);
  await completeGoal(sheet, hero.items.goal);
  await expect(proposal(gm)).toBeVisible();
  await expect(proposal(gm).locator('[data-action="move"]')).toHaveCount(0);
  await proposal(gm).locator('[data-action="panel"]').click();
  await expect(panel(gm)).toBeVisible();
  await panel(gm).locator('[data-action="close"]').click();
  expect(await stored(gm, hero.uuid)).toEqual(custom);

  // Tout est révélé, ou le goal ne donne rien : pas de proposition.
  await reset(NONE);
  await completeGoal(sheet, hero.items.goal);
  await reset(ALL, 3);
  const personal = await gm.evaluate(async (uuid) => {
    const actor = await fromUuid(uuid);
    const [goal] = await actor.createEmbeddedDocuments('Item', [
      { name: 'Find a lamp', type: 'goal' },
    ]);
    return goal.id;
  }, hero.uuid);
  await completeGoal(sheet, personal);
  await gm.waitForTimeout(1_000);
  await expect(proposal(gm)).toHaveCount(0);
});

test('le panneau d’un personnage ne touche pas l’autre', async ({ gm }) => {
  const hero = await resetHeroes(gm, ['path']);
  await stage(await openPanel(gm, OTHER_HERO), 3).click();
  await expect.poll(() => stored(gm, hero.otherUuid)).toEqual({ ...NONE, lore: true });
  expect(await stored(gm, hero.uuid)).toBeUndefined();
});
