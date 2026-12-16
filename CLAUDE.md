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

Sources : `the-metalworks/cosmere-rpg`, tag `release-3.1.2`. Les points marqués ✔ sont constatés dans l'instance de test
(#4, `npm run test:e2e`) ; les autres sont lus dans le code seulement.

- ✔ Approche retenue : sur le client du joueur, nom et description neutres dans les **données préparées** de l'item
  (`src/veil.ts`), jugés sur `_source`, jamais écrits dedans. Le remplacement enveloppe `prepareDerivedData` de
  `CONFIG.Item.documentClass`, posé au hook `i18nInit` : à `setup`, les documents du monde sont déjà préparés. Il passe
  après la préparation du système, qui peut tirer `system.id` du nom.
- ✔ Modifier un drapeau de l'acteur réinitialise et prépare tous ses items, actions portées par un item comprises.
  Foundry ne rend alors que la fiche de l'acteur (lu dans son code) : le module rend lui-même les fiches d'items ouvertes,
  en donnant le titre de fenêtre.
- ✔ La fiche ouvre les **copies** portées par l'acteur (`src/system/applications/actor/components/character/paths.ts`).
  L'onglet Talents d'un Path lit l'arbre et ses items d'origine par `fromUuid` : au survol, nom, description et
  prérequis viennent de là, pas de l'acteur (`src/system/applications/item/components/talent-tree/talent-tree-view.ts`) :
  l'approche n'y change rien.
- Titres de sections des actions : dérivés du nom du Path ou du pouvoir, ou étiquettes enregistrées par les modules de
  règles (`src/system/applications/actor/components/actions-list.ts`). Les premiers suivent les données préparées ; ✔ les
  étiquettes enregistrées se changent au rendu.
- Une description est enrichie sans l'option `secrets` : un bloc secret non révélé est absent, même pour le MJ
  (`src/system/applications/item/base.ts`).
- ✔ Le champ du nom de la fiche d'item est lié à `item.name` (`src/templates/item/parts/header.hbs`) et le formulaire est
  envoyé entier : modifier n'importe quel champ enregistre le nom affiché. D'où deux protections : champs désactivés
  (`disabled`) dans la fiche, et `preUpdateItem` qui retire nom, image et description d'un item voilé.
- ✔ Glisser un item vers un autre personnage copie `_source` : la copie porte l'original.
- ✔ Une carte de chat enregistre le texte vu par son auteur : neutre si le joueur agit, original si c'est le MJ.
- `system.id` sert aux règles (unicité des pouvoirs, talents et goals acquis : `src/system/documents/actor.ts`) ; les
  liens entre Path, talents et actions passent par l'`uuid` des relations (`src/system/documents/item.ts`).
- ✔ Récompense d'un goal : le système l'exécute chez **chaque client connecté**, pas seulement chez celui qui coche. Le
  hook `completeGoal` ne transmet pas l'utilisateur (`src/system/hooks/item.ts`), et l'hôte `Source` exécute alors partout
  (`src/system/hooks/item-event-system/index.ts`). Le module le contourne : voir « Récompense d'un goal (#13) ».
- ✔ Un compendium masqué aux joueurs n'empêche ni `fromUuid` chez le joueur, ni la récompense d'un goal, ni l'arbre de
  talents (ouverture, survol, obtention).
- Le rendu partiel d'un composant passe par `application.render`
  (`src/system/applications/component-system/component.ts`), donc par le hook de rendu de la fiche.
- Foundry 13 est la version de travail ; rien qui casse en 14 : pas d'AppV1 nouvelle, pas de jQuery dans les hooks de
  rendu, éléments DOM natifs.

## État des voiles (#5)

- Drapeau de l'acteur `flags.cosmere-veiled-paths.veils` : `{ stormlight, spren, radiant, lore }`, `true` = baissé. Les
  quatre sont toujours écrits ensemble ; sans drapeau, tout est révélé. L'étape n'est **pas** enregistrée : elle se déduit
  de l'état (`stageOf`), et n'existe pas quand les voiles sont réglés un par un.
- Un item relève d'un voile par ses mots (réglages du monde `words.stormlight`, `words.spren`, `words.radiant`) ou par son
  type : Path autre que `heroic` (Order lore), pouvoir autre que `none` (Stormlight). Le système ne connaît que ces deux
  types ; les autres viennent des modules de règles.
- À l'achèvement d'un goal qui donne des items, l'étape suivante est proposée au seul `game.users.activeGM`. Aucun MJ
  connecté : pas de proposition, ni plus tard.
- **Arbre de talents (#7)** : fermé au joueur quand `isTreeOpen` est faux, pour un Path qui relève d'un voile
  (`isTreeClosed`) ; les autres Paths ne changent pas. « L'étape 3 est atteinte » se lit : `stormlight`, `spren` et
  `radiant` sont tous levés, `lore` pouvant être l'un ou l'autre (étapes 3 et 4 ouvrent, 1 et 2 ferment ; un seul de ces
  trois voiles rebaissé referme). Le module retire `talentTree` du contexte de la fiche de Path (`_prepareContext`
  enveloppé à `ready`), ignore `onTabChange`, et remplace le paragraphe du système par `CVP.Neutral.Tree`. ✔ Aucune
  donnée d'item n'est touchée (`providesTalent` et les règles lisent toujours l'arbre). **Pouvoir (#20)** : la fiche de pouvoir
  a le même onglet Talents (`TalentsTabMixin`) : même règle, pour un pouvoir qui relève d'un voile (une surge) ; un pouvoir
  sans voile garde son arbre. ✔ Constaté avant correctif : l'arbre et les textes d'origine s'ouvraient au joueur. Le
  lien vers la fiche `talent-tree` (onglet Détails, `app-item-details-talents-provider`) est retiré tant que l'arbre est
  fermé : sans lui, le joueur n'atteint pas cette fiche depuis son personnage. Les fiches de talent-tree ouvertes par un
  autre chemin (compendium visible, lien de journal) et les embeds de journal ne sont pas couverts.
- ✔ Le système cache le titre des fenêtres de classe `sheet` : une fiche qui en a besoin le réaffiche en CSS.
- ✔ Un changement de réglage ne prépare rien à nouveau : le client du joueur appelle `actor.reset()`, qui prépare aussi ses
  items.

## Récompense d'un goal (#13)

- Contournement du défaut de `cosmere-rpg` 3.1.2 (surges en double), pour les goals de tout personnage, voilé ou non :
  `src/goals.ts` enveloppe la `condition` de l'événement `goal-complete` (posé à `ready`). Seul le client qui a coché,
  connu par `updateItem`, exécute la récompense ; aucun item n'est supprimé après coup. ✔ Constaté à plusieurs clients.
- Il s'efface de lui-même si le système passe plus que le goal à `completeGoal`, ou change l'hôte de l'événement. Pour le
  retirer, une fois le minimum déclaré du système corrigé : supprimer `src/goals.ts`, `tests/goals.test.ts` et leur
  branchement dans `src/main.ts` ; `tests/e2e/compendium.spec.ts` doit rester vert.
- Si le système n'appelle un jour `completeGoal` que chez celui qui coche, la proposition d'étape au MJ (`proposal.ts`)
  est à revoir : elle compte sur ce hook chez le MJ.
- `goal-progress` a le même défaut (lu dans le code) et garde le comportement du système, comme les autres événements.

## Affichage du joueur (#6)

- Dernier filet au rendu des fiches (`neutraliseLabels`) : texte, infobulles, titres et champs qui contiennent un mot d'un
  voile baissé deviennent « Unfamiliar » ; un champ touché est désactivé (non envoyé avec le formulaire).
- ✔ Les infobulles des conditions (`data-tooltip`, HTML tiré d'un journal du système) contiennent « Radiant » : le filet
  les couvre. Identifiant (`system.id`) et onglet Events d'une fiche d'item voilée sont couverts de même.
- ✔ L'éditeur de description ouvert garde l'original : le module remet `updatingDescription` à faux avant le rendu.
- Le MJ voit un repère `cvp-veiled` sur les lignes, titres de sections et fiches d'items que le joueur voit neutres.
- Non résolu : un module de règles dont le filtre de section lit `item.name` voit le nom neutre (l'item change de section
  chez le joueur) ; le module ne peut pas servir deux noms.

## Options du MJ (#9)

- Textes neutres (`src/texts.ts`) : nom, description, titre/étiquette, arbre. Ordre : variante du personnage (drapeau
  `texts`, saisie dans le panneau) → réglage du monde `texts.<clé>` → texte par défaut (`CVP.Neutral`). Un texte vidé
  revient au suivant. Rien n'est écrit dans un item.
- Voile à l'ajout : réglage `veilOnAdd` (défaut faux). Le MJ actif baisse les quatre voiles quand un Path qui relève d'un
  voile est ajouté à un personnage dont le drapeau `veils` n'existe pas encore.
- Annonce : réglages `announce.message` et `announce.sound` (défaut vrai). Le client du joueur propriétaire compare l'état
  des voiles au dernier connu (`announce.ts`) ; seuls les voiles levés sont nommés, rien quand on en baisse un. Son :
  `sounds/notify.wav`, fourni par Foundry.
- Autre item voilé : drapeau de l'acteur `covered` `{ idItem: voile }`, réglé dans le panneau ; l'item suit alors les mêmes
  règles que les autres (`chosenVeil`, `itemVeils`).

## Cartes de chat, dialogues et HUD (#8)

- ✔ Une carte d'action (`message.item`, uuid ou id d'un item de l'acteur qui parle) enregistre le texte de son auteur. Le
  module enveloppe `renderHTML` de la classe de message (posé à `ready` : le hook `renderChatMessageHTML` passe avant
  l'enrichissement du système) : il reprend nom et description de l'item tel que ce client le prépare
  (`getDescriptionHTML`), neutre ou original selon les voiles, puis applique le filet à la carte du joueur. Le texte
  stocké n'est jamais lu ni modifié ; une carte du joueur, enregistrée neutre, montre l'original après la révélation.
  Au changement de voile, les cartes de l'acteur sont rendues à nouveau (`ui.chat.updateMessage`).
- ✔ Fenêtres de dialogue (`DialogV2` et classes en `…Dialog`, hors fiches) : filet au rendu du joueur, avec les voiles
  baissés de ses personnages. ✔ Essayé (#20, geste réel du joueur) sur les fenêtres de jet du système
  (`RollConfigurationDialog` par une compétence, `AttackConfigurationDialog` par l'action d'une arme) : titre et contenu
  neutres à l'étape 1, même formule que chez le MJ, original une fois révélé. Le titre d'attaque prend `item.name`, déjà
  neutre dans les données préparées.
- HUD : le système n'en a pas (le suivi de combat n'affiche que des noms de combattants). Argon
  (`enhancedcombathud-cosmere-rpg`) lit `item.name` et `item.system.description` de l'acteur, donc les données préparées :
  neutre sans code du module (lu dans son code, non essayé en jeu).

## Migration des personnages caviardés (#10, #20)

- Les items marqués par la macro (`flags.world.caviarde`) se migrent depuis le panneau du MJ (`src/migrate.ts`,
  `src/migration.ts`) : voiles baissés d'abord, puis un item par écriture qui retire aussi son drapeau ; relancée, elle ne
  change rien. Les **actions portées** par un item (pouvoir, talent, arme) sont lues et migrées de même (`allItems`) ;
  ✔ elles s'écrivent par `update` de l'action portée. Cas de doute (drapeau illisible, blocs secrets ambigus, aucun voile ne
  couvre l'item) : laissés tels quels et signalés au MJ.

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
npm run test:e2e   # banc en jeu, sur le poste seulement
```

- Vite, une entrée (`src/main.ts`) ; `dist/` est le dossier du module.
- Tests Vitest dans `tests/**/*.test.ts` ; `tests/build.test.ts` construit le module et le charge avec une doublure.
- Textes dans `lang/en.json`, clés sous `CVP` ; classes CSS au préfixe `cvp-`.
- Un essai en jeu fait le geste réel (souris, dialogues), en MJ **et** en joueur.

### Banc e2e (Playwright, sur le poste seulement)

- Licence de Foundry : **pas en CI**. À rejouer avant de fusionner une PR qui change ce qui se voit en jeu.
- `npm run test:e2e` construit le module et part d'une instance neuve `cvp-e2e-<empreinte du worktree>`, arrêtée par pid à
  la fin. `E2E_KEEP=1` la laisse en marche ; `E2E_URL=<adresse>` rejoue dessus (mise au point seulement).
- Un MJ (`Gamemaster`), un joueur (`Joueur e2e`) et, si l'essai le demande, un joueur sans personnage
  (`Autre joueur e2e`), sans mot de passe, en sessions séparées (`fixtures.ts`) ; les
  personnages sont refaits à chaque essai (`seed.ts`, `resetHeroes`), les gestes sont dans `sheets.ts`.
- Items fictifs dans `content.ts`, types et sections que donnerait un module de règles dans `regles/`. Aucun texte ni image
  sous licence.
- « Enregistré » se juge sur `_source` des deux clients **et** sur ce que le serveur donne à un nouvel arrivant
  (`readItems`).
- Navigateur absent : `npx playwright install chromium`.
