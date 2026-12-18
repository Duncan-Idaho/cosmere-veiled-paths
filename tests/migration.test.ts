import { describe, expect, it } from 'vitest';
import { originalOf, planMigration, secretBlocks, type LegacyItem } from '../src/migration';
import { buildCatalogue } from '../scripts/build-catalogue';
import { addCatalogue } from '../src/catalogue';
import { by } from './judge';
import { stageVeils } from '../src/veils';

addCatalogue(
  buildCatalogue(
    [
      {
        name: 'Lampcraft',
        type: 'talent',
        system: {
          id: 'lampcraft',
          description: { value: '<p>Spend Stormlight to <em>brighten</em> a lamp.</p>' },
        },
      },
    ],
    { select: () => 'id', rules: [['S', /Stormlight/g, 'Investiture']], forbidden: {} },
  ),
);
const NEUTRAL = '<p>You do not understand this yet.</p>';
const ORIGINAL = '<p>Spend Stormlight to <em>brighten</em> a lamp.</p>\n<p>Second paragraph.</p>';

const secret = (inner: string, revealed = false) =>
  `<section class="secret${revealed ? ' revealed' : ''}" id="secret-x">${inner}</section>`;
/** Macro : le bloc original est celui que le joueur ne voit pas tant que `revele` est faux. */
const pair = (revele: boolean, order: 'hidden-first' | 'revealed-first') => {
  const hidden = secret(revele ? NEUTRAL : ORIGINAL);
  const revealed = secret(revele ? ORIGINAL : NEUTRAL, true);
  return order === 'hidden-first' ? hidden + revealed : revealed + hidden;
};

const legacy = (value: string, revele: boolean, more: Partial<LegacyItem> = {}): LegacyItem => ({
  id: 'a',
  type: 'talent',
  identifier: 'lampcraft',
  name: 'Something unfamiliar',
  description: { value, short: '', chat: '' },
  flag: { nom: 'Lampcraft', neutre: 'Something unfamiliar', revele },
  ...more,
});

describe('bloc original', () => {
  for (const revele of [false, true]) {
    for (const order of ['hidden-first', 'revealed-first'] as const) {
      it(`revele ${revele}, ${order} : contenu exact`, () => {
        expect(originalOf(pair(revele, order), revele)).toBe(ORIGINAL);
      });
    }
  }

  it('zéro, un et trois blocs : rien', () => {
    expect(originalOf('<p>Plain</p>', false)).toBeUndefined();
    expect(originalOf(secret(ORIGINAL), false)).toBeUndefined();
    expect(originalOf(secret(ORIGINAL, true), true)).toBeUndefined();
    expect(originalOf(pair(false, 'hidden-first') + secret('<p>x</p>'), false)).toBeUndefined();
    expect(originalOf(pair(true, 'hidden-first') + secret('<p>x</p>', true), true)).toBeUndefined();
  });

  it('deux blocs du même état : rien', () => {
    expect(originalOf(secret('a') + secret('b'), false)).toBeUndefined();
    expect(originalOf(secret('a', true) + secret('b', true), true)).toBeUndefined();
  });

  it('texte ou section ordinaire autour, balises mal fermées : rien', () => {
    expect(originalOf(`<p>Stray</p>${pair(false, 'hidden-first')}`, false)).toBeUndefined();
    expect(originalOf(`${pair(false, 'hidden-first')}<section>x</section>`, false)).toBeUndefined();
    expect(originalOf(`${secret('a')}<section class="secret">b`, false)).toBeUndefined();
    expect(secretBlocks('</section>')).toBeUndefined();
  });

  it('garde une section imbriquée dans le bloc, et tolère espaces et paragraphes vides autour', () => {
    const inner = '<p>a</p><section><p>nested</p></section>';
    expect(originalOf(`\n<p></p>${secret(inner)}\n${secret(NEUTRAL, true)}\n`, false)).toBe(inner);
  });
});

describe('plan de migration', () => {
  const veiled = stageVeils(4);

  it('un item caviardé baisse ses voiles ; son nom et son texte sont ceux d’origine', () => {
    const plan = planMigration([legacy(pair(false, 'hidden-first'), false)], by, veiled);
    expect(plan.migrated).toMatchObject([
      { id: 'a', original: 'Lampcraft', description: ORIGINAL, revealed: false },
    ]);
    expect(plan.lowered).toEqual(['stormlight']);
    expect(plan.veils).toEqual({ ...veiled, stormlight: true });
    expect(plan.skipped).toEqual([]);
  });

  it('un item révélé ne baisse rien', () => {
    const plan = planMigration([legacy(pair(true, 'revealed-first'), true)], by, veiled);
    expect(plan.migrated[0]).toMatchObject({ description: ORIGINAL, veiledAnyway: false });
    expect(plan.lowered).toEqual([]);
    expect(plan.veils).toEqual(veiled);
  });

  it('en cas de doute, voilé : un item révélé qui partage un voile baissé reste neutre, et se signale', () => {
    const items = [
      legacy(pair(false, 'hidden-first'), false, { id: 'a' }),
      legacy(pair(true, 'hidden-first'), true, { id: 'b' }),
    ];
    const plan = planMigration(items, by, veiled);
    expect(plan.migrated.map((m) => [m.id, m.veiledAnyway])).toEqual([
      ['a', false],
      ['b', true],
    ]);
  });

  it('ne lève jamais un voile déjà baissé', () => {
    const plan = planMigration([legacy(pair(true, 'hidden-first'), true)], by, stageVeils(1));
    expect(plan.veils).toEqual(stageVeils(1));
    expect(plan.lowered).toEqual([]);
  });

  it('un item sans drapeau n’est pas touché', () => {
    const plan = planMigration(
      [legacy(pair(false, 'hidden-first'), false, { flag: undefined })],
      by,
      veiled,
    );
    expect(plan.migrated).toEqual([]);
    expect(plan.skipped).toEqual([]);
  });

  it('ni un, ni zéro, ni trois blocs : l’item reste, signalé', () => {
    const items = [
      legacy('<p>No blocks</p>', false, { id: 'zero' }),
      legacy(secret(ORIGINAL), false, { id: 'one' }),
      legacy(pair(false, 'hidden-first') + secret('x'), false, { id: 'three' }),
    ];
    const plan = planMigration(items, by, veiled);
    expect(plan.migrated).toEqual([]);
    expect(plan.skipped.map((s) => [s.id, s.reason])).toEqual([
      ['zero', 'blocks'],
      ['one', 'blocks'],
      ['three', 'blocks'],
    ]);
    expect(plan.lowered).toEqual([]);
  });

  it('drapeau illisible, ou caviardé sans voile pour le couvrir : l’item reste, signalé', () => {
    const plain = '<p>Nothing special.</p>';
    const items = [
      legacy(pair(false, 'hidden-first'), false, { id: 'bad', flag: { nom: 'x', revele: 'no' } }),
      legacy(secret(plain) + secret(NEUTRAL, true), false, {
        id: 'bare',
        identifier: 'plain',
        flag: { nom: 'Plain thing', neutre: 'n', revele: false },
      }),
    ];
    const plan = planMigration(items, by, veiled);
    expect(plan.skipped.map((s) => [s.id, s.reason])).toEqual([
      ['bad', 'flag'],
      ['bare', 'no-veil'],
    ]);
    expect(plan.migrated).toEqual([]);
  });

  it('relancée sur ce qui reste, elle ne change rien', () => {
    const first = planMigration([legacy(pair(false, 'hidden-first'), false)], by, veiled);
    const again = planMigration([legacy('', false, { flag: undefined })], by, first.veils);
    expect(again.migrated).toEqual([]);
    expect(again.lowered).toEqual([]);
    expect(again.veils).toEqual(first.veils);
  });
});
