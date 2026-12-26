// Arbre de talents d'un Path ou d'un pouvoir : fermé au joueur tant que Surges est baissé (#7, #24), réécrit ensuite.
import type { Locator, Page } from '@playwright/test';
import { CONNECTION, GROUP, ITEMS, SENSITIVE, VEILED } from './content';
import { expect, test } from './fixtures';
import { attendrePret } from './kit/foundry.mjs';
import { leaks, VEIL_IDS } from './leaks';
import { resetHeroes } from './seed';
import { editItem, itemSheet, openActor, setVeils, showTab, type Veil } from './sheets';

const NEUTRAL_TREE = 'You cannot make sense of this yet.';
const STAGE: Record<1 | 2, Veil[]> = {
  1: [...VEIL_IDS],
  2: ['surges', 'spren', 'radiant', 'lore'],
};

/** La version du système est au moins la 3.2.0. */
const hasTreeButton = (version: string): boolean =>
  version.localeCompare('3.2.0', undefined, { numeric: true }) >= 0;

/** Ouvre la fiche du Path depuis la fiche du personnage, sur l'onglet Talents. */
async function openTree(page: Page, id: string): Promise<Locator> {
  const sheet = await openActor(page);
  await sheet.locator('.path .title').click();
  const path = itemSheet(page, id);
  await expect(path).toBeVisible();
  await showTab(path, 'talents');
  return path;
}

const talents = (path: Locator) => path.locator('.tab[data-tab="talents"]');

async function expectClosed(path: Locator) {
  await expect(talents(path)).toContainText(NEUTRAL_TREE);
  await expect(path.locator('canvas')).toHaveCount(0);
  expect(await talents(path).textContent()).not.toMatch(SENSITIVE);
}

/** Centre des nœuds de l'arbre semé, à l'échelle 1. */
const NODES = { spark: [130, 130], glow: [130, 260] } as const;

async function expectOpen(
  page: Page,
  path: Locator,
  name: string = ITEMS.spark.name,
  node: keyof typeof NODES = 'spark',
) {
  await expect(path.locator('canvas')).toBeVisible();
  await expect(talents(path)).not.toContainText(NEUTRAL_TREE);
  // Survol du nœud, rejoué jusqu'à ce que l'arbre soit dessiné.
  const tooltip = page.locator('#tooltip');
  const [x, y] = NODES[node];
  await expect(async () => {
    await page.mouse.move(5, 5);
    const box = (await path.locator('canvas').boundingBox())!;
    await page.mouse.move(box.x + x, box.y + y, { steps: 4 });
    await expect(tooltip).toContainText(name, { timeout: 1_500 });
  }).toPass({ timeout: 30_000 });
  return tooltip;
}

/** Titres des groupes dessinés, lus dans le canevas des arbres ouverts. */
const groupTitles = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...(foundry.applications.instances as any).values()]
      .flatMap((app: any) => Object.values(app.components ?? {}))
      .filter((view: any) => view.canvasTree && view.app.world.visible)
      .flatMap((view: any) => view.canvasTree.nodes)
      .flatMap((node: any) => (node.header ? [node.header.text.text as string] : [])),
  );

test('joueur : l’arbre suit les voiles sans recharger, dans les deux sens', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path']);
  await setVeils(gm, hero.uuid, STAGE[1]);
  await player.evaluate(() => ((window as any).sameLoad = true));
  const path = await openTree(player, hero.items.path);
  await expectClosed(path);
  // Fermé aussi quand on change d'onglet et qu'on revient.
  await showTab(path, 'details');
  await showTab(path, 'talents');
  await expectClosed(path);

  await setVeils(gm, hero.uuid, STAGE[2]);
  await expectClosed(path);

  // Étape 3 : l'arbre s'ouvre.
  await setVeils(gm, hero.uuid, ['lore']);
  await expectOpen(player, path);

  // Voiles un par un : seul Surges ferme l'arbre.
  await setVeils(gm, hero.uuid, ['spren', 'lore']);
  await expectOpen(player, path);
  await setVeils(gm, hero.uuid, ['surges']);
  await expectClosed(path);
  await setVeils(gm, hero.uuid, []);
  await expectOpen(player, path);

  expect(await player.evaluate(() => (window as any).sameLoad)).toBe(true);
});

// cosmere-rpg 3.2.0 : bouton « Open Talent Tree » dans l'onglet Talents du personnage.
test('joueur : le bouton « Open Talent Tree » suit les voiles', async ({ gm, player }) => {
  const version = await gm.evaluate(() => game.system.version);
  test.skip(!hasTreeButton(version), `pas de bouton sous cosmere-rpg ${version}`);
  const hero = await resetHeroes(gm, ['path', 'spark']);
  const open = async () => {
    const sheet = await openActor(player);
    await showTab(sheet, 'talents');
    await sheet
      .locator('.tab[data-tab="talents"] [data-action="open-talent-tree"]')
      .first()
      .click();
    const path = itemSheet(player, hero.items.path);
    await expect(path.locator('.tab[data-tab="talents"]')).toBeVisible();
    return path;
  };
  const close = async (path: Locator) => {
    await path.locator('[data-action="close"]').click();
    await expect(path).toHaveCount(0);
  };

  await setVeils(gm, hero.uuid, STAGE[1]);
  let path = await open();
  await expectClosed(path);
  expect(await leaks(path)).toEqual([]);
  await close(path);

  await setVeils(gm, hero.uuid, ['stormlight', 'spren', 'radiant', 'philosophy', 'lore']);
  path = await open();
  await expectOpen(player, path, VEILED.spark.name);
});

test('joueur : arbre ouvert, autres voiles baissés, textes réécrits et suivis sans recharger', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path']);
  // Tout ce qui s'est lu dans l'infobulle, même un instant.
  await player.evaluate(() => {
    const seen: string[] = ((window as any).seenTips = []);
    const tip = document.getElementById('tooltip')!;
    const activate = game.tooltip.activate;
    (game.tooltip as any).activate = function (...args: any[]) {
      const result = (activate as any).apply(this, args);
      requestAnimationFrame(() => seen.push(tip.textContent ?? ''));
      return result;
    };
  });
  try {
    await setVeils(gm, hero.uuid, ['stormlight', 'spren', 'radiant', 'philosophy', 'lore']);
    const path = await openTree(player, hero.items.path);
    let tooltip = await expectOpen(player, path, VEILED.spark.name);
    await expect(tooltip).toContainText(VEILED.spark.description);
    tooltip = await expectOpen(player, path, VEILED.glow.name, 'glow');
    for (const text of [
      VEILED.glow.description,
      VEILED.spark.name,
      VEILED.goal.name,
      VEILED.connection,
    ]) {
      await expect(tooltip).toContainText(text);
    }
    expect(await groupTitles(player)).toEqual([VEILED.group]);
    // Relevé à l'image qui suit : on l'attend.
    const tips = () => player.evaluate(() => (window as any).seenTips as string[]);
    await expect.poll(async () => (await tips()).length).toBeGreaterThan(1);
    const seen = await tips();
    expect(seen.filter((text) => SENSITIVE.test(text))).toEqual([]);
    // La fiche de l'arbre montrerait l'original.
    expect(await treeLinks(path)).toBe(0);

    // Spren avant les autres, puis le reste, puis retour en arrière, fiche ouverte.
    await setVeils(gm, hero.uuid, ['stormlight', 'radiant']);
    // Le nom ne change pas ici : le survol est rejoué jusqu'au texte qui change, pas sur l'ancienne infobulle.
    tooltip = await expectOpen(player, path, ITEMS.glow.description, 'glow');
    await expect(tooltip).toContainText(VEILED.glow.name);
    await expect(tooltip).toContainText(CONNECTION);
    await expect(tooltip).toContainText(VEILED.goal.name);
    await expect.poll(() => groupTitles(player)).toEqual([GROUP]);
    await setVeils(gm, hero.uuid, []);
    tooltip = await expectOpen(player, path, ITEMS.glow.name, 'glow');
    await expect(tooltip).toContainText(ITEMS.goal.name);
    expect(await treeLinks(path)).toBe(1);
    await setVeils(gm, hero.uuid, ['spren']);
    tooltip = await expectOpen(player, path, VEILED.glow.description, 'glow');
    await expect(tooltip).toContainText(ITEMS.glow.name);
    await expect.poll(() => groupTitles(player)).toEqual([VEILED.group]);
    // Le MJ lit l'original.
    const gmPath = await openTree(gm, hero.items.path);
    await expect(await expectOpen(gm, gmPath)).toContainText(ITEMS.spark.description);
    expect(await groupTitles(gm)).toEqual([GROUP]);
  } finally {
    // La page sert aux essais suivants : retour à la méthode de la classe.
    await player.evaluate(() => delete (game.tooltip as any).activate);
  }
});

test('joueur : talent obtenu, autres voiles baissés : annonce neutre, original enregistré', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path']);
  await setVeils(gm, hero.uuid, ['stormlight', 'spren', 'radiant']);
  const path = await openTree(player, hero.items.path);
  await expectOpen(player, path, VEILED.spark.name);
  const box = (await path.locator('canvas').boundingBox())!;
  await player.mouse.click(box.x + NODES.spark[0], box.y + NODES.spark[1]);
  await expect(player.locator('#notifications')).toContainText(VEILED.spark.name);
  await expect(player.locator('#notifications')).not.toContainText(SENSITIVE);
  const names = (page: Page) =>
    page.evaluate(
      async (uuid) =>
        (await fromUuid(uuid)).items
          .filter((item: any) => item.type === 'talent')
          .map((item: any) => [
            item.name,
            item._source.name,
            item._source.system.description.value,
          ]),
      hero.uuid,
    );
  const stored = `<p>${ITEMS.spark.description}</p>`;
  await expect.poll(() => names(player)).toEqual([[VEILED.spark.name, ITEMS.spark.name, stored]]);
  expect(await names(gm)).toEqual([[ITEMS.spark.name, ITEMS.spark.name, stored]]);
});

test('joueur : fiche ouverte après coup, voilé avant son arrivée', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, ['path']);
  await setVeils(gm, hero.uuid, STAGE[1]);
  await player.reload();
  await attendrePret(player);
  await expectClosed(await openTree(player, hero.items.path));
});

test('MJ : l’arbre marche à toute étape', async ({ gm }) => {
  const hero = await resetHeroes(gm, ['path']);
  for (const lowered of [STAGE[1], STAGE[2], ['lore'], []] as Veil[][]) {
    await setVeils(gm, hero.uuid, lowered);
    const path = await openTree(gm, hero.items.path);
    await expectOpen(gm, path);
    await path.locator('[data-action="close"]').click();
    await expect(path).toHaveCount(0);
  }
});

test('joueur : l’arbre d’un Path héroïque ne change pas', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, ['path']);
  // Un Path héroïque sans mot sensible, qui porte le même arbre.
  const id = await gm.evaluate(async (uuid) => {
    const actor = await fromUuid(uuid);
    const radiant = actor.items.find((item: any) => item.type === 'path');
    const [created] = await actor.createEmbeddedDocuments('Item', [
      {
        name: 'Order of the Plain Lamp',
        type: 'path',
        system: { id: 'plain-lamp', type: 'heroic', talentTree: radiant.system.talentTree },
      },
    ]);
    await radiant.delete();
    return created.id as string;
  }, hero.uuid);
  await setVeils(gm, hero.uuid, STAGE[1]);
  const path = await openTree(player, id);
  await expectOpen(player, path);
});

// Le pouvoir (surge) a la même fiche à onglet Talents que le Path (#20).
/** Ouvre la fiche du pouvoir depuis l'onglet Talents du personnage, sur l'onglet Talents de la fiche. */
async function openPowerTree(page: Page, id: string): Promise<Locator> {
  const power = await editItem(page, await openActor(page), 'talents', id);
  await showTab(power, 'talents');
  return power;
}

/** Lien vers la fiche de l'arbre, dans l'onglet Détails : cette fiche montre l'original. */
async function treeLinks(power: Locator): Promise<number> {
  await showTab(power, 'details');
  const count = await power.locator('.tab[data-tab="details"] a.content-link').count();
  await showTab(power, 'talents');
  return count;
}

test('joueur : l’arbre d’un pouvoir suit les voiles sans recharger, dans les deux sens', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path', 'lampcraft']);
  await setVeils(gm, hero.uuid, STAGE[1]);
  await player.evaluate(() => ((window as any).sameLoad = true));
  const power = await openPowerTree(player, hero.items.lampcraft);
  await expectClosed(power);
  expect(await treeLinks(power)).toBe(0);
  await showTab(power, 'details');
  await showTab(power, 'talents');
  await expectClosed(power);

  await setVeils(gm, hero.uuid, STAGE[2]);
  await expectClosed(power);
  expect(await treeLinks(power)).toBe(0);

  await setVeils(gm, hero.uuid, ['lore']);
  await expectOpen(player, power);
  expect(await treeLinks(power)).toBe(1);

  await setVeils(gm, hero.uuid, ['spren', 'lore']);
  await expectOpen(player, power);
  expect(await treeLinks(power)).toBe(0);
  await setVeils(gm, hero.uuid, ['radiant']);
  await expectOpen(player, power, VEILED.spark.name);
  await setVeils(gm, hero.uuid, ['surges']);
  await expectClosed(power);
  await setVeils(gm, hero.uuid, ['lore']);
  await expectOpen(player, power);
  // La surge elle-même reste visible.
  await expect(power.locator('.sheet-header input[name="name"]')).toHaveValue(ITEMS.lampcraft.name);
  expect(await player.evaluate(() => (window as any).sameLoad)).toBe(true);
});

test('joueur : la fiche de l’arbre n’est pas atteinte depuis Détails avant l’étape 3', async ({
  gm,
  player,
}) => {
  const hero = await resetHeroes(gm, ['path', 'lampcraft']);
  await setVeils(gm, hero.uuid, STAGE[1]);
  const path = await openTree(player, hero.items.path);
  await showTab(path, 'details');
  await expect(path.locator('.tab[data-tab="details"] a.content-link')).toHaveCount(0);
  await expect(player.locator('.application.sheet.talent-tree')).toHaveCount(0);
});

test('MJ : l’arbre d’un pouvoir marche à toute étape', async ({ gm }) => {
  const hero = await resetHeroes(gm, ['path', 'lampcraft']);
  for (const lowered of [STAGE[1], STAGE[2], ['lore'], []] as Veil[][]) {
    await setVeils(gm, hero.uuid, lowered);
    const power = await openPowerTree(gm, hero.items.lampcraft);
    await expectOpen(gm, power);
    expect(await treeLinks(power)).toBe(1);
    await power.locator('[data-action="close"]').click();
    await expect(power).toHaveCount(0);
  }
});

test('joueur : un pouvoir sans mot ni type sensible garde son arbre', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, ['path', 'lampcraft']);
  const id = await gm.evaluate(async (uuid) => {
    const actor = await fromUuid(uuid);
    const surge = actor.items.find((item: any) => item.type === 'power');
    const [created] = await actor.createEmbeddedDocuments('Item', [
      {
        name: 'Plain Knack',
        type: 'power',
        system: { id: 'plain-knack', type: 'none', talentTree: surge.system.talentTree },
      },
    ]);
    return created.id as string;
  }, hero.uuid);
  await setVeils(gm, hero.uuid, STAGE[1]);
  const power = await openPowerTree(player, id);
  await expectOpen(player, power);
});
