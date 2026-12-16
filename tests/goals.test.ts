import { describe, expect, it, vi } from 'vitest';
import { completeOnce, type EventType } from '../src/goals';

const goal = {};
const patched = (author: string | undefined, config: Partial<EventType> = {}) => {
  const type: EventType = { host: 'source', ...config };
  completeOnce(
    type,
    () => author,
    () => 'me',
  );
  return type;
};

describe('récompense d’un goal', () => {
  it('ne s’exécute que chez celui qui a coché', () => {
    expect(patched('me').condition!(goal)).toBe(true);
    expect(patched('other').condition!(goal)).toBe(false);
  });

  it('laisse faire le système quand l’auteur est inconnu', () => {
    expect(patched(undefined).condition!(goal)).toBe(true);
  });

  it('s’efface quand le système transmet l’utilisateur ou choisit un autre hôte', () => {
    expect(patched('other').condition!(goal, {}, 'other')).toBe(true);
    expect(patched('other', { host: 'owner' }).condition!(goal)).toBe(true);
  });

  it('garde la condition du système, avec ses arguments', () => {
    const condition = vi.fn(() => false);
    expect(patched('me', { condition }).condition!(goal, 1)).toBe(false);
    expect(condition).toHaveBeenCalledWith(goal, 1);
  });

  it('ne fait rien sans ce type d’événement', () => {
    expect(() =>
      completeOnce(
        undefined,
        () => 'other',
        () => 'me',
      ),
    ).not.toThrow();
  });
});
