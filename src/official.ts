// Les textes d'origine d'un item, lus dans les compendiums des modules et du système installés. Ils ne servent qu'à
// départager un bloc inconnu : texte de module mis à jour, ou texte écrit par le MJ. Rien n'est lu sans un tel bloc.
import { plainBlock, type Block } from './blocks.ts';
import { blocksOf } from './fragments.ts';
import type { VeilableItem } from './veil.ts';

interface IndexEntry {
  _id: string;
  type: string;
  name: string;
  system?: { id?: string };
}
interface ItemPack {
  documentName: string;
  metadata: { packageType?: string };
  getIndex(options: { fields: string[] }): Promise<Iterable<IndexEntry>>;
  getDocument(id: string): Promise<VeilableItem | null>;
}

const known = new Map<string, ReadonlySet<string>>();
const pending = new Set<string>();
let started = false;
let notify: () => void = () => undefined;

const keyOf = ({ type, _source }: VeilableItem) =>
  `${type}:${_source.system.id || `=${_source.name}`}`;

async function load(key: string, item: VeilableItem): Promise<void> {
  const hashes = new Set<string>();
  const { id } = item._source.system;
  for (const pack of game.packs as unknown as Iterable<ItemPack>) {
    // Un compendium du monde porte les textes du MJ, pas ceux d'un module.
    if (pack.documentName !== 'Item' || pack.metadata.packageType === 'world') continue;
    try {
      for (const entry of await pack.getIndex({ fields: ['system.id'] })) {
        if (entry.type !== item.type) continue;
        if (id ? entry.system?.id !== id : entry.name !== item._source.name) continue;
        const original = (await pack.getDocument(entry._id))?._source;
        if (!original) continue;
        hashes.add(plainBlock(original.name).hash);
        const { value, short, chat } = original.system.description ?? {};
        for (const html of [value, short, chat]) {
          for (const { hash } of blocksOf(html ?? '')) hashes.add(hash);
        }
      }
    } catch (error) {
      console.warn('cosmere-veiled-paths | compendium not readable', error);
    }
  }
  known.set(key, hashes);
}

async function loadPending(items: Map<string, VeilableItem>): Promise<void> {
  for (const [key, item] of items) await load(key, item);
  notify();
}

let batch = new Map<string, VeilableItem>();

function request(key: string, item: VeilableItem): void {
  if (pending.has(key)) return;
  pending.add(key);
  if (!batch.size && started) queueMicrotask(flush);
  batch.set(key, item);
}

function flush(): void {
  const items = batch;
  batch = new Map();
  if (items.size) void loadPending(items);
}

/** Vrai ou faux une fois les compendiums lus ; `undefined` en attendant, et la lecture est demandée. */
export function isOfficial(item: VeilableItem, { hash }: Block): boolean | undefined {
  const key = keyOf(item);
  const hashes = known.get(key);
  if (!hashes) request(key, item);
  return hashes?.has(hash);
}

/** À `ready` : les compendiums se lisent ; `onLoaded` est appelé quand des réponses ont changé. */
export function startOfficial(onLoaded: () => void): void {
  notify = onLoaded;
  started = true;
  flush();
}
