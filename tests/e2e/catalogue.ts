// Catalogue du banc : règles fictives sur les items fictifs, par le même script que le vrai catalogue.
import type { CatalogueRules, SourceItem } from '../../scripts/build-catalogue.ts';
import { CONNECTION, GROUP, ITEMS, itemHtml, type ItemKey } from './content.ts';

const DATA: Record<ItemKey, [type: string, id?: string]> = {
  path: ['path', 'test-radiant-lantern'],
  lampcraft: ['power', 'lampcraft'],
  wickbinding: ['power', 'wickbinding'],
  flare: ['action'],
  inhale: ['action', 'inhale'],
  breathe: ['action', 'breathe'],
  spark: ['talent', 'spark'],
  flame: ['talent', 'flame'],
  glow: ['talent', 'glow'],
  goal: ['goal', 'test-words'],
};

export const SOURCES: SourceItem[] = [
  ...(Object.keys(DATA) as ItemKey[]).map((key) => ({
    name: ITEMS[key].name,
    type: DATA[key][0],
    system: { id: DATA[key][1], description: { value: itemHtml(key) } },
  })),
  // Personnage caviardé par la macro (`migration.spec.ts`) : les mêmes textes sous d'autres identifiants.
  ...(['a', 'b', 'd', 'e'] as const).map((key) => {
    const item = { a: 'lampcraft', b: 'spark', d: 'inhale', e: 'wickbinding' } as const;
    return {
      name: ITEMS[item[key]].name,
      type: 'talent',
      system: { id: `legacy-${key}`, description: { value: itemHtml(item[key]) } },
    };
  }),
  // Groupe de l'arbre : reconnu par son nom, comme dans le vrai contenu.
  { name: GROUP, type: 'talent_tree', system: {} },
  // Arme des fenêtres de jet (`chat.spec.ts`).
  {
    name: 'Stormlight Lance',
    type: 'weapon',
    system: {
      id: 'stormlight-lance',
      description: { value: '<p>A lance a spren once shaped.</p>' },
    },
  },
  {
    name: 'Dazzle the Moth',
    type: 'action',
    system: {
      id: 'carried-carrDouble000001',
      description: { value: '<p>Burn Stormlight to dazzle a moth.</p>' },
    },
  },
];

export const RULES: CatalogueRules = {
  select: ({ system }) => (system.id ? 'id' : 'name'),
  rules: [
    ['S', /^Inhale Stormlight$/, 'Refill the Lamp'],
    ['S', /^Stormlight Flare$/, 'Bright Flare'],
    ['S', /Draw Stormlight from a nearby lantern/, 'Gather your strength'],
    ['S', /Breathe Stormlight/g, 'Recharge Investiture'],
    ['S', /Stormlight/g, 'Investiture'],
    ['P', /A spren helps you tie/, 'You tie'],
    ['P', /Your spren lights a candle for you/, 'A candle lights up for you'],
    ['P', /A spren polishes the lamp glass/, 'The lamp glass gleams'],
    ['P', /^Lampspren Bond$/, 'Core Talents'],
    ['P', /^A patient lampspren$/, 'A patient companion'],
    ['P', / a spren once shaped/, ' of unusual shape'],
    ['P', / near a spren/, ''],
    ['P', / to your spren/, ''],
    ['R', /^Radiant Spark$/, 'Bright Spark'],
    ['R', /^Speak the Radiant Test Words$/, 'Say the Test Words'],
    ['G', /the surge of (Lampcraft)/, 'a new power'],
  ],
  section: (heading) => (/Philosophy$/.test(heading) ? 'H' : /spren$/.test(heading) ? 'P' : 'L'),
  extraTexts: [CONNECTION],
  forbidden: { S: /stormlight/i, P: /spren/i, R: /radiant/i },
};
