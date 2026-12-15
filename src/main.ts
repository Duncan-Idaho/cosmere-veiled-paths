import { MODULE_ID, VEILED_FLAG } from './constants';
import { lockItemSheet, neutraliseLabels } from './sheets';
import { dropVeiledChanges, isVeiled, veilPrepared, type VeilableItem } from './veil';

interface Sheet {
  document: unknown;
  title: string;
  render(options: object): unknown;
}
type SheetItem = VeilableItem & { apps: Record<string, Sheet>; items?: Iterable<SheetItem> };
type SheetActor = NonNullable<VeilableItem['actor']> & { items: Iterable<SheetItem> };

const veiled = (item: VeilableItem) => isVeiled(item, game.user?.isGM ?? true);
const localize = (key: string) => game.i18n!.localize(`CVP.Prototype.${key}`);

/** Les items de l'acteur, et les actions portées par ces items. */
function* allItems(items: Iterable<SheetItem>): Generator<SheetItem> {
  for (const item of items) {
    yield item;
    yield* allItems(item.items ?? []);
  }
}

Hooks.once('init', () => {
  console.log(`${MODULE_ID} | init`);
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
    veilPrepared(this, {
      name: localize('Name'),
      description: `<p>${localize('Description')}</p>`,
    });
  };
});

// Foundry rend la fiche de l'acteur modifié, pas celles de ses items.
Hooks.on('updateActor', (actor: unknown, changes: object) => {
  if (game.user?.isGM) return;
  if (!foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) return;
  for (const item of allItems((actor as SheetActor).items)) {
    for (const app of Object.values(item.apps)) {
      // Le titre d'une fenêtre ouverte ne suit que si on le donne.
      app.render({ window: { title: app.title } });
    }
  }
});

Hooks.on('preUpdateItem', (item: unknown, changes: object) => {
  if (veiled(item as VeilableItem)) dropVeiledChanges(changes as Record<string, unknown>);
});

type RenderHook = (name: string, callback: (app: Sheet, element: HTMLElement) => void) => void;
const onRender = Hooks.on.bind(Hooks) as unknown as RenderHook;

onRender('renderItemSheetV2', ({ document }, element) => {
  if (veiled(document as VeilableItem)) lockItemSheet(element);
});

onRender('renderActorSheetV2', ({ document }, element) => {
  const { flags } = document as SheetActor;
  if (game.user?.isGM || flags[MODULE_ID]?.[VEILED_FLAG] !== true) return;
  neutraliseLabels(element, localize('Label'));
});
