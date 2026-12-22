// libWrapper (#36) : avec un autre module qui enveloppe `renderHTML` par lui (les règles fictives jouent Advanced Cards),
// aucun avertissement de conflit au chargement, et les cartes restent voilées.
import type { Page } from '@playwright/test';
import { ITEMS, RULES_ID, VEILED } from './content';
import { expect, test } from './fixtures';
import { attendrePret } from './kit/foundry.mjs';
import { enableModules, resetHeroes } from './seed';
import { setVeiled } from './sheets';

test('avec libWrapper, pas d’avertissement de conflit et les cartes sont voilées', async ({
  gm,
  player,
}) => {
  const warnings: string[] = [];
  const listeners = [gm, player].map((page) => {
    const listen = (message: { text(): string }) => {
      if (/non-libWrapper wrapping|more likely to conflict/.test(message.text())) {
        warnings.push(message.text());
      }
    };
    page.on('console', listen);
    return () => page.off('console', listen);
  });
  const reload = async (page: Page) => {
    await page.reload();
    await attendrePret(page);
  };
  expect(await gm.evaluate(() => !!game.modules.get('lib-wrapper')), 'lib-wrapper installé').toBe(
    true,
  );
  try {
    await enableModules(gm, ['lib-wrapper']);
    await reload(player);

    for (const page of [gm, player]) {
      expect(
        await page.evaluate((rules) => {
          const { renderHTML } = Object.getOwnPropertyDescriptors(
            CONFIG.ChatMessage.documentClass.prototype,
          ) as any;
          return {
            wrapped: !!renderHTML?.get?._lib_wrapper,
            other: (game.modules.get(rules) as any).wrapsCards as boolean,
          };
        }, RULES_ID),
      ).toEqual({ wrapped: true, other: true });
    }

    const hero = await resetHeroes(gm, ['path', 'inhale']);
    const card = player.locator('#chat .chat-message').last();
    await setVeiled(gm, hero.uuid, true);
    await gm.evaluate(
      async ({ uuid, id }) => {
        const actor: any = await fromUuid(uuid);
        await actor.useItem(actor.items.get(id));
      },
      { uuid: hero.uuid, id: hero.items.inhale },
    );
    await expect(card).toContainText(VEILED.inhale.name);
    await expect(player.locator('#chat')).not.toContainText(ITEMS.inhale.name);
    await setVeiled(gm, hero.uuid, false);
    await expect(card).toContainText(ITEMS.inhale.name);
    expect(warnings).toEqual([]);
  } finally {
    for (const stop of listeners) stop();
    await enableModules(gm, ['lib-wrapper'], false);
    await reload(player);
  }
});
