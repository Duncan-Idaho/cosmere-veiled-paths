import { itemVeils, type Judge, type VeilableItem } from './veil';
import { VEILS, type Veil, type VeilState } from './veils';

/** Scope et clé du drapeau que la macro posait sur chaque item caviardé. */
export const LEGACY_SCOPE = 'world';
export const LEGACY_KEY = 'caviarde';

export interface LegacyFlag {
  /** Nom d'origine. */
  nom: string;
  /** Nom neutre montré au joueur. */
  neutre: string;
  /** `true` : le joueur avait déjà la révélation. */
  revele: boolean;
}

export const readLegacyFlag = (value: unknown): LegacyFlag | undefined => {
  const { nom, neutre, revele } = (value ?? {}) as Partial<LegacyFlag>;
  if (typeof nom !== 'string' || !nom || typeof neutre !== 'string') return undefined;
  return typeof revele === 'boolean' ? { nom, neutre, revele } : undefined;
};

interface Block {
  revealed: boolean;
  inner: string;
}

/**
 * Les blocs `section.secret` de plus haut niveau d'une description. `undefined` si autre chose les accompagne
 * (texte, section ordinaire) ou si les balises ne se referment pas : la description n'est pas celle de la macro.
 */
export function secretBlocks(html: string): Block[] | undefined {
  const blocks: Block[] = [];
  const tag = /<(\/?)section\b[^>]*>/gi;
  let depth = 0;
  let open: { revealed: boolean; innerStart: number } | undefined;
  let outside = '';
  let cursor = 0;
  for (let match = tag.exec(html); match; match = tag.exec(html)) {
    const closing = match[1] === '/';
    if (depth === 0) {
      if (closing) return undefined;
      outside += html.slice(cursor, match.index);
      const classes = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(match[0]);
      const list = (classes?.[1] ?? classes?.[2] ?? '').split(/\s+/);
      if (!list.includes('secret')) return undefined;
      open = { revealed: list.includes('revealed'), innerStart: match.index + match[0].length };
    }
    depth += closing ? -1 : 1;
    if (depth < 0) return undefined;
    if (depth === 0 && open) {
      blocks.push({ revealed: open.revealed, inner: html.slice(open.innerStart, match.index) });
      cursor = match.index + match[0].length;
      open = undefined;
    }
  }
  if (depth !== 0) return undefined;
  outside += html.slice(cursor);
  return outside.replace(/<p>\s*<\/p>/gi, '').trim() ? undefined : blocks;
}

/**
 * Le contenu du bloc original : celui sans `revealed` si `revele` vaut `false`, celui avec s'il vaut `true`.
 * Exactement une paire, un bloc révélé et un non ; sinon `undefined`.
 */
export function originalOf(html: string, revele: boolean): string | undefined {
  const blocks = secretBlocks(html);
  if (blocks?.length !== 2 || blocks[0]!.revealed === blocks[1]!.revealed) return undefined;
  return blocks.find((block) => block.revealed === revele)?.inner;
}

/** Ce que le plan lit d'un item de personnage. */
export interface LegacyItem {
  id: string;
  type: string;
  /** Nom actuel (neutre). */
  name: string;
  /** `_source.system.id` : avec le type, ce qui fait reconnaître l'item. */
  identifier?: string | null;
  description: { value: string; short?: string | null; chat?: string | null };
  flag: unknown;
}

export type SkipReason = 'flag' | 'blocks' | 'no-veil';

export interface Migrated {
  id: string;
  name: string;
  /** Nom d'origine. */
  original: string;
  description: string;
  revealed: boolean;
  veils: Veil[];
  /** Révélée par la macro, mais un de ses voiles est baissé : le joueur la voit neutre, par prudence. */
  veiledAnyway: boolean;
}
export interface Skipped {
  id: string;
  name: string;
  reason: SkipReason;
}

export interface Plan {
  migrated: Migrated[];
  skipped: Skipped[];
  /** Voiles du personnage après la migration (jamais moins baissés qu'avant). */
  veils: VeilState;
  /** Voiles que la migration baisse en plus. */
  lowered: Veil[];
}

/**
 * Décide, sans rien écrire. Un item caviardé (`revele` faux) baisse ses voiles ; en cas de doute, voilé : un voile
 * baissé pour un item cache aussi ceux de ses semblables, même révélés par la macro. Un item caviardé qu'aucun voile
 * ne couvre reste tel quel (le retirer le montrerait) et se signale.
 */
export function planMigration(items: readonly LegacyItem[], by: Judge, current: VeilState): Plan {
  const candidates: Omit<Migrated, 'veiledAnyway'>[] = [];
  const skipped: Skipped[] = [];
  for (const item of items) {
    if (item.flag === undefined || item.flag === null) continue;
    const flag = readLegacyFlag(item.flag);
    // Au MJ, le nom d'origine quand le drapeau le donne : le nom actuel est celui de la macro.
    const label = flag?.nom ?? item.name;
    const skip = (reason: SkipReason) => skipped.push({ id: item.id, name: label, reason });
    if (!flag) {
      skip('flag');
      continue;
    }
    const description = originalOf(item.description.value, flag.revele);
    if (description === undefined) {
      skip('blocks');
      continue;
    }
    const original: VeilableItem = {
      name: flag.nom,
      type: item.type,
      system: {},
      _source: {
        name: flag.nom,
        system: { id: item.identifier, description: { ...item.description, value: description } },
      },
      actor: null,
    };
    const veils = itemVeils(original, by);
    if (!flag.revele && !veils.length) {
      skip('no-veil');
      continue;
    }
    candidates.push({
      id: item.id,
      name: item.name,
      original: flag.nom,
      description,
      revealed: flag.revele,
      veils,
    });
  }

  const lowered = VEILS.filter(
    (veil) =>
      !current[veil] && candidates.some(({ revealed, veils }) => !revealed && veils.includes(veil)),
  );
  const veils = { ...current, ...Object.fromEntries(lowered.map((veil) => [veil, true])) };
  const migrated = candidates.map((candidate) => ({
    ...candidate,
    veiledAnyway: candidate.revealed && candidate.veils.some((veil) => veils[veil]),
  }));
  return { migrated, skipped, veils, lowered };
}
