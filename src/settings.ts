import { MODULE_ID } from './constants';
import { TEXT_KEYS, type TextKey, type TextOverrides } from './texts';
import { DEFAULT_WORDS, parseWords, WORD_VEILS, type Words, type WordVeil } from './veils';

type WordSetting = `words.${WordVeil}`;

declare module '@league-of-foundry-developers/foundry-vtt-types/configuration' {
  interface SettingConfig {
    'cosmere-veiled-paths.words.stormlight': string;
    'cosmere-veiled-paths.words.spren': string;
    'cosmere-veiled-paths.words.radiant': string;
    'cosmere-veiled-paths.texts.name': string;
    'cosmere-veiled-paths.texts.description': string;
    'cosmere-veiled-paths.texts.label': string;
    'cosmere-veiled-paths.texts.tree': string;
    'cosmere-veiled-paths.veilOnAdd': boolean;
    'cosmere-veiled-paths.announce.message': boolean;
    'cosmere-veiled-paths.announce.sound': boolean;
  }
}

const key = (veil: WordVeil): WordSetting => `words.${veil}`;

/** Réglages du monde : Foundry ne les montre qu'à qui peut les modifier, jamais au joueur. */
export function registerSettings(onChange: () => void): void {
  const settings = game.settings!;
  for (const veil of WORD_VEILS) {
    settings.register(MODULE_ID, key(veil), {
      name: `CVP.Settings.Words.${veil}.Name`,
      hint: `CVP.Settings.Words.${veil}.Hint`,
      scope: 'world',
      config: true,
      type: String,
      default: DEFAULT_WORDS[veil],
      onChange,
    });
  }
  for (const text of TEXT_KEYS) {
    settings.register(MODULE_ID, `texts.${text}`, {
      name: `CVP.Settings.Texts.${text}.Name`,
      hint: 'CVP.Settings.Texts.Hint',
      scope: 'world',
      config: true,
      type: String,
      default: '',
      onChange,
    });
  }
  settings.register(MODULE_ID, 'veilOnAdd', {
    name: 'CVP.Settings.VeilOnAdd.Name',
    hint: 'CVP.Settings.VeilOnAdd.Hint',
    scope: 'world',
    config: true,
    type: Boolean,
    default: false,
  });
  for (const option of ['message', 'sound'] as const) {
    settings.register(MODULE_ID, `announce.${option}`, {
      name: `CVP.Settings.Announce.${option}.Name`,
      hint: `CVP.Settings.Announce.${option}.Hint`,
      scope: 'world',
      config: true,
      type: Boolean,
      default: true,
    });
  }
}

export const readWords = (): Words =>
  Object.fromEntries(
    WORD_VEILS.map((veil) => [veil, parseWords(game.settings!.get(MODULE_ID, key(veil)))]),
  ) as unknown as Words;

/** Textes neutres du monde ; un texte vide veut dire « celui par défaut ». */
export const readWorldTexts = (): TextOverrides =>
  Object.fromEntries(
    TEXT_KEYS.map((text: TextKey) => [text, game.settings!.get(MODULE_ID, `texts.${text}`)]),
  );

export const readOption = (name: 'veilOnAdd' | 'announce.message' | 'announce.sound'): boolean =>
  game.settings!.get(MODULE_ID, name);
