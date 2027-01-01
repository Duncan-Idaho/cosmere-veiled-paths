import { api } from './api';
import { addCatalogue, knownFragments, type Catalogue } from './catalogue.ts';
import { plainBlock } from './blocks.ts';
import bundled from './catalogue.json';
import { MODULE_ID } from './constants';
import {
  allItems,
  type Sheet,
  type SheetActor,
  type SheetEffect,
  type SheetItem,
} from './documents';
import { completeOnce, type EventType } from './goals';
import { redrawHud, type CombatHud } from './hud';
import { judge, neutralFor } from './judge';
import { startOfficial } from './official';
import { reviewText, VeilPanel } from './panel';
import { proposeNextStage, type Goal } from './proposal';
import { isVeiledReader } from './reader';
import { announceReveal, rememberVeils } from './announce';
import { readOption, registerSettings } from './settings';
import { escapeHtml } from './texts';
import {
  isEffectRewritten,
  itemSheetLabels,
  lockItemSheet,
  markRows,
  markSections,
  markVeiled,
  refreshCard,
  relabel,
  rewriteLabels,
  actorSheetLabels,
  cardTitle,
  neutraliseTreeTab,
  removeTreeLink,
  veilEffectSheet,
  type Mark,
  type Relabel,
} from './sheets';
import {
  dropVeiledChanges,
  isCovered,
  isKnown,
  hasVeiledTree,
  isTreeClosed,
  isTreeLinkHidden,
  itemVeils,
  reviewOf,
  TREE_TYPES,
  veilPrepared,
  type NeutralTexts,
  type VeilableItem,
} from './veil';
import { veilTracker } from './tracker';
import { TREE_VIEW, veilTreeView, type TreeView } from './tree';
import { readVeils, shownVeils, stageVeils, VEILS, VEILS_FLAG, type Flagged } from './veils';
import { wrapMethod } from './wrap';

const isGM = () => game.user?.isGM ?? true;
const veiled = (item: VeilableItem) => !isGM() && isCovered(item, judge(item.actor));
const treeClosed = (item: VeilableItem) => !isGM() && isTreeClosed(item);
const text = (key: string) => game.i18n!.localize(`CVP.${key}`);
const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`;
const neutralTexts = (actor: Flagged): NeutralTexts => ({
  name: neutralFor(actor, 'name'),
  description: paragraph(neutralFor(actor, 'description')),
  empty: paragraph(text('Neutral.Path')),
});

/** Repères des effets de cet item que le joueur lit autrement. */
function effectMarks(item: SheetItem, rewrite: Relabel): [string, Mark[]][] {
  if (!isKnown(item)) return [];
  return [...item.effects]
    .filter((effect) => isEffectRewritten(effect, rewrite))
    .map(({ id }) => [id, [{ tooltip: text('Veiled.Effect') }]]);
}

// Foundry rend la fiche de l'acteur modifié, pas celles de ses items ni de leurs effets.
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
    for (const effect of item.effects) {
      for (const app of Object.values(effect.apps)) app.render({ window: { title: app.title } });
    }
  }
}

/** Le HUD de combat d'Argon, s'il est là, ouvert chez le joueur sur ce personnage. */
function renderHud(actor: SheetActor): void {
  redrawHud((ui as unknown as { ARGON?: CombatHud }).ARGON, actor, () =>
    game.tooltip!.deactivate(),
  );
}

/** Mots, textes neutres ou compendiums lus : le joueur se prépare à nouveau, les panneaux et fiches du MJ se relisent. */
function refreshAll(): void {
  if (isGM()) {
    for (const app of foundry.applications.instances.values()) {
      if (app instanceof VeilPanel) void app.render();
    }
  }
  for (const actor of game.actors as unknown as Iterable<SheetActor>) {
    const state = shownVeils(actor, isVeiledReader());
    if (!VEILS.some((veil) => state[veil])) continue;
    if (!isGM()) actor.reset();
    actor.render();
    renderItemSheets(actor);
    if (!isGM()) renderHud(actor);
  }
  if (!isGM()) veilTrackers();
}

/**
 * L'item d'une carte, actions portées comprises. La frappe d'une arme est un item que chaque client refait sous un autre
 * identifiant : on la retrouve dans son arme par le début de son nom (« Strike: … »).
 */
function findCardItem(actor: SheetActor, id: string, title: string): SheetItem | undefined {
  const items = [...allItems(actor.items)];
  const exact = items.find((candidate) => id === candidate.id || id === candidate.uuid);
  if (exact) return exact;
  const path = id.split('.');
  const kind = (name: string) => name.split(':')[0]!.trim();
  return items
    .filter((owner) => path.includes(owner.id))
    .flatMap((owner) => [...(owner.items ?? [])])
    .find((action) => kind(action.name) === kind(title));
}

interface Message {
  id: string;
  visible: boolean;
  speakerActor: SheetActor | null;
  getFlag(scope: string, key: string): unknown;
  renderHTML(options?: object): Promise<HTMLElement>;
}

/**
 * Carte d'un item que l'acteur ne porte pas : supprimé depuis, ou joué par le MJ depuis un compendium ou le monde. Pour un
 * lecteur voilé, le texte enregistré est réécrit s'il vient du catalogue.
 */
async function veilLostCard(html: HTMLElement, id: string): Promise<void> {
  const section = html.querySelector('.chat-card-section.description');
  if (!section) return;
  const source = id.includes('.') ? ((await fromUuid(id)) as unknown as VeilableItem | null) : null;
  const known = source ? isKnown(source) : knownFragments(plainBlock(cardTitle(html).trim()));
  if (known) rewriteLabels(section, relabel({ flags: {} }, judge(null)));
}

// Les cartes enregistrent le texte de leur auteur : le joueur voit le neutre à l'affichage, quel que soit l'auteur.
// Le hook `renderChatMessageHTML` passe avant l'enrichissement du système, qui remplace l'en-tête et le contenu.
// `setup` : au chargement, Foundry dessine le chat avant `ready`.
Hooks.once('setup', () => {
  wrapMethod<Message, [object?], Promise<HTMLElement>>(
    CONFIG.ChatMessage.documentClass.prototype,
    'CONFIG.ChatMessage.documentClass.prototype',
    'renderHTML',
    async function (wrapped, options) {
      const html = await wrapped(options);
      const actor = this.speakerActor;
      const id = this.getFlag('cosmere-rpg', 'message.item') as string | undefined;
      const item = id && actor ? findCardItem(actor, id, cardTitle(html)) : undefined;
      const describe = (item as { getDescriptionHTML?: () => Promise<string> } | undefined)
        ?.getDescriptionHTML;
      if (item && describe) refreshCard(html, await describe.call(item));
      else if (id && isVeiledReader()) await veilLostCard(html, id);
      return html;
    },
  );
});

interface ChatLog {
  element?: HTMLElement;
  popout?: { element?: HTMLElement };
  updateMessage(message: Message): unknown;
}

/**
 * En Foundry 13, `updateMessage` ajoute au journal un message qui n'y est pas : on ne lui donne ni un message que
 * l'utilisateur ne voit pas (chuchoté au MJ), ni un message plus vieux que ceux que le journal a chargés. Un message plus
 * récent et encore absent est en cours d'affichage : il reste à redessiner.
 */
function isInLog(log: ChatLog, message: Message, index: number): boolean {
  if (!message.visible) return false;
  const logs = [log.element, log.popout?.element];
  if (logs.some((element) => element?.querySelector(`[data-message-id="${message.id}"]`)))
    return true;
  const oldest = log.element?.querySelector<HTMLElement>('[data-message-id]')?.dataset.messageId;
  return !oldest || index > game.messages!.contents.findIndex(({ id }) => id === oldest);
}

/** Les cartes déjà affichées suivent l'état des voiles ; sans acteur, toutes les cartes d'un item. */
function renderChatCards(actor?: SheetActor): void {
  const log = ui.chat as unknown as ChatLog;
  (game.messages!.contents as unknown as Message[]).forEach((message, index) => {
    const concerned = actor
      ? message.speakerActor === actor
      : message.getFlag('cosmere-rpg', 'message.item');
    if (concerned && isInLog(log, message, index)) void log.updateMessage(message);
  });
}

Hooks.once('init', () => {
  registerSettings(refreshAll);
  addCatalogue(bundled as unknown as Catalogue);
  (game.modules!.get(MODULE_ID) as unknown as { api: typeof api }).api = api;
});

// `i18nInit` : le système a posé sa classe d'item (`init`), les textes sont chargés, et aucun document n'est
// encore préparé. À `setup`, ceux du monde le sont déjà : le joueur verrait l'original en arrivant.
Hooks.once('i18nInit', () => {
  // Un module de contenu peut donner son propre catalogue, fait par `scripts/build-catalogue.ts`.
  (Hooks.callAll as unknown as (name: string, add: typeof addCatalogue) => void)(
    `${MODULE_ID}.catalogue`,
    addCatalogue,
  );
  const prototype = CONFIG.Item.documentClass.prototype as unknown as {
    prepareDerivedData(this: VeilableItem): void;
  };
  const prepare = prototype.prepareDerivedData;
  prototype.prepareDerivedData = function () {
    prepare.call(this);
    if (isGM() || !this.actor) return;
    veilPrepared(this, judge(this.actor), neutralTexts(this.actor));
  };
});

// L'onglet Talents d'un Path ou d'un pouvoir lit l'arbre par `fromUuid`, hors de l'acteur : on lui retire l'arbre tant qu'il est fermé.
// Les fiches de Path et de pouvoir sont enregistrées par le système à `init` ; à `ready`, elles le sont toutes.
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
  const classes = TREE_TYPES.flatMap((type) => Object.values(sheets[type] ?? {}));
  for (const { cls } of classes) {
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

// La classe de la vue de l'arbre n'est pas publiée, et ses gestes sont liés dès sa création : on la prend à la sortie de
// son helper Handlebars, qui vient de la créer et ne l'a pas encore dessinée.
Hooks.once('ready', () => {
  if (isGM()) return;
  const helper = Handlebars.helpers[TREE_VIEW] as
    ((this: unknown, ...args: unknown[]) => unknown) | undefined;
  if (!helper) return;
  const seen = new WeakSet<object>();
  Handlebars.registerHelper(TREE_VIEW, function (this: unknown, ...args: unknown[]) {
    const html = helper.apply(this, args);
    const { data } = args.at(-1) as {
      data: { root: { __application?: { components: Record<string, TreeView> } } };
    };
    for (const view of Object.values(data.root.__application?.components ?? {})) {
      if (view.selector !== TREE_VIEW || seen.has(view)) continue;
      seen.add(view);
      const { contextActor: actor, parent } = view.params ?? {};
      if (!actor || !parent || !hasVeiledTree(parent)) continue;
      veilTreeView(view, actor, () => {
        const by = judge(actor);
        return { by, texts: neutralTexts(actor), labels: relabel(actor, by) };
      });
    }
    return html;
  });
});

interface TrackerApp {
  element: HTMLElement;
  viewed: { combatants: { get(id: string): { actor: SheetActor | null } | undefined } } | null;
}

/**
 * Les noms d'action du suivi (Advanced Encounters) : le voile du lecteur, et tous ceux du combattant si c'est son
 * personnage. Un joueur non voilé lit le vrai nom.
 */
function veilTrackerApp({ element, viewed }: TrackerApp): void {
  veilTracker(element, (id) => {
    const actor = id ? viewed?.combatants.get(id)?.actor : null;
    const own = actor?.isOwner ? actor : null;
    return relabel(own ?? { flags: {} }, judge(own)).text;
  });
}

/** Les suivis ouverts, barre latérale et fenêtre détachée, sans les rendre à nouveau. */
function veilTrackers(): void {
  for (const app of foundry.applications.instances.values()) {
    if (app instanceof foundry.applications.sidebar.tabs.CombatTracker && app.rendered)
      veilTrackerApp(app as unknown as TrackerApp);
  }
}

let wasReader = false;

/**
 * L'utilisateur devient un lecteur voilé, ou cesse de l'être : tous les personnages se lisent autrement chez lui, ceux des
 * jetons non liés compris.
 */
function followReader(): void {
  if (!isGM()) veilTrackers();
  const reader = isVeiledReader();
  if (reader === wasReader) return;
  wasReader = reader;
  const actors = new Set(game.actors as unknown as Iterable<SheetActor>);
  for (const { speakerActor } of game.messages as unknown as Iterable<Message>) {
    if (speakerActor) actors.add(speakerActor);
  }
  for (const { actor } of canvas?.tokens?.placeables ?? []) {
    if (actor) actors.add(actor as unknown as SheetActor);
  }
  for (const actor of actors) {
    const by = judge(actor);
    if ([...allItems(actor.items)].some((item) => itemVeils(item, by).includes('stormlight'))) {
      actor.reset();
      renderItemSheets(actor);
      renderHud(actor);
    }
    // Les étiquettes de la fiche changent, même sans item concerné ; une fiche fermée ne s'ouvre pas.
    actor.render();
  }
  renderChatCards();
}

Hooks.once('ready', () => (wasReader = isVeiledReader()));
Hooks.on('createActor', followReader);
Hooks.on('deleteActor', followReader);
Hooks.on('updateActor', (_actor: unknown, changes: object) => {
  if ('flags' in changes || 'ownership' in changes) followReader();
});

Hooks.on('updateActor', (actor: unknown, changes: object) => {
  if (!foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) return;
  announceReveal(actor as SheetActor);
  renderItemSheets(actor as SheetActor);
  if (isGM()) return;
  renderChatCards(actor as SheetActor);
  renderHud(actor as SheetActor);
});

Hooks.once('ready', () => startOfficial(refreshAll));
Hooks.once('ready', () => rememberVeils(game.actors as unknown as Iterable<SheetActor>));
Hooks.on('createActor', (actor: unknown) => rememberVeils([actor as SheetActor]));

// Un Path voilé dès son ajout : un geste, joué par le client qui l'ajoute, avec ou sans MJ (le hook passe chez chacun),
// et jamais sur un personnage dont les voiles ont déjà été réglés.
Hooks.on('createItem', (item: unknown, _options: object, userId: string) => {
  const { actor, type } = item as VeilableItem & { actor: SheetActor | null };
  if (userId !== game.userId || type !== 'path' || actor?.type !== 'character') return;
  if (!readOption('veilOnAdd') || actor.flags[MODULE_ID]?.[VEILS_FLAG]) return;
  if (!isKnown(item as VeilableItem)) return;
  void actor.update({ flags: { [MODULE_ID]: { [VEILS_FLAG]: stageVeils(1) } } });
});

Hooks.on('preUpdateItem', (item: unknown, changes: object) => {
  if (veiled(item as VeilableItem)) dropVeiledChanges(changes as Record<string, unknown>);
});

// Hooks du système et de ApplicationV2, absents des types de Foundry.
type AnyHook = (name: string, callback: (...args: never[]) => void) => void;
const on = Hooks.on.bind(Hooks) as unknown as AnyHook;

// Récompense d'un goal une seule fois (#13). Le système appelle `completeGoal` pendant `updateItem`, sans l'utilisateur, et
// ne lit la condition de l'événement qu'après tous les écouteurs de `updateItem` : l'auteur est alors noté.
const goalAuthors = new WeakMap<object, string>();
Hooks.on('updateItem', (item: object, _changes: object, _options: object, userId: string) => {
  if ((item as VeilableItem).type === 'goal') goalAuthors.set(item, userId);
});
Hooks.once('ready', () => {
  const { COSMERE } = CONFIG as unknown as {
    COSMERE?: { items?: { events?: { types?: Record<string, EventType> } } };
  };
  completeOnce(
    COSMERE?.items?.events?.types?.['goal-complete'],
    (goal) => goalAuthors.get(goal),
    () => game.userId,
  );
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
  const by = judge(item.actor);
  if (veiled(item)) lockItemSheet(element);
  if (!isGM() && item.actor) itemSheetLabels(element, isKnown(item), relabel(item.actor, by));
  if (isGM() && isCovered(item, by)) {
    markVeiled(element.querySelector('.sheet-header') ?? element, { tooltip: text('Veiled.Item') });
  }
  if (isGM() && item.actor) {
    markRows(element, new Map(effectMarks(item, relabel(item.actor, by))));
  }
  if (!(TREE_TYPES as readonly string[]).includes(item.type)) return;
  const closed = treeClosed(item);
  if (closed) neutraliseTreeTab(element, neutralFor(item.actor, 'tree'));
  if (!isGM() && isTreeLinkHidden(item, by.reader)) removeTreeLink(element);
  // L'arbre rouvert sur l'onglet affiché : le système ne dimensionne la vue qu'au changement d'onglet.
  if (closedTrees.get(sheet) && !closed && sheet.tab === 'talents') {
    setTimeout(() => void sheet.onTabChange?.());
  }
  closedTrees.set(sheet, closed);
});

on('renderCombatTracker', (app: TrackerApp) => {
  if (!isGM()) veilTrackerApp(app);
});

on('renderActiveEffectConfig', (sheet: Sheet, element: HTMLElement) => {
  const effect = sheet.document as SheetEffect;
  const item = effect.parent as SheetItem;
  // Un effet posé sur l'acteur, ou sur un item hors catalogue, est un texte du MJ.
  if (!item.actor || !isKnown(item)) return;
  const rewrite = relabel(item.actor, judge(item.actor));
  if (!isGM()) return veilEffectSheet(element, effect, rewrite);
  if (isEffectRewritten(effect, rewrite)) {
    markVeiled(element.querySelector('.sheet-header') ?? element, {
      tooltip: text('Veiled.Effect'),
    });
  }
});

on('renderActorSheetV2', ({ document }: Sheet, element: HTMLElement) => {
  const actor = document as SheetActor;
  const by = judge(actor);
  const rewrite = relabel(actor, by);
  if (!isGM()) {
    const known = new Set([...allItems(actor.items)].filter(isKnown).map(({ id }) => id));
    return actorSheetLabels(element, rewrite, known);
  }
  const state = readVeils(actor);
  const marks = new Map<string, Mark[]>();
  for (const item of allItems(actor.items)) {
    const found: Mark[] = [];
    if (isCovered(item, by)) found.push({ tooltip: text('Veiled.Item') });
    const review = reviewOf(item, by, state);
    if (review) found.push({ tooltip: reviewText(review), warning: true });
    if (found.length) marks.set(item.id, found);
    for (const [id, mark] of effectMarks(item, rewrite)) marks.set(id, mark);
  }
  markSections(element, text('Veiled.Section'), rewrite, marks);
});
