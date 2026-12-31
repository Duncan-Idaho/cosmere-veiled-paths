// Fiche en droit Limité (cosmere-rpg 3.2) : le système n'y rend que ce que le réglage `limitedVisibility` permet.
import type { Page } from '@playwright/test';
import { HERO, ITEMS, PLAYER, SENSITIVE } from './content';
import { expect, test } from './fixtures';
import { leaks, leaksInTabs } from './leaks';
import { resetHeroes } from './seed';
import { itemSheet, openActor, setVeiled, showTab } from './sheets';

/** Tout ce que le réglage peut montrer à un droit Limité. */
const EVERYTHING = Object.fromEntries(
  [
    'attributes',
    'defenses',
    'level',
    'resourceBars',
    'resourceValues',
    'skills',
    'expertises',
    'immunities',
    'notesTab',
    'appearance',
    'biography',
    'notes',
    'equipmentTab',
    'effectsTab',
    'ancestry',
    'culture',
    'path',
    'actionsTab',
    'talentsTab',
    'goalsTab',
  ].map((key) => [key, true]),
);

const limit = (gm: Page, uuid: string) =>
  gm.evaluate(
    async ({ uuid, player }) => {
      const actor: any = await fromUuid(uuid);
      const { LIMITED } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
      await actor.update({ ownership: { [game.users.getName(player).id]: LIMITED } });
    },
    { uuid, player: PLAYER },
  );

for (const [title, everything] of [
  ['par défaut', false],
  ['tout montré', true],
] as const) {
  test(`joueur : fiche en droit Limité, réglage ${title} : rien ne se lit`, async ({
    gm,
    player,
    reglages,
  }) => {
    if (everything) {
      await reglages.poser('cosmere-rpg.limitedVisibility', {
        limited: { character: EVERYTHING, adversary: {} },
      });
    }
    const hero = await resetHeroes(gm, ['path', 'lampcraft', 'spark', 'breathe', 'goal']);
    await setVeiled(gm, hero.uuid, true);
    await limit(gm, hero.uuid);

    const sheet = await openActor(player, HERO);
    // Le Path se lit, voilé : son nom reste, son type est réécrit.
    await expect(sheet.locator('.path .title')).toContainText(ITEMS.path.name);
    // Le droit Limité est bien celui de la 3.2 : l'onglet Talents n'est rendu que si le réglage le montre.
    await expect(sheet.locator('nav a[data-tab="talents"]')).toHaveCount(everything ? 1 : 0);
    expect(await leaks(sheet)).toEqual([]);
    expect(await leaksInTabs(sheet, SENSITIVE)).toEqual([]);

    // La fiche du Path s'ouvre depuis cette fiche : aussi voilée.
    await showTab(sheet, 'details');
    await sheet.locator('.path .title').click();
    const path = itemSheet(player, hero.items.path);
    await expect(path).toBeVisible();
    expect(await leaks(path)).toEqual([]);
    expect(await leaksInTabs(path, SENSITIVE)).toEqual([]);
  });
}
