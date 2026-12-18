import type { VeilableItem } from './veil';
import type { Flagged } from './veils';

// Ce que le module emploie des documents et fenêtres de Foundry et du système, dont les types ne sont pas publiés.

export interface Sheet {
  document: unknown;
  title: string;
  /** Éditeur de description ouvert dans la fiche d'un item (système). */
  updatingDescription?: boolean;
  proseDescHtml?: string;
  render(options?: object): unknown;
}
export interface SheetEffect {
  id: string;
  name: string;
  description: string;
  /** L'item ou l'acteur qui porte l'effet. */
  parent: unknown;
  apps: Record<string, Sheet>;
}
export type SheetItem = VeilableItem & {
  id: string;
  uuid: string;
  apps: Record<string, Sheet>;
  items?: Iterable<SheetItem>;
  effects: Iterable<SheetEffect>;
};
export type SheetActor = Flagged & {
  id: string;
  uuid: string;
  name: string;
  type: string;
  items: Iterable<SheetItem>;
  render(): unknown;
  reset(): void;
  isOwner: boolean;
  update(changes: object): Promise<unknown>;
};

/** Les items de l'acteur, et les actions portées par ces items. */
export function* allItems(items: Iterable<SheetItem>): Generator<SheetItem> {
  for (const item of items) {
    yield item;
    yield* allItems(item.items ?? []);
  }
}
