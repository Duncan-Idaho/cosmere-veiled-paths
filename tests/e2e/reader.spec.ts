// Lecteur voilé (#42) : ce que le personnage du joueur ne sait pas ne se lit pas non plus chez un autre.
import type { Page } from '@playwright/test';
import { BYSTANDER, ITEMS, MODULE_ID, VEILED } from './content';
import { expect, test } from './fixtures';
import { attendrePret } from './kit/foundry.mjs';
import { enableModules, resetHeroes } from './seed';
import { openActor, setVeiled, setVeils, showTab } from './sheets';

const NEIGHBOUR = 'Unveiled Neighbour';

/** Un personnage non voilé du second joueur, que le premier peut observer. */
const addNeighbour = (gm: Page): Promise<{ uuid: string; item: string }> =>
  gm.evaluate(
    async ({ name, owner, item }) => {
      const { OWNER, OBSERVER } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      const actor = await Actor.implementation.create({
        name,
        type: 'character',
        ownership: { default: OBSERVER, [game.users.getName(owner).id]: OWNER },
        flags: { world: { banc: 'essai' } },
      });
      const pack = game.packs.get('world.cvp-e2e-items');
      const source = (await pack.getDocuments()).find((entry: any) => entry.name === item);
      const [created] = await actor.createEmbeddedDocuments('Item', [source.toObject()]);
      return { uuid: actor.uuid, item: created.id };
    },
    { name: NEIGHBOUR, owner: BYSTANDER, item: ITEMS.breathe.name },
  );

const use = (page: Page, uuid: string, id: string) =>
  page.evaluate(
    async ({ uuid, id }) => {
      const actor: any = await fromUuid(uuid);
      await actor.useItem(actor.items.get(id));
    },
    { uuid, id },
  );

/** Titre et texte de chaque carte affichée. */
async function expectCards(page: Page, count: number, text: { name: string; description: string }) {
  const cards = page.locator('#chat .chat-message');
  await expect(cards).toHaveCount(count);
  await expect(cards.locator('.chat-card-section.description .name-stacked .title')).toHaveText(
    Array(count).fill(text.name),
  );
  await expect(cards.locator('.chat-card-section.description .details .wrapper')).toHaveText(
    Array(count).fill(new RegExp(text.description)),
  );
}

test('les cartes d’un voisin non voilé suivent le voile du lecteur', async ({
  gm,
  player,
  bystanderSession,
}) => {
  const other = bystanderSession.page;
  const hero = await resetHeroes(gm, ['path']);
  const neighbour = await addNeighbour(gm);
  await setVeiled(gm, hero.uuid, true);

  await use(other, neighbour.uuid, neighbour.item);
  await expectCards(gm, 1, ITEMS.breathe);
  await use(gm, neighbour.uuid, neighbour.item);
  // Le MJ joue aussi l'action depuis le compendium : l'acteur ne la porte pas.
  await gm.evaluate(
    async ({ uuid, name }) => {
      const pack = game.packs.get('world.cvp-e2e-items');
      const item = (await pack.getDocuments()).find((entry: any) => entry.name === name);
      await item.use({ actor: await fromUuid(uuid) });
    },
    { uuid: neighbour.uuid, name: ITEMS.breathe.name },
  );
  await expectCards(player, 3, VEILED.breathe);
  await expectCards(gm, 3, ITEMS.breathe);
  await expectCards(other, 3, ITEMS.breathe);

  // Stormlight levé seul, puis baissé seul : les cartes affichées suivent.
  await setVeils(gm, hero.uuid, ['surges', 'spren', 'radiant']);
  await expectCards(player, 3, ITEMS.breathe);
  await setVeils(gm, hero.uuid, ['stormlight']);
  await expectCards(player, 3, VEILED.breathe);

  // Le joueur arrive voilé.
  await player.reload();
  await attendrePret(player);
  await expectCards(player, 3, VEILED.breathe);

  // Le personnage voilé change de mains, revient, puis disparaît.
  // Le banc est sans canevas : chez un joueur, Foundry y cherche les jetons à un changement de propriété, et échoue avant le
  // hook. Une couche vide suffit.
  await player.evaluate(() => {
    Object.defineProperty(canvas, 'tokens', {
      configurable: true,
      value: { placeables: [], cycleTokens: () => undefined },
    });
  });
  const own = (level: number) =>
    gm.evaluate(
      async ({ uuid, level }) => {
        const actor: any = await fromUuid(uuid);
        const player = game.users.getName('Joueur e2e').id;
        await actor.update({ ownership: { [player]: level } });
      },
      { uuid: hero.uuid, level },
    );
  await own(0);
  await expectCards(player, 3, ITEMS.breathe);
  await own(3);
  await expectCards(player, 3, VEILED.breathe);
  await gm.evaluate(async (uuid) => (await fromUuid(uuid)).delete(), hero.uuid);
  await expectCards(player, 3, ITEMS.breathe);
  await player.evaluate(() => delete canvas.tokens);
});

test('la fiche d’un voisin, en observateur, suit le voile du lecteur', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, ['path']);
  await addNeighbour(gm);
  const sheet = await openActor(player, NEIGHBOUR);
  await showTab(sheet, 'actions');
  await expect(sheet.getByText(ITEMS.breathe.name, { exact: true })).toBeVisible();
  await setVeiled(gm, hero.uuid, true);
  await expect(sheet.getByText(VEILED.breathe.name, { exact: true })).toBeVisible();
  await expect(sheet.getByText(ITEMS.breathe.name, { exact: true })).toHaveCount(0);
  await setVeiled(gm, hero.uuid, false);
  await expect(sheet.getByText(ITEMS.breathe.name, { exact: true })).toBeVisible();
});

/** L'appel d'un autre module, tel que le README le donne (`regles.js`). */
const label = (page: Page, text: string) =>
  page.evaluate((text) => (game.modules.get('cvp-e2e-rules') as any).actionLabel(text), text);

test('l’API, appelée par un autre module, module actif puis inactif', async ({
  gm,
  player,
  bystanderSession,
}) => {
  const hero = await resetHeroes(gm, ['path']);
  await setVeiled(gm, hero.uuid, true);
  const veiled = (page: Page, name?: string) =>
    page.evaluate(
      ({ id, name }) =>
        game.modules.get(id).api.isVeiledReader(name ? game.users.getName(name) : undefined),
      { id: MODULE_ID, name },
    );
  await expect.poll(() => veiled(player)).toBe(true);
  expect(await veiled(gm)).toBe(false);
  expect(await veiled(bystanderSession.page)).toBe(false);
  expect(await veiled(gm, 'Joueur e2e')).toBe(true);
  for (const text of [ITEMS.breathe.name, 'breathe stormlight']) {
    expect(await label(player, text)).toBe(VEILED.breathe.name);
    expect(await label(gm, text)).toBe(text);
    expect(await label(bystanderSession.page, text)).toBe(text);
  }
  expect(await label(player, 'Strike')).toBe('Strike');

  await enableModules(gm, [MODULE_ID], false);
  try {
    await player.reload();
    await attendrePret(player);
    expect(await label(player, ITEMS.breathe.name)).toBe(ITEMS.breathe.name);
  } finally {
    await enableModules(gm, [MODULE_ID]);
    for (const page of [player, bystanderSession.page]) {
      await page.reload();
      await attendrePret(page);
    }
  }
});
