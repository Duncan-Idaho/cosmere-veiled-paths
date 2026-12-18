// Produit src/catalogue.json depuis les modules de contenu installés sur le poste. Se lance à la main :
//   node scripts/catalogue.ts <règles.mjs> <dossier de modules> [dossier de systèmes]
// Les règles citent des livres payants : elles restent hors du dépôt. Les dossiers sont des copies (LevelDB verrouille ce
// qu'il ouvre), jamais les données de Foundry. Rien n'est écrit si le contrôle trouve une anomalie.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ClassicLevel } from 'classic-level';
import {
  buildCatalogue,
  checkCatalogue,
  type CatalogueRules,
  type SourceItem,
} from './build-catalogue.ts';

interface Entry extends SourceItem {
  items?: Entry[];
  actors?: { items?: Entry[] }[];
  system: SourceItem['system'] & { __embedded?: { items?: Entry[] } };
}
interface Page {
  text?: { content?: string };
}

/** L'item et les actions qu'il porte. */
function* withEmbedded(item: Entry): Generator<Entry> {
  yield item;
  for (const child of item.system?.__embedded?.items ?? []) yield* withEmbedded(child);
}

async function read(roots: string[]): Promise<{ items: Entry[]; pages: Page[] }> {
  const items: Entry[] = [];
  const pages: Page[] = [];
  for (const root of roots) {
    for (const id of readdirSync(root)) {
      const manifest = ['module.json', 'system.json']
        .map((file) => path.join(root, id, file))
        .find(existsSync);
      if (!manifest) continue;
      const { packs = [] } = JSON.parse(readFileSync(manifest, 'utf8')) as {
        packs?: { path: string }[];
      };
      for (const pack of packs) {
        const folder = path.join(root, id, pack.path.replace(/\.db$/, ''));
        if (!existsSync(folder)) continue;
        const db = new ClassicLevel(folder, { createIfMissing: false });
        for await (const [key, value] of db.iterator()) {
          const collection = key.split('!')[1]!;
          const data = JSON.parse(value) as Entry & Page;
          if (/(?:^|\.)items$/.test(collection)) items.push(...withEmbedded(data));
          else if (collection === 'journal.pages') pages.push(data);
          else if (collection === 'adventures') {
            for (const item of data.items ?? []) items.push(...withEmbedded(item));
            for (const actor of data.actors ?? []) {
              for (const item of actor.items ?? []) items.push(...withEmbedded(item));
            }
          }
        }
        await db.close();
      }
    }
  }
  return { items, pages };
}

const [rulesFile, ...roots] = process.argv.slice(2);
if (!rulesFile || !roots.length) {
  throw new Error('usage : node scripts/catalogue.ts <règles.mjs> <dossier de modules>…');
}
const { default: config } = (await import(pathToFileURL(path.resolve(rulesFile)).href)) as {
  default: CatalogueRules & { pages?(text: string): string[] };
};
const { items, pages } = await read(roots);
const rules: CatalogueRules = {
  ...config,
  extraTexts: [
    ...(config.extraTexts ?? []),
    ...pages.flatMap(({ text }) => (text?.content ? (config.pages?.(text.content) ?? []) : [])),
  ],
};
const catalogue = buildCatalogue(items, rules);
const problems = checkCatalogue(items, rules, catalogue);
const count = Object.keys(catalogue.blocks).length;
console.log(`${catalogue.items.length} items, ${count} blocs, ${problems.length} anomalie(s)`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exitCode = 1;
} else {
  const lines = Object.entries(catalogue.blocks).map(
    ([hash, fragments]) => `    ${JSON.stringify(hash)}: ${JSON.stringify(fragments)}`,
  );
  writeFileSync(
    new URL('../src/catalogue.json', import.meta.url),
    `{\n  "items": ${JSON.stringify(catalogue.items)},\n  "blocks": {\n${lines.join(',\n')}\n  }\n}\n`,
  );
}
