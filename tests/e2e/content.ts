// Monde du banc : règles et items fictifs, écrits pour lui. Aucun texte ni image des livres ou des modules payants.

export const MODULE_ID = 'cosmere-veiled-paths';
/** Module de règles fictif (`regles/`) : types, compétences et section d'actions que le système seul n'a pas. */
export const RULES_ID = 'cvp-e2e-rules';
export const WORLD = 'essai';
export const GM = 'Gamemaster';
export const PLAYER = 'Joueur e2e';
/** Un second joueur, propriétaire d'aucun personnage. */
export const BYSTANDER = 'Autre joueur e2e';
export const HERO = 'Test Wanderer';
export const OTHER_HERO = 'Second Wanderer';
export const PACK = 'cvp-e2e-items';

/** Textes neutres du prototype (lang/en.json). */
export const NEUTRAL_NAME = 'Something unfamiliar';
export const NEUTRAL_DESCRIPTION = 'You do not understand this yet.';

/** Ce qu'un joueur ne doit pas lire. */
export const SENSITIVE = /stormlight|spren|radiant/i;

export const ITEMS = {
  path: {
    name: 'Order of the Test Lantern',
    description: 'Lantern bearers are Radiant and walk with a spren.',
  },
  lampcraft: { name: 'Lampcraft', description: 'Spend Stormlight to brighten a lamp.' },
  wickbinding: { name: 'Wickbinding', description: 'A spren helps you tie two wicks together.' },
  flare: { name: 'Stormlight Flare', description: 'Burn Stormlight to dazzle a moth.' },
  inhale: { name: 'Inhale Stormlight', description: 'Draw Stormlight from a nearby lantern.' },
  spark: { name: 'Radiant Spark', description: 'Your spren lights a candle for you.' },
  flame: { name: 'Steady Flame', description: 'The candle no longer flickers near a spren.' },
  goal: { name: 'Speak the Radiant Test Words', description: 'Say the words to your spren.' },
} as const;
export type ItemKey = keyof typeof ITEMS;

/** Une instance de recette de l'humain (`…recette…`) n'est jamais effacée par un banc. */
export function assertInstanceName(name: string): void {
  if (/recette/i.test(name)) {
    throw new Error(`${name} : nom réservé à la recette de l'humain, en prendre un autre`);
  }
}

/** Les erreurs de console qui viennent du module (message ou pile qui le nomme). */
export function moduleErrors(errors: readonly string[], moduleId: string): string[] {
  return errors.filter((error) => error.includes(moduleId));
}
