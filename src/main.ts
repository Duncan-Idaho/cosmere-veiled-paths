import { MODULE_ID } from './constants';
import { allItems, type Sheet, type SheetActor, type SheetItem } from './documents';
import { VeilPanel } from './panel';
import { proposeNextStage, type Goal } from './proposal';
import { readWords, registerWords } from './settings';
import {
  lockItemSheet,
  markSections,
  markVeiled,
  refreshCard,
  neutraliseLabels,
  neutraliseTreeTab,
} from './sheets';
import {
  dropVeiledChanges,
  isCovered,
  isTreeClosed,
  veilPrepared,
  type VeilableItem,
} from './veil';
import { readVeils, VEILS, wordVeils, type Flagged } from './veils';

const isGM = () => game.user?.isGM ?? true;
const veiled = (item: VeilableItem) => !isGM() && isCovered(item, readWords());
const treeClosed = (item: VeilableItem) => !isGM() && isTreeClosed(item, readWords());
const neutral = (key: string) => game.i18n!.localize(`CVP.Neutral.${key}`);
const text = (key: string) => game.i18n!.localize(`CVP.${key}`);

/** Un texte est sensible quand il contient un mot d'un voile baissé de ce personnage. */
function sensitiveFor(actor: Flagged): (text: string | null | undefined) => boolean {
  const state = readVeils(actor);
  const words = readWords();
  return (value) => wordVeils(value, words).some((veil) => state[veil]);
}

// Foundry rend la fiche de l'acteur modifié, pas celles de ses items.
function renderItemSheets(actor: SheetActor): void {
  for (const item of allItems(actor.items)) {
    for (const app of Object.values(item.apps)) {
      // L'éditeur ouvert porte l'original : on le ferme avant qu'il ne reste affiché.
      if (veiled(item) && app.updatingDescription) {
        app.updatingDescription = false;
        app.proseDescHtml = '';
      }
      // Le titre d'une fenêtre ouverte ne suit que si on le donne.
      app.render({ window: { title: app.title } });
    }
  }
}

/** Liste de mots modifiée : les textes du joueur se préparent à nouveau, les panneaux du MJ se relisent. */
function onWordsChanged(): void {
  if (isGM()) {
    for (const app of foundry.applications.instances.values()) {
      if (app instanceof VeilPanel) void app.render();
    }
    return;
  }
  for (const actor of game.actors as unknown as Iterable<SheetActor>) {
    const state = readVeils(actor);
    if (!VEILS.some((veil) => state[veil])) continue;
    actor.reset();
    actor.render();
    renderItemSheets(actor);
  }
}

/** Voiles baissés de l'un des personnages du joueur : ce que le joueur ne doit pas lire dans une fenêtre sans acteur. */
function sensitiveForUser(): (text: string | null | undefined) => boolean {
  const words = readWords();
  const lowered = new Set<string>();
  for (const actor of game.actors as unknown as Iterable<SheetActor>) {
    if (!(actor as unknown as { isOwner: boolean }).isOwner) continue;
    const state = readVeils(actor);
    for (const veil of VEILS) if (state[veil]) lowered.add(veil);
  }
  return (value) => wordVeils(value, words).some((veil) => lowered.has(veil));
}

interface Message {
  speakerActor: SheetActor | null;
  getFlag(scope: string, key: string): unknown;
  renderHTML(options?: object): Promise<HTMLElement>;
}

// Les cartes enregistrent le texte de leur auteur : le joueur voit le neutre à l'affichage, quel que soit l'auteur.
// Le hook `renderChatMessageHTML` passe avant l'enrichissement du système, qui remplace l'en-tête et le contenu.
Hooks.once('ready', () => {
  const prototype = CONFIG.ChatMessage.documentClass.prototype as unknown as Message;
  const render = prototype.renderHTML;
  prototype.renderHTML = async function (options) {
    const html = await render.call(this, options);
    const actor = this.speakerActor;
    const id = this.getFlag('cosmere-rpg', 'message.item') as string | undefined;
    const item = id
      ? [...(actor?.items ?? [])].find((candidate) => id === candidate.id || id === candidate.uuid)
      : undefined;
    const describe = (item as { getDescriptionHTML?: () => Promise<string> } | undefined)
      ?.getDescriptionHTML;
    if (item && describe) refreshCard(html, await describe.call(item));
    if (isGM()) return html;
    const sensitive = actor ? sensitiveFor(actor) : sensitiveForUser();
    neutraliseLabels(html, neutral('Label'), sensitive);
    return html;
  };
});

/** Les cartes déjà affichées suivent l'état des voiles. */
function renderChatCards(actor: SheetActor): void {
  for (const message of game.messages as unknown as Iterable<Message>) {
    if (message.speakerActor === actor)
      void (ui.chat as unknown as { updateMessage(message: Message): unknown }).updateMessage(
        message,
      );
  }
}

Hooks.once('init', () => {
  registerWords(onWordsChanged);
});

// `i18nInit` : le système a posé sa classe d'item (`init`), les textes sont chargés, et aucun document n'est
// encore préparé. À `setup`, ceux du monde le sont déjà : le joueur verrait l'original en arrivant.
Hooks.once('i18nInit', () => {
  const prototype = CONFIG.Item.documentClass.prototype as unknown as {
    prepareDerivedData(this: VeilableItem): void;
  };
  const prepare = prototype.prepareDerivedData;
  prototype.prepareDerivedData = function () {
    prepare.call(this);
    if (!veiled(this)) return;
    veilPrepared(this, readWords(), {
      name: neutral('Name'),
      description: `<p>${neutral('Description')}</p>`,
    });
  };
});

// L'onglet Talents d'un Path lit l'arbre par `fromUuid`, hors de l'acteur : on lui retire l'arbre tant qu'il est fermé.
// Les fiches de Path sont enregistrées par le système à `init` ; à `ready`, elles le sont toutes.
interface TalentsSheet {
  item: VeilableItem;
  tab: string;
  onTabChange(): Promise<void>;
  _prepareContext(options: object): Promise<Record<string, unknown>>;
}
Hooks.once('ready', () => {
  const sheets = CONFIG.Item.sheetClasses as unknown as Record<
    string,
    Record<string, { cls: { prototype: TalentsSheet } }>
  >;
  const patched = new Set<unknown>();
  for (const { cls } of Object.values(sheets.path ?? {})) {
    const prototype = cls.prototype;
    if (patched.has(prototype)) continue;
    patched.add(prototype);
    const prepareContext = prototype._prepareContext;
    prototype._prepareContext = async function (options) {
      const context = await prepareContext.call(this, options);
      if (treeClosed(this.item)) context.talentTree = undefined;
      return context;
    };
    // Sans arbre, le système n'a ni taille à donner à la fiche ni vue à dimensionner.
    const onTabChange = prototype.onTabChange;
    prototype.onTabChange = function () {
      return treeClosed(this.item) ? Promise.resolve() : onTabChange.call(this);
    };
  }
});

Hooks.on('updateActor', (actor: unknown, changes: object) => {
  if (!foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) return;
  renderItemSheets(actor as SheetActor);
  if (!isGM()) renderChatCards(actor as SheetActor);
});

Hooks.on('preUpdateItem', (item: unknown, changes: object) => {
  if (veiled(item as VeilableItem)) dropVeiledChanges(changes as Record<string, unknown>);
});

// Hooks du système et de ApplicationV2, absents des types de Foundry.
type AnyHook = (name: string, callback: (...args: never[]) => void) => void;
const on = Hooks.on.bind(Hooks) as unknown as AnyHook;

// Fenêtres de jet et de dialogue : le titre et le contenu qui nomment ce qu'un voile cache.
on('renderApplicationV2', (app: Sheet & { element: HTMLElement }, element: HTMLElement) => {
  if (isGM() || app instanceof foundry.applications.api.DocumentSheetV2) return;
  if (!/Dialog$/.test(app.constructor.name) && !(app instanceof foundry.applications.api.DialogV2))
    return;
  neutraliseLabels(element, neutral('Label'), sensitiveForUser());
});

on('cosmere-rpg.completeGoal', (goal: Goal) => void proposeNextStage(goal));

on('getHeaderControlsActorSheetV2', ({ document }: Sheet, controls: object[]) => {
  const actor = document as SheetActor;
  if (!isGM() || actor.type !== 'character') return;
  controls.push({
    action: 'cvpOpenPanel',
    icon: 'fa-solid fa-eye-slash',
    label: 'CVP.Panel.Open',
    onClick: () => VeilPanel.open(actor),
  });
});

const closedTrees = new WeakMap<object, boolean>();

on('renderItemSheetV2', (sheet: Sheet & Partial<TalentsSheet>, element: HTMLElement) => {
  const item = sheet.document as SheetItem;
  if (veiled(item)) {
    lockItemSheet(element);
    if (item.actor) neutraliseLabels(element, neutral('Label'), sensitiveFor(item.actor));
  } else if (isGM() && isCovered(item, readWords())) {
    markVeiled(element.querySelector('.sheet-header') ?? element, text('Veiled.Item'));
  }
  if (item.type !== 'path') return;
  const closed = treeClosed(item);
  if (closed) neutraliseTreeTab(element, neutral('Tree'));
  // L'arbre rouvert sur l'onglet affiché : le système ne dimensionne la vue qu'au changement d'onglet.
  if (closedTrees.get(sheet) && !closed && sheet.tab === 'talents') {
    setTimeout(() => void sheet.onTabChange?.());
  }
  closedTrees.set(sheet, closed);
});

on('renderActorSheetV2', ({ document }: Sheet, element: HTMLElement) => {
  const actor = document as SheetActor;
  const sensitive = sensitiveFor(actor);
  if (!isGM()) return neutraliseLabels(element, neutral('Label'), sensitive);
  const words = readWords();
  const covered = new Set<string>();
  for (const item of allItems(actor.items)) if (isCovered(item, words)) covered.add(item.id);
  markSections(element, text('Veiled.Section'), sensitive, covered);
});
