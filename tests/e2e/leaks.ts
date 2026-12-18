// Ce qu'un joueur peut lire dans une fenêtre, et ce qu'il ne doit pas y lire à chaque étape.
import type { Locator } from '@playwright/test';
import { SENSITIVE } from './content';

export const VEIL_IDS = ['surges', 'stormlight', 'spren', 'radiant', 'philosophy', 'lore'] as const;
export type Veils = Record<(typeof VEIL_IDS)[number], boolean>;

/** L'état où seuls ces voiles sont baissés. */
export const lowered = (...veils: (typeof VEIL_IDS)[number][]): Veils =>
  Object.fromEntries(VEIL_IDS.map((veil) => [veil, veils.includes(veil)])) as Veils;

/** Étapes de CLAUDE.md : `true` = voile baissé. */
export const STAGE_VEILS: Record<1 | 2 | 3 | 4, Veils> = {
  1: lowered(...VEIL_IDS),
  2: lowered('surges', 'spren', 'radiant', 'lore'),
  3: lowered('lore'),
  4: lowered(),
};

const PATTERNS: Partial<Record<(typeof VEIL_IDS)[number], RegExp>> = {
  stormlight: /stormlight/i,
  spren: /spren/i,
  radiant: /radiant/i,
  philosophy: /every lamp lit/i,
  // Présentation du Path du banc.
  lore: /lantern bearers/i,
};

/** Ce que les voiles baissés interdisent de lire. */
export function forbidden(veils: Veils): RegExp | null {
  const patterns = VEIL_IDS.flatMap((veil) => (veils[veil] && PATTERNS[veil]) || []);
  return patterns.length ? new RegExp(patterns.map(({ source }) => source).join('|'), 'i') : null;
}

/** Les lignes qui correspondent, dans tout ce qu'une fenêtre donne à lire : texte, champs, infobulles, titres. */
export async function leaks(locator: Locator, pattern: RegExp | null = SENSITIVE) {
  if (!pattern) return [];
  const readable = await locator.evaluate((element) =>
    [
      element.textContent,
      ...[...element.querySelectorAll('input, textarea')].map((field: any) => field.value),
      ...[
        ...element.querySelectorAll<HTMLElement>('[data-tooltip], [title], [placeholder]'),
      ].flatMap((target) => [
        target.dataset.tooltip,
        target.title,
        target.getAttribute('placeholder'),
      ]),
    ].join('\n'),
  );
  return (
    readable
      .split('\n')
      .map((line) => line.trim())
      // Clé de traduction que seul le vrai module de règles définit.
      .filter((line) => !/^COSMERE\.\S+$/.test(line))
      .filter((line) => pattern.test(line))
  );
}

/** Lit chaque onglet d'une fenêtre, un à un. */
export async function leaksInTabs(sheet: Locator, pattern: RegExp | null) {
  const found: string[] = [];
  const tabs = await sheet
    .locator('nav a[data-tab], [data-action="tab"][data-tab]')
    .evaluateAll((links) => [...new Set(links.map((link) => (link as HTMLElement).dataset.tab!))]);
  for (const tab of tabs) {
    await sheet
      .locator(`nav a[data-tab="${tab}"], [data-action="tab"][data-tab="${tab}"]`)
      .first()
      .click();
    await sheet.locator(`.tab[data-tab="${tab}"]`).first().waitFor({ state: 'visible' });
    found.push(
      ...(await leaks(sheet.locator(`.tab[data-tab="${tab}"]`).first(), pattern)).map(
        (line) => `${tab}: ${line}`,
      ),
    );
  }
  found.push(
    ...(await leaks(sheet.locator('.window-header'), pattern)).map((line) => `header: ${line}`),
  );
  return found;
}
