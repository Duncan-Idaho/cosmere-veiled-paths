# Cosmere Veiled Paths

Module Foundry VTT `cosmere-veiled-paths` : sur la fiche d'un personnage qui suit un Radiant Path, cache au joueur ce qui
spoile (Stormlight, spren, « Radiant », philosophie de l'ordre) jusqu'à ce que le MJ le révèle. Le suivi du travail est
dans les issues GitHub.

@.claude/contract.md

## Décisions de l'humain (2026-12-15)

- Le but est qu'un joueur de bonne foi ne tombe pas **par hasard** sur un spoil. Ni sécurité, ni protection des
  compendiums (seulement si elle ne coûte rien).
- Les règles et les items ne changent pas : on agit sur l'affichage, jamais sur les données enregistrées.
- Textes du module **en anglais** seulement.
- Quatre voiles indépendants par personnage ; une étape est un préréglage, chaque voile se change aussi seul, dans les
  deux sens. Le MJ change d'étape ; à la 3e coche du goal, le module le propose sans le faire.

| Voile | Couvre | 1. First steps | 2. Surges | 3. Choosing talents | 4. Revealed |
| --- | --- | --- | --- | --- | --- |
| Stormlight | action *Breathe Stormlight*, titre « Stormlight Actions », textes des surges | caché | visible | visible | visible |
| Spren | textes qui parlent des spren | caché | caché | visible | visible |
| Radiant | « Radiant Path », « Radiant Order », « Radiant Investiture », conditions | caché | caché | visible | visible |
| Order lore | description du Path, fond du Path | caché | caché | caché | visible |

- Un item qui relève de plusieurs voiles reste neutre tant que l'un d'eux est baissé. L'arbre de talents du Path s'ouvre
  à l'étape 3.
- Toujours visibles : nom et image de l'ordre, images des talents, surges dès qu'elles sont acquises.

## Versions visées

| Dépendance | Version | Source |
| --- | --- | --- |
| Foundry VTT | 13.351 (travail) ; 14.371 surveillée | code non public : pas de lien |
| Système `cosmere-rpg` | 3.1.2 (minimum déclaré 3.0.0) | `the-metalworks/cosmere-rpg`, tag `release-3.1.2` |

Lire le code d'une dépendance à son tag (clone en lecture seule hors du dépôt), jamais sa branche principale. Ces
versions sont tenues à jour par des issues de ce dépôt quand elles changent.

## Ce qu'il faut savoir

Sources : `the-metalworks/cosmere-rpg`, tag `release-3.1.2`. Lu dans le code, pas encore essayé en jeu.

- La fiche ouvre les **copies** portées par l'acteur (`src/system/applications/actor/components/character/paths.ts`).
  L'onglet Talents d'un Path lit l'arbre et ses items d'origine par `fromUuid` : au survol, nom, description et
  prérequis viennent de là, pas de l'acteur (`src/system/applications/item/components/talent-tree/talent-tree-view.ts`).
- Titres de sections des actions : dérivés du nom du Path ou du pouvoir, ou étiquettes enregistrées par les modules de
  règles (`src/system/applications/actor/components/actions-list.ts`).
- Une description est enrichie sans l'option `secrets` : un bloc secret non révélé est absent, même pour le MJ
  (`src/system/applications/item/base.ts`).
- Le champ du nom de la fiche d'item est lié à `item.name` (`src/templates/item/parts/header.hbs`) : un nom neutre
  affiché là peut être enregistré à la place de l'original. Verrouiller nom, image et description.
- `system.id` sert aux règles (unicité des pouvoirs, talents et goals acquis : `src/system/documents/actor.ts`) ; les
  liens entre Path, talents et actions passent par l'`uuid` des relations (`src/system/documents/item.ts`).
- Récompense d'un goal : exécutée par le client de celui qui coche (hôte `Source` par défaut, `src/system/api/item.ts`),
  qui lit les items par `fromUuid` (`src/system/hooks/item-event-system/handlers/grant-items.ts`).
- Le rendu partiel d'un composant passe par `application.render`
  (`src/system/applications/component-system/component.ts`), donc par le hook de rendu de la fiche.
- Foundry 13 est la version de travail ; rien qui casse en 14 : pas d'AppV1 nouvelle, pas de jQuery dans les hooks de
  rendu, éléments DOM natifs.

## Contenu sous licence

Ce dépôt est public et MIT : ni texte, ni image, ni capture des livres ou des modules payants. Le module lit ce contenu en
jeu ; les textes neutres sont écrits pour lui.

## Connaissances nouvelles

Ce qui servirait au-delà de ce module (Foundry, système, modules tiers) s'écrit dans une section « Pour le pilote » de l'état de l'issue en
cours, ou d'une issue en `Backlog`.

## Instance de test (`tests/e2e/lanceur/`)

Les bancs et les essais à la main se font dans une instance Foundry jetable, lancée par le lanceur de ce dépôt. Il
installe les versions de `tests/e2e/lanceur/manifeste.json`, démarre Foundry sur un port libre de `127.0.0.1` et
n'écrit jamais dans les données Foundry de la machine.

```
pwsh -File tests/e2e/lanceur/instance.ps1 lancer -Nom <nom> -Module <worktree>\dist
pwsh -File tests/e2e/lanceur/instance.ps1 arreter -Nom <nom>     # par pid ; supprimer pour effacer
```

Prérequis du poste (Windows, PowerShell 7), fournis hors de ce dépôt et réglés une fois pour l'utilisateur Windows :

- `FOUNDRY_TEST_ROOT` : racine des instances (défaut `%LOCALAPPDATA%\foundry-test`), avec la copie de Foundry
  (`foundry/v<génération>/resources/app`) et la licence signée. À la première activation seulement,
  `FOUNDRY_LICENSE_KEY` dans un fichier env ignoré par Git, donné par `-Secrets` (bancs : `FOUNDRY_SECRETS_FILE`) ; une
  session ne lit jamais ce fichier.
- `FOUNDRY_TEST_PROTECTED` : dossiers de la machine où rien ne doit être écrit, séparés par « ; ».

Les fichiers du lanceur sont une copie : on ne les modifie pas ici (une nouvelle copie arrive par une issue de ce
dépôt) ; un défaut se signale dans « Pour le pilote ».

## Développement

```
npm ci
npm run build      # le module, dans dist/
npm run typecheck
npm run lint       # npm run format pour corriger
npm test
```

- Vite, une entrée (`src/main.ts`) ; `dist/` est le dossier du module.
- Tests Vitest dans `tests/**/*.test.ts` ; `tests/build.test.ts` construit le module et le charge avec une doublure.
- Textes dans `lang/en.json`, clés sous `CVP` ; classes CSS au préfixe `cvp-`.
- Un essai en jeu fait le geste réel (souris, dialogues), en MJ **et** en joueur.
