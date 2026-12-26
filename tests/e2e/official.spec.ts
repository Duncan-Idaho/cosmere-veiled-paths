// Le contenu officiel (#48) : le Handbook de l'instance, reconnu par le catalogue et voilé au joueur. Aucun de ses textes
// n'est écrit ici : l'essai le lit en jeu.
import type { Page } from '@playwright/test';
import catalogue from '../../src/catalogue.json' with { type: 'json' };
import { addCatalogue, isListed } from '../../src/catalogue';
import { HERO, PLAYER, SENSITIVE, VEILED } from './content';
import { expect, test } from './fixtures';
import { activerModules, attendrePret, fermerFenetres } from './kit/foundry.mjs';
import { leaks, VEIL_IDS } from './leaks';
import { enableModules } from './seed';
import { actorSheet, itemSheet, openActor, setVeils, showTab } from './sheets';

const HANDBOOK = 'cosmere-rpg-stormlight-handbook';
addCatalogue(catalogue as never);

const reload = async (page: Page) => {
  await page.reload();
  await attendrePret(page);
};

/** Les Paths, pouvoirs, talents et actions du Handbook. */
const listPacks = (gm: Page): Promise<{ uuid: string; type: string; id: string; name: string }[]> =>
  gm.evaluate(async (handbook) => {
    const found = new Map<string, any>();
    for (const pack of game.packs as any) {
      if (pack.documentName !== 'Item' || pack.metadata.packageName !== handbook) continue;
      for (const item of await pack.getDocuments()) {
        if (!['path', 'power', 'talent', 'action'].includes(item.type)) continue;
        const { id } = item._source.system;
        found.set(`${item.type}:${id || item.name}`, {
          uuid: item.uuid,
          type: item.type,
          id,
          name: item.name,
        });
      }
    }
    return [...found.values()];
  }, HANDBOOK);

/** Un personnage qui porte ces items. */
const createHero = (gm: Page, uuids: string[]) =>
  gm.evaluate(
    async ({ uuids, name, player }) => {
      const originals: any[] = await Promise.all(uuids.map((uuid) => fromUuid(uuid)));
      const actor: any = await Actor.implementation.create({
        name,
        type: 'character',
        ownership: { [game.users.getName(player).id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
        flags: { world: { banc: 'essai' } },
      });
      await actor.createEmbeddedDocuments(
        'Item',
        originals.map((item) => item.toObject()),
        { render: false },
      );
      return {
        uuid: actor.uuid as string,
        count: actor.items.size as number,
        paths: actor.items
          .filter((item: any) => item.type === 'path' && item.system.talentTree)
          .map((item: any) => ({ id: item.id as string, type: item.system.type as string })),
      };
    },
    { uuids, name: HERO, player: PLAYER },
  );

/** Les items du personnage et leurs actions, tels que ce client les prépare, qui montrent encore un mot voilé. */
const exposed = (
  page: Page,
  uuid: string,
): Promise<{ total: number; names: { type: string; id: string; name: string }[] }> =>
  page.evaluate(
    async ({ uuid, pattern }) => {
      const sensitive = new RegExp(pattern, 'i');
      const names: { type: string; id: string; name: string }[] = [];
      let total = 0;
      const walk = (items: any) => {
        for (const item of items ?? []) {
          total += 1;
          const { value, short, chat } = item.system.description ?? {};
          const html = [item.name, value, short, chat].join(' ');
          // Le texte lisible : d'un lien ou d'un jet, son étiquette seule (l'adresse nomme le compendium).
          const text = new DOMParser()
            .parseFromString(html, 'text/html')
            .body.textContent!.replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, '$1')
            .replace(/\[\[[^\]]*\]\](?:\{([^}]*)\})?/g, '$1');
          if (sensitive.test(text)) {
            const { id } = item._source.system;
            names.push({ type: item.type, id, name: item._source.name });
          }
          walk(item.items);
        }
      };
      walk((await fromUuid(uuid)).items);
      return { total, names };
    },
    { uuid, pattern: SENSITIVE.source },
  );

test('Handbook officiel : aucun mot voilé chez le joueur, arbre fermé puis ouvert', async ({
  gm,
  player,
}, testInfo) => {
  test.setTimeout(600_000);
  const modules = await gm.evaluate((id) => {
    const found = game.modules.get(id);
    const required = [...(found?.relationships?.requires ?? [])];
    return [id, ...required.filter((r: any) => r.type === 'module').map((r: any) => r.id)];
  }, HANDBOOK);
  try {
    await activerModules(gm, modules);
    await reload(player);
    await fermerFenetres(gm);
    await fermerFenetres(player);
    // Seuls les items du catalogue sont réécrits : les autres (talents héroïques, formes chantantes) gardent leurs mots,
    // et le personnage d'essai ne les porte pas.
    const all = await listPacks(gm);
    const listed = all.filter(({ type, id, name }) => isListed(type, id, name));
    console.log(`Handbook : ${listed.length} items au catalogue sur ${all.length}`);
    const hero = await createHero(
      gm,
      listed.map(({ uuid }) => uuid),
    );
    await setVeils(gm, hero.uuid, [...VEIL_IDS]);
    // Des centaines d'items à préparer : on attend leur arrivée et leur réécriture, pas le repos des pages, qu'un
    // gestionnaire du Handbook ou du système peut ne pas rendre.
    await player.waitForFunction(
      async ({ uuid, count }) => (await fromUuid(uuid))?.items.size === count,
      { uuid: hero.uuid, count: hero.count },
      { timeout: 180_000 },
    );
    const exposedListed = async (page: Page) =>
      (await exposed(page, hero.uuid)).names
        .filter(({ type, id, name }) => isListed(type, id, name))
        .map(({ type, name }) => `${type} ${name}`);
    await expect.poll(() => exposedListed(player), { timeout: 120_000 }).toEqual([]);
    const hidden = await exposed(player, hero.uuid);
    expect(hidden.total, 'items et actions du Handbook').toBeGreaterThan(200);
    // Le témoin : chez le MJ, les mêmes items portent bien ces mots.
    expect((await exposedListed(gm)).length).toBeGreaterThan(20);
    // Les actions portées hors catalogue, pour le compte rendu.
    console.log(
      'actions portées hors catalogue avec un mot voilé :',
      JSON.stringify(hidden.names.map(({ type, name }) => `${type} ${name}`).sort()),
    );

    // Les textes que le catalogue ne connaît pas (contenu plus récent que lui), pour le compte rendu.
    const reviews = await gm.evaluate(
      async ({ uuid, id }) => {
        const actor = await fromUuid(uuid);
        return {
          version: game.modules.get(id).version,
          system: game.system.version,
          actor: actor.id,
        };
      },
      { uuid: hero.uuid, id: HANDBOOK },
    );
    testInfo.annotations.push({
      type: 'versions',
      description: `Handbook ${reviews.version}, cosmere-rpg ${reviews.system}, ${hidden.total} items`,
    });
    console.log(testInfo.annotations.at(-1)!.description);

    // La description de chaque Path Radiant est neutre tout entière : un passage que le Handbook aurait changé sans mot
    // voilé (histoire, conseil) se lirait encore.
    const paths = await player.evaluate(
      async (uuid) =>
        (await fromUuid(uuid)).items
          .filter((item: any) => item.type === 'path' && item.system.type === 'radiant')
          .map((item: any) => {
            const html = item.system.description.value;
            return new DOMParser().parseFromString(html, 'text/html').body.textContent!.trim();
          }),
      hero.uuid,
    );
    expect(paths.length).toBeGreaterThan(0);
    for (const text of paths) expect(text.startsWith(VEILED.path.description), text).toBe(true);

    // La fiche du personnage, puis l'arbre d'un Path Radiant.
    const sheet = await openActor(player);
    expect(await leaks(actorSheet(player))).toEqual([]);
    const radiant =
      hero.paths.find(({ type }: { type: string }) => type === 'radiant') ?? hero.paths[0]!;
    await sheet
      .locator(`[data-item-id="${radiant.id}"] .title, .path[data-id="${radiant.id}"] .title`)
      .first()
      .click();
    const path = itemSheet(player, radiant.id);
    await expect(path).toBeVisible();
    await showTab(path, 'talents');
    await expect(path.locator('canvas')).toHaveCount(0);
    expect(await leaks(path)).toEqual([]);
    await setVeils(gm, hero.uuid, ['stormlight', 'spren', 'radiant', 'philosophy', 'lore']);
    await expect(path.locator('canvas')).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => leaks(path)).toEqual([]);
  } finally {
    await fermerFenetres(gm);
    await gm.evaluate(async (name) => {
      await game.actors.getName(name)?.delete();
    }, HERO);
    await enableModules(gm, modules, false);
    await reload(player);
  }
});
