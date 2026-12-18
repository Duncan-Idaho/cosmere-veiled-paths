// Passages d'un bloc, chacun avec ses voiles et son texte neutre. Un fragment est remplacé tant que l'un de ses voiles
// est baissé, et redevient l'original quand tous sont levés, dans n'importe quel ordre.
import { parseBlocks, unbalancedTags, type Block } from './blocks.ts';
import { VEILS, type Veil, type VeilState } from './veils.ts';

/** Une lettre par voile, pour un catalogue compact. */
export const LETTERS: Record<Veil, string> = {
  surges: 'G',
  stormlight: 'S',
  spren: 'P',
  radiant: 'R',
  philosophy: 'H',
  lore: 'L',
};

/** Début, fin (dans le texte du bloc) et texte neutre. */
export type Piece = readonly [start: number, end: number, text: string];

/**
 * Voiles (lettres), début, fin, puis le texte neutre ou des morceaux, quand une partie du passage est gardée (un
 * symbole d'action, un nombre).
 */
export type Fragment = readonly [
  veils: string,
  start: number,
  end: number,
  text: string | readonly Piece[],
];

/** Voiles, motif, remplacement ; `$1` garde à sa place ce que le motif a capturé. */
export type Rule = readonly [veils: string, pattern: RegExp, replacement: string];

const covers = (letters: string, other: string) => [...other].every((l) => letters.includes(l));
const overlaps = (a: readonly [number, number], b: readonly [number, number]) =>
  a[0] < b[1] && b[0] < a[1];

/**
 * Les fragments d'un texte, d'après des règles ordonnées : la première qui prend un passage l'emporte. Deux fragments
 * ne se recouvrent que si leurs voiles diffèrent ; `active` choisit alors, dans le même ordre.
 */
export function compile(text: string, rules: readonly Rule[]): Fragment[] {
  const fragments: Fragment[] = [];
  for (const [veils, pattern, replacement] of rules) {
    const regex = new RegExp(pattern.source, [...new Set(`${pattern.flags}gd`)].join(''));
    for (const match of text.matchAll(regex)) {
      const start = match.index;
      const end = start + match[0].length;
      if (start === end) continue;
      if (fragments.some(([v, s, e]) => covers(v, veils) && overlaps([s, e], [start, end]))) {
        continue;
      }
      const pieces: Piece[] = [];
      let cursor = start;
      const parts = replacement.split(/\$(\d)/);
      for (let i = 0; i < parts.length; i += 2) {
        const group = parts[i + 1] ? match.indices?.[Number(parts[i + 1])] : undefined;
        const stop = group?.[0] ?? (i + 1 < parts.length ? cursor : end);
        if (stop > cursor || parts[i]) pieces.push([cursor, stop, parts[i]!]);
        cursor = group?.[1] ?? cursor;
      }
      const whole = pieces.length === 1 && pieces[0]![0] === start && pieces[0]![1] === end;
      fragments.push([veils, start, end, whole ? pieces[0]![2] : pieces]);
    }
  }
  return fragments;
}

/** Les morceaux à remplacer pour ces voiles, dans l'ordre du texte. */
function active(fragments: readonly Fragment[], state: VeilState): Piece[] {
  const lowered = VEILS.filter((veil) => state[veil])
    .map((veil) => LETTERS[veil])
    .join('');
  const taken: [number, number][] = [];
  const pieces: Piece[] = [];
  for (const [veils, start, end, text] of fragments) {
    if (![...veils].some((letter) => lowered.includes(letter))) continue;
    if (taken.some((span) => overlaps(span, [start, end]))) continue;
    taken.push([start, end]);
    if (typeof text === 'string') pieces.push([start, end, text]);
    else pieces.push(...text);
  }
  return pieces.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** Les voiles dont relève au moins un fragment. */
export const fragmentVeils = (fragments: readonly Fragment[]): Veil[] =>
  VEILS.filter((veil) => fragments.some(([veils]) => veils.includes(LETTERS[veil])));

/** Un texte sans balise (nom, ou texte lisible d'un bloc) tel que ces voiles le laissent voir. */
export function rewriteText(
  text: string,
  fragments: readonly Fragment[],
  state: VeilState,
): string {
  let result = '';
  let cursor = 0;
  for (const [start, end, replacement] of active(fragments, state)) {
    result += text.slice(cursor, start) + replacement;
    cursor = end;
  }
  return result + text.slice(cursor);
}

const escapeText = (text: string) => text.replace(/[&<>]/g, (char) => `&#${char.charCodeAt(0)};`);

/** Marque d'un bloc vidé : sa balise, et les listes ou encadrés qui ne contiennent plus rien, partent avec lui. */
const EMPTIED = '\u0000';
const EMPTY_ELEMENT = new RegExp(
  `<([a-z][a-z0-9]*)\\b[^>]*>\\s*${EMPTIED}[${EMPTIED}\\s]*</\\1>`,
  'gi',
);

/** Les blocs d'un texte HTML, gardés : un même texte se prépare à chaque changement du personnage. */
const parsed = new Map<string, Block[]>();
export function blocksOf(html: string): Block[] {
  const known = parsed.get(html);
  if (known) return known;
  if (parsed.size > 2000) parsed.clear();
  const blocks = parseBlocks(html);
  parsed.set(html, blocks);
  return blocks;
}

/**
 * Réécrit un texte HTML, bloc par bloc. Les liens, jets et symboles hors des passages remplacés ne bougent pas ; sans
 * fragment actif, le texte rendu est exactement celui reçu.
 */
export function rewriteHtml(
  html: string,
  fragmentsOf: (block: Block) => readonly Fragment[] | undefined,
  state: VeilState,
): string {
  let result = '';
  let cursor = 0;
  let emptied = false;
  for (const block of blocksOf(html)) {
    const fragments = fragmentsOf(block);
    if (!fragments?.length) continue;
    const pieces = active(fragments, state);
    if (!pieces.length) continue;
    for (const [from, to, text] of pieces) {
      const start = from < block.text.length ? block.starts[from]! : block.ends.at(-1)!;
      const end = to > from ? block.ends[to - 1]! : start;
      result += html.slice(cursor, start) + escapeText(text);
      result += unbalancedTags(html.slice(start, end));
      cursor = end;
    }
    if (!rewriteText(block.text, fragments, state).trim()) {
      result += EMPTIED;
      emptied = true;
    }
  }
  result += html.slice(cursor);
  if (!emptied) return result;
  for (let before = ''; before !== result;) {
    before = result;
    result = result.replace(EMPTY_ELEMENT, EMPTIED);
  }
  return result.replaceAll(EMPTIED, '');
}
