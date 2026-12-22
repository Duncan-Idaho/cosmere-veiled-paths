// Enveloppe une méthode de Foundry. Avec libWrapper actif, elle lui est confiée : il ordonne les enveloppes des modules,
// et une méthode remplacée à côté de lui est signalée comme conflit à chaque chargement (#36).
import { MODULE_ID } from './constants';

export type Wrapper<This, Args extends unknown[], Result> = (
  this: This,
  wrapped: (...args: Args) => Result,
  ...args: Args
) => Result;

interface LibWrapper {
  register(moduleId: string, target: string, wrapper: unknown, type: 'WRAPPER'): unknown;
}

function activeLibWrapper(): LibWrapper | undefined {
  const { libWrapper } = globalThis as unknown as { libWrapper?: LibWrapper };
  return libWrapper && game.modules?.get('lib-wrapper')?.active ? libWrapper : undefined;
}

/**
 * `path` : le chemin global du prototype, comme libWrapper le désigne. Le `wrapper` appelle toujours `wrapped`
 * (type `WRAPPER`).
 */
export function wrapMethod<This, Args extends unknown[], Result>(
  prototype: object,
  path: string,
  name: string,
  wrapper: Wrapper<This, Args, Result>,
): void {
  const libWrapper = activeLibWrapper();
  if (libWrapper) {
    try {
      libWrapper.register(MODULE_ID, `${path}.${name}`, wrapper, 'WRAPPER');
      return;
    } catch (error) {
      // Refusé par libWrapper : les cartes doivent rester voilées.
      console.error(`${MODULE_ID} | libWrapper`, error);
    }
  }
  const methods = prototype as Record<string, (...args: Args) => Result>;
  const original = methods[name]!;
  methods[name] = function (this: This, ...args: Args) {
    return wrapper.call(this, (...passed) => original.apply(this, passed), ...args);
  };
}
