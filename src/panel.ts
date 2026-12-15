import { MODULE_ID } from './constants';
import { allItems, type SheetActor } from './documents';
import { legacyItems, runMigration, type MigratableActor } from './migrate';
import { readWords } from './settings';
import { itemVeils } from './veil';
import {
  readVeils,
  stageOf,
  STAGES,
  stageVeils,
  VEILS,
  VEILS_FLAG,
  type Stage,
  type Veil,
  type VeilState,
} from './veils';

/** Ce que le panneau emploie de `DocumentSheetV2` ; les types de Foundry n'acceptent pas l'héritage du mélange. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- le type d'une classe, pour `extends`
declare class DocumentPanel {
  constructor(options: { document: SheetActor });
  readonly document: SheetActor;
  get title(): string;
  get isVisible(): boolean;
  render(options?: object): Promise<unknown>;
  _prepareContext(): Promise<object>;
}
const { DocumentSheetV2, HandlebarsApplicationMixin } = foundry.applications.api;
const Base = HandlebarsApplicationMixin(DocumentSheetV2) as unknown as typeof DocumentPanel;

/** Enregistre toujours les quatre voiles : l'état se lit sans connaître le précédent. */
export const saveVeils = (actor: SheetActor, veils: VeilState): Promise<unknown> =>
  actor.update({ flags: { [MODULE_ID]: { [VEILS_FLAG]: veils } } });

/**
 * Panneau du MJ. Fiche de document pour que Foundry le rende à chaque changement du personnage ou de ses items, et le
 * ferme avec lui.
 */
export class VeilPanel extends Base {
  static DEFAULT_OPTIONS = {
    classes: ['cvp-panel'],
    tag: 'div',
    sheetConfig: false,
    position: { width: 480, height: 'auto' as const },
    window: { icon: 'fa-solid fa-eye-slash', resizable: true },
    actions: {
      setStage: VeilPanel.#setStage,
      setVeil: VeilPanel.#setVeil,
      openItem: VeilPanel.#openItem,
      migrate: VeilPanel.#migrate,
    },
  };

  static PARTS = {
    body: { template: `modules/${MODULE_ID}/templates/panel.hbs`, scrollable: ['.cvp-items'] },
  };

  static open(actor: SheetActor): void {
    if (!game.user?.isGM) return;
    void new VeilPanel({ document: actor }).render({ force: true });
  }

  override get title() {
    return game.i18n!.format('CVP.Panel.Title', { name: this.document.name });
  }

  override get isVisible() {
    return game.user?.isGM === true;
  }

  override async _prepareContext(): Promise<object> {
    const state = readVeils(this.document);
    const current = stageOf(state);
    const words = readWords();
    const topic = (veil: Veil) => game.i18n!.localize(`CVP.Veils.${veil}.Name`);
    const items = [...allItems(this.document.items)]
      .map((item) => ({ item, veils: itemVeils(item, words) }))
      .filter(({ veils }) => veils.length)
      .map(({ item, veils }) => ({
        uuid: item.uuid,
        name: item.name,
        topics: veils.map(topic).join(', '),
        hidden: veils.some((veil) => state[veil]),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      stages: STAGES.map((stage) => ({
        stage,
        label: `CVP.Stages.${stage}`,
        active: stage === current,
      })),
      custom: !current,
      veils: VEILS.map((veil) => ({
        veil,
        name: `CVP.Veils.${veil}.Name`,
        hint: `CVP.Veils.${veil}.Hint`,
        lowered: state[veil],
      })),
      items,
      legacy: legacyItems(this.document as MigratableActor).length,
    };
  }

  static async #setStage(this: VeilPanel, _event: Event, target: HTMLElement) {
    await saveVeils(this.document, stageVeils(Number(target.dataset.stage) as Stage));
  }

  static async #setVeil(this: VeilPanel, _event: Event, target: HTMLElement) {
    const { checked, value } = target as HTMLInputElement;
    await saveVeils(this.document, { ...readVeils(this.document), [value]: checked });
  }

  static async #migrate(this: VeilPanel) {
    await runMigration(this.document as MigratableActor);
  }

  static #openItem(this: VeilPanel, _event: Event, target: HTMLElement) {
    const { uuid } = target.dataset;
    const item = [...allItems(this.document.items)].find((candidate) => candidate.uuid === uuid);
    const { sheet } = item as unknown as { sheet?: { render(options: object): unknown } };
    void sheet?.render({ force: true });
  }
}
