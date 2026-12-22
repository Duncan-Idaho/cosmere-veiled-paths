// Arbre de talents ouvert au joueur alors que d'autres voiles sont baissés. La vue du système lit l'arbre et ses items
// d'origine par `fromUuid`, hors de l'acteur : ses textes sont réécrits ici, sur le client du joueur seulement.
import { plainBlock } from './blocks.ts';
import type { SheetActor } from './documents.ts';
import type { Relabel } from './sheets.ts';
import { rewriteLabels } from './sheets.ts';
import { chosenVeil, rewriteItem, rewriteName, type Judge, type NeutralTexts } from './veil.ts';
import type { VeilableItem } from './veil.ts';
import { shownVeils, VEILS, wordVeils, type VeilState } from './veils.ts';
import { knownFragments } from './catalogue.ts';

export const TREE_VIEW = 'app-talent-tree-view';

interface Reference {
  uuid: string;
  label: string;
}
interface NodeData {
  uuid: string;
  prerequisites: Iterable<{ talents?: Iterable<Reference>; goals?: Iterable<Reference> }>;
}
interface NodeEvent {
  node: { data: NodeData };
}
/** Nœud dessiné ; seul un groupe (un arbre dans l'arbre) a un titre et des nœuds. */
interface CanvasNode {
  item?: VeilableItem;
  header?: { text: { text: string } };
  nodes?: CanvasNode[];
}
/** Ce que le module emploie de la vue de l'arbre (`TalentTreeViewComponent` du système). */
export interface TreeView {
  selector: string;
  element?: HTMLElement;
  params?: { contextActor?: SheetActor; parent?: VeilableItem };
  app: {
    world: {
      visible: boolean;
      removeAllListeners(event: string): void;
      on(event: string, listener: (event: NodeEvent) => void): void;
    };
  };
  canvasTree: { nodes?: CanvasNode[]; refresh(): Promise<void> };
  onMouseOverNode(event: NodeEvent): Promise<void>;
  onClickNode(event: NodeEvent): Promise<void>;
  renderCanvas(force?: boolean): Promise<void>;
}

/** De quoi réécrire pour ce personnage. */
export interface TreeRewriter {
  by: Judge;
  texts: NeutralTexts;
  labels: Relabel;
}

/** Comme l'anti-rebond du système : le premier appel passe, les suivants attendent un silence. */
function leading<T>(callback: (value: T) => void, delay = 300): (value: T) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (value) => {
    const first = timer === undefined;
    clearTimeout(timer);
    timer = setTimeout(() => (timer = undefined), delay);
    if (first) callback(value);
  };
}

/**
 * Le temps de `run`, l'item d'origine porte les textes que le joueur lirait sur sa fiche ; `_source` n'est pas touché,
 * un talent obtenu pendant ce temps garde donc l'original.
 */
async function withRewritten(
  item: VeilableItem,
  actor: SheetActor,
  { by, texts }: TreeRewriter,
  run: () => Promise<void>,
): Promise<void> {
  const { name } = item;
  const description = { ...item.system.description };
  const state = shownVeils(actor, by.reader);
  // Le personnage a peut-être déjà ce talent, voilé à la main par le MJ.
  const own = [...actor.items].find(
    ({ type, _source }) => type === item.type && _source.system.id === item._source.system.id,
  );
  rewriteItem(item, state, by, texts, own && chosenVeil(own));
  try {
    await run();
  } finally {
    item.name = name;
    if (item.system.description) Object.assign(item.system.description, description);
  }
}

/** Noms cités en prérequis, d'après l'original ; un nom écrit par le MJ reste tel quel. */
async function referenceNames(
  { prerequisites }: NodeData,
  state: VeilState,
  by: Judge,
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (const { talents, goals } of prerequisites) {
    for (const { uuid, label } of [...(talents ?? []), ...(goals ?? [])]) {
      // Le catalogue suffit presque toujours : on évite alors de charger l'item.
      if (knownFragments(plainBlock(label)) || !wordVeils(label, by.words).length) continue;
      const item = (await fromUuid(uuid)) as unknown as VeilableItem | null;
      if (item) names.set(item.name, rewriteName(item, state, by));
    }
  }
  return names;
}

/** Réécrit les titres des groupes ; vrai si un titre a changé. */
function rewriteTitles(nodes: readonly CanvasNode[], state: VeilState, by: Judge): boolean {
  let changed = false;
  for (const { item, header, nodes: inner } of nodes) {
    if (item && header) {
      const title = rewriteName(item, state, by);
      if (header.text.text !== title) {
        header.text.text = title;
        changed = true;
      }
    }
    if (rewriteTitles(inner ?? [], state, by)) changed = true;
  }
  return changed;
}

const anyLowered = (state: VeilState) => VEILS.some((veil) => state[veil]);

/**
 * À appeler dès que la vue existe, avant son premier dessin. Survol et obtention se suivent dans une file : chacun
 * change un moment les textes d'un item partagé.
 */
export function veilTreeView(
  view: TreeView,
  actor: SheetActor,
  rewriter: () => TreeRewriter,
): void {
  const { world } = view.app;
  let queue = Promise.resolve();
  const replace = (event: string, handle: (event: NodeEvent) => Promise<void>) => {
    world.removeAllListeners(event);
    world.on(
      event,
      leading((value) => {
        queue = queue
          .then(() => handle(value))
          .catch((error: unknown) => console.error('cosmere-veiled-paths | talent tree', error));
      }),
    );
  };
  const run = async (event: NodeEvent, original: () => Promise<void>) => {
    const item = (await fromUuid(event.node.data.uuid)) as unknown as VeilableItem | null;
    return item ? withRewritten(item, actor, rewriter(), original) : original();
  };

  replace('mouseover-node', async (event) => {
    const { by, labels } = rewriter();
    const state = shownVeils(actor, by.reader);
    if (!anyLowered(state)) return view.onMouseOverNode(event);
    const names = await referenceNames(event.node.data, state, by);
    await run(event, () => view.onMouseOverNode(event));
    // Le système vient d'afficher l'infobulle, et le navigateur ne l'a pas encore dessinée.
    const { element, tooltip } = game.tooltip as unknown as {
      element: HTMLElement | null;
      tooltip: HTMLElement;
    };
    if (!element || !view.element?.contains(element)) return;
    for (const prerequisites of tooltip.querySelectorAll('.prerequisites')) {
      rewriteLabels(prerequisites, {
        ...labels,
        text: (value) => names.get(value.trim()) ?? labels.text(value),
      });
    }
  });
  replace('click-node', (event) => run(event, () => view.onClickNode(event)));

  // Deux rafraîchissements à la fois dessinent chaque groupe deux fois (défaut du système) : l'un après l'autre.
  const refresh = view.canvasTree.refresh.bind(view.canvasTree);
  let refreshed = Promise.resolve();
  view.canvasTree.refresh = () => (refreshed = refreshed.then(refresh, refresh));

  // Le système pose les titres d'origine, puis attend ses images avant de dessiner : rien ne se voit d'ici là.
  world.visible = false;
  const renderCanvas = view.renderCanvas.bind(view);
  view.renderCanvas = async (force) => {
    const { by } = rewriter();
    const state = shownVeils(actor, by.reader);
    const changed = rewriteTitles(view.canvasTree.nodes ?? [], state, by);
    // Le cadre d'un groupe se mesure sur son titre.
    if (changed) await view.canvasTree.refresh();
    await renderCanvas(force || changed);
    world.visible = true;
  };
}
