// Gestes sur les fiches, et lecture des données, depuis une page Foundry.
import type { Locator, Page } from '@playwright/test';
import { HERO, MODULE_ID } from './content';
import { expect } from './fixtures';
import { lowered, STAGE_VEILS, type Veils } from './leaks';

export type Veil = keyof Veils;

/** Les trois coches d'un goal, à la souris. */
export async function completeGoal(sheet: Locator, id: string): Promise<void> {
  await showTab(sheet, 'goals');
  const goal = sheet.locator(`[data-id="${id}"]`);
  for (let step = 1; step <= 3; step++) {
    await goal.locator('[data-action="adjust-goal-progress"]').click();
    await expect(goal.locator('.pip.active')).toHaveCount(step);
  }
}

/** Noms enregistrés des pouvoirs du personnage. */
export const powers = (page: Page, uuid: string): Promise<string[]> =>
  page.evaluate(
    async (uuid) =>
      (await fromUuid(uuid)).items
        .filter((item: any) => item.type === 'power')
        .map((item: any) => item._source.name)
        .sort(),
    uuid,
  );

export type Tab = 'details' | 'talents' | 'actions' | 'goals';

export const actorSheet = (page: Page): Locator => page.locator('.application.sheet.actor');
export const itemSheet = (page: Page, id: string): Locator =>
  page.locator(`.application.sheet.item[id$="Item-${id}"]`);

/** Les notifications couvrent le haut des fiches. */
const clearNotifications = (page: Page) => page.evaluate(() => void ui.notifications.clear());

/** Ouvre la fiche du personnage depuis la barre latérale. */
export async function openActor(page: Page, name = HERO): Promise<Locator> {
  await clearNotifications(page);
  const directory = page.locator('#sidebar-content #actors');
  const expanded = page.locator('#sidebar-content.expanded #actors.active');
  // Un clic sur l'onglet déjà ouvert replierait la barre.
  if (!(await expanded.count())) {
    await page.locator('#sidebar [role="tab"][data-tab="actors"]').click();
  }
  await expect(expanded).toBeVisible();
  await directory.getByText(name, { exact: true }).click();
  const sheet = actorSheet(page).filter({ hasText: name });
  await expect(sheet).toBeVisible();
  return sheet;
}

export async function showTab(sheet: Locator, tab: Tab | 'description'): Promise<void> {
  await sheet.locator(`[data-action="tab"][data-tab="${tab}"], nav a[data-tab="${tab}"]`).click();
  await expect(sheet.locator(`.tab[data-tab="${tab}"]`)).toBeVisible();
}

/** Ouvre la fiche d'un item par le menu de sa ligne. */
export async function editItem(page: Page, sheet: Locator, tab: Tab, id: string) {
  await clearNotifications(page);
  await showTab(sheet, tab);
  const row = sheet.locator(`.tab[data-tab="${tab}"] [data-id="${id}"], [data-item-id="${id}"]`);
  await row.first().hover();
  await row.first().locator('[data-action^="toggle-"][data-action$="controls"]').first().click();
  await sheet.locator('menu.controls-dropdown button:visible', { hasText: 'Edit' }).click();
  const opened = itemSheet(page, id);
  await expect(opened).toBeVisible();
  return opened;
}

/** Tout voiler ou tout révéler, par le drapeau ; le panneau a ses essais (`panel.spec.ts`). */
export async function setVeiled(gm: Page, uuid: string, veiled: boolean): Promise<void> {
  await gm.evaluate(
    async ({ uuid, veils, id }) => {
      await (await fromUuid(uuid)).setFlag(id, 'veils', veils);
    },
    { uuid, veils: STAGE_VEILS[veiled ? 1 : 4], id: MODULE_ID },
  );
}

/** Règle les voiles un par un, par le drapeau ; `veils` : ceux qui sont baissés. */
export async function setVeils(gm: Page, uuid: string, veils: Veil[]): Promise<void> {
  await gm.evaluate(
    async ({ uuid, state, id }) => {
      await (await fromUuid(uuid)).setFlag(id, 'veils', state);
    },
    { uuid, state: lowered(...veils), id: MODULE_ID },
  );
}

/** L'entrée du panneau dans le menu d'en-tête d'une fiche : Foundry 13 le pose dans la fiche, la 14 à part, sans action. */
export const panelEntry = (page: Page): Locator =>
  page.locator(
    '.controls-dropdown [data-action="cvpOpenPanel"], .context-items .context-item:has-text("Veiled Paths")',
  );

/** Ouvre le panneau par le menu d'en-tête de la fiche ; en Foundry 14, un clic pendant que le menu se place se perd. */
export async function clickPanelEntry(page: Page, sheet: Locator): Promise<void> {
  await expect(async () => {
    if (!(await panelEntry(page).isVisible())) {
      await sheet.locator('.window-header [data-action="toggleControls"]').click();
    }
    await panelEntry(page).click({ timeout: 2_000 });
    await expect(page.locator('.cvp-panel')).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
}

/** L'acteur tel que le serveur le donne à un nouvel arrivant. */
export const storedActor = (page: Page, uuid: string): Promise<any> =>
  page.evaluate(async (uuid) => {
    const { id } = await fromUuid(uuid);
    // La réponse brute : des documents construits d'après elle perdent les actions portées, et la demande `world` est
    // refusée en Foundry 14 quand elle est répétée (`retryAfter`).
    const { result } = await (foundry.helpers as any).SocketInterface.dispatch('modifyDocument', {
      type: 'Actor',
      action: 'get',
      operation: { query: { _id: id }, pack: null },
    });
    // Le système range les actions portées sous `system.__embedded` : remises dans `items`, comme chez le client.
    const unembed = (item: any) => {
      const carried = item.system?.__embedded?.items;
      if (carried) delete item.system.__embedded;
      item.items = (carried ?? item.items ?? []).map(unembed);
      return item;
    };
    result[0].items.forEach(unembed);
    return result[0];
  }, uuid);

/** Les items tels que le client les tient (`_source`) et tels que le serveur les donne à un nouvel arrivant. */
export async function readItems(page: Page, uuid: string): Promise<{ client: any[]; base: any[] }> {
  const stored = await storedActor(page, uuid);
  return page.evaluate(
    async ({ uuid, stored }) => {
      const actor = await fromUuid(uuid);
      // Les dates et auteurs de modification ne comptent pas.
      const plain = (items: any[]) =>
        JSON.parse(
          JSON.stringify(items, (key, value) => (key === '_stats' ? undefined : value)),
        ).sort((a: any, b: any) => a._id.localeCompare(b._id));
      return { client: plain(actor.toObject().items), base: plain(stored.items) };
    },
    { uuid, stored },
  );
}
