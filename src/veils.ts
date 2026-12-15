import { MODULE_ID } from './constants';

/** Les quatre voiles, dans l'ordre d'affichage. */
export const VEILS = ['stormlight', 'spren', 'radiant', 'lore'] as const;
export type Veil = (typeof VEILS)[number];

/** `true` : voile baissé, le joueur ne voit pas. */
export type VeilState = Record<Veil, boolean>;

/** Drapeau de l'acteur : l'état des quatre voiles. L'étape n'est pas enregistrée, elle s'en déduit. */
export const VEILS_FLAG = 'veils';

export const STAGES = [1, 2, 3, 4] as const;
export type Stage = (typeof STAGES)[number];

/** Voiles baissés à chaque étape (tableau de CLAUDE.md). */
const PRESETS: Record<Stage, readonly Veil[]> = {
  1: ['stormlight', 'spren', 'radiant', 'lore'],
  2: ['spren', 'radiant', 'lore'],
  3: ['lore'],
  4: [],
};

const stateOf = (isLowered: (veil: Veil) => boolean) =>
  Object.fromEntries(VEILS.map((veil) => [veil, isLowered(veil)])) as VeilState;

export const stageVeils = (stage: Stage): VeilState =>
  stateOf((veil) => PRESETS[stage].includes(veil));

/** Documents porteurs de drapeaux ; un personnage jamais réglé n'a aucun voile baissé. */
export interface Flagged {
  readonly flags: Record<string, Record<string, unknown> | undefined>;
}

export function readVeils({ flags }: Flagged): VeilState {
  const stored = flags[MODULE_ID]?.[VEILS_FLAG] as Partial<VeilState> | undefined;
  return stateOf((veil) => stored?.[veil] === true);
}

/**
 * Voiles que l'étape 3 « Choosing talents » lève. Quand les voiles sont réglés un par un, « l'étape 3 est atteinte »
 * si tous ces voiles sont levés (peu importe le reste : le fond de l'ordre peut rester baissé, ou être levé, comme
 * à l'étape 4). Un seul d'entre eux rebaissé referme l'arbre.
 */
export const TREE_VEILS: readonly Veil[] = ['stormlight', 'spren', 'radiant'];

export const isTreeOpen = (state: VeilState): boolean => TREE_VEILS.every((veil) => !state[veil]);

/** Voiles qui passent de baissés à levés : ce que le joueur découvre. Baisser un voile ne révèle rien. */
export const revealedVeils = (before: VeilState, after: VeilState): Veil[] =>
  VEILS.filter((veil) => before[veil] && !after[veil]);

/** Drapeau de l'acteur : les autres items que le MJ voile, par identifiant d'item, avec le voile qui les couvre. */
export const COVERED_FLAG = 'covered';

export function readCovered({ flags }: Flagged): Record<string, Veil> {
  const stored = (flags[MODULE_ID]?.[COVERED_FLAG] ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(stored).filter(([, veil]) => VEILS.includes(veil as Veil)),
  ) as Record<string, Veil>;
}

/** L'étape dont l'état est exactement le préréglage ; sinon, rien : les voiles sont réglés un par un. */
export function stageOf(state: VeilState): Stage | undefined {
  return STAGES.find((stage) => {
    const preset = stageVeils(stage);
    return VEILS.every((veil) => preset[veil] === state[veil]);
  });
}

/** Étape à proposer quand le goal est atteint ; rien si tout est révélé ou réglé voile par voile. */
export function nextStage(state: VeilState): Stage | undefined {
  const stage = stageOf(state);
  return stage && STAGES.find((next) => next === stage + 1);
}

/** Voiles reconnus par leurs mots. Le fond de l'ordre, lui, se reconnaît au type de l'item. */
export const WORD_VEILS = ['stormlight', 'spren', 'radiant'] as const;
export type WordVeil = (typeof WORD_VEILS)[number];
export type Words = Record<WordVeil, readonly string[]>;

export const DEFAULT_WORDS: Record<WordVeil, string> = {
  stormlight: 'Stormlight',
  spren: 'spren',
  radiant: 'Radiant',
};

/** Liste saisie par le MJ, séparée par des virgules ou des retours à la ligne. */
export const parseWords = (text: string): string[] =>
  text
    .split(/[,\n]/)
    .map((word) => word.trim().toLowerCase())
    .filter(Boolean);

/** Voiles dont un mot se trouve dans le texte, même au milieu d'un mot, sans tenir compte de la casse. */
export function wordVeils(text: string | null | undefined, words: Words): WordVeil[] {
  const searched = (text ?? '').toLowerCase();
  return WORD_VEILS.filter((veil) => words[veil].some((word) => searched.includes(word)));
}
