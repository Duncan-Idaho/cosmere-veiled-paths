// Règles fictives du banc : ce qu'un module de règles enregistre auprès du système.
/* global Hooks, cosmereRPG, game */
import catalogue from './catalogue.js';
import { suivreHooks } from './repos.mjs';

// Attente de repos du banc (copie du kit) : avant tout `Hooks.on` de ce module.
suivreHooks();

const source = 'cvp-e2e-rules';

// Écrit par `global-setup.ts` depuis `catalogue.ts`.
Hooks.on('cosmere-veiled-paths.catalogue', (add) => add(catalogue));

Hooks.once('init', () => {
  const { api } = cosmereRPG;
  api.registerPathType({ source, id: 'radiant', label: 'Radiant' });
  api.registerPowerType({ source, id: 'surge', label: 'Surge', plural: 'Surges' });
  for (const [id, label] of [
    ['lampcraft', 'Lampcraft'],
    ['wickbinding', 'Wickbinding'],
  ]) {
    api.registerSkill({ source, id, label, attribute: 'pre', core: false });
  }
  api.registerActionListSection({
    source,
    id: 'test-light',
    sortOrder: 50,
    label: 'Stormlight Actions',
    itemTypeLabel: 'Stormlight Action',
    default: false,
    filter: (item) => item.isAction() && item.getFlag(source, 'light') === true,
  });
});

// Un autre module qui enveloppe `renderHTML` par libWrapper, comme Cosmere Advanced Cards (#36).
Hooks.once('setup', () => {
  if (!game.modules.get('lib-wrapper')?.active) return;
  globalThis.libWrapper.register(
    source,
    'CONFIG.ChatMessage.documentClass.prototype.renderHTML',
    function (wrapped, ...args) {
      return wrapped(...args);
    },
    'WRAPPER',
  );
  game.modules.get(source).wrapsCards = true;
});

// Un autre module qui affiche un nom d'action enregistré ailleurs, comme Cosmere Advanced Encounters (#42) : l'appel du README.
Hooks.once('init', () => {
  game.modules.get(source).actionLabel = (name) => {
    const veiledPaths = game.modules.get('cosmere-veiled-paths')?.api;
    return veiledPaths?.readerText(name) ?? name;
  };
});
