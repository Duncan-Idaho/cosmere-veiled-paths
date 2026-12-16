import { MODULE_ID } from './constants';
import { allItems, type Sheet, type SheetActor, type SheetItem } from './documents';
import { completeOnce, type EventType } from './goals';
import { VeilPanel } from './panel';
import { proposeNextStage, type Goal } from './proposal';
import { announceReveal, rememberVeils } from './announce';
import { readOption, readWords, readWorldTexts, registerSettings } from './settings';
import { escapeHtml, readTexts, resolveText, type TextKey } from './texts';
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
  itemVeils,
  TREE_TYPES,
  veilPrepared,
  type VeilableItem,
} from './veil';
import { readVeils, VEILS, VEILS_FLAG, wordVeils, type Flagged } from './veils';

const isGM = () => game.user?.isGM ?? true;
const veiled = (item: VeilableItem) => !isGM() && isCovered(item, readWords());
const treeClosed = (item: VeilableItem) => !isGM() && isTreeClosed(item, readWords());
/** Texte neutre d'un personnage : sa variante, puis le réglage du monde, puis le texte par défaut. */
const neutralFor = (actor: Flagged | null, key: TextKey): string =>
  resolveText(
    key,
    actor ? readTexts(actor) : undefined,
    readWorldTexts(),
    game.i18n!.localize(`CVP.Neutral.${key[0]!.toUpperCase()}${key.slice(1)}`),
  );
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
    neutraliseLabels(html, neutralFor(actor ?? null, 'label'), sensitive);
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
  registerSettings(onWordsChanged);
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
      name: neutralFor(this.actor, 'name'),
      description: `<p>${escapeHtml(neutralFor(this.actor, 'description'))}</p>`,
    });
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

Hooks.on('updateActor', (actor: unknown, changes: object) => {
  if (!foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) return;
  announceReveal(actor as SheetActor);
  renderItemSheets(actor as SheetActor);
  if (!isGM()) renderChatCards(actor as SheetActor);
});

Hooks.once('ready', () => rememberVeils(game.actors as unknown as Iterable<SheetActor>));
Hooks.on('createActor', (actor: unknown) => rememberVeils([actor as SheetActor]));

// Un Path voilé dès son ajout : le MJ actif seulement (le hook passe chez chaque client), et jamais sur un personnage
// dont les voiles ont déjà été réglés.
Hooks.on('createItem', (item: unknown) => {
  const { actor, type } = item as VeilableItem & { actor: SheetActor | null };
  if (!game.users?.activeGM?.isSelf || type !== 'path' || actor?.type !== 'character') return;
  if (!readOption('veilOnAdd') || actor.flags[MODULE_ID]?.[VEILS_FLAG]) return;
  if (!itemVeils(item as VeilableItem, readWords()).length) return;
  void actor.update({
    flags: {
      [MODULE_ID]: { [VEILS_FLAG]: { stormlight: true, spren: true, radiant: true, lore: true } },
    },
  });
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
  neutraliseLabels(element, neutralFor(null, 'label'), sensitiveForUser());
});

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
  if (veiled(item)) {
    lockItemSheet(element);
    if (item.actor)
      neutraliseLabels(element, neutralFor(item.actor, 'label'), sensitiveFor(item.actor));
  } else if (isGM() && isCovered(item, readWords())) {
    markVeiled(element.querySelector('.sheet-header') ?? element, text('Veiled.Item'));
  }
  if (!(TREE_TYPES as readonly string[]).includes(item.type)) return;
  const closed = treeClosed(item);
  if (closed) neutraliseTreeTab(element, neutralFor(item.actor, 'tree'));
  // L'arbre rouvert sur l'onglet affiché : le système ne dimensionne la vue qu'au changement d'onglet.
  if (closedTrees.get(sheet) && !closed && sheet.tab === 'talents') {
    setTimeout(() => void sheet.onTabChange?.());
  }
  closedTrees.set(sheet, closed);
});

on('renderActorSheetV2', ({ document }: Sheet, element: HTMLElement) => {
  const actor = document as SheetActor;
  const sensitive = sensitiveFor(actor);
  if (!isGM()) return neutraliseLabels(element, neutralFor(actor, 'label'), sensitive);
  const words = readWords();
  const covered = new Set<string>();
  for (const item of allItems(actor.items)) if (isCovered(item, words)) covered.add(item.id);
  markSections(element, text('Veiled.Section'), sensitive, covered);
});
