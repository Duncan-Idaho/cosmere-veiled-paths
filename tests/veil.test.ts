import { beforeAll, describe, expect, it } from 'vitest';
import { buildCatalogue } from '../scripts/build-catalogue';
import { addCatalogue } from '../src/catalogue';
import { MODULE_ID } from '../src/constants';
import {
  dropVeiledChanges,
  isCovered,
  isTreeClosed,
  itemVeils,
  reviewOf,
  veilPrepared,
  type Judge,
  type VeilableItem,
} from '../src/veil';
import { relabel } from '../src/sheets';
import { stageVeils, type VeilState } from '../src/veils';
import { RULES, SOURCES } from './e2e/catalogue';
import { ITEMS, itemHtml, VEILED, type ItemKey } from './e2e/content';
import { by } from './judge';

const texts = { name: 'Neutral', description: '<p>Neutral</p>', empty: '<p>More later</p>' };

beforeAll(() => addCatalogue(buildCatalogue(SOURCES, RULES)));

interface Options {
  veils?: VeilState;
  type?: string;
  id?: string;
  covered?: Record<string, string>;
}

function item(
  name: string,
  html: string,
  { veils = stageVeils(1), type = 'talent', id, covered = {} }: Options = {},
): VeilableItem {
  const data = () => ({ name, system: { id, description: { value: html, short: '' } } });
  return {
    id: 'i1',
    ...data(),
    type,
    _source: data(),
    actor: { flags: { [MODULE_ID]: { veils, covered } } },
  };
}

const known = (key: ItemKey, veils = stageVeils(1)) => {
  const { type, system } = SOURCES.find(({ name }) => name === ITEMS[key].name)!;
  return item(ITEMS[key].name, itemHtml(key), { type, id: system.id, veils });
};
const seen = (veilable: VeilableItem, judge: Judge = by) => {
  veilPrepared(veilable, judge, texts);
  return [veilable.name, veilable.system.description?.value];
};

describe('lecteur voilé (#42)', () => {
  const reader = { ...by, reader: true };

  it('lit neutre l’action d’un personnage non voilé, et elle seule relève de Stormlight', () => {
    expect(seen(known('breathe', stageVeils(4)), reader)).toEqual([
      VEILED.breathe.name,
      `<p>${VEILED.breathe.description}</p>`,
    ]);
    // Les autres voiles restent ceux du personnage.
    expect(seen(known('spark', stageVeils(4)), reader)[0]).toBe(ITEMS.spark.name);
    expect(isCovered(known('breathe', stageVeils(4)), reader)).toBe(true);
  });

  it('un autre lecteur garde le vrai nom', () => {
    expect(seen(known('breathe', stageVeils(4)))[0]).toBe(ITEMS.breathe.name);
  });
});

describe('étiquette composée par le gabarit', () => {
  // cosmere-rpg 3.2.0 met le type et le mot « Path » sur deux lignes.
  it('le type d’un Path se lit « Path », quel que soit le blanc entre les deux mots', () => {
    const label = '\n    Radiant \n\n    Path';
    const actor = { flags: { [MODULE_ID]: { veils: stageVeils(1) } } };
    expect(relabel(actor, by).text(label).trim()).toBe('Path');
  });
});

describe('reconnaissance', () => {
  it('par type et identifiant : un item hors catalogue n’est pas touché, même s’il dit un mot voilé', () => {
    const own = item('Spren Net', '<p>Catches a spren.</p>', { id: 'spren-net' });
    expect(itemVeils(own, by)).toEqual([]);
    expect(isCovered(own, by)).toBe(false);
    expect(seen(own)).toEqual(['Spren Net', '<p>Catches a spren.</p>']);
    expect(reviewOf(own, by, stageVeils(1))).toBeUndefined();
  });

  it('donne les voiles de ses passages', () => {
    expect(itemVeils(known('spark'), by)).toEqual(['spren', 'radiant']);
    expect(itemVeils(known('inhale'), by)).toEqual(['stormlight']);
    expect(itemVeils(known('path'), by)).toEqual(['spren', 'radiant', 'philosophy', 'lore']);
  });
});

describe('item réécrit', () => {
  it('passage par passage, selon les voiles baissés', () => {
    expect(seen(known('spark'))).toEqual([VEILED.spark.name, `<p>${VEILED.spark.description}</p>`]);
    expect(seen(known('spark', { ...stageVeils(4), spren: true }))).toEqual([
      ITEMS.spark.name,
      `<p>${VEILED.spark.description}</p>`,
    ]);
    expect(seen(known('spark', stageVeils(4)))).toEqual([ITEMS.spark.name, itemHtml('spark')]);
    expect(isCovered(known('spark', stageVeils(3)), by)).toBe(false);
  });

  it('remplace les données préparées, jamais _source, et se rejoue sans effet', () => {
    const veiled = known('spark');
    const source = structuredClone(veiled._source);
    expect(seen(veiled)).toEqual(seen(veiled));
    expect(veiled._source).toEqual(source);
  });

  it('Path : nom toujours visible, sections selon leur voile, texte générique quand tout est caché', () => {
    expect(seen(known('path'))).toEqual([ITEMS.path.name, texts.empty]);
    expect(seen(known('path', stageVeils(2)))[1]).toBe(
      '<h3>Lantern Philosophy</h3><p>Keep every lamp lit.</p>',
    );
    expect(seen(known('path', stageVeils(4)))[1]).toBe(itemHtml('path'));
  });

  it('voilé à la main : textes génériques tant que le voile choisi est baissé', () => {
    const make = (veils: VeilState) =>
      item('Pebble', '<p>A pebble.</p>', { veils, covered: { i1: 'lore' } });
    expect(seen(make(stageVeils(1)))).toEqual([texts.name, texts.description]);
    expect(seen(make(stageVeils(4)))).toEqual(['Pebble', '<p>A pebble.</p>']);
  });

  it('ne concerne pas un item hors d’un personnage', () => {
    expect(isCovered({ ...known('spark'), actor: null }, by)).toBe(false);
  });

  it('retire nom et description d’une modification, et rien d’autre', () => {
    const changes = { name: 'x', img: 'x', system: { level: 2, description: { value: 'x' } } };
    dropVeiledChanges(changes);
    expect(changes).toEqual({ img: 'x', system: { level: 2 } });
  });
});

describe('bloc inconnu', () => {
  const own = '<p>Ask your spren about Stormlight.</p>';
  const make = (veils = stageVeils(1)) =>
    item(ITEMS.goal.name, itemHtml('goal') + own, { type: 'goal', id: 'test-words', veils });
  const official = (answer: boolean | undefined): Judge => ({ ...by, isOfficial: () => answer });

  it('écrit par le MJ : intact, et ses mots encore voilés sont signalés', () => {
    expect(seen(make())[1]).toBe(`<p>${VEILED.goal.description}</p>${own}`);
    expect(reviewOf(make(), by, stageVeils(1))).toEqual({
      words: ['stormlight', 'spren'],
      updated: false,
    });
    expect(reviewOf(make(), by, stageVeils(2))?.words).toEqual(['spren']);
    expect(reviewOf(make(), by, stageVeils(4))).toBeUndefined();
  });

  it('venu du module : vocabulaire remplacé, et signalé', () => {
    expect(seen(make(), official(true))[1]).not.toMatch(/stormlight|spren/i);
    expect(reviewOf(make(), official(true), stageVeils(1))).toEqual({ words: [], updated: true });
  });

  it('pas encore départagé : rien de voilé ne se montre, et rien n’est signalé', () => {
    expect(seen(make(), official(undefined))[1]).not.toMatch(/stormlight|spren/i);
    expect(reviewOf(make(), official(undefined), stageVeils(1))).toBeUndefined();
  });

  it('un mot ajouté par le MJ devient l’étiquette neutre', () => {
    const judge = { ...official(true), words: { ...by.words, spren: ['spren', 'ask'] } };
    expect(seen(make(), judge)[1]).toContain('Unfamiliar');
  });
});

describe('arbre de talents', () => {
  it('fermé avant l’étape 3, ouvert ensuite, et suit chaque voile', () => {
    expect(
      [1, 2, 3, 4].map((stage) => isTreeClosed(known('path', stageVeils(stage as 1)))),
    ).toEqual([true, true, false, false]);
    expect(isTreeClosed(known('path', { ...stageVeils(4), surges: true }))).toBe(true);
    expect(isTreeClosed(known('lampcraft'))).toBe(true);
  });

  it('ne touche ni les Paths et pouvoirs hors catalogue, ni les autres items, ni un item hors personnage', () => {
    expect(isTreeClosed(item('Hunter', '', { type: 'path', id: 'hunter' }))).toBe(false);
    expect(isTreeClosed(item('Steelpush', '', { type: 'power', id: 'steel' }))).toBe(false);
    expect(isTreeClosed(known('spark'))).toBe(false);
    expect(isTreeClosed({ ...known('path'), actor: null })).toBe(false);
  });
});
