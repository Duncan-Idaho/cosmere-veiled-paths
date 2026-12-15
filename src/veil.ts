import {
  isTreeOpen,
  readCovered,
  readVeils,
  VEILS,
  wordVeils,
  type Flagged,
  type Veil,
  type Words,
} from './veils';

const DESCRIPTIONS = ['value', 'short', 'chat'] as const;

type Descriptions = Partial<Record<(typeof DESCRIPTIONS)[number], string | null>>;

/** Ce que le voile lit et écrit sur un item ; `_source` n'est jamais écrit. */
export interface VeilableItem {
  readonly id?: string | null;
  name: string;
  type: string;
  system: { description?: Descriptions };
  readonly _source: { name: string; system: { type?: string; description?: Descriptions } };
  readonly actor: Flagged | null;
}

export interface NeutralTexts {
  name: string;
  description: string;
}

/**
 * Voiles dont relève un item. Toujours jugé sur l'original, jamais sur les données préparées.
 * Le système ne connaît que les Paths `heroic` et les pouvoirs `none` : les autres types viennent des modules de
 * règles (Radiant Path, surge).
 */
export function itemVeils(item: VeilableItem, words: Words): Veil[] {
  const {
    type,
    _source: { name, system },
  } = item;
  const texts = [name, ...DESCRIPTIONS.map((key) => system.description?.[key] ?? '')];
  const found = new Set<Veil>(wordVeils(texts.join('\n'), words));
  if (type === 'path' && (system.type ?? 'heroic') !== 'heroic') found.add('lore');
  if (type === 'power' && (system.type ?? 'none') !== 'none') found.add('stormlight');
  const chosen = chosenVeil(item);
  if (chosen) found.add(chosen);
  return VEILS.filter((veil) => found.has(veil));
}

/** Voile que le MJ a choisi pour cet item, quels que soient ses mots. */
export function chosenVeil(item: VeilableItem): Veil | undefined {
  return item.actor && item.id ? readCovered(item.actor)[item.id] : undefined;
}

/** L'item reste neutre pour le joueur tant que l'un de ses voiles est baissé. */
export function isCovered(item: VeilableItem, words: Words): boolean {
  if (!item.actor) return false;
  const state = readVeils(item.actor);
  return VEILS.some((veil) => state[veil]) && itemVeils(item, words).some((veil) => state[veil]);
}

/** Types d'item dont la fiche porte l'onglet Talents (`TalentsTabMixin` du système). */
export const TREE_TYPES = ['path', 'power'] as const;

/**
 * L'arbre de talents d'un Path ou d'un pouvoir est fermé au joueur tant que l'étape 3 n'est pas atteinte
 * (`isTreeOpen`). Seuls les items qui relèvent d'un voile sont concernés : les autres arbres ne changent pas.
 */
export function isTreeClosed(item: VeilableItem, words: Words): boolean {
  if (!(TREE_TYPES as readonly string[]).includes(item.type) || !item.actor) return false;
  return !isTreeOpen(readVeils(item.actor)) && itemVeils(item, words).length > 0;
}

/** Remplace les textes préparés. À appeler après la préparation du système, qui tire `system.id` du nom. */
export function veilPrepared(item: VeilableItem, words: Words, texts: NeutralTexts): void {
  // Le nom de l'ordre est toujours visible.
  if (chosenVeil(item) || (item.type !== 'path' && wordVeils(item._source.name, words).length)) {
    item.name = texts.name;
  }
  const { description } = item.system;
  if (!description) return;
  for (const key of DESCRIPTIONS) if (description[key]) description[key] = texts.description;
}

/** Retire d'une modification ce que le joueur voit neutre : l'enregistrer effacerait l'original. */
export function dropVeiledChanges(changes: Record<string, unknown>): void {
  delete changes.name;
  delete changes.img;
  const system = changes.system as Record<string, unknown> | undefined;
  if (system) delete system.description;
}
