import { describe, expect, it } from 'vitest';
import { MODULE_ID } from '../src/constants';
import { ownsVeiled, type OwnedActor, type Reader } from '../src/reader';
import { stageVeils, type Stage } from '../src/veils';

const user = { isGM: false };
const actor = (stage: Stage, owner: Reader = user, type = 'character'): OwnedActor => ({
  type,
  flags: { [MODULE_ID]: { veils: stageVeils(stage) } },
  testUserPermission: (asked) => asked === owner,
});

describe('lecteur voilé', () => {
  it('possède au moins un personnage dont le voile Stormlight est baissé', () => {
    expect(ownsVeiled(user, [actor(4), actor(1)])).toBe(true);
    expect(ownsVeiled(user, [actor(4), actor(2)])).toBe(false);
    expect(ownsVeiled(user, [])).toBe(false);
  });

  it('ni le MJ, ni un autre joueur, ni le propriétaire d’un adversaire', () => {
    const gm = { isGM: true };
    expect(ownsVeiled(gm, [actor(1, gm)])).toBe(false);
    expect(ownsVeiled({ isGM: false }, [actor(1)])).toBe(false);
    expect(ownsVeiled(user, [actor(1, user, 'adversary')])).toBe(false);
    expect(ownsVeiled(null, [actor(1)])).toBe(false);
  });
});
