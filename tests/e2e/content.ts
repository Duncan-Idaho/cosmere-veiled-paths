// Monde du banc : règles et items fictifs, écrits pour lui. Aucun texte ni image des livres ou des modules payants.

export const MODULE_ID = 'cosmere-veiled-paths';
/** Module de règles fictif (`regles/`) : types, compétences et section d'actions que le système seul n'a pas. */
export const RULES_ID = 'cvp-e2e-rules';
/** Cosmere Advanced Encounters (fork) et son socle, servis par l'instance, dans l'ordre d'activation. */
export const ENCOUNTERS = ['cosmere-enhanced-system', 'cosmere-advanced-encounters'];
export const PLAYER = 'Joueur e2e';
/** Un second joueur, propriétaire d'aucun personnage. */
export const BYSTANDER = 'Autre joueur e2e';
export const HERO = 'Test Wanderer';
export const OTHER_HERO = 'Second Wanderer';
export const PACK = 'cvp-e2e-items';

/** Textes génériques (lang/en.json), pour un item que le MJ voile à la main. */
export const NEUTRAL_NAME = 'Something unfamiliar';
export const NEUTRAL_DESCRIPTION = 'You do not understand this yet.';

/** Ce qu'un joueur ne doit pas lire. */
export const SENSITIVE = /stormlight|spren|radiant/i;

export const ITEMS = {
  path: {
    name: 'Order of the Test Lantern',
    description: 'Lantern bearers are Radiant and walk with a spren.',
    more:
      '<h3>Lantern Philosophy</h3><p>Keep every lamp lit.</p>' +
      '<h3>Lampspren</h3><p>A lampspren hides in the wick.</p>',
  },
  lampcraft: { name: 'Lampcraft', description: 'Spend Stormlight to brighten a lamp.' },
  wickbinding: { name: 'Wickbinding', description: 'A spren helps you tie two wicks together.' },
  flare: { name: 'Stormlight Flare', description: 'Burn Stormlight to dazzle a moth.' },
  inhale: { name: 'Inhale Stormlight', description: 'Draw Stormlight from a nearby lantern.' },
  breathe: { name: 'Breathe Stormlight', description: 'Breathe Stormlight from a bright lamp.' },
  spark: { name: 'Radiant Spark', description: 'Your spren lights a candle for you.' },
  flame: { name: 'Steady Flame', description: 'The candle no longer flickers near a spren.' },
  glow: { name: 'Stormlight Glow', description: 'A spren polishes the lamp glass.' },
  goal: { name: 'Speak the Radiant Test Words', description: 'Say the words to your spren.' },
} as const;
export type ItemKey = keyof typeof ITEMS;

/** Groupe de l'arbre du banc, et prérequis en texte libre de son talent. */
export const GROUP = 'Lampspren Bond';
export const CONNECTION = 'A patient lampspren';

/** La description enregistrée d'un item du banc. */
export const itemHtml = (key: ItemKey): string =>
  `<p>${ITEMS[key].description}</p>${key === 'path' ? ITEMS.path.more : ''}`;

/** Ce que le joueur lit quand tous les voiles sont baissés (règles de `catalogue.ts`). */
export const VEILED = {
  inhale: { name: 'Refill the Lamp', description: 'Gather your strength.' },
  breathe: {
    name: 'Recharge Investiture',
    description: 'Recharge Investiture from a bright lamp.',
  },
  flare: { name: 'Bright Flare' },
  spark: { name: 'Bright Spark', description: 'A candle lights up for you.' },
  glow: { name: 'Investiture Glow', description: 'The lamp glass gleams.' },
  group: 'Core Talents',
  connection: 'A patient companion',
  goal: { name: 'Say the Test Words', description: 'Say the words.' },
  path: { description: 'There is more to this path than you know yet.' },
} as const;

/** Les erreurs de console qui viennent du module (message ou pile qui le nomme). */
export function moduleErrors(errors: readonly string[], moduleId: string): string[] {
  return errors.filter((error) => error.includes(moduleId));
}
