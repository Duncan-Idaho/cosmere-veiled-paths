import { MODULE_ID, VEILED_FLAG } from './constants';

// Prototype (#4) : un seul voile, des textes et une liste de mots provisoires.

const SENSITIVE = /stormlight|spren|radiant/i;
const DESCRIPTIONS = ['value', 'short', 'chat'] as const;

type Descriptions = Partial<Record<(typeof DESCRIPTIONS)[number], string | null>>;

/** Ce que le voile lit et écrit sur un item ; `_source` n'est jamais écrit. */
export interface VeilableItem {
  name: string;
  type: string;
  system: { description?: Descriptions };
  readonly _source: { name: string; system: { description?: Descriptions } };
  readonly actor: { readonly flags: Record<string, Record<string, unknown> | undefined> } | null;
}

export interface NeutralTexts {
  name: string;
  description: string;
}

export const isSensitive = (text: string | null | undefined): boolean => SENSITIVE.test(text ?? '');

const sensitiveName = ({ _source }: VeilableItem) => isSensitive(_source.name);
const sensitiveDescription = ({ _source }: VeilableItem) =>
  DESCRIPTIONS.some((key) => isSensitive(_source.system.description?.[key]));

/** L'item est-il neutre à l'affichage ? Toujours jugé sur l'original, jamais sur les données préparées. */
export function isVeiled(item: VeilableItem, isGM: boolean): boolean {
  return (
    !isGM &&
    item.actor?.flags[MODULE_ID]?.[VEILED_FLAG] === true &&
    (sensitiveName(item) || sensitiveDescription(item))
  );
}

/** Remplace les textes préparés. À appeler après la préparation du système, qui tire `system.id` du nom. */
export function veilPrepared(item: VeilableItem, texts: NeutralTexts): void {
  if (sensitiveName(item)) item.name = texts.name;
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
