import { MODULE_ID } from './constants';
import { allItems, type SheetActor } from './documents';
import { legacyItems, runMigration, type MigratableActor } from './migrate';
import { judge } from './judge';
import { readWorldTexts } from './settings';
import { TEXT_KEYS, TEXTS_FLAG, readTexts } from './texts';
import { chosenVeil, itemVeils, reviewOf, type Review } from './veil';
import {
  COVERED_FLAG,
  readCovered,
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
  readonly element: HTMLElement;
  render(options?: object): Promise<unknown>;
  _prepareContext(): Promise<object>;
}
const { DocumentSheetV2, HandlebarsApplicationMixin } = foundry.applications.api;
const Base = HandlebarsApplicationMixin(DocumentSheetV2) as unknown as typeof DocumentPanel;

/** Enregistre toujours les six voiles : l'état se lit sans connaître le précédent. */
export const saveVeils = (actor: SheetActor, veils: VeilState): Promise<unknown> =>
  actor.update({ flags: { [MODULE_ID]: { [VEILS_FLAG]: veils } } });

/** Ce que le MJ doit relire dans un item, en une phrase. */
export const reviewText = ({ words, updated }: Review): string =>
  [
    words.length
      ? game.i18n!.format('CVP.Review.Own', { words: words.map((word) => `“${word}”`).join(', ') })
      : '',
    updated ? game.i18n!.localize('CVP.Review.Updated') : '',
  ]
    .filter(Boolean)
    .join(' ');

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
      coverItem: VeilPanel.#coverItem,
      uncoverItem: VeilPanel.#uncoverItem,
      saveTexts: VeilPanel.#saveTexts,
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
    const by = judge(this.document);
    const topic = (veil: Veil) => game.i18n!.localize(`CVP.Veils.${veil}.Name`);
    const all = [...allItems(this.document.items)];
    const items = all
      .map((item) => ({ item, veils: itemVeils(item, by) }))
      .filter(({ veils }) => veils.length)
      .map(({ item, veils }) => ({
        uuid: item.uuid,
        id: item.id,
        chosen: Boolean(chosenVeil(item)),
        name: item.name,
        topics: veils.map(topic).join(', '),
        hidden: veils.some((veil) => state[veil]),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const reviews = all
      .map((item) => ({ item, review: reviewOf(item, by, state) }))
      .flatMap(({ item, review }) =>
        review ? [{ uuid: item.uuid, name: item.name, text: reviewText(review) }] : [],
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      reviews,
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
      candidates: all
        .filter((item) => !itemVeils(item, by).length)
        .map((item) => ({ id: item.id, name: item.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      veilChoices: VEILS.map((veil) => ({ veil, name: `CVP.Veils.${veil}.Name` })),
      texts: TEXT_KEYS.map((key) => ({
        key,
        label: `CVP.Panel.Texts.${key}`,
        value: readTexts(this.document)[key] ?? '',
        placeholder:
          readWorldTexts()[key]?.trim() ||
          game.i18n!.localize(`CVP.Neutral.${key[0]!.toUpperCase()}${key.slice(1)}`),
      })),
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

  static async #coverItem(this: VeilPanel) {
    const field = (name: string) =>
      this.element.querySelector<HTMLSelectElement>(`[name="${name}"]`)?.value;
    const id = field('cover-item');
    const veil = field('cover-veil');
    if (!id || !veil) return;
    await this.document.update({ flags: { [MODULE_ID]: { [COVERED_FLAG]: { [id]: veil } } } });
  }

  static async #uncoverItem(this: VeilPanel, _event: Event, target: HTMLElement) {
    const { id } = target.dataset;
    if (!id || !(id in readCovered(this.document))) return;
    await this.document.update({
      flags: { [MODULE_ID]: { [COVERED_FLAG]: { [`-=${id}`]: null } } },
    });
  }

  static async #saveTexts(this: VeilPanel) {
    const texts = Object.fromEntries(
      TEXT_KEYS.map((key) => [
        key,
        this.element.querySelector<HTMLInputElement>(`[name="text-${key}"]`)?.value.trim() ?? '',
      ]),
    );
    await saveTexts(this.document, texts);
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

export const saveTexts = (actor: SheetActor, texts: Record<string, string>): Promise<unknown> =>
  actor.update({ flags: { [MODULE_ID]: { [TEXTS_FLAG]: texts } } });
