import type { SheetActor } from './documents';
import { readOption } from './settings';
import { readVeils, revealedVeils, type VeilState } from './veils';

/** Dernier état connu de chaque personnage : le hook de mise à jour ne donne que le changement. */
const known = new Map<string, VeilState>();

export function rememberVeils(actors: Iterable<SheetActor>): void {
  for (const actor of actors) known.set(actor.id, readVeils(actor));
}

export const SOUND = 'sounds/notify.wav';

/**
 * Au joueur propriétaire du personnage, quand un voile se lève : un message et un son, chacun désactivable. Le texte ne
 * nomme que ce qui vient d'être révélé. Baisser un voile n'annonce rien.
 */
export function announceReveal(actor: SheetActor): void {
  const before = known.get(actor.id);
  const after = readVeils(actor);
  known.set(actor.id, after);
  if (!before || game.user?.isGM || !actor.isOwner) return;
  const revealed = revealedVeils(before, after);
  if (!revealed.length) return;
  const i18n = game.i18n!;
  if (readOption('announce.message')) {
    const topics = revealed.map((veil) => i18n.localize(`CVP.Veils.${veil}.Name`)).join(', ');
    ui.notifications!.info(i18n.format('CVP.Announce.Text', { name: actor.name, topics }));
  }
  if (readOption('announce.sound')) {
    const { AudioHelper } = foundry.audio as unknown as {
      AudioHelper: { play(data: object, push: boolean): unknown };
    };
    void AudioHelper.play({ src: SOUND, volume: 0.6, loop: false }, false);
  }
}
