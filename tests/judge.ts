import type { Judge } from '../src/veil';

/** Juge des essais : les mots d'origine, et aucun compendium de module. */
export const by: Judge = {
  words: { stormlight: ['stormlight'], spren: ['spren'], radiant: ['radiant'] },
  label: 'Unfamiliar',
  isOfficial: () => false,
};
