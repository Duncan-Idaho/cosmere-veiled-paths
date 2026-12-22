import { isOfficial } from './official';
import { isVeiledReader } from './reader';
import { readWords, readWorldTexts } from './settings';
import { readTexts, resolveText, type TextKey } from './texts';
import type { Judge } from './veil';
import type { Flagged } from './veils';

/** Texte neutre d'un personnage : sa variante, puis le réglage du monde, puis le texte par défaut. */
export const neutralFor = (actor: Flagged | null, key: TextKey): string =>
  resolveText(
    key,
    actor ? readTexts(actor) : undefined,
    readWorldTexts(),
    game.i18n!.localize(`CVP.Neutral.${key[0]!.toUpperCase()}${key.slice(1)}`),
  );

/** De quoi juger les textes de ce personnage, dans le monde ouvert. */
export const judge = (actor: Flagged | null): Judge => ({
  words: readWords(),
  label: neutralFor(actor, 'label'),
  reader: isVeiledReader(),
  isOfficial,
});
