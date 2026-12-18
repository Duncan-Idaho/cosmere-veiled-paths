// Les items reconnus et leurs passages sensibles. `catalogue.json` ne contient aucun texte des livres : des empreintes,
// des positions et les textes neutres du module. Il est produit par `scripts/catalogue.ts`.
import { hashOf, type Block } from './blocks.ts';
import type { Fragment } from './fragments.ts';

export interface Catalogue {
  /** Empreintes des items reconnus (`itemKey`, `nameKey`). */
  items: readonly string[];
  /** Fragments d'un bloc, par empreinte de son texte. */
  blocks: Readonly<Record<string, readonly Fragment[]>>;
}

export const itemKey = (type: string, id: string): string => hashOf(`${type}:${id}`);
/** Pour les rares items sans identifiant propre (connexions, équipement). */
export const nameKey = (type: string, name: string): string => hashOf(`${type}=${name}`);

const items = new Set<string>();
const blocks = new Map<string, readonly Fragment[]>();

/** Ajoute un catalogue à ceux déjà connus (celui du module, celui d'un autre module de contenu). */
export function addCatalogue(catalogue: Catalogue): void {
  for (const key of catalogue.items) items.add(key);
  for (const [hash, fragments] of Object.entries(catalogue.blocks)) blocks.set(hash, fragments);
}

export const isListed = (type: string, id: string | null | undefined, name: string): boolean =>
  (id ? items.has(itemKey(type, id)) : false) || items.has(nameKey(type, name));

export const knownFragments = ({ hash }: Block): readonly Fragment[] | undefined =>
  blocks.get(hash);
