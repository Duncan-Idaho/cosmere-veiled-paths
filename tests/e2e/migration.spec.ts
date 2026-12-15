// Migration des personnages caviardés par la macro (#10) : textes fictifs, geste réel du MJ, effet chez le joueur.
import type { Locator, Page } from '@playwright/test';
import { HERO, ITEMS, MODULE_ID, NEUTRAL_DESCRIPTION, NEUTRAL_NAME, SENSITIVE } from './content';
import { expect, test } from './fixtures';
import { resetHeroes } from './seed';
import { openActor, readItems } from './sheets';

const secret = (inner: string, revealed = false) =>
  `<section class="secret${revealed ? ' revealed' : ''}" id="secret-${Math.random().toString(36).slice(2)}">${inner}</section>`;
const NEUTRAL_TEXT = '<p>Nothing to see here.</p>';

interface Legacy {
  key: string;
  name: string;
  /** Texte d'origine, tel qu'il doit revenir. */
  original: string;
  /** `undefined` : item sans drapeau. */
  revele?: boolean;
  /** Description telle que la macro l'a laissée ; par défaut, la paire de blocs. */
  blocks?: 'hidden-first' | 'revealed-first' | 'one';
}

const text = (description: string) =>
  `<p>${description}</p>\n<p>Second line, “quoted” &amp; kept.</p>`;
const LEGACY: Legacy[] = [
  {
    key: 'a',
    name: ITEMS.lampcraft.name,
    original: text(ITEMS.lampcraft.description),
    revele: false,
    blocks: 'hidden-first',
  },
  {
    key: 'b',
    name: ITEMS.spark.name,
    original: text(ITEMS.spark.description),
    revele: false,
    blocks: 'revealed-first',
  },
  {
    key: 'c',
    name: 'Plain Lantern',
    original: text('A lantern with nothing to hide.'),
    revele: true,
    blocks: 'hidden-first',
  },
  {
    key: 'd',
    name: ITEMS.inhale.name,
    original: text(ITEMS.inhale.description),
    revele: true,
    blocks: 'revealed-first',
  },
  {
    key: 'e',
    name: ITEMS.wickbinding.name,
    original: text(ITEMS.wickbinding.description),
    revele: false,
    blocks: 'one',
  },
  { key: 'f', name: 'Coil of Rope', original: text('Fifty feet of rope.') },
  {
    key: 'g',
    name: 'Hidden Lantern',
    original: text('A lantern nobody should know.'),
    revele: false,
    blocks: 'hidden-first',
  },
];
const MIGRATED = ['a', 'b', 'c', 'd'];
const KEPT = ['e', 'f', 'g'];

/** Ce que la macro laisse sur un personnage. */
async function seedMacro(gm: Page, uuid: string): Promise<Record<string, string>> {
  const data = LEGACY.map((item) => {
    const { key, name, original, revele, blocks } = item;
    const hidden = secret(revele ? NEUTRAL_TEXT : original);
    const shown = secret(revele ? original : NEUTRAL_TEXT, true);
    const value =
      revele === undefined
        ? original
        : blocks === 'one'
          ? hidden
          : blocks === 'hidden-first'
            ? hidden + shown
            : shown + hidden;
    return {
      name: revele === undefined ? name : `Item ${key.toUpperCase()}`,
      type: 'talent',
      img: 'icons/svg/light.svg',
      system: { id: `legacy-${key}`, description: { value } },
      flags:
        revele === undefined
          ? {}
          : { world: { caviarde: { nom: name, neutre: `Item ${key.toUpperCase()}`, revele } } },
    };
  });
  return gm.evaluate(
    async ({ uuid, data }) => {
      const actor = await fromUuid(uuid);
      const created = await actor.createEmbeddedDocuments('Item', data);
      return Object.fromEntries(
        created.map((item: any) => [item.system.id.replace('legacy-', ''), item.id]),
      );
    },
    { uuid, data },
  );
}

const panel = (page: Page) => page.locator('.cvp-panel');
async function openPanel(page: Page): Promise<Locator> {
  const sheet = await openActor(page, HERO);
  await sheet.locator('.window-header [data-action="toggleControls"]').click();
  await sheet.locator('.controls-dropdown [data-action="cvpOpenPanel"]').click();
  await expect(panel(page)).toBeVisible();
  return panel(page);
}

/** Lance la migration par le bouton du panneau et ferme le compte rendu ; rend son texte. */
async function migrate(gm: Page): Promise<string> {
  const opened = await openPanel(gm);
  await opened.locator('[data-action="migrate"]').click();
  const report = gm.locator('.cvp-report-dialog');
  await expect(report).toBeVisible();
  const content = await report.innerText();
  await report.locator('[data-action="ok"]').click();
  await expect(report).toHaveCount(0);
  await gm.locator('.cvp-panel .window-header [data-action="close"]').click();
  return content;
}

/** Nom et texte de chaque item, par clé du banc, vus par le client. */
const seen = (
  page: Page,
  uuid: string,
  ids: Record<string, string>,
): Promise<Record<string, { name: string; text: string }>> =>
  page.evaluate(
    async ({ uuid, ids }) => {
      const { items } = await fromUuid(uuid);
      return Object.fromEntries(
        Object.entries(ids).map(([key, id]) => {
          const item = items.get(id);
          return [key, { name: item.name, text: item.system.description.value }];
        }),
      );
    },
    { uuid, ids },
  );

const storedVeils = (page: Page, uuid: string): Promise<unknown> =>
  page.evaluate(
    async ({ uuid, id }) => {
      const world: any = await new Promise((resolve) => game.socket.emit('world', resolve));
      return world.actors.find(({ _id }: any) => _id === uuid.split('.')[1]).flags[id]?.veils;
    },
    { uuid, id: MODULE_ID },
  );

async function expectMigrated(gm: Page, player: Page, uuid: string, ids: Record<string, string>) {
  for (const page of [gm, player]) {
    const { client, base } = await readItems(page, uuid);
    for (const items of [client, base]) {
      const byKey = (key: string) => items.find(({ _id }) => _id === ids[key])!;
      for (const key of MIGRATED) {
        const legacy = LEGACY.find((item) => item.key === key)!;
        expect(byKey(key).name).toBe(legacy.name);
        expect(byKey(key).system.description.value).toBe(legacy.original);
        expect(byKey(key).flags.world?.caviarde).toBeUndefined();
      }
      for (const key of KEPT) {
        const flagged = LEGACY.find((item) => item.key === key)!.revele !== undefined;
        expect(Boolean(byKey(key).flags.world?.caviarde)).toBe(flagged);
        expect(byKey(key).name).toBe(
          flagged ? `Item ${key.toUpperCase()}` : LEGACY.find((i) => i.key === key)!.name,
        );
      }
    }
  }
  expect(await storedVeils(gm, uuid)).toEqual({
    stormlight: true,
    spren: true,
    radiant: true,
    lore: false,
  });
}

test('les items caviardés reprennent leurs noms et textes ; le joueur ne voit rien de plus', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, []);
  const ids = await seedMacro(gm, hero.uuid);
  const before = await seen(player, hero.uuid, ids);
  expect(await storedVeils(gm, hero.uuid)).toBeUndefined();

  const content = await migrate(gm);
  expect(content).toContain(LEGACY[0]!.name);
  expect(content).toContain('Hidden Lantern');
  await expectMigrated(gm, player, hero.uuid, ids);

  // Le joueur : neutre pour ce que la macro cachait (et ce qui partage ses voiles), rien d'autre ne change.
  await expect.poll(async () => (await seen(player, hero.uuid, ids)).b.name).toBe(NEUTRAL_NAME);
  const after = await seen(player, hero.uuid, ids);
  for (const key of ['a', 'b', 'd']) {
    const view = after[key]!;
    expect(`${view.name} ${view.text}`).not.toMatch(SENSITIVE);
    expect(view.text).toContain(NEUTRAL_DESCRIPTION);
  }
  // Règle du module (#6) : le nom ne devient neutre que s'il contient lui-même un mot d'un voile.
  expect([after.a!.name, after.b!.name, after.d!.name]).toEqual([
    LEGACY[0]!.name,
    NEUTRAL_NAME,
    NEUTRAL_NAME,
  ]);
  expect(after.c).toEqual({ name: 'Plain Lantern', text: LEGACY[2]!.original });
  // Les items laissés tels quels : même nom ; le texte est le même, ou neutre quand un voile baissé les couvre.
  for (const key of KEPT) {
    expect(after[key]!.name).toBe(before[key]!.name);
    expect([before[key]!.text, `<p>${NEUTRAL_DESCRIPTION}</p>`]).toContain(after[key]!.text);
  }

  // Relancée, elle ne change rien.
  const snapshot = await readItems(gm, hero.uuid);
  await migrate(gm);
  expect(await readItems(gm, hero.uuid)).toEqual(snapshot);
  expect(await storedVeils(gm, hero.uuid)).toEqual({
    stormlight: true,
    spren: true,
    radiant: true,
    lore: false,
  });
});

test('une migration interrompue se reprend', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, []);
  const ids = await seedMacro(gm, hero.uuid);
  // Interrompue après les voiles et le premier item.
  await gm.evaluate(
    async ({ uuid, id, item, original, name }) => {
      const actor = await fromUuid(uuid);
      await actor.update({
        flags: { [id]: { veils: { stormlight: true, spren: false, radiant: false, lore: false } } },
      });
      await actor.items.get(item).update({
        name,
        system: { description: { value: original } },
        flags: { world: { '-=caviarde': null } },
      });
    },
    {
      uuid: hero.uuid,
      id: MODULE_ID,
      item: ids.a!,
      original: LEGACY[0]!.original,
      name: LEGACY[0]!.name,
    },
  );
  await migrate(gm);
  await expectMigrated(gm, player, hero.uuid, ids);
});

// Actions portées par un item (#20) : mêmes règles que les items du personnage.
const CARRIED = [
  {
    id: 'carrDouble000001',
    name: 'Dazzle the Moth',
    revele: false,
    blocks: 2,
    text: '<p>Burn Stormlight to dazzle a moth.</p>',
  },
  {
    id: 'carrPlain0000001',
    name: 'Plain Lantern Swing',
    revele: true,
    blocks: 2,
    text: '<p>Swing the lantern.</p>',
  },
  {
    id: 'carrBroken000001',
    name: 'Hidden Lantern Trick',
    revele: false,
    blocks: 1,
    text: '<p>Nobody should know.</p>',
  },
] as const;

test('une action portée et caviardée est migrée ; relancer ne change rien', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, []);
  const carried = CARRIED.map(({ id, name, revele, blocks, text }) => {
    const hidden = secret(revele ? NEUTRAL_TEXT : text);
    const shown = secret(revele ? text : NEUTRAL_TEXT, true);
    return {
      _id: id,
      name: `Action ${id.slice(4, 8)}`,
      type: 'action',
      img: 'icons/svg/light.svg',
      system: {
        id: `carried-${id}`,
        description: { value: blocks === 1 ? hidden : hidden + shown },
      },
      flags: { world: { caviarde: { nom: name, neutre: `Action ${id.slice(4, 8)}`, revele } } },
    };
  });
  await gm.evaluate(
    async ({ uuid, carried }) => {
      const actor = await fromUuid(uuid);
      await actor.createEmbeddedDocuments('Item', [
        { name: 'Carrier', type: 'talent', system: { id: 'carrier' }, items: carried },
      ]);
    },
    { uuid: hero.uuid, carried },
  );

  const stored = (page: Page) =>
    page.evaluate(
      async ({ uuid, ids }) => {
        const actor = await fromUuid(uuid);
        const world: any = await new Promise((resolve) => game.socket.emit('world', resolve));
        const base = world.actors.find(({ _id }: any) => _id === actor.id).items[0].items;
        const client = actor.items.contents[0].toObject().items;
        const pick = (list: any[]) =>
          Object.fromEntries(
            ids.map((id: string) => {
              const item = list.find(({ _id }: any) => _id === id);
              return [
                id,
                {
                  name: item.name,
                  text: item.system.description.value,
                  flag: item.flags?.world?.caviarde,
                },
              ];
            }),
          );
        return { base: pick(base), client: pick(client) };
      },
      { uuid: hero.uuid, ids: CARRIED.map(({ id }) => id) },
    );

  const content = await migrate(gm);
  expect(content).toContain('Dazzle the Moth');
  expect(content).toContain('Hidden Lantern Trick');
  for (const view of Object.values(await stored(gm))) {
    expect(view[CARRIED[0].id]).toEqual({
      name: 'Dazzle the Moth',
      text: CARRIED[0].text,
      flag: undefined,
    });
    expect(view[CARRIED[1].id]).toEqual({
      name: 'Plain Lantern Swing',
      text: CARRIED[1].text,
      flag: undefined,
    });
    // Le doute : l'action reste telle quelle, et signalée.
    expect(view[CARRIED[2].id]!.flag).toBeDefined();
    expect(view[CARRIED[2].id]!.name).toBe(`Action ${CARRIED[2].id.slice(4, 8)}`);
  }
  // Le joueur ne lit pas l'original de l'action voilée.
  await expect
    .poll(async () =>
      JSON.stringify(
        await player.evaluate(async (uuid) => {
          const actor = await fromUuid(uuid);
          return actor.items.contents[0].items.map((i: any) => [
            i.name,
            i.system.description.value,
          ]);
        }, hero.uuid),
      ),
    )
    .not.toMatch(SENSITIVE);

  const snapshot = await readItems(gm, hero.uuid);
  const before = await stored(gm);
  await migrate(gm);
  expect(await readItems(gm, hero.uuid)).toEqual(snapshot);
  expect(await stored(gm)).toEqual(before);
});
