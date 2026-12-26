// HUD de combat ouvert (#35) : Argon n'est pas dans le banc, une doublure de `ui.ARGON` écrit les noms à son
// rendu, comme lui : à `refresh`, et à `bind` seulement pour une autre cible (Argon 6 ignore la même, #52).
import { HERO, ITEMS, VEILED } from './content';
import { expect, test } from './fixtures';
import { resetHeroes } from './seed';
import { setVeiled } from './sheets';

test('le HUD ouvert chez le joueur suit le voile et la révélation', async ({ gm, player }) => {
  const hero = await resetHeroes(gm, ['path', 'inhale']);
  await player.evaluate((name) => {
    const element = document.createElement('div');
    element.id = 'cvp-e2e-hud';
    document.body.append(element);
    const actor: any = game.actors.getName(name);
    const hud = {
      _actor: null as any,
      _target: null as any,
      _tooltip: null,
      refresh() {
        element.textContent = [...hud._target.items].map((item: any) => item.name).join(', ');
      },
      bind(target: any) {
        if (target === hud._target) return;
        hud._actor = hud._target = target;
        hud.refresh();
      },
    };
    hud.bind(actor);
    (ui as any).ARGON = hud;
  }, HERO);
  const hud = player.locator('#cvp-e2e-hud');
  try {
    await expect(hud).toContainText(ITEMS.inhale.name);
    await setVeiled(gm, hero.uuid, true);
    await expect(hud).toContainText(VEILED.inhale.name);
    await expect(hud).not.toContainText(ITEMS.inhale.name);
    await setVeiled(gm, hero.uuid, false);
    await expect(hud).toContainText(ITEMS.inhale.name);
  } finally {
    await player.evaluate(() => {
      delete (ui as any).ARGON;
      document.querySelector('#cvp-e2e-hud')?.remove();
    });
  }
});
