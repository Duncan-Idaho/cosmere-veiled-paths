// Un texte HTML découpé en blocs : chaque bloc (paragraphe, ligne de liste, titre, cellule) a un texte lisible, une
// empreinte de ce texte, et la place de chaque caractère dans le HTML. Partagé par le module et par le script qui
// produit le catalogue : les positions des fragments n'ont de sens que si les deux découpent pareil.

/** Bloc de texte : `text[i]` occupe `html.slice(starts[i], ends[i])`. */
export interface Block {
  /** Texte lisible, espaces réduits ; un lien s'écrit « étiquette ». */
  text: string;
  hash: string;
  starts: number[];
  ends: number[];
}

/** Balises qui ne coupent pas un paragraphe. Toute autre balise sépare deux blocs. */
const INLINE =
  /^(?:a|abbr|b|bdi|cite|code|del|em|font|i|ins|kbd|mark|q|s|small|span|strong|sub|sup|u|wbr)$/;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
};

function decode(entity: string): string | undefined {
  const name = entity.slice(1, -1);
  if (!name.startsWith('#')) return ENTITIES[name];
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code > 0 && code <= 0xffff ? String.fromCharCode(code) : undefined;
}

// Balise, commentaire, lien avec étiquette (ouverture seule), lien sans étiquette, jet, entité, caractère.
const TOKEN =
  /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>|@\w+\[[^\]]*\](\{)?|\[\[[^\]]*\]\](?:\{[^}]*\})?|&#?\w+;|[\s\S]/gi;

/** Empreinte synchrone de 53 bits (cyrb53) : `crypto.subtle` est asynchrone et absent hors HTTPS. */
export function hashOf(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Les blocs non vides d'un texte HTML, dans l'ordre. */
export function parseBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  let text = '';
  let starts: number[] = [];
  let ends: number[] = [];
  let inLink = false;

  const add = (char: string, start: number, end: number) => {
    if (/\s/.test(char)) {
      // Les espaces se réduisent à un seul, et le bloc n'en garde pas au bord.
      if (!text) return;
      if (text.endsWith(' ')) {
        ends[ends.length - 1] = end;
        return;
      }
      char = ' ';
    }
    text += char;
    starts.push(start);
    ends.push(end);
  };
  const close = () => {
    if (text.endsWith(' ')) {
      text = text.slice(0, -1);
      starts.pop();
      ends.pop();
    }
    if (text) blocks.push({ text, hash: hashOf(text), starts, ends });
    text = '';
    starts = [];
    ends = [];
    inLink = false;
  };

  for (const match of html.matchAll(TOKEN)) {
    const [token, , tag, label] = match;
    const start = match.index;
    const end = start + token.length;
    if (tag) {
      if (!INLINE.test(tag.toLowerCase())) close();
    } else if (token.startsWith('<!--') || token === '\u00ad') {
      continue;
    } else if (label) {
      inLink = true;
      add('«', start, end);
    } else if (inLink && token === '}') {
      inLink = false;
      add('»', start, end);
    } else if (token.length > 1 && token.startsWith('&')) {
      const char = decode(token);
      if (char) add(char, start, end);
      else [...token].forEach((c, i) => add(c, start + i, start + i + 1));
    } else if (token.length > 1) {
      // Lien sans étiquette ou jet : un seul signe, jamais coupé.
      add(token.startsWith('@') ? '¤' : '#', start, end);
    } else {
      add(token, start, end);
    }
  }
  close();
  return blocks;
}

/** Un nom : texte brut, sans balise ni entité, en un seul bloc. */
export function plainBlock(text: string): Block {
  const starts: number[] = [];
  const ends: number[] = [];
  for (let i = 0; i < text.length; i++) {
    starts.push(i);
    ends.push(i + 1);
  }
  return { text, hash: hashOf(text), starts, ends };
}

/**
 * Ce qu'un passage remplacé laisse en place : les balises dont l'autre moitié est hors du passage. Les paires entières
 * partent avec leur texte.
 */
export function unbalancedTags(html: string): string {
  const open: { tag: string; token: string; index: number }[] = [];
  const kept: { token: string; index: number }[] = [];
  for (const { 0: token, 1: slash, 2: tag, index } of html.matchAll(TOKEN)) {
    if (!tag || /\/>$/.test(token)) continue;
    const name = tag.toLowerCase();
    if (!slash) {
      open.push({ tag: name, token, index });
      continue;
    }
    const last = open.map((candidate) => candidate.tag).lastIndexOf(name);
    if (last < 0) kept.push({ token, index });
    else open.splice(last, 1);
  }
  return [...kept, ...open]
    .sort((a, b) => a.index - b.index)
    .map(({ token }) => token)
    .join('');
}
