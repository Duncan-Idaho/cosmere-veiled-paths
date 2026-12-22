import { describe, expect, it } from 'vitest';
import { parseBlocks, plainBlock, unbalancedTags } from '../src/blocks';
import { compile, rewriteHtml, rewriteText, type Rule } from '../src/fragments';
import { vocabularyFragments } from '../src/vocabulary';
import { by } from './judge';
import { VEILS, type Veil, type VeilState } from '../src/veils';

const lowered = (...veils: Veil[]) =>
  Object.fromEntries(VEILS.map((veil) => [veil, veils.includes(veil)])) as VeilState;
const texts = (html: string) => parseBlocks(html).map(({ text }) => text);

describe('blocs', () => {
  it('suivent les paragraphes, pas les balises de style, et réduisent les espaces', () => {
    expect(
      texts(
        '<div><p>A <strong>bright</strong>\n  lamp&nbsp;&amp; wick</p><ul><li>one</li></ul></div>',
      ),
    ).toEqual(['A bright lamp & wick', 'one']);
  });

  it('gardent leur empreinte quand un éditeur change classes et balises de bloc', () => {
    const [a] = parseBlocks('<div class="x"><p class="y">A <em>lamp</em></p></div>');
    const [b] = parseBlocks('<p>A <em>lamp</em> </p>');
    expect(a!.hash).toBe(b!.hash);
    expect(parseBlocks('<p>A lamb</p>')[0]!.hash).not.toBe(a!.hash);
  });

  it('montrent un lien par son étiquette, et ne coupent pas un jet', () => {
    expect(texts('<p>Use @UUID[Compendium.a.b.Item.c]{Glow} for [[/r 1d4]] }</p>')).toEqual([
      'Use «Glow» for # }',
    ]);
  });

  it('placent chaque caractère dans le HTML', () => {
    const html = '<p>A <b>lamp</b></p>';
    const [block] = parseBlocks(html);
    expect(html.slice(block!.starts[2]!, block!.ends[5]!)).toBe('lamp');
  });

  it('ne gardent d’un passage que les balises dont l’autre moitié est dehors', () => {
    expect(unbalancedTags('a <b>c</b> d</em> e <i class="x">f')).toBe('</em><i class="x">');
  });
});

describe('vocabulaire', () => {
  it('remplace les mots connus d’un texte de module mis à jour', () => {
    const text =
      'A Radiant and their lampspren draw Stormlight; the Radiant powers of a lampspren.';
    const fragments = vocabularyFragments(text, by.words, 'Unfamiliar');
    expect(rewriteText(text, fragments, lowered('stormlight', 'spren', 'radiant'))).toBe(
      'A magic user and their magic draw Investiture; the magical powers of a presence.',
    );
  });

  it.each([
    ['Breathe Stormlight', 'Recharge Investiture'],
    ['breathe stormlight', 'Recharge Investiture'],
    ['BREATHE STORMLIGHT', 'Recharge Investiture'],
    [
      'You can breathe Stormlight as a free action.',
      'You can Recharge Investiture as a free action.',
    ],
    ['Draw the Stormlight from a lamp.', 'Draw Investiture from a lamp.'],
    ['The Stormlight fades', 'Investiture fades'],
    ['She breathes stormlight', 'She breathes Investiture'],
    ['bathe Stormlight', 'bathe Investiture'],
  ])('Stormlight : « %s »', (text, expected) => {
    const fragments = vocabularyFragments(text, by.words, 'Unfamiliar');
    expect(rewriteText(text, fragments, lowered('stormlight'))).toBe(expected);
    expect(rewriteText(text, fragments, lowered('spren', 'radiant'))).toBe(text);
  });
});

describe('fragments', () => {
  const rules: Rule[] = [
    ['P', /You call your spren as (\d)\./, 'You call a light as $1.'],
    ['S', /Breathe Stormlight/g, 'Recharge'],
    ['S', /Stormlight/g, 'Investiture'],
    ['PR', /a Radiant spren/g, 'a friend'],
    ['R', /Radiant/g, 'Bright'],
  ];
  const html =
    '<p>You call <em>your spren</em> as <span class="icon">2</span>.</p>' +
    '<p>Use @UUID[x.y]{Breathe Stormlight}, then roll [[/r 1d4]] for a Radiant spren &amp; Stormlight.</p>';
  const rewrite = (state: VeilState, source = html) =>
    rewriteHtml(source, ({ text }) => compile(text, rules), state);

  it('tous levés : exactement l’original', () => {
    expect(rewrite(lowered())).toBe(html);
    expect(rewrite(lowered('surges', 'lore'))).toBe(html);
  });

  it('gardent liens, jets et symboles', () => {
    expect(rewrite(lowered('stormlight', 'spren', 'radiant'))).toBe(
      '<p>You call a light as <span class="icon">2</span>.</p>' +
        '<p>Use @UUID[x.y]{Recharge}, then roll [[/r 1d4]] for a friend &amp; Investiture.</p>',
    );
  });

  it('suivent chaque voile, dans n’importe quel ordre', () => {
    const text = 'a Radiant spren and Stormlight';
    const fragments = compile(text, rules);
    expect(rewriteText(text, fragments, lowered('radiant'))).toBe('a friend and Stormlight');
    expect(rewriteText(text, fragments, lowered('spren'))).toBe('a friend and Stormlight');
    expect(rewriteText(text, fragments, lowered('stormlight'))).toBe(
      'a Radiant spren and Investiture',
    );
  });

  it('échappent le texte neutre', () => {
    const source = '<p>lamp</p>';
    expect(rewriteHtml(source, () => [['S', 0, 4, '<b>&']], lowered('stormlight'))).not.toContain(
      '<b>',
    );
  });

  it('retirent la balise d’un bloc vidé, et la liste qui ne contient plus rien, sans toucher au reste', () => {
    const source =
      '<p>keep</p><p></p><blockquote><ul><li><p>go</p></li><li>go</li></ul></blockquote>';
    const gone = rewriteHtml(
      source,
      ({ text }) => (text === 'go' ? [['L', 0, 2, '']] : undefined),
      lowered('lore'),
    );
    expect(gone).toBe('<p>keep</p><p></p>');
  });

  it('un nom se lit sans balise', () => {
    expect(plainBlock('A & B <i>').text).toBe('A & B <i>');
  });
});
