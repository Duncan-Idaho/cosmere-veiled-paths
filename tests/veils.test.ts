import { describe, expect, it } from 'vitest';
import { MODULE_ID } from '../src/constants';
import {
  isTreeOpen,
  isTreeSheetOpen,
  nextStage,
  parseWords,
  readVeils,
  stageOf,
  STAGES,
  stageVeils,
  VEILS,
  wordVeils,
  type VeilState,
} from '../src/veils';

const lowered = (state: VeilState) => VEILS.filter((veil) => state[veil]);
const flags = (veils: unknown) => ({ flags: { [MODULE_ID]: { veils } } });

describe('étapes', () => {
  it('suivent le tableau des décisions', () => {
    expect(STAGES.map((stage) => lowered(stageVeils(stage)))).toEqual([
      ['surges', 'stormlight', 'spren', 'radiant', 'philosophy', 'lore'],
      ['surges', 'spren', 'radiant', 'lore'],
      ['lore'],
      [],
    ]);
  });

  it('se déduisent de l’état, ou de rien quand un voile est réglé seul', () => {
    for (const stage of STAGES) expect(stageOf(stageVeils(stage))).toBe(stage);
    expect(stageOf({ ...stageVeils(1), spren: false })).toBeUndefined();
    expect(stageOf({ ...stageVeils(2), stormlight: true, philosophy: true })).toBe(1);
  });

  it('se proposent une à une, jamais sur un réglage voile par voile ni quand tout est révélé', () => {
    expect(STAGES.map((stage) => nextStage(stageVeils(stage)))).toEqual([2, 3, 4, undefined]);
    expect(nextStage({ ...stageVeils(1), spren: false })).toBeUndefined();
  });
});

describe('état enregistré', () => {
  it('ne baisse aucun voile sans drapeau, ni pour une valeur inattendue', () => {
    expect(lowered(readVeils({ flags: {} }))).toEqual([]);
    expect(lowered(readVeils(flags(undefined)))).toEqual([]);
    expect(lowered(readVeils(flags({ spren: 'yes', lore: 1, other: true })))).toEqual([]);
  });

  it('se relit tel qu’enregistré', () => {
    expect(readVeils(flags(stageVeils(2)))).toEqual(stageVeils(2));
  });
});

describe('liste de mots', () => {
  const words = { stormlight: ['stormlight'], spren: ['spren'], radiant: ['radiant', 'ideal'] };

  it('accepte virgules, lignes et espaces, et ignore les entrées vides', () => {
    expect(parseWords(' Stormlight, ,Living Light\nglow,')).toEqual([
      'stormlight',
      'living light',
      'glow',
    ]);
    expect(parseWords('')).toEqual([]);
  });

  it('range un texte sous chaque voile concerné', () => {
    expect(wordVeils('A lampspren drinks STORMLIGHT', words)).toEqual(['stormlight', 'spren']);
    expect(wordVeils('First Ideal', words)).toEqual(['radiant']);
    expect(wordVeils('A lamp', words)).toEqual([]);
    expect(wordVeils(null, words)).toEqual([]);
    expect(wordVeils('anything', { stormlight: [], spren: [], radiant: [] })).toEqual([]);
  });
});

describe('arbre de talents', () => {
  const state = (...down: (typeof VEILS)[number][]) =>
    Object.fromEntries(VEILS.map((veil) => [veil, down.includes(veil)])) as VeilState;

  it('s’ouvre de l’étape 3 à l’étape 4, jamais avant', () => {
    expect(STAGES.map((stage) => isTreeOpen(stageVeils(stage)))).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });

  it('voiles réglés un par un : seul Surges ferme l’arbre', () => {
    expect(isTreeOpen(state())).toBe(true);
    expect(isTreeOpen(state('stormlight', 'spren', 'radiant', 'philosophy', 'lore'))).toBe(true);
    expect(isTreeOpen(state('surges'))).toBe(false);
  });

  it('la fiche de l’arbre, non réécrite, attend aussi Stormlight, Spren et Radiant', () => {
    expect(isTreeSheetOpen(state('philosophy', 'lore'))).toBe(true);
    for (const veil of ['surges', 'stormlight', 'spren', 'radiant'] as const) {
      expect(isTreeSheetOpen(state(veil))).toBe(false);
    }
  });
});
