// Vocabulaire connu, pour ce que le catalogue ne reconnaît pas : un texte de module changé par une mise à jour, et les
// étiquettes du système ou des modules de règles. Des mots seulement, aucune phrase des livres.
import { compile, LETTERS, type Fragment, type Rule } from './fragments.ts';
import { WORD_VEILS, type Words } from './veils.ts';

const STEP = '(First|Second|Third|Fourth|Fifth) Ideal';

const VOCABULARY: readonly Rule[] = [
  ['S', /\bBreathe Stormlight/gi, 'Recharge Investiture'],
  ['S', /infused spheres?/gi, 'reserves'],
  ['S', /(?:\bthe )?Stormlight/gi, 'Investiture'],
  ['P', /Nahel bond/gi, 'magic'],
  ['P', /(?<=\b(?:your|their|his|her|its|my|our) )\w*spren\b/gi, 'magic'],
  ['P', /\ban? \w*spren\b/gi, 'a presence'],
  ['P', /\w*spren\b/gi, 'presence'],
  ['R', new RegExp(`Speak the ${STEP}`, 'g'), 'Take the $1 Step'],
  ['R', new RegExp(`speaking the ${STEP}`, 'g'), 'taking the $1 Step'],
  ['R', new RegExp(STEP, 'gi'), '$1 Step'],
  ['R', /squire/g, 'apprentice'],
  ['R', /Squire/g, 'Apprentice'],
  // `\s+` : un gabarit du système peut couper l'étiquette en deux lignes (type d'un Path sous cosmere-rpg 3.2.0).
  ['R', /Radiant\s+(path|order|Investiture)/gi, '$1'],
  ['R', /^Radiant$/g, 'Path'],
  ['R', /\bKnights? Radiant|\bRadiants\b/g, 'magic users'],
  ['R', / \(Radiant\)/g, ''],
  [
    'R',
    /\bRadiant\b(?! (?!(?:and|or|who|that|to|is|was|can|has|in|of|on|with|from|by|for|at|must|may)\b)[a-z])/g,
    'magic user',
  ],
  ['R', /\bRadiant\b/g, 'magical'],
];

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Les passages à remplacer dans un texte hors catalogue ; un mot ajouté par le MJ devient l'étiquette neutre. */
export function vocabularyFragments(text: string, words: Words, label: string): Fragment[] {
  const others = WORD_VEILS.flatMap((veil) =>
    words[veil].map((word): Rule => [
      LETTERS[veil],
      new RegExp(`[\\p{L}\\d]*${escapeRegExp(word)}[\\p{L}\\d]*`, 'giu'),
      label.replaceAll('$', ''),
    ]),
  );
  return compile(text, [...VOCABULARY, ...others]);
}
