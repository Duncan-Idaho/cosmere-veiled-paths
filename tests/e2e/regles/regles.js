// Règles fictives du banc : ce qu'un module de règles enregistre auprès du système.
/* global Hooks, cosmereRPG */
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
