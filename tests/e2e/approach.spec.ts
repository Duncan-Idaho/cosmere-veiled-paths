// Essai de l'approche (#4) : textes neutres dans les données préparées de l'item, sur le client du joueur.
import type { Locator, Page } from '@playwright/test';
import { ITEMS, MODULE_ID, OTHER_HERO, SENSITIVE, VEILED, type ItemKey } from './content';
import { expect, test } from './fixtures';
import { attendrePret } from './kit/foundry.mjs';
import { enableModules, resetHeroes, type Hero } from './seed';
import {
  actorSheet,
  editItem,
  itemSheet,
  openActor,
  readItems,
  setVeiled,
  showTab,
  type Tab,
} from './sheets';

const KEYS: ItemKey[] = ['path', 'goal', 'inhale', 'lampcraft', 'spark'];
const TABS: Tab[] = ['details', 'talents', 'actions', 'goals'];

/** Les lignes sensibles de tout ce qu'une fenêtre donne à lire : texte, champs, infobulles. */
const leaks = async (locator: Locator) => {
  const readable = await locator.evaluate((element) =>
    [
      element.textContent,
      ...[...element.querySelectorAll('input, textarea')].map((field: any) => field.value),
      ...[...element.querySelectorAll<HTMLElement>('[data-tooltip]')].map(
        (target) => target.dataset.tooltip,
      ),
    ].join('\n'),
  );
  return readable
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => SENSITIVE.test(line));
};

const nameField = (sheet: Locator) => sheet.locator('.sheet-header input[name="name"]');

async function expectSourcesIntact(pages: Page[], uuid: string, before: any[]) {
  for (const page of pages) {
    const { client, base } = await readItems(page, uuid);
    expect(client).toEqual(before);
    expect(base).toEqual(before);
  }
}

test('voiler et révéler met à jour les fiches ouvertes du joueur, sans recharger', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, KEYS);
  const before = (await readItems(gm, hero.uuid)).base;
  await player.evaluate(() => ((window as any).sameLoad = true));

  const sheet = await openActor(player);
  const action = await editItem(player, sheet, 'actions', hero.items.inhale);
  const gmSheet = await openActor(gm);
  const gmAction = await editItem(gm, gmSheet, 'actions', hero.items.inhale);
  await expect(nameField(action)).toHaveValue(ITEMS.inhale.name);

  for (const veiled of [true, false, true, false]) {
    await setVeiled(gm, hero.uuid, veiled);

    // Fiche d'item ouverte : titre de fenêtre, nom, description, verrou.
    const name = veiled ? VEILED.inhale.name : ITEMS.inhale.name;
    await expect(nameField(action)).toHaveValue(name);
    await expect(nameField(action)).toBeEnabled({ enabled: !veiled });
    await expect(action.locator('.window-title')).toContainText(name);
    await expect(action.locator('[description-type="value"] .wrapper')).toContainText(
      veiled ? VEILED.inhale.description : ITEMS.inhale.description,
    );
    await expect(action.locator('[data-action="edit-description"]')).toHaveCount(veiled ? 0 : 3);

    // Fiche du personnage ouverte : lignes, titre de section, action portée par un pouvoir.
    await expect(sheet.locator(`[data-item-id="${hero.items.inhale}"] .name`)).toContainText(name);
    const section = sheet.locator('[data-section-id="test-light"] > .header .title');
    await expect(section).toHaveText(veiled ? 'Investiture Actions' : 'Stormlight Actions');
    const actions = sheet.locator('.tab[data-tab="actions"]');
    await expect(actions.getByText(ITEMS.flare.name)).toHaveCount(veiled ? 0 : 1);
    if (veiled) {
      expect(await leaks(sheet.locator('.tab.active'))).toEqual([]);
      expect(await leaks(action)).toEqual([]);
    }

    // Le MJ garde l'original.
    await expect(nameField(gmAction)).toHaveValue(ITEMS.inhale.name);
    await expect(gmSheet.locator(`[data-item-id="${hero.items.inhale}"] .name`)).toContainText(
      ITEMS.inhale.name,
    );
    await expect(gmSheet.locator('[data-section-id="test-light"] > .header .title')).toHaveText(
      'Stormlight Actions',
    );
  }

  expect(await player.evaluate(() => (window as any).sameLoad)).toBe(true);
  await expectSourcesIntact([gm, player], hero.uuid, before);
});

test('voilé avant l’arrivée du joueur : aucun onglet ne montre l’original', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, KEYS);
  await setVeiled(gm, hero.uuid, true);
  await player.reload();
  await attendrePret(player);
  const sheet = await openActor(player);
  for (const tab of TABS) {
    await showTab(sheet, tab);
    expect(await leaks(sheet.locator('.tab.active')), tab).toEqual([]);
  }
  // Les règles lisent `system.id` : il reste celui de l'original.
  const ids = await player.evaluate(
    async (uuid) => (await fromUuid(uuid)).items.map((item: any) => item.system.id),
    hero.uuid,
  );
  expect(ids).toEqual(
    expect.arrayContaining(['test-radiant-lantern', 'test-words', 'inhale', 'spark']),
  );
});

test.describe('rien de neutre n’est enregistré', () => {
  let hero: Hero;
  let before: any[];
  let sheet: Locator;

  test.beforeEach(async ({ gm, player }) => {
    hero = await resetHeroes(gm, KEYS);
    before = (await readItems(gm, hero.uuid)).base;
    await setVeiled(gm, hero.uuid, true);
    sheet = await openActor(player);
  });

  /** Change la progression du goal dans sa fiche : le formulaire entier est envoyé. */
  async function setProgress(goal: Locator, value: number) {
    await showTab(goal, 'details');
    const field = goal.locator('[name="system.level"] input[type="number"]');
    await field.fill(String(value));
    await field.press('Tab');
  }
  const level = (page: Page) =>
    page.evaluate(async ({ uuid, id }) => (await fromUuid(uuid)).items.get(id).system.level, {
      uuid: hero.uuid,
      id: hero.items.goal,
    });
  const progressed = (value: number) =>
    before.map((item) =>
      item._id === hero.items.goal
        ? {
            ...item,
            system: { ...item.system, level: value },
            flags: {
              ...item.flags,
              'cosmere-rpg': { ...item.flags['cosmere-rpg'], previousLevel: value - 1 },
            },
          }
        : item,
    );

  test('le joueur modifie un autre champ de la fiche', async ({ gm, player }) => {
    const goal = await editItem(player, sheet, 'goals', hero.items.goal);
    await setProgress(goal, 1);
    await expect.poll(() => level(gm)).toBe(1);
    await expectSourcesIntact([gm, player], hero.uuid, progressed(1));
    await expect(nameField(goal)).toHaveValue(VEILED.goal.name);
  });

  test('même si le champ du nom est rouvert', async ({ gm, player }) => {
    const goal = await editItem(player, sheet, 'goals', hero.items.goal);
    await nameField(goal).evaluate((field: HTMLInputElement) => (field.disabled = false));
    await setProgress(goal, 1);
    await expect.poll(() => level(gm)).toBe(1);
    await expectSourcesIntact([gm, player], hero.uuid, progressed(1));
  });

  test('témoin : sans verrou ni garde, le nom neutre remplace l’original', async ({
    gm,
    player,
  }) => {
    await player.evaluate(() => {
      // `repos.mjs` enveloppe les gestionnaires : on lit la fonction d'origine.
      const origin = Symbol.for('banc.repos.origine');
      Hooks.events.preUpdateItem
        .filter(({ fn }: any) => String(fn[origin] ?? fn).includes('dropVeiledChanges'))
        .forEach(({ fn }: any) => Hooks.off('preUpdateItem', fn));
    });
    const goal = await editItem(player, sheet, 'goals', hero.items.goal);
    await nameField(goal).evaluate((field: HTMLInputElement) => (field.disabled = false));
    await setProgress(goal, 1);
    await expect.poll(() => level(gm)).toBe(1);
    const { base } = await readItems(gm, hero.uuid);
    expect(base.find(({ _id }) => _id === hero.items.goal).name).toBe(VEILED.goal.name);
    // Le gestionnaire retiré revient avec la page.
    await player.reload();
    await attendrePret(player);
  });

  test('le joueur déplace et duplique un item', async ({ gm, player }) => {
    await showTab(sheet, 'actions');
    const other = await openActor(player, OTHER_HERO);
    // Côte à côte, pour glisser de l'une à l'autre.
    await player.evaluate(async ({ uuid, otherUuid }) => {
      (await fromUuid(uuid)).sheet.setPosition({ left: 0, top: 20 });
      (await fromUuid(otherUuid)).sheet.setPosition({ left: 620, top: 20 });
      ui.sidebar.collapse();
    }, hero);
    const row = sheet.locator(`[data-item-id="${hero.items.inhale}"] .name`);
    await row.dragTo(sheet.locator('[data-section-id="basic-actions"]'));
    await expectSourcesIntact([gm, player], hero.uuid, before);

    await row.dragTo(other.locator('.window-content').first(), {
      targetPosition: { x: 500, y: 600 },
    });
    await expect.poll(async () => (await readItems(gm, hero.otherUuid)).base.length).toBe(1);
    const [copy] = (await readItems(gm, hero.otherUuid)).base;
    expect(copy.name).toBe(ITEMS.inhale.name);
    expect(copy.system.description.value).toContain(ITEMS.inhale.description);
    await expectSourcesIntact([gm, player], hero.uuid, before);
    // La copie est chez un personnage non voilé, mais son lecteur est voilé (#42) : il la lit neutre.
    await showTab(other, 'actions');
    await expect(other.getByText(VEILED.inhale.name)).toBeVisible();
  });

  test('le module désactivé, l’original revient', async ({ gm, player }) => {
    const goal = await editItem(player, sheet, 'goals', hero.items.goal);
    await expect(nameField(goal)).toHaveValue(VEILED.goal.name);
    await enableModules(gm, [MODULE_ID], false);
    try {
      await player.reload();
      await attendrePret(player);
      const plain = await openActor(player);
      await showTab(plain, 'actions');
      await expect(plain.getByText(ITEMS.inhale.name)).toBeVisible();
      await expect(plain.getByText('Stormlight Actions')).toBeVisible();
      const plainGoal = await editItem(player, plain, 'goals', hero.items.goal);
      await expect(nameField(plainGoal)).toHaveValue(ITEMS.goal.name);
      await expect(plainGoal.locator('[description-type="value"] .wrapper')).toContainText(
        ITEMS.goal.description,
      );
      await expectSourcesIntact([gm, player], hero.uuid, before);
    } finally {
      await enableModules(gm, [MODULE_ID]);
      await player.reload();
      await attendrePret(player);
    }
  });

  test('l’action utilisée par le joueur envoie une carte neutre, enregistrée', async ({
    gm,
    player,
  }) => {
    await showTab(sheet, 'actions');
    await sheet.locator(`[data-item-id="${hero.items.inhale}"] [data-action="use-item"]`).click();
    await expect.poll(() => gm.evaluate(() => game.messages.size)).toBe(1);
    const html = await gm.evaluate(() => {
      const message = game.messages.contents[0];
      return JSON.stringify(message.toObject());
    });
    // Constat pour #8 : la carte garde ce que voyait son auteur ; une carte du MJ montre l'original.
    expect(html).toContain(VEILED.inhale.name);
    expect(html).not.toMatch(SENSITIVE);
    await expectSourcesIntact([gm, player], hero.uuid, before);

    const gmSheet = await openActor(gm);
    await showTab(gmSheet, 'actions');
    await gmSheet.locator(`[data-item-id="${hero.items.inhale}"] [data-action="use-item"]`).click();
    await expect.poll(() => player.evaluate(() => game.messages.size)).toBe(2);
    expect(
      await player.evaluate(() => JSON.stringify(game.messages.contents[1].toObject())),
    ).toContain(ITEMS.inhale.name);
  });
});

test('fermer une fiche voilée puis révéler : rien ne reste neutre', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, KEYS);
  await setVeiled(gm, hero.uuid, true);
  const sheet = await openActor(player);
  const action = await editItem(player, sheet, 'actions', hero.items.inhale);
  await action.locator('[data-action="close"]').click();
  await expect(itemSheet(player, hero.items.inhale)).toHaveCount(0);
  await setVeiled(gm, hero.uuid, false);
  const reopened = await editItem(player, actorSheet(player), 'actions', hero.items.inhale);
  await expect(nameField(reopened)).toHaveValue(ITEMS.inhale.name);
});
