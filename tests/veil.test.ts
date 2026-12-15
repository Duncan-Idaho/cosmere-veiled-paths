import { describe, expect, it } from 'vitest';
import { MODULE_ID } from '../src/constants';
import {
  dropVeiledChanges,
  isCovered,
  isTreeClosed,
  itemVeils,
  veilPrepared,
  type VeilableItem,
} from '../src/veil';
import { stageVeils, type VeilState } from '../src/veils';

const texts = { name: 'Neutral', description: '<p>Neutral</p>' };
const words = { stormlight: ['stormlight'], spren: ['spren'], radiant: ['radiant'] };

interface Options {
  veils?: VeilState;
  type?: string;
  subtype?: string;
}

function item(
  name: string,
  description: string,
  { veils = stageVeils(1), type = 'talent', subtype }: Options = {},
): VeilableItem {
  const data = () => ({
    name,
    system: { type: subtype, description: { value: description, short: '' } },
  });
  return { ...data(), type, _source: data(), actor: { flags: { [MODULE_ID]: { veils } } } };
}

describe('voiles d’un item', () => {
  it('viennent des mots du nom et du texte', () => {
    expect(itemVeils(item('Radiant Spark', '<p>A spren.</p>'), words)).toEqual([
      'spren',
      'radiant',
    ]);
    expect(itemVeils(item('Lampcraft', '<p>A lamp.</p>'), words)).toEqual([]);
  });

  it('viennent aussi du type : Radiant Path et surge, pas Path héroïque', () => {
    const path = (subtype: string) => item('Order', '', { type: 'path', subtype });
    expect(itemVeils(path('radiant'), words)).toEqual(['lore']);
    expect(itemVeils(path('heroic'), words)).toEqual([]);
    const power = (subtype: string) => item('Lampcraft', '', { type: 'power', subtype });
    expect(itemVeils(power('surge'), words)).toEqual(['stormlight']);
    expect(itemVeils(power('none'), words)).toEqual([]);
  });
});

describe('item neutre', () => {
  it('le reste tant que l’un de ses voiles est baissé', () => {
    const at = (stage: 1 | 2 | 3) =>
      isCovered(item('Flare', 'Stormlight and spren', { veils: stageVeils(stage) }), words);
    expect([at(1), at(2), at(3)]).toEqual([true, true, false]);
    const onlySpren = { ...stageVeils(4), spren: true };
    expect(isCovered(item('Radiant Spark', 'spren', { veils: onlySpren }), words)).toBe(true);
    expect(isCovered(item('Radiant Spark', '', { veils: onlySpren }), words)).toBe(false);
  });

  it('ne concerne ni un item sans rien à cacher, ni un item hors d’un personnage', () => {
    expect(isCovered(item('Lampcraft', 'A lamp'), words)).toBe(false);
    expect(isCovered({ ...item('Radiant Spark', ''), actor: null }, words)).toBe(false);
  });

  it('remplace les données préparées, jamais _source, et se rejoue sans effet', () => {
    const veiled = item('Radiant Spark', '<p>A spren.</p>');
    const source = structuredClone(veiled._source);
    veilPrepared(veiled, words, texts);
    veilPrepared(veiled, words, texts);
    expect(veiled.name).toBe('Neutral');
    expect(veiled.system.description).toEqual({ value: '<p>Neutral</p>', short: '' });
    expect(veiled._source).toEqual(source);
    expect(isCovered(veiled, words)).toBe(true);
  });

  it('garde un nom qui ne dit rien, et toujours celui de l’ordre', () => {
    const plain = item('Lampcraft', '<p>A spren.</p>');
    veilPrepared(plain, words, texts);
    expect(plain.name).toBe('Lampcraft');
    const path = item('Radiant Order', 'x', { type: 'path', subtype: 'radiant' });
    veilPrepared(path, words, texts);
    expect(path.name).toBe('Radiant Order');
    expect(path.system.description?.value).toBe(texts.description);
  });

  it('retire nom, image et description d’une modification, et rien d’autre', () => {
    const changes = { name: 'x', img: 'x', system: { level: 2, description: { value: 'x' } } };
    dropVeiledChanges(changes);
    expect(changes).toEqual({ system: { level: 2 } });
  });
});

describe('arbre de talents d’un Path', () => {
  const path = (veils: VeilState, subtype = 'radiant') =>
    item('Order', '', { type: 'path', subtype, veils });

  it('fermé avant l’étape 3, ouvert ensuite', () => {
    expect(isTreeClosed(path(stageVeils(1)), words)).toBe(true);
    expect(isTreeClosed(path(stageVeils(2)), words)).toBe(true);
    expect(isTreeClosed(path(stageVeils(3)), words)).toBe(false);
    expect(isTreeClosed(path(stageVeils(4)), words)).toBe(false);
  });

  it('suit chaque voile quand ils sont réglés un par un', () => {
    expect(isTreeClosed(path({ ...stageVeils(4), spren: true }), words)).toBe(true);
  });

  it('couvre aussi une surge, pas un pouvoir qu’aucun voile ne touche', () => {
    const surge = item('Order', '', { type: 'power', subtype: 'surge' });
    expect(isTreeClosed(surge, words)).toBe(true);
    expect(isTreeClosed(item('Knack', '', { type: 'power', subtype: 'none' }), words)).toBe(false);
  });

  it('ne touche ni les Paths héroïques, ni les autres items, ni un item hors personnage', () => {
    expect(isTreeClosed(path(stageVeils(1), 'heroic'), words)).toBe(false);
    expect(isTreeClosed(item('Order', '', { type: 'talent' }), words)).toBe(false);
    expect(isTreeClosed({ ...path(stageVeils(1)), actor: null }, words)).toBe(false);
  });
});
