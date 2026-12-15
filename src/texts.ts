import { MODULE_ID } from './constants';
import type { Flagged } from './veils';

/** Les textes neutres que le joueur voit à la place de l'original. */
export const TEXT_KEYS = ['name', 'description', 'label', 'tree'] as const;
export type TextKey = (typeof TEXT_KEYS)[number];
export type TextOverrides = Partial<Record<TextKey, string>>;

/** Drapeau de l'acteur : la variante de ce personnage. Jamais écrit dans un item. */
export const TEXTS_FLAG = 'texts';

export function readTexts({ flags }: Flagged): TextOverrides {
  const stored = flags[MODULE_ID]?.[TEXTS_FLAG] as Record<string, unknown> | undefined;
  return Object.fromEntries(
    TEXT_KEYS.filter((key) => typeof stored?.[key] === 'string').map((key) => [key, stored![key]]),
  );
}

/** Un texte vidé revient au suivant : variante du personnage, puis réglage du monde, puis texte par défaut. */
export function resolveText(
  key: TextKey,
  actor: TextOverrides | undefined,
  world: TextOverrides,
  fallback: string,
): string {
  for (const source of [actor, world]) {
    const text = source?.[key]?.trim();
    if (text) return text;
  }
  return fallback;
}

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
