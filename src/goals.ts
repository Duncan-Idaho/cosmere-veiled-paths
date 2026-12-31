// Contournement d'un défaut de cosmere-rpg 3.1.2, toujours là en 3.2.1 (#13) : la récompense d'un goal s'exécute chez chaque client connecté.
// À retirer avec ce fichier quand le système transmettra l'utilisateur (voir CLAUDE.md).

/** Type d'événement d'item du système (`CONFIG.COSMERE.items.events.types`). */
export interface EventType {
  host: string;
  condition?: (...args: unknown[]) => boolean | Promise<boolean>;
}

/**
 * N'exécute l'événement que chez l'auteur de la modification. S'efface si le système donne plus que le goal au hook
 * (il transmet alors l'utilisateur), s'il choisit un autre hôte, ou si l'auteur est inconnu.
 */
export function completeOnce(
  type: EventType | undefined,
  authorOf: (goal: object) => string | undefined,
  currentUser: () => string | null | undefined,
): void {
  if (!type) return;
  const { condition } = type;
  type.condition = (...args) => {
    if (type.host === 'source' && args.length === 1) {
      const author = authorOf(args[0] as object);
      if (author && author !== currentUser()) return false;
    }
    return condition ? condition(...args) : true;
  };
}
