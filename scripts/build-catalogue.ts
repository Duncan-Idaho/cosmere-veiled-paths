// Construit le catalogue : empreintes de blocs, positions, textes neutres. Les règles et les textes d'origine viennent
// d'ailleurs (`catalogue.ts` pour les modules installés, le banc pour ses items fictifs) et n'entrent pas dans le résultat.
import { parseBlocks, plainBlock } from '../src/blocks.ts';
import { itemKey, nameKey, type Catalogue } from '../src/catalogue.ts';
import {
  compile,
  LETTERS,
  rewriteHtml,
  rewriteText,
  type Fragment,
  type Rule,
} from '../src/fragments.ts';
import { VEILS, type VeilState } from '../src/veils.ts';

export interface SourceItem {
  name: string;
  type: string;
  system: { id?: string; type?: string; description?: Record<string, string | null | undefined> };
}

export interface CatalogueRules {
  /** Comment reconnaître cet item : par `type` + `system.id`, par son nom (il n'a pas d'identifiant), ou hors catalogue. */
  select(item: SourceItem): 'id' | 'name' | undefined;
  /** Règles ordonnées, sur le texte lisible d'un bloc (un lien s'écrit « étiquette »). */
  rules: readonly Rule[];
  /** Voiles (lettres) d'une section entière de la description d'un Path, d'après son titre ; `''` avant le premier. */
  section?(heading: string, previous: string): string;
  /** Ce qu'aucun texte ne doit plus montrer quand le voile est baissé, par lettre. */
  forbidden: Record<string, RegExp>;
  /** Interdits supplémentaires dans la description d'un Path : un bloc qui les garde est caché en entier. */
  pathForbidden?: Record<string, RegExp>;
  /** Mots permis malgré `forbidden` (la monnaie, par exemple). */
  allowed?: RegExp;
  /** Textes hors des items (infobulles des conditions, prérequis d'un arbre). */
  extraTexts?: readonly string[];
}

const DESCRIPTIONS = ['value', 'short', 'chat'] as const;

const stateOf = (letters: string): VeilState =>
  Object.fromEntries(
    VEILS.map((veil) => [veil, letters.includes(LETTERS[veil])]),
  ) as unknown as VeilState;

/** Les 63 façons de baisser au moins un voile. */
const LETTERS_IN_ORDER = VEILS.map((veil) => LETTERS[veil]);
export const COMBINATIONS: string[] = Array.from({ length: 63 }, (_, i) =>
  LETTERS_IN_ORDER.filter((_letter, bit) => ((i + 1) >> bit) & 1).join(''),
);

/** Titres d'un texte HTML, tels que `parseBlocks` les lit. */
const headingsOf = (html: string): Set<string> =>
  new Set(
    [...html.matchAll(/<(h[1-6])\b[^>]*>[\s\S]*?<\/\1>/gi)].flatMap(([heading]) =>
      parseBlocks(heading).map(({ text }) => text),
    ),
  );

export function buildCatalogue(items: Iterable<SourceItem>, config: CatalogueRules): Catalogue {
  const keys = new Set<string>();
  const blocks: Record<string, readonly Fragment[]> = {};
  const shows = (text: string, pattern: RegExp) =>
    pattern.test(config.allowed ? text.replaceAll(config.allowed, '') : text);

  const addBlock = (text: string, hash: string, section = '', path = false) => {
    if (blocks[hash]) return;
    const fragments = compile(text, config.rules);
    let letters = section;
    if (path) {
      for (const [letter, pattern] of Object.entries({
        ...config.forbidden,
        ...config.pathForbidden,
      })) {
        if (
          !letters.includes(letter) &&
          shows(rewriteText(text, fragments, stateOf(letter)), pattern)
        ) {
          letters += letter;
        }
      }
    }
    const all = letters
      ? [
          [letters, 0, text.length, ''] as const,
          ...fragments.filter(([veils]) => ![...veils].every((letter) => letters.includes(letter))),
        ]
      : fragments;
    if (all.length) blocks[hash] = all;
  };

  for (const item of items) {
    const by = config.select(item);
    if (!by) continue;
    keys.add(by === 'id' ? itemKey(item.type, item.system.id!) : nameKey(item.type, item.name));
    if (item.type !== 'path') {
      const { text, hash } = plainBlock(item.name);
      addBlock(text, hash);
    }
    for (const field of DESCRIPTIONS) {
      const html = item.system.description?.[field];
      if (!html) continue;
      const path = item.type === 'path' && Boolean(config.section);
      const headings = path ? headingsOf(html) : undefined;
      let section = path ? config.section!('', '') : '';
      for (const { text, hash } of parseBlocks(html)) {
        if (headings?.has(text)) section = config.section!(text, section);
        addBlock(text, hash, section, path);
      }
    }
  }
  for (const html of config.extraTexts ?? []) {
    for (const { text, hash } of parseBlocks(html)) addBlock(text, hash);
  }
  const sorted = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));
  return { items: [...keys].sort(), blocks: sorted(blocks) };
}

/** Contrôle : chaque combinaison de voiles baissés, puis tous levés. Rend les anomalies. */
export function checkCatalogue(
  items: Iterable<SourceItem>,
  config: CatalogueRules,
  catalogue: Catalogue,
): string[] {
  const problems = new Set<string>();
  const texts = new Map<string, { label: string; html: boolean; path: boolean }>();
  for (const item of items) {
    if (!config.select(item)) continue;
    if (item.type !== 'path') texts.set(item.name, { label: item.name, html: false, path: false });
    for (const field of DESCRIPTIONS) {
      const html = item.system.description?.[field];
      if (html)
        texts.set(html, { label: `${item.name}.${field}`, html: true, path: item.type === 'path' });
    }
  }
  for (const html of config.extraTexts ?? []) {
    texts.set(html, { label: 'extra', html: true, path: false });
  }
  const tags = (html: string) => html.match(/<\/?[a-z][a-z0-9]*/gi) ?? [];
  for (const [source, { label, html, path }] of texts) {
    const rewrite = (letters: string) =>
      html
        ? rewriteHtml(source, ({ hash }) => catalogue.blocks[hash], stateOf(letters))
        : rewriteText(source, catalogue.blocks[plainBlock(source).hash] ?? [], stateOf(letters));
    if (rewrite('') !== source) problems.add(`${label} : original altéré, voiles levés`);
    for (const letters of COMBINATIONS) {
      const result = rewrite(letters);
      const lines = html ? parseBlocks(result).map(({ text }) => text) : [result];
      for (const letter of letters) {
        const patterns = [
          config.forbidden[letter],
          path ? config.pathForbidden?.[letter] : undefined,
        ];
        for (const pattern of patterns) {
          if (!pattern) continue;
          for (const line of lines) {
            const shown = config.allowed ? line.replaceAll(config.allowed, '') : line;
            const found = pattern.exec(shown);
            if (found) {
              const around = shown.slice(Math.max(0, found.index - 50), found.index + 50);
              problems.add(`${letter} ${label} : ${around}`);
            }
          }
        }
      }
      if (html) {
        const opened: string[] = [];
        for (const tag of tags(result)) {
          if (/^<(?:hr|br|img|wbr)$/i.test(tag)) continue;
          if (!tag.startsWith('</')) opened.push(tag.slice(1));
          else if (opened.pop() !== tag.slice(2)) {
            problems.add(`${label} : balises mal fermées (${letters})`);
            break;
          }
        }
        if (/@\w+\[[^\]]*\]\{[^}]*(?:<|$)/.test(result)) {
          problems.add(`${label} : lien coupé (${letters})`);
        }
      }
    }
  }
  return [...problems];
}
