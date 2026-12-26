/** Ce que le module lit d'Argon (`ui.ARGON`, 4.1.2 et 6.0.9) : ses noms et infobulles sont écrits à son rendu. */
export interface CombatHud {
  _actor: { id: string | null } | null;
  /** Jeton ou acteur auquel le HUD est lié ; `null` quand il est fermé. */
  _target: unknown;
  _tooltip: { _destroy(force: boolean): void } | null;
  /** Redessin complet d'Argon (le sien, au changement d'un de ses réglages ou des objets). */
  refresh(): unknown;
}

/**
 * Argon ne se redessine que quand un objet change : un voile est un changement de l'acteur. `refresh` refait tout,
 * tiroirs compris, en gardant ce que le joueur avait ouvert. Relier la même cible (`bind`) ne fait rien en Argon 6 (#52).
 */
export function redrawHud(
  hud: CombatHud | undefined,
  actor: { id: string | null },
  hideTooltip: () => void,
): void {
  if (!hud?._target || hud._actor?.id !== actor.id) return;
  if (hud._tooltip) {
    hud._tooltip._destroy(true);
    hideTooltip();
  }
  void hud.refresh();
}
