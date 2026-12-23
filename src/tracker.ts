// Suivi de combat de Cosmere Advanced Encounters (#44) : l'infobulle d'un bouton donne le nom de l'action, enregistré tel
// que l'a lu celui qui l'a jouée. Seule l'infobulle change : `action-name` et `action-group-name` servent à rendre l'action.
const TOOLTIP = 'data-tooltip-text';
const BUTTONS = `[${TOOLTIP}][action-name], [${TOOLTIP}][action-group-name]`;

type Rewrite = (text: string) => string;

/**
 * « Restore used reserved action (groupe): nom », ou « Use reserved action: groupe » (Advanced Encounters 1.3.1.19). Chaque
 * nom est lu à part : le catalogue reconnaît un nom entier, pas une phrase.
 */
export function trackerTooltip(
  tooltip: string,
  name: string | null,
  group: string | null,
  rewrite: Rewrite,
): string {
  const last = name ?? group;
  if (!last || !tooltip.endsWith(last)) return rewrite(tooltip);
  let start = tooltip.slice(0, -last.length);
  if (name && group) start = start.replace(`(${group})`, () => `(${rewrite(group)})`);
  return start + rewrite(last);
}

/** Texte écrit par Advanced Encounters, gardé pour la révélation et pour un autre voile. */
const originals = new WeakMap<Element, string>();

/** `rewriteFor` : la réécriture qui vaut pour ce combattant, chez cet utilisateur. */
export function veilTracker(
  element: Element,
  rewriteFor: (combatantId: string | undefined) => Rewrite,
): void {
  for (const button of element.querySelectorAll(BUTTONS)) {
    const original = originals.get(button) ?? button.getAttribute(TOOLTIP)!;
    originals.set(button, original);
    const row = button.closest<HTMLElement>('[data-combatant-id]');
    const shown = trackerTooltip(
      original,
      button.getAttribute('action-name'),
      button.getAttribute('action-group-name'),
      rewriteFor(row?.dataset.combatantId),
    );
    if (shown !== button.getAttribute(TOOLTIP)) button.setAttribute(TOOLTIP, shown);
  }
}
