/** Ce que le module lit d'Argon (`ui.ARGON`, 4.1.2) : ses noms et infobulles sont écrits à son rendu. */
export interface CombatHud {
  _actor: { id: string | null } | null;
  /** Jeton ou acteur auquel le HUD est lié ; `null` quand il est fermé. */
  _target: unknown;
  _tooltip: { _destroy(force: boolean): void } | null;
  bind(target: unknown): unknown;
}

/**
 * Argon ne se redessine que quand un objet change : un voile est un changement de l'acteur. Relier la même cible refait
 * tout, tiroirs compris, comme le ferait une nouvelle sélection du jeton.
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
  void hud.bind(hud._target);
}
