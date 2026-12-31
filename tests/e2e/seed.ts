// Prépare le monde d'essai, par l'API de Foundry, depuis une session MJ.
import type { Page } from '@playwright/test';
import {
  BYSTANDER,
  CONNECTION,
  GROUP,
  HERO,
  itemHtml,
  ITEMS,
  OTHER_HERO,
  PACK,
  PLAYER,
  RULES_ID,
  type ItemKey,
} from './content';
import { settle } from './fixtures';
import { activerModules, attendrePret } from './kit/foundry.mjs';

/** Coche ou décoche des modules dans le monde, puis recharge. */
export async function enableModules(page: Page, ids: string[], active = true): Promise<void> {
  if (active) {
    await activerModules(page, ids);
    return;
  }
  await page.evaluate(async (modules) => {
    const configuration = { ...game.settings.get('core', 'moduleConfiguration') };
    for (const id of modules) configuration[id] = false;
    await game.settings.set('core', 'moduleConfiguration', configuration);
  }, ids);
  await page.reload();
  await attendrePret(page);
}

/** Le compendium des items fictifs ; les joueurs sont créés par la mise en place du kit. */
export async function seedWorld(page: Page): Promise<void> {
  await page.evaluate(
    async ({ packName, texts, groupName, connection }) => {
      if (game.packs.get(`world.${packName}`)) return;
      const pack = await foundry.documents.collections.CompendiumCollection.createCompendium({
        name: packName,
        label: 'Test items',
        type: 'Item',
      });
      const create = (key: keyof typeof texts, type: string, system: object, more: object = {}) =>
        Item.implementation.create(
          {
            name: texts[key].name,
            type,
            img: 'icons/svg/light.svg',
            system: { ...system, description: { value: texts[key].html } },
            ...more,
          },
          { pack: pack.collection },
        );

      const flare = {
        _id: foundry.utils.randomID(),
        name: texts.flare.name,
        type: 'action',
        img: 'icons/svg/light.svg',
        system: { description: { value: `<p>${texts.flare.description}</p>` } },
      };
      const lampcraft = await create(
        'lampcraft',
        'power',
        { id: 'lampcraft', type: 'surge' },
        { items: [flare] },
      );
      const wickbinding = await create('wickbinding', 'power', {
        id: 'wickbinding',
        type: 'surge',
      });
      const spark = await create(
        'spark',
        'talent',
        { id: 'spark' },
        {
          effects: [
            {
              name: 'Spren glow',
              img: 'icons/svg/light.svg',
              description: '<p>Radiant light surrounds you.</p>',
            },
          ],
        },
      );
      const flame = await create('flame', 'talent', { id: 'flame' });
      await create('inhale', 'action', { id: 'inhale' });
      await create('breathe', 'action', { id: 'breathe' });

      const glow = await create('glow', 'talent', { id: 'glow' });

      const [first, second, third, group, rule, need, words, friend, skill, power] = Array.from(
        { length: 10 },
        () => foundry.utils.randomID(),
      ) as [string, string, string, string, string, string, string, string, string, string];
      const goal = await create('goal', 'goal', {
        id: 'test-words',
        level: 0,
        events: {
          [rule]: {
            id: rule,
            description: 'Grant the Stormlight surges',
            order: 0,
            event: 'goal-complete',
            handler: {
              type: 'grant-items',
              items: [{ uuid: lampcraft.uuid }, { uuid: wickbinding.uuid }],
            },
          },
        },
      });
      const node = (id: string, talent: any, x: number, prerequisites: object) => ({
        id,
        type: 'talent',
        position: { x, y: 100 },
        size: { width: 60, height: 60 },
        uuid: talent.uuid,
        talentId: talent.system.id,
        prerequisites,
        connections: {},
      });
      // Un groupe : son titre se dessine dans l'arbre, et son talent a cinq sortes de prérequis.
      const inner = await Item.implementation.create(
        {
          name: groupName,
          type: 'talent_tree',
          system: {
            nodes: {
              [third]: {
                ...node(third, glow, 0, {
                  [need]: {
                    id: need,
                    type: 'talent',
                    managed: false,
                    talents: { spark: { id: 'spark', uuid: spark.uuid, label: texts.spark.name } },
                  },
                  [words]: {
                    id: words,
                    type: 'goal',
                    goals: {
                      'test-words': { id: 'test-words', uuid: goal.uuid, label: texts.goal.name },
                    },
                  },
                  [friend]: { id: friend, type: 'connection', description: connection },
                  // Prérequis en liste (cosmere-rpg 3.2) : une entrée suffit.
                  [skill]: {
                    id: skill,
                    type: 'skill',
                    skills: [
                      { key: 'ath', value: 1 },
                      { key: 'agi', value: 2 },
                    ],
                  },
                  [power]: {
                    id: power,
                    type: 'power',
                    powers: Object.fromEntries(
                      [lampcraft, wickbinding].map((surge: any) => [
                        surge.system.id,
                        { id: surge.system.id, uuid: surge.uuid, label: surge.name },
                      ]),
                    ),
                  },
                }),
                position: { x: 0, y: 0 },
              },
            },
          },
        },
        { pack: pack.collection },
      );
      const tree = await Item.implementation.create(
        {
          name: 'Test Lantern tree',
          type: 'talent_tree',
          system: {
            viewBounds: { x: 250, y: 150, width: 500, height: 300 },
            display: { width: 500, height: 300 },
            nodes: {
              [first]: node(first, spark, 100, {}),
              [second]: node(second, flame, 300, {
                [need]: {
                  id: need,
                  type: 'talent',
                  managed: false,
                  talents: { spark: { id: 'spark', uuid: spark.uuid, label: texts.spark.name } },
                },
              }),
              [group]: {
                id: group,
                type: 'tree',
                position: { x: 100, y: 230 },
                uuid: inner.uuid,
              },
            },
          },
        },
        { pack: pack.collection },
      );
      // Le pouvoir porte le même arbre : sa fiche a elle aussi un onglet Talents (`TalentsTabMixin`).
      await lampcraft.update({ 'system.talentTree': tree.uuid });
      await create('path', 'path', {
        id: 'test-radiant-lantern',
        type: 'radiant',
        talentTree: tree.uuid,
      });
    },
    {
      packName: PACK,
      groupName: GROUP,
      connection: CONNECTION,
      texts: Object.fromEntries(
        (Object.keys(ITEMS) as ItemKey[]).map((key) => [
          key,
          { ...ITEMS[key], html: itemHtml(key) },
        ]),
      ) as Record<ItemKey, { name: string; description: string; html: string }>,
    },
  );
}

export interface Hero {
  uuid: string;
  otherUuid: string;
  /** `_id` des items du personnage, par nom du banc. */
  items: Record<ItemKey, string>;
}

/** Refait les deux personnages du joueur ; `keys` : les items du premier, copiés du compendium. */
export async function resetHeroes(page: Page, keys: ItemKey[]): Promise<Hero> {
  const created = await page.evaluate(
    async ({ keys, texts, hero, otherHero, player, packName, rules }) => {
      await Actor.deleteDocuments(game.actors.map((actor: any) => actor.id));
      await ChatMessage.deleteDocuments(game.messages.map((message: any) => message.id));
      const ownership = { [game.users.getName(player).id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER };
      // Marque du banc : la remise à zéro du kit supprime ces personnages après l'essai.
      const flags = { world: { banc: 'essai' } };
      // Foundry ne rend pas forcément les documents créés dans l'ordre demandé : on les retrouve par leur nom.
      await Actor.implementation.create([
        { name: hero, type: 'character', ownership, flags },
        { name: otherHero, type: 'character', ownership, flags },
      ]);
      const actor = game.actors.getName(hero);
      const other = game.actors.getName(otherHero);
      const originals = await game.packs.get(`world.${packName}`).getDocuments();
      const data = keys.map((key) => {
        const item = originals.find(({ name }: any) => name === texts[key].name).toObject();
        if (key === 'inhale') item.flags[rules] = { light: true };
        return item;
      });
      await actor.createEmbeddedDocuments('Item', data);
      return {
        uuid: actor.uuid,
        otherUuid: other.uuid,
        items: Object.fromEntries(
          keys.map((key) => [key, actor.items.getName(texts[key].name).id]),
        ) as any,
      };
    },
    {
      keys,
      texts: ITEMS,
      hero: HERO,
      otherHero: OTHER_HERO,
      player: PLAYER,
      packName: PACK,
      rules: RULES_ID,
    },
  );
  // Le système relie ensuite les talents à leur Path : on attend que la page soit au repos.
  await settle(page);
  return created;
}

export const NEIGHBOUR = 'Unveiled Neighbour';

/** Un personnage non voilé du second joueur, que le premier peut observer. */
export const addNeighbour = (gm: Page): Promise<{ uuid: string; item: string }> =>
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

/** Joue une action d'un personnage, depuis cette page. */
export const use = (page: Page, uuid: string, id: string): Promise<void> =>
  page.evaluate(
    async ({ uuid, id }) => {
      const actor: any = await fromUuid(uuid);
      await actor.useItem(actor.items.get(id));
    },
    { uuid, id },
  );

/** Rend le compendium visible ou non aux joueurs, puis recharge le joueur : c'est ce qu'il lit en arrivant. */
export async function setPackVisible(gm: Page, player: Page, visible: boolean): Promise<void> {
  await gm.evaluate(
    async ({ packName, level }) => {
      await game.packs.get(`world.${packName}`).configure({
        ownership: { PLAYER: level, TRUSTED: 'INHERIT', ASSISTANT: 'OWNER', GAMEMASTER: 'OWNER' },
      });
    },
    { packName: PACK, level: visible ? 'OBSERVER' : 'NONE' },
  );
  await player.reload();
  await attendrePret(player);
}
