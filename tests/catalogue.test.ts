import { describe, expect, it } from 'vitest';
import { buildCatalogue, checkCatalogue, COMBINATIONS } from '../scripts/build-catalogue';
import bundled from '../src/catalogue.json';
import { RULES, SOURCES } from './e2e/catalogue';

describe('catalogue du banc', () => {
  it('aucune des 63 combinaisons ne montre un mot d’un voile baissé ; tous levés, c’est l’original', () => {
    expect(new Set(COMBINATIONS).size).toBe(63);
    expect(checkCatalogue(SOURCES, RULES, buildCatalogue(SOURCES, RULES))).toEqual([]);
  });

  it('le contrôle voit une règle qui manque', () => {
    const rules = { ...RULES, rules: RULES.rules.slice(0, 3) };
    expect(checkCatalogue(SOURCES, rules, buildCatalogue(SOURCES, rules))).not.toEqual([]);
  });
});

describe('catalogue livré', () => {
  it('ne contient que des empreintes, des positions et des textes neutres', () => {
    for (const key of [...bundled.items, ...Object.keys(bundled.blocks)]) {
      expect(key).toMatch(/^[0-9a-z]{6,11}$/);
    }
    const neutral = JSON.stringify(Object.values(bundled.blocks));
    expect(neutral).not.toMatch(/stormlight|spren|radiant|nahel|squire|\bideal|\boath/i);
  });
});
