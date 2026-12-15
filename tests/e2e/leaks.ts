// Ce qu'un joueur peut lire dans une fenêtre, et ce qu'il ne doit pas y lire à chaque étape.
import type { Locator } from '@playwright/test';
import { SENSITIVE } from './content';

export type Veils = Record<'stormlight' | 'spren' | 'radiant' | 'lore', boolean>;

/** Étapes de CLAUDE.md : `true` = voile baissé. */
export const STAGE_VEILS: Record<1 | 2 | 3 | 4, Veils> = {
  1: { stormlight: true, spren: true, radiant: true, lore: true },
  2: { stormlight: false, spren: true, radiant: true, lore: true },
  3: { stormlight: false, spren: false, radiant: false, lore: true },
  4: { stormlight: false, spren: false, radiant: false, lore: false },
};

const PATTERNS = {
  stormlight: /stormlight/i,
  spren: /spren/i,
  radiant: /radiant/i,
  // Description et fond du Path du banc.
  lore: /lantern bearers/i,
};

/** Ce que les voiles baissés interdisent de lire. */
export function forbidden(veils: Veils): RegExp | null {
  const lowered = (Object.keys(PATTERNS) as (keyof Veils)[]).filter((veil) => veils[veil]);
  return lowered.length
    ? new RegExp(lowered.map((veil) => PATTERNS[veil].source).join('|'), 'i')
    : null;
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
  return readable
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => pattern.test(line));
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
