// Options du MJ (#9) : textes neutres, voile à l'ajout, annonce de la révélation, autre item voilé.
import type { Locator, Page } from '@playwright/test';
import {
  HERO,
  ITEMS,
  MODULE_ID,
  NEUTRAL_NAME,
  OTHER_HERO,
  PACK,
  SENSITIVE,
  type ItemKey,
} from './content';
import { expect, settle, test } from './fixtures';
import { STAGE_VEILS } from './leaks';
import { resetHeroes } from './seed';
import { openActor, readItems, showTab, clickPanelEntry } from './sheets';

const KEYS: ItemKey[] = ['path', 'goal', 'inhale', 'lampcraft', 'spark', 'flame'];
const panel = (page: Page) => page.locator('.cvp-panel');

async function openPanel(page: Page): Promise<Locator> {
  const sheet = await openActor(page, HERO);
  await clickPanelEntry(page, sheet);
  await expect(panel(page)).toBeVisible();
  return panel(page);
}

const veils = (page: Page, uuid: string) =>
  page.evaluate(async (uuid) => (await fromUuid(uuid)).flags['cosmere-veiled-paths']?.veils, uuid);

test('textes neutres : réglage du monde, variante du personnage, texte vidé, rien dans les items', async ({
  gm,
  player,
  reglages,
}) => {
  const hero = await resetHeroes(gm, KEYS);
  const steady = await gm.evaluate(async (uuid) => {
    const actor = await fromUuid(uuid);
    const [item] = await actor.createEmbeddedDocuments('Item', [
      { name: 'Steady Hand', type: 'action', system: { id: 'steady-hand' } },
    ]);
    return item.id as string;
  }, hero.uuid);
  const before = (await readItems(gm, hero.uuid)).base;
  const opened = await openPanel(gm);
  await opened.locator('[data-action="setStage"][data-stage="1"]').click();
  // Les textes génériques servent à l'item que le MJ voile à la main.
  await opened.locator('[name="cover-item"]').selectOption(steady);
  await opened.locator('[data-action="coverItem"]').click();
  const sheet = await openActor(player);
  await showTab(sheet, 'actions');
  const covered = sheet.locator(`[data-item-id="${steady}"] .name`);
  await expect(covered).toContainText(NEUTRAL_NAME);

  // Le monde change : le joueur le voit sans recharger.
  await reglages.poser(`${MODULE_ID}.texts.name`, 'Hazy thing');
  await expect(covered).toContainText('Hazy thing');

  // La variante du personnage l'emporte.
  await opened.locator('[name="text-name"]').fill('Mine alone');
  await opened.locator('[data-action="saveTexts"]').click();
  await expect(covered).toContainText('Mine alone');

  // Vidée, elle revient au monde ; le monde vidé, au texte par défaut.
  await opened.locator('[name="text-name"]').fill('');
  await opened.locator('[data-action="saveTexts"]').click();
  await expect(covered).toContainText('Hazy thing');
  await reglages.poser(`${MODULE_ID}.texts.name`, '');
  await expect(covered).toContainText(NEUTRAL_NAME);

  // Le texte neutre n'est jamais enregistré dans un item.
  for (const page of [gm, player]) {
    expect((await readItems(page, hero.uuid)).base).toEqual(before);
  }
  const text = await sheet.innerText();
  expect(text).not.toMatch(SENSITIVE);
});

test('réglages : seulement pour le MJ', async ({ gm, player }) => {
  for (const [page, count] of [
    [gm, 10],
    [player, 0],
  ] as const) {
    await page.evaluate(() => void game.settings.sheet.render(true));
    const settings = page.locator('#settings-config');
    await expect(settings).toBeVisible();
    await expect(settings.locator(`[name^="${MODULE_ID}."]`)).toHaveCount(count);
    await page.keyboard.press('Escape');
  }
});

test('voile à l’ajout : désactivé par défaut, puis actif', async ({ gm, player, reglages }) => {
  const hero = await resetHeroes(gm, ['inhale']);
  const add = (key: ItemKey) =>
    gm.evaluate(
      async ({ uuid, name }) => {
        const actor = await fromUuid(uuid);
        const pack = game.packs.get('world.cvp-e2e-items');
        const original = (await pack.getDocuments()).find((item: any) => item.name === name);
        await actor.createEmbeddedDocuments('Item', [original.toObject()]);
      },
      { uuid: hero.uuid, name: ITEMS[key].name },
    );

  await add('path');
  await settle(gm, player);
  expect(await veils(gm, hero.uuid)).toBeUndefined();

  await gm.evaluate(
    async (uuid) =>
      (await fromUuid(uuid)).items
        .filter((i: any) => i.type === 'path')
        .forEach((i: any) => i.delete()),
    hero.uuid,
  );
  await reglages.poser(`${MODULE_ID}.veilOnAdd`, true);
  await add('path');
  await expect.poll(() => veils(gm, hero.uuid)).toEqual(STAGE_VEILS[1]);
});

/** Le joueur glisse le Path du compendium sur la fiche du personnage. */
async function dropPath(page: Page, name: string): Promise<void> {
  const sheet = await openActor(page, name);
  await page.evaluate(
    async ({ name, pack }) => {
      game.actors.getName(name).sheet.setPosition({ left: 620, top: 20 });
      ui.sidebar.collapse();
      const app = await game.packs.get(`world.${pack}`).render(true);
      (Array.isArray(app) ? app[0] : app)?.setPosition?.({ left: 0, top: 20 });
    },
    { name, pack: PACK },
  );
  const entry = page.locator('.directory-item', { hasText: ITEMS.path.name });
  await entry.dragTo(sheet.locator('.window-content').first(), {
    targetPosition: { x: 500, y: 600 },
  });
}

test('voile à l’ajout par le joueur, avec puis sans MJ : une seule écriture', async ({
  gm,
  player,
  reglages,
  disconnect,
}) => {
  const hero = await resetHeroes(gm, []);
  await reglages.poser(`${MODULE_ID}.veilOnAdd`, true);

  // Les écritures du drapeau des voiles, vues par une page : une par personnage.
  const watch = (page: Page) =>
    page.evaluate(() => {
      const w = window as any;
      w.cvpWrites = 0;
      w.cvpHook = Hooks.on('updateActor', (_actor: unknown, changes: any) => {
        if (changes.flags?.['cosmere-veiled-paths']) w.cvpWrites++;
      });
    });
  const writes = (page: Page) => page.evaluate(() => (window as any).cvpWrites as number);
  const unwatch = () =>
    player.evaluate(() => Hooks.off('updateActor', (window as any).cvpHook as number));

  await watch(player);
  try {
    await dropPath(player, HERO);
    await expect.poll(() => veils(player, hero.uuid)).toEqual(STAGE_VEILS[1]);
    await settle(gm, player);
    expect(await writes(player)).toBe(1);

    await disconnect(gm);
    await dropPath(player, OTHER_HERO);
    await expect.poll(() => veils(player, hero.otherUuid)).toEqual(STAGE_VEILS[1]);
    await settle(player);
    expect(await writes(player)).toBe(2);
  } finally {
    await unwatch();
  }
});

test('annonce : seulement ce qui est révélé, jamais en voilant, désactivable', async ({
  gm,
  player,
  reglages,
}) => {
  const hero = await resetHeroes(gm, KEYS);
  const opened = await openPanel(gm);
  const stage = (n: number) => opened.locator(`[data-action="setStage"][data-stage="${n}"]`);
  await stage(1).click();
  await openActor(player);
  await player.evaluate(() => {
    const w = window as any;
    w.cvpNotes = [];
    w.cvpSounds = 0;
    const audio = foundry.audio.AudioHelper;
    const { info } = ui.notifications;
    const { play } = audio;
    ui.notifications.info = (message: string, ...rest: any[]) => (
      w.cvpNotes.push(message),
      info.call(ui.notifications, message, ...rest)
    );
    audio.play = (...args: any[]) => (w.cvpSounds++, play.apply(audio, args));
    // La page sert aux essais suivants : les fonctions remplacées sont remises à la fin.
    w.cvpRestore = () =>
      Object.assign(ui.notifications, { info }) && Object.assign(audio, { play });
  });
  const notes = () => player.evaluate(() => (window as any).cvpNotes as string[]);
  const sounds = () => player.evaluate(() => (window as any).cvpSounds as number);

  try {
    await stage(2).click();
    await expect.poll(notes).toHaveLength(1);
    const [note] = await notes();
    expect(note).toContain('Stormlight, Philosophy');
    expect(note).not.toMatch(/spren|radiant|surges|order lore/i);
    expect(await sounds()).toBe(1);
    expect(await notes.call(null)).toHaveLength(1);

    // Voiler à nouveau : rien.
    await stage(1).click();
    await expect.poll(() => veils(gm, hero.uuid)).toMatchObject({ stormlight: true });
    await settle(gm, player);
    expect(await notes()).toHaveLength(1);
    expect(await sounds()).toBe(1);

    // Désactivés.
    await reglages.poser(`${MODULE_ID}.announce.message`, false);
    await reglages.poser(`${MODULE_ID}.announce.sound`, false);
    await stage(2).click();
    await expect.poll(() => veils(gm, hero.uuid)).toMatchObject({ stormlight: false });
    await settle(gm, player);
    expect(await notes()).toHaveLength(1);
    expect(await sounds()).toBe(1);
  } finally {
    await player.evaluate(() => (window as any).cvpRestore());
  }
});

test('autre item voilé au choix du MJ : même affichage et même verrou', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, KEYS);
  const opened = await openPanel(gm);
  await opened.locator('[data-action="setStage"][data-stage="1"]').click();
  const sheet = await openActor(player);
  await showTab(sheet, 'talents');
  const plain = await gm.evaluate(async (uuid) => {
    const actor = await fromUuid(uuid);
    const [item] = await actor.createEmbeddedDocuments('Item', [
      {
        name: 'Plain Pebble',
        type: 'equipment',
        system: { description: { value: '<p>A pebble.</p>' } },
      },
    ]);
    return item.id as string;
  }, hero.uuid);
  await expect(
    opened.locator('[name="cover-item"] option', { hasText: 'Plain Pebble' }),
  ).toHaveCount(1);

  await opened.locator('[name="cover-item"]').selectOption(plain);
  await opened.locator('[name="cover-veil"]').selectOption('spren');
  await opened.locator('[data-action="coverItem"]').click();
  await expect(opened.locator('.cvp-items li', { hasText: 'Plain Pebble' })).toContainText('Spren');

  const name = (page: Page) =>
    page.evaluate(async ({ uuid, id }) => (await fromUuid(uuid)).items.get(id).name, {
      uuid: hero.uuid,
      id: plain,
    });
  await expect.poll(() => name(player)).toBe(NEUTRAL_NAME);
  expect(await name(gm)).toBe('Plain Pebble');

  // Le voile levé, l'item se révèle ; rebaissé, il se voile de nouveau.
  await opened.locator('input[value="spren"]').click();
  await expect.poll(() => name(player)).toBe('Plain Pebble');
  await opened.locator('input[value="spren"]').click();
  await expect.poll(() => name(player)).toBe(NEUTRAL_NAME);

  // Rien d'enregistré dans l'item.
  const stored = (await readItems(player, hero.uuid)).base.find((i: any) => i._id === plain);
  expect(stored.name).toBe('Plain Pebble');

  // Retrait du choix.
  await opened.locator(`[data-action="uncoverItem"][data-id="${plain}"]`).click();
  await expect.poll(() => name(player)).toBe('Plain Pebble');
});
