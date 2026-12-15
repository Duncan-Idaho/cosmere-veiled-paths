import { MODULE_ID } from './constants';
import { allItems, type SheetActor, type SheetItem } from './documents';
import {
  LEGACY_KEY,
  LEGACY_SCOPE,
  planMigration,
  type LegacyItem,
  type Plan,
  type SkipReason,
} from './migration';
import { readWords } from './settings';
import { readVeils, VEILS_FLAG } from './veils';

type MigratableItem = SheetItem & {
  _source: SheetItem['_source'] & { flags?: Record<string, Record<string, unknown> | undefined> };
  update(changes: object): Promise<unknown>;
};
export type MigratableActor = SheetActor & { items: Iterable<MigratableItem> };

const flagOf = (item: MigratableItem): unknown => item._source.flags?.[LEGACY_SCOPE]?.[LEGACY_KEY];

/** Les items du personnage, et les actions que ses items portent. */
const everyItem = (actor: MigratableActor): MigratableItem[] =>
  [...allItems(actor.items)] as MigratableItem[];

/** Les items du personnage que la macro a marqués, actions portées comprises. */
export const legacyItems = (actor: MigratableActor): MigratableItem[] =>
  everyItem(actor).filter((item) => flagOf(item) !== undefined && flagOf(item) !== null);

const legacyView = (item: MigratableItem): LegacyItem => ({
  id: item.id,
  type: item.type,
  name: item._source.name,
  subtype: item._source.system.type,
  description: {
    value: item._source.system.description?.value ?? '',
    short: item._source.system.description?.short,
    chat: item._source.system.description?.chat,
  },
  flag: flagOf(item),
});

export const planFor = (actor: MigratableActor): Plan =>
  planMigration(everyItem(actor).map(legacyView), readWords(), readVeils(actor));

/**
 * Reprend les items caviardés d'un personnage. Les voiles s'enregistrent d'abord (le joueur n'en voit que moins),
 * puis chaque item en une seule écriture qui retire aussi son drapeau : interrompue, la migration se reprend en
 * relisant les drapeaux restants.
 */
export async function migrateActor(actor: MigratableActor): Promise<Plan> {
  const plan = planFor(actor);
  if (plan.lowered.length) {
    await actor.update({ flags: { [MODULE_ID]: { [VEILS_FLAG]: plan.veils } } });
  }
  const items = new Map(everyItem(actor).map((item) => [item.id, item]));
  for (const entry of plan.migrated) {
    await items.get(entry.id)!.update({
      name: entry.original,
      system: { description: { value: entry.description } },
      flags: { [LEGACY_SCOPE]: { [`-=${LEGACY_KEY}`]: null } },
    });
  }
  return plan;
}

/** Le compte rendu du MJ : ce qui a changé, et ce qui demande son attention. */
export function reportOf(actor: { name: string }, plan: Plan): HTMLElement {
  const t = (key: string, data?: Record<string, string>) =>
    data
      ? game.i18n!.format(`CVP.Migration.${key}`, data)
      : game.i18n!.localize(`CVP.Migration.${key}`);
  const root = document.createElement('div');
  const add = (text: string, names: string[] = []) => {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    root.append(paragraph);
    if (!names.length) return;
    const list = document.createElement('ul');
    for (const name of names)
      list.append(Object.assign(document.createElement('li'), { textContent: name }));
    root.append(list);
  };

  if (!plan.migrated.length && !plan.skipped.length) {
    add(t('Nothing', { name: actor.name }));
    return root;
  }
  add(
    t('Done', { name: actor.name, count: String(plan.migrated.length) }),
    plan.migrated.map((m) => m.original),
  );
  if (plan.lowered.length) {
    add(
      t('Lowered', {
        veils: plan.lowered.map((veil) => game.i18n!.localize(`CVP.Veils.${veil}.Name`)).join(', '),
      }),
    );
  }
  const veiledAnyway = plan.migrated.filter((m) => m.veiledAnyway).map((m) => m.original);
  if (veiledAnyway.length) add(t('VeiledAnyway'), veiledAnyway);
  const reasons: SkipReason[] = ['flag', 'blocks', 'no-veil'];
  for (const reason of reasons) {
    const names = plan.skipped.filter((s) => s.reason === reason).map((s) => s.name);
    if (names.length) add(t(`Skipped.${reason}`), names);
  }
  return root;
}

export async function runMigration(actor: MigratableActor): Promise<void> {
  if (!game.user?.isGM) return;
  const plan = await migrateActor(actor);
  await foundry.applications.api.DialogV2.prompt({
    classes: ['cvp-report-dialog'],
    window: {
      title: game.i18n!.localize('CVP.Migration.Title'),
      icon: 'fa-solid fa-wand-magic-sparkles',
    },
    content: reportOf(actor, plan),
    ok: { label: game.i18n!.localize('CVP.Migration.Close') },
  } as never);
}
