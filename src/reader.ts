// Le lecteur voilé (#42) : ce que son personnage ne sait pas, il ne doit pas le lire non plus chez un autre.
import { readVeils, type Flagged } from './veils.ts';

/** Ce que le module lit d'un utilisateur et d'un personnage de Foundry. */
export interface Reader {
  readonly isGM: boolean;
}
export type OwnedActor = Flagged & {
  readonly type: string;
  testUserPermission(user: Reader, permission: 'OWNER'): boolean;
};

/** Pas MJ, et propriétaire d'au moins un personnage dont le voile Stormlight est baissé. */
export function ownsVeiled(user: Reader | null | undefined, actors: Iterable<OwnedActor>): boolean {
  if (!user || user.isGM) return false;
  for (const actor of actors) {
    if (actor.type !== 'character' || !readVeils(actor).stormlight) continue;
    if (actor.testUserPermission(user, 'OWNER')) return true;
  }
  return false;
}

/** Jugé à chaque appel : les items se préparent avant les hooks qui annonceraient le changement. */
export const isVeiledReader = (
  user: Reader | null | undefined = game.user as Reader | null,
): boolean => ownsVeiled(user, (game.actors ?? []) as unknown as Iterable<OwnedActor>);
