// Suivi de combat d'Advanced Encounters (#44), avec le vrai module : le nom d'une action, enregistré par celui qui l'a
// jouée, se lit selon le voile de chaque lecteur. L'essai échoue si ce module écrit ces noms ailleurs.
import type { Locator, Page } from '@playwright/test';
import { ITEMS, MODULE_ID, VEILED } from './content';
import { expect, settle, test } from './fixtures';
import { attendrePret, fermerFenetres } from './kit/foundry.mjs';
import { addNeighbour, enableModules, resetHeroes, use } from './seed';
import { setVeiled, setVeils } from './sheets';

const ENCOUNTERS = 'cosmere-advanced-encounters';
const REAL = ITEMS.breathe.name;
const NEUTRAL = VEILED.breathe.name;
const NAMED = '[data-tooltip-text][action-name], [data-tooltip-text][action-group-name]';

const reload = async (page: Page) => {
  await page.reload();
  await attendrePret(page);
};

/** Un combat commencé ; rend l'identifiant du combattant de chaque personnage. */
const startCombat = (gm: Page, uuids: string[]): Promise<string[]> =>
  gm.evaluate(async (uuids) => {
    const combat = await Combat.implementation.create({ active: true });
    const actors: any[] = await Promise.all(uuids.map((uuid) => fromUuid(uuid)));
    await combat.createEmbeddedDocuments(
      'Combatant',
      actors.map((actor) => ({ actorId: actor.id })),
    );
    await combat.startCombat();
    return actors.map((actor) => combat.combatants.find((c: any) => c.actorId === actor.id).id);
  }, uuids);

/** Le coût d'activation d'une action portée. */
const setCost = (gm: Page, uuid: string, id: string, type: string) =>
  gm.evaluate(
    async ({ uuid, id, type }) => {
      const cost = { type, value: type === 'act' || type === 'rea' ? 1 : null };
      await (await fromUuid(uuid)).items.get(id).update({ 'system.activation.cost': cost });
    },
    { uuid, id, type },
  );

const openTracker = async (page: Page) => {
  if (!(await page.locator('#sidebar-content.expanded #combat.active').count())) {
    await page.locator('#sidebar [role="tab"][data-tab="combat"]').click();
  }
  await expect(page.locator('#combat .combatant').first()).toBeVisible();
};

const row = (tracker: Locator, combatant: string) =>
  tracker.locator(`.combatant[data-combatant-id="${combatant}"]`);

/** Les infobulles qui portent un nom, sur la ligne d'un combattant. */
const tooltips = (tracker: Locator, combatant: string): Promise<string[]> =>
  row(tracker, combatant)
    .locator(NAMED)
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-tooltip-text')!));

/** Tout ce qui se lit du suivi, sauf les deux attributs qui servent à rendre l'action. */
const readable = (tracker: Locator): Promise<string> =>
  tracker.evaluate((element) => {
    const copy = element.cloneNode(true) as Element;
    for (const button of copy.querySelectorAll('[action-name], [action-group-name]')) {
      button.removeAttribute('action-name');
      button.removeAttribute('action-group-name');
    }
    return copy.outerHTML;
  });

test.describe('avec Advanced Encounters', () => {
  test.beforeEach(async ({ gm, player, bystanderSession }) => {
    await enableModules(gm, [ENCOUNTERS]);
    // Les notes de version du module, ouvertes au MJ à la première activation.
    await fermerFenetres(gm);
    await reload(player);
    await reload(bystanderSession.page);
  });
  test.afterEach(async ({ gm, player, bystanderSession }) => {
    await gm.evaluate(() => Combat.deleteDocuments(game.combats.map((combat: any) => combat.id)));
    await enableModules(gm, [ENCOUNTERS], false);
    await reload(player);
    await reload(bystanderSession.page);
  });

  test('les noms d’action du suivi se lisent selon le voile du lecteur', async ({
    gm,
    player,
    bystanderSession,
  }) => {
    const other = bystanderSession.page;
    const pages = [gm, player, other];
    const hero = await resetHeroes(gm, ['path', 'breathe']);
    const neighbour = await addNeighbour(gm);
    await setVeiled(gm, hero.uuid, true);
    const [own, next] = (await startCombat(gm, [hero.uuid, neighbour.uuid])) as [string, string];
    for (const page of pages) await openTracker(page);
    const tracker = (page: Page) => page.locator('#combat');

    // Dépensée par le MJ, puis par le joueur non voilé ; gratuite, spéciale et réaction ensuite.
    await setCost(gm, neighbour.uuid, neighbour.item, 'act');
    await settle(...pages);
    await use(gm, neighbour.uuid, neighbour.item);
    const spent = (name: string) => `Restore used action: ${name}`;
    await expect.poll(() => tooltips(tracker(player), next)).toEqual([spent(NEUTRAL)]);
    await use(other, neighbour.uuid, neighbour.item);
    await expect
      .poll(() => tooltips(tracker(player), next))
      .toEqual([spent(NEUTRAL), spent(NEUTRAL)]);
    for (const page of [gm, other]) {
      await expect.poll(() => tooltips(tracker(page), next)).toEqual([spent(REAL), spent(REAL)]);
    }
    for (const type of ['fre', 'spe', 'rea']) {
      await setCost(gm, neighbour.uuid, neighbour.item, type);
      await settle(...pages);
      await use(gm, neighbour.uuid, neighbour.item);
      await settle(...pages);
    }
    // Groupes réservés, l'un encore disponible, l'autre pris.
    await gm.evaluate(
      async ({ id, name }) => {
        const combatant = game.combat.combatants.get(id);
        await combatant.addReservedActionGroup(name, 2, 'banc');
        await combatant.addReservedActionGroup(name, 2, 'banc', 'rea');
      },
      { id: next, name: REAL },
    );
    for (const action of ['useAction', 'useReaction']) {
      await row(tracker(gm), next)
        .locator(`[data-action="${action}"][action-group-name="${REAL}"]`)
        .click();
      await settle(...pages);
    }

    const all = (name: string) =>
      [
        spent(name),
        spent(name),
        `Restore used reaction: ${name}`,
        `Remove used action: ${name}`,
        `Remove used action: ${name}`,
        `Use reserved action: ${name}`,
        `Use reserved reaction: ${name}`,
        expect.stringContaining(`Restore used reserved action (${name}): `),
        expect.stringContaining(`Restore used reserved reaction (${name}): `),
      ] as string[];
    const expectNames = async (page: Page, tracked: Locator, name: string) => {
      await expect
        .poll(async () => (await tooltips(tracked, next)).sort())
        .toEqual(expect.arrayContaining(all(name)));
      expect(await tooltips(tracked, next)).toHaveLength(all(name).length);
      const read = await readable(tracked);
      expect(read).toContain(name);
      expect(read).not.toContain(name === REAL ? NEUTRAL : REAL);
      // Ce que le module d'à côté relit pour rendre l'action.
      await expect(row(tracked, next).locator(`[action-name="${REAL}"]`)).toHaveCount(5);
    };
    await expectNames(player, tracker(player), NEUTRAL);
    await expectNames(gm, tracker(gm), REAL);
    await expectNames(other, tracker(other), REAL);

    // Le geste : l'infobulle au survol.
    for (const [page, name] of [
      [player, NEUTRAL],
      [other, REAL],
    ] as const) {
      await expect(async () => {
        await page.mouse.move(0, 0);
        await row(tracker(page), next).locator(`[action-name="${REAL}"]`).first().hover();
        await expect(page.locator('#tooltip.active')).toContainText(name, { timeout: 2_000 });
      }).toPass();
    }

    // Suivi détaché, puis révélation et retour du voile dans les deux.
    await player.evaluate(() => ui.combat.renderPopout());
    const popout = player.locator('#combat-popout');
    await expectNames(player, popout, NEUTRAL);
    await setVeils(gm, hero.uuid, ['surges', 'spren', 'radiant']);
    await expectNames(player, tracker(player), REAL);
    await expectNames(player, popout, REAL);
    // Stormlight révélée, le personnage du joueur garde ses autres voiles, chez lui seulement.
    const removed = (name: string) => [`Remove used action: ${name}`];
    await gm.evaluate(
      async ({ id, from, name }) => {
        // La classe des actions dépensées n'est pas publiée : on la prend sur une action du voisin.
        const UsedAction = game.combat.combatants.get(from).specialActionsUsed[0].constructor;
        await game.combat.combatants.get(id).useSpecialAction(new UsedAction(1, name));
      },
      { id: own, from: next, name: ITEMS.spark.name },
    );
    await expect.poll(() => tooltips(tracker(player), own)).toEqual(removed(VEILED.spark.name));
    // Le second joueur n'observe pas ce personnage : Advanced Encounters ne lui en montre pas les actions.
    await expect.poll(() => tooltips(tracker(gm), own)).toEqual(removed(ITEMS.spark.name));
    expect(await tooltips(tracker(other), own)).toEqual([]);
    await row(tracker(player), own).locator('[data-action="restoreSpecialAction"]').click();
    await expect.poll(() => tooltips(tracker(player), own)).toEqual([]);
    await setVeiled(gm, hero.uuid, true);
    await expectNames(player, tracker(player), NEUTRAL);
    await expectNames(player, popout, NEUTRAL);
    // Le joueur arrive voilé.
    await reload(player);
    await openTracker(player);
    await expectNames(player, tracker(player), NEUTRAL);

    // Le joueur voilé rend l'action de son personnage, jouée par le MJ ; le MJ rend celle du voisin.
    await setCost(gm, hero.uuid, hero.items.breathe, 'act');
    await settle(...pages);
    await use(gm, hero.uuid, hero.items.breathe);
    await expect.poll(() => tooltips(tracker(player), own)).toEqual([spent(NEUTRAL)]);
    await expect.poll(() => tooltips(tracker(gm), own)).toEqual([spent(REAL)]);
    await row(tracker(player), own).locator('[data-action="restoreAction"]').click();
    for (const page of pages) await expect.poll(() => tooltips(tracker(page), own)).toEqual([]);
    const restored = row(tracker(gm), next).locator(
      `[data-action="restoreAction"][action-name="${REAL}"]`,
    );
    await restored.first().click();
    await expect(restored).toHaveCount(1);
    await expect
      .poll(async () => (await tooltips(tracker(player), next)).length)
      .toBe(all(NEUTRAL).length - 1);
  });
});

test('sans Advanced Encounters, le suivi du système s’affiche sans erreur', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path', 'breathe']);
  await setVeiled(gm, hero.uuid, true);
  expect(await player.evaluate((id) => !!game.modules.get(id)?.active, ENCOUNTERS)).toBe(false);
  const errors: string[] = [];
  const listen = (error: Error) => void errors.push(String(error.stack));
  player.on('pageerror', listen);
  await startCombat(gm, [hero.uuid]);
  await openTracker(player);
  await setVeiled(gm, hero.uuid, false);
  await settle(gm, player);
  player.off('pageerror', listen);
  expect(errors.filter((error) => error.includes(MODULE_ID))).toEqual([]);
});
