import { MODULE_ID } from './constants';
import { allItems, type Sheet, type SheetActor } from './documents';
import { VeilPanel } from './panel';
import { proposeNextStage, type Goal } from './proposal';
import { readWords, registerWords } from './settings';
import { lockItemSheet, neutraliseLabels } from './sheets';
import { dropVeiledChanges, isCovered, veilPrepared, type VeilableItem } from './veil';
import { readVeils, VEILS, wordVeils } from './veils';

const isGM = () => game.user?.isGM ?? true;
const veiled = (item: VeilableItem) => !isGM() && isCovered(item, readWords());
const neutral = (key: string) => game.i18n!.localize(`CVP.Neutral.${key}`);

// Foundry rend la fiche de l'acteur modifié, pas celles de ses items.
function renderItemSheets(actor: SheetActor): void {
  for (const item of allItems(actor.items)) {
    for (const app of Object.values(item.apps)) {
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

Hooks.on('updateActor', (actor: unknown, changes: object) => {
  if (isGM() || !foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) return;
  renderItemSheets(actor as SheetActor);
});

Hooks.on('preUpdateItem', (item: unknown, changes: object) => {
  if (veiled(item as VeilableItem)) dropVeiledChanges(changes as Record<string, unknown>);
});

// Hooks du système et de ApplicationV2, absents des types de Foundry.
type AnyHook = (name: string, callback: (...args: never[]) => void) => void;
const on = Hooks.on.bind(Hooks) as unknown as AnyHook;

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

on('renderItemSheetV2', ({ document }: Sheet, element: HTMLElement) => {
  if (veiled(document as VeilableItem)) lockItemSheet(element);
});

on('renderActorSheetV2', ({ document }: Sheet, element: HTMLElement) => {
  if (isGM()) return;
  const state = readVeils(document as SheetActor);
  const words = readWords();
  neutraliseLabels(element, neutral('Label'), (text) =>
    wordVeils(text, words).some((veil) => state[veil]),
  );
});
