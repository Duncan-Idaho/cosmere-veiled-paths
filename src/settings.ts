import { MODULE_ID } from './constants';
import { DEFAULT_WORDS, parseWords, WORD_VEILS, type Words, type WordVeil } from './veils';

type WordSetting = `words.${WordVeil}`;

declare module '@league-of-foundry-developers/foundry-vtt-types/configuration' {
  interface SettingConfig {
    'cosmere-veiled-paths.words.stormlight': string;
    'cosmere-veiled-paths.words.spren': string;
    'cosmere-veiled-paths.words.radiant': string;
  }
}

const key = (veil: WordVeil): WordSetting => `words.${veil}`;

/** Réglages du monde : Foundry ne les montre qu'à qui peut les modifier, jamais au joueur. */
export function registerWords(onChange: () => void): void {
  for (const veil of WORD_VEILS) {
    game.settings!.register(MODULE_ID, key(veil), {
      name: `CVP.Settings.Words.${veil}.Name`,
      hint: `CVP.Settings.Words.${veil}.Hint`,
      scope: 'world',
      config: true,
      type: String,
      default: DEFAULT_WORDS[veil],
      onChange,
    });
  }
}

export const readWords = (): Words =>
  Object.fromEntries(
    WORD_VEILS.map((veil) => [veil, parseWords(game.settings!.get(MODULE_ID, key(veil)))]),
  ) as unknown as Words;
