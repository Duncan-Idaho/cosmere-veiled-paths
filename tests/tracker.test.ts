import { describe, expect, it } from 'vitest';
import { relabel } from '../src/sheets';
import { trackerTooltip, veilTracker } from '../src/tracker';
import { by } from './judge';

const NAME = 'Breathe Stormlight';
const NEUTRAL = 'Recharge Investiture';
const { text } = relabel({ flags: {} }, { ...by, reader: true });

describe('infobulle du suivi de combat', () => {
  it.each([
    [`Restore used action: ${NAME}`, NAME, 'base', `Restore used action: ${NEUTRAL}`],
    [`Remove used action: ${NAME}`, NAME, null, `Remove used action: ${NEUTRAL}`],
    [`Use reserved action: ${NAME}`, null, NAME, `Use reserved action: ${NEUTRAL}`],
    [
      `Restore used reserved action (${NAME}): Strike`,
      'Strike',
      NAME,
      `Restore used reserved action (${NEUTRAL}): Strike`,
    ],
    ['Restore used action: Strike', 'Strike', 'base', 'Restore used action: Strike'],
    // Une autre mise en forme : la phrase entière est lue.
    [`${NAME} (restore)`, NAME, 'base', `${NEUTRAL} (restore)`],
  ])('%s', (tooltip, name, group, expected) => {
    expect(trackerTooltip(tooltip, name, group, text)).toBe(expected);
  });

  it('un nom connu du seul catalogue est reconnu entier', () => {
    const rewrite = (value: string) => (value === 'Lamp Trick' ? 'Trick' : value);
    expect(trackerTooltip('Restore: Lamp Trick', 'Lamp Trick', 'base', rewrite)).toBe(
      'Restore: Trick',
    );
  });
});

describe('veilTracker', () => {
  const button = (attributes: Record<string, string>) => ({
    attributes,
    getAttribute: (name: string) => attributes[name] ?? null,
    setAttribute: (name: string, value: string) => void (attributes[name] = value),
    closest: () => ({ dataset: { combatantId: 'one' } }),
  });

  it('suit le voile dans les deux sens, sans toucher aux attributs qui rendent l’action', () => {
    const original = {
      'data-tooltip-text': `Restore used action: ${NAME}`,
      'action-name': NAME,
      'action-group-name': 'base',
    };
    const spent = button({ ...original });
    const element = { querySelectorAll: () => [spent] } as unknown as Element;
    const veiled = { ...original, 'data-tooltip-text': `Restore used action: ${NEUTRAL}` };
    for (let twice = 0; twice < 2; twice++) {
      veilTracker(element, () => text);
      expect(spent.attributes).toEqual(veiled);
    }
    veilTracker(element, (id) => (id === 'one' ? (value) => value : text));
    expect(spent.attributes).toEqual(original);
  });
});
