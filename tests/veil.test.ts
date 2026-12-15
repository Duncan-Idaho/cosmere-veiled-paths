import { describe, expect, it } from 'vitest';
import { MODULE_ID, VEILED_FLAG } from '../src/constants';
import { dropVeiledChanges, isVeiled, veilPrepared, type VeilableItem } from '../src/veil';

const texts = { name: 'Neutral', description: '<p>Neutral</p>' };

function item(name: string, description: string, veiled: boolean): VeilableItem {
  const data = () => ({ name, system: { description: { value: description, short: '' } } });
  return {
    ...data(),
    type: 'talent',
    _source: data(),
    actor: { flags: { [MODULE_ID]: { [VEILED_FLAG]: veiled } } },
  };
}

describe('voile', () => {
  it('ne couvre que le joueur, un acteur voilé et un item sensible', () => {
    expect(isVeiled(item('Radiant Spark', '', true), false)).toBe(true);
    expect(isVeiled(item('Lampcraft', '<p>A spren.</p>', true), false)).toBe(true);
    expect(isVeiled(item('Radiant Spark', '', true), true)).toBe(false);
    expect(isVeiled(item('Radiant Spark', '', false), false)).toBe(false);
    expect(isVeiled(item('Lampcraft', '<p>A lamp.</p>', true), false)).toBe(false);
    expect(isVeiled({ ...item('Radiant Spark', '', true), actor: null }, false)).toBe(false);
  });

  it('remplace les données préparées, jamais _source, et se rejoue sans effet', () => {
    const veiled = item('Radiant Spark', '<p>A spren.</p>', true);
    const source = structuredClone(veiled._source);
    veilPrepared(veiled, texts);
    veilPrepared(veiled, texts);
    expect(veiled.name).toBe('Neutral');
    expect(veiled.system.description).toEqual({ value: '<p>Neutral</p>', short: '' });
    expect(veiled._source).toEqual(source);
    expect(isVeiled(veiled, false)).toBe(true);
  });

  it('garde un nom qui ne dit rien', () => {
    const veiled = item('Lampcraft', '<p>A spren.</p>', true);
    veilPrepared(veiled, texts);
    expect(veiled.name).toBe('Lampcraft');
  });

  it('retire nom, image et description d’une modification, et rien d’autre', () => {
    const changes = { name: 'x', img: 'x', system: { level: 2, description: { value: 'x' } } };
    dropVeiledChanges(changes);
    expect(changes).toEqual({ system: { level: 2 } });
  });
});
