import { describe, expect, it, vi } from 'vitest';
import { redrawHud, type CombatHud } from '../src/hud.ts';

const token = { name: 'jeton' };
const hud = (over: Partial<CombatHud> = {}) => ({
  _actor: { id: 'hero' },
  _target: token,
  _tooltip: null,
  bind: vi.fn(),
  ...over,
});

describe('redrawHud', () => {
  it('relie à nouveau le HUD ouvert sur ce personnage', () => {
    const open = hud();
    const hide = vi.fn();
    redrawHud(open, { id: 'hero' }, hide);
    expect(open.bind).toHaveBeenCalledExactlyOnceWith(token);
    expect(hide).not.toHaveBeenCalled();
  });

  it('retire l’infobulle affichée, qui porte l’ancien nom', () => {
    const destroy = vi.fn();
    const hide = vi.fn();
    redrawHud(hud({ _tooltip: { _destroy: destroy } }), { id: 'hero' }, hide);
    expect(destroy).toHaveBeenCalledWith(true);
    expect(hide).toHaveBeenCalled();
  });

  it('ne fait rien sans Argon, HUD fermé ou personnage différent', () => {
    expect(() => redrawHud(undefined, { id: 'hero' }, vi.fn())).not.toThrow();
    for (const other of [hud({ _target: null }), hud({ _actor: null }), hud()]) {
      redrawHud(other, { id: other._actor && other._target ? 'other' : 'hero' }, vi.fn());
      expect(other.bind).not.toHaveBeenCalled();
    }
  });
});
