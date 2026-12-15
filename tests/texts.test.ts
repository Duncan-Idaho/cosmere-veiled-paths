import { describe, expect, it } from 'vitest';
import { MODULE_ID } from '../src/constants';
import { escapeHtml, readTexts, resolveText } from '../src/texts';
import { readCovered, revealedVeils, stageVeils } from '../src/veils';
import { itemVeils, veilPrepared, type VeilableItem } from '../src/veil';

describe('textes neutres', () => {
  it('la variante du personnage l’emporte, un texte vidé revient au suivant', () => {
    expect(resolveText('name', { name: 'Mine' }, { name: 'World' }, 'Default')).toBe('Mine');
    expect(resolveText('name', { name: '  ' }, { name: 'World' }, 'Default')).toBe('World');
    expect(resolveText('name', {}, { name: '' }, 'Default')).toBe('Default');
    expect(resolveText('name', undefined, {}, 'Default')).toBe('Default');
  });

  it('se lisent sur le drapeau, et s’échappent', () => {
    expect(readTexts({ flags: { [MODULE_ID]: { texts: { name: 'A', tree: 3 } } } })).toEqual({
      name: 'A',
    });
    expect(escapeHtml('<b>"x"</b>')).not.toMatch(/[<>"]/);
  });
});

describe('révélation', () => {
  it('ne compte que les voiles levés', () => {
    expect(revealedVeils(stageVeils(1), stageVeils(2))).toEqual(['stormlight']);
    expect(revealedVeils(stageVeils(3), stageVeils(1))).toEqual([]);
    expect(revealedVeils(stageVeils(4), stageVeils(4))).toEqual([]);
  });
});

describe('item voilé au choix', () => {
  const flags = { [MODULE_ID]: { veils: stageVeils(1), covered: { i1: 'spren', i2: 'bogus' } } };
  const item = (id: string): VeilableItem => {
    const data = () => ({ name: 'Plain', system: { description: { value: 'Nothing' } } });
    return { id, ...data(), type: 'talent', _source: data(), actor: { flags } };
  };
  const words = { stormlight: ['stormlight'], spren: ['spren'], radiant: ['radiant'] };

  it('relève du voile choisi, sans mot à y trouver', () => {
    expect(readCovered({ flags })).toEqual({ i1: 'spren' });
    expect(itemVeils(item('i1'), words)).toEqual(['spren']);
    expect(itemVeils(item('i3'), words)).toEqual([]);
  });

  it('prend le nom et la description neutres', () => {
    const covered = item('i1');
    veilPrepared(covered, words, { name: 'N', description: 'D' });
    expect(covered.name).toBe('N');
    expect(covered.system.description?.value).toBe('D');
  });
});
