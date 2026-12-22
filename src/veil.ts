import { plainBlock, type Block } from './blocks.ts';
import { isListed, knownFragments } from './catalogue.ts';
import { blocksOf, fragmentVeils, rewriteHtml, rewriteText, type Fragment } from './fragments.ts';
import {
  isTreeOpen,
  isTreeSheetOpen,
  foundWords,
  readCovered,
  shownVeils,
  VEILS,
  WORD_VEILS,
  wordVeils,
  type Flagged,
  type Veil,
  type VeilState,
  type Words,
} from './veils.ts';
import { vocabularyFragments } from './vocabulary.ts';

const DESCRIPTIONS = ['value', 'short', 'chat'] as const;

type Descriptions = Partial<Record<(typeof DESCRIPTIONS)[number], string | null>>;

/** Ce que le voile lit et écrit sur un item ; `_source` n'est jamais écrit. */
export interface VeilableItem {
  readonly id?: string | null;
  name: string;
  type: string;
  system: { description?: Descriptions };
  readonly _source: {
    name: string;
    system: { id?: string | null; type?: string; description?: Descriptions };
  };
  readonly actor: Flagged | null;
}

export interface NeutralTexts {
  name: string;
  description: string;
  /** Description dont tous les passages sont cachés. */
  empty: string;
}

/** Ce qu'il faut pour juger un texte que le catalogue ne connaît pas. */
export interface Judge {
  words: Words;
  /** Remplace un mot ajouté par le MJ aux listes. */
  label: string;
  /** L'utilisateur est un lecteur voilé (`reader.ts`). */
  reader?: boolean;
  /**
   * Le bloc est-il celui d'un compendium de module ? `undefined` : pas encore lu ; il est alors traité comme tel, pour ne
   * rien montrer en attendant.
   */
  isOfficial(item: VeilableItem, block: Block): boolean | undefined;
}

/** Item du catalogue, reconnu par `type` + `system.id` (ou par son nom d'origine s'il n'a pas d'identifiant). */
export const isKnown = ({ type, _source }: VeilableItem): boolean =>
  isListed(type, _source.system.id, _source.name);

/** Voile que le MJ a choisi pour cet item, quels que soient ses textes. */
export function chosenVeil(item: VeilableItem): Veil | undefined {
  return item.actor && item.id ? readCovered(item.actor)[item.id] : undefined;
}

interface Passage {
  block: Block;
  fragments: readonly Fragment[];
  /** Absent du catalogue, et porteur d'un mot voilé : texte de module mis à jour, ou texte du MJ. */
  unknown?: 'official' | 'own';
}

function judge(item: VeilableItem, block: Block, { words, label, isOfficial }: Judge): Passage {
  const fragments = knownFragments(block);
  if (fragments) return { block, fragments };
  if (!wordVeils(block.text, words).length) return { block, fragments: [] };
  return isOfficial(item, block) === false
    ? { block, fragments: [], unknown: 'own' }
    : { block, fragments: vocabularyFragments(block.text, words, label), unknown: 'official' };
}

/** Les passages d'un item du catalogue, toujours lus dans l'original. Le nom d'un Path est toujours visible. */
function passages(item: VeilableItem, by: Judge): Passage[] {
  if (!isKnown(item)) return [];
  const { name, system } = item._source;
  const blocks = DESCRIPTIONS.flatMap((key) => blocksOf(system.description?.[key] ?? ''));
  if (item.type !== 'path') blocks.unshift(plainBlock(name));
  return blocks.map((block) => judge(item, block, by));
}

/** Voiles dont relève un item : ceux de ses passages, et celui que le MJ a choisi. */
export function itemVeils(item: VeilableItem, by: Judge): Veil[] {
  const found = new Set(passages(item, by).flatMap(({ fragments }) => fragmentVeils(fragments)));
  const chosen = chosenVeil(item);
  if (chosen) found.add(chosen);
  return VEILS.filter((veil) => found.has(veil));
}

/** Le joueur voit autre chose que l'original. */
export function isCovered(item: VeilableItem, by: Judge): boolean {
  if (!item.actor) return false;
  const state = shownVeils(item.actor, by.reader);
  return VEILS.some((veil) => state[veil]) && itemVeils(item, by).some((veil) => state[veil]);
}

/** Ce que le MJ doit relire dans un item : mots encore lisibles dans ses textes, textes de module inconnus. */
export interface Review {
  /** Mots d'un voile baissé que le joueur lit dans un texte du MJ. */
  words: string[];
  /** Un texte de module a changé : seul son vocabulaire est remplacé. */
  updated: boolean;
}

export function reviewOf(item: VeilableItem, by: Judge, state: VeilState): Review | undefined {
  if (!VEILS.some((veil) => state[veil])) return undefined;
  const chosen = chosenVeil(item);
  if (chosen && state[chosen]) return undefined;
  const words = new Set<string>();
  let updated = false;
  for (const { block, unknown } of passages(item, by)) {
    if (!unknown) continue;
    const found = WORD_VEILS.filter((veil) => state[veil]).flatMap((veil) =>
      foundWords(block.text, by.words[veil]),
    );
    if (unknown === 'own') for (const word of found) words.add(word);
    else if (found.length) updated ||= by.isOfficial(item, block) === true;
  }
  return words.size || updated ? { words: [...words], updated } : undefined;
}

/** Types d'item dont la fiche porte l'onglet Talents (`TalentsTabMixin` du système). */
export const TREE_TYPES = ['path', 'power'] as const;

/** Path ou pouvoir du catalogue, ou voilé à la main : son arbre suit les voiles. Les autres arbres ne changent pas. */
export const hasVeiledTree = (item: VeilableItem): boolean =>
  (TREE_TYPES as readonly string[]).includes(item.type) &&
  Boolean(item.actor) &&
  (isKnown(item) || chosenVeil(item) !== undefined);

/** L'arbre est fermé au joueur tant que le voile Surges est baissé. */
export const isTreeClosed = (item: VeilableItem): boolean =>
  hasVeiledTree(item) && !isTreeOpen(shownVeils(item.actor!));

/** Le lien vers la fiche de l'arbre est retiré au joueur : elle montre l'original. */
export const isTreeLinkHidden = (item: VeilableItem, reader = false): boolean =>
  hasVeiledTree(item) && !isTreeSheetOpen(shownVeils(item.actor!, reader));

/**
 * Réécrit les textes préparés selon les voiles baissés. À appeler après la préparation du système, qui tire
 * `system.id` du nom. Un item que le MJ a voilé à la main prend les textes génériques.
 */
export function veilPrepared(item: VeilableItem, by: Judge, texts: NeutralTexts): void {
  if (item.actor) {
    rewriteItem(item, shownVeils(item.actor, by.reader), by, texts, chosenVeil(item));
  }
}

/** Le nom d'origine tel que ces voiles le laissent lire, pour tout item (groupe d'un arbre compris). */
export function rewriteName(item: VeilableItem, state: VeilState, by: Judge): string {
  const { name } = item._source;
  return rewriteText(name, judge(item, plainBlock(name), by).fragments, state);
}

/** Réécrit un item pour cet état des voiles ; `chosen` : le voile que le MJ lui a choisi. */
export function rewriteItem(
  item: VeilableItem,
  state: VeilState,
  by: Judge,
  texts: NeutralTexts,
  chosen?: Veil,
): void {
  const { description } = item.system;
  if (chosen && state[chosen]) {
    item.name = texts.name;
    for (const key of DESCRIPTIONS) {
      if (description?.[key]) description[key] = texts.description;
    }
    return;
  }
  if (!isKnown(item)) return;
  const { name, system } = item._source;
  const fragmentsOf = (block: Block) => judge(item, block, by).fragments;
  if (item.type !== 'path') {
    const rewritten = rewriteName(item, state, by);
    if (rewritten !== name) item.name = rewritten;
  }
  if (!description) return;
  for (const key of DESCRIPTIONS) {
    const original = system.description?.[key];
    if (!original) continue;
    const rewritten = rewriteHtml(original, fragmentsOf, state);
    if (rewritten === original) continue;
    description[key] = blocksOf(rewritten).length ? rewritten : texts.empty;
  }
}

/** Retire d'une modification ce que le joueur voit réécrit : l'enregistrer effacerait l'original. */
export function dropVeiledChanges(changes: Record<string, unknown>): void {
  delete changes.name;
  const system = changes.system as Record<string, unknown> | undefined;
  if (system) delete system.description;
}
