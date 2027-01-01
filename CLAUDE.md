# Cosmere Veiled Paths

Module Foundry VTT `cosmere-veiled-paths` : sur la fiche d'un personnage qui suit un Radiant Path, cache au joueur ce qui
spoile (Stormlight, spren, « Radiant », philosophie de l'ordre) jusqu'à ce que le MJ le révèle. Le suivi du travail est
dans les issues GitHub.

@.claude/contract.md

## Décisions de l'humain (2026-12-15, voiles revus les 2026-12-16 et 18, étapes renommées le 18)

- Le but est qu'un joueur de bonne foi ne tombe pas **par hasard** sur un spoil. Ni sécurité, ni protection des
  compendiums (seulement si elle ne coûte rien).
- Les règles et les items ne changent pas : on agit sur l'affichage, jamais sur les données enregistrées.
- Textes du module **en anglais** seulement.
- Six voiles indépendants par personnage ; une étape est un préréglage, chaque voile se change aussi seul, dans les
  deux sens et dans n'importe quel ordre. Le MJ change d'étape ; à la 3e coche du goal, le module le propose sans le
  faire.
- Le joueur garde la mécanique de ses items : seuls les passages qui spoilent sont réécrits.

| Voile | Cache | 1. First signs | 2. Stormlight | 3. Choosing talents | 4. Full story |
| --- | --- | --- | --- | --- | --- |
| Surges | quelles surges viendront, et les arbres de talents | caché | caché | visible | visible |
| Stormlight | que l'Investiture vient de la Stormlight, donc des sphères | caché | visible | visible | visible |
| Spren | que la magie vient d'un spren et de leur lien | caché | caché | visible | visible |
| Radiant | Idéaux, écuyers, Knights Radiant, type du Path | caché | caché | visible | visible |
| Philosophy | philosophie et chemins héroïques conseillés (description du Path) | caché | visible | visible | visible |
| Order lore | présentation, histoire, « GM Tip » (description du Path) | caché | caché | caché | visible |

- Une surge ou un talent **acquis** garde son vrai nom et son vrai texte : aucun renommage de surge.
- Un texte écrit par le MJ n'est jamais modifié, seulement signalé.
- Toujours visibles : nom et image de l'ordre, images des talents, surges dès qu'elles sont acquises.

## Versions visées

| Dépendance | Version | Source |
| --- | --- | --- |
| Foundry VTT | 13.351 (travail) ; 14.371 essayée et déclarée (#48) | code non public : pas de lien |
| Système `cosmere-rpg` | 3.2.2 (minimum déclaré 3.0.0) | `the-metalworks/cosmere-rpg`, tag `release-3.2.2` |

Lire le code d'une dépendance à son tag (clone en lecture seule hors du dépôt), jamais sa branche principale. Ces
versions sont tenues à jour par des issues de ce dépôt quand elles changent.

## Ce qu'il faut savoir

Sources : `the-metalworks/cosmere-rpg`, tag `release-3.2.2`. Les points marqués ✔ sont constatés dans l'instance de test
(#4, `npm run test:e2e`) ; les autres sont lus dans le code seulement.

- ✔ Approche retenue : sur le client du joueur, nom et description réécrits dans les **données préparées** de l'item
  (`src/veil.ts`), jugés sur `_source`, jamais écrits dedans. Le remplacement enveloppe `prepareDerivedData` de
  `CONFIG.Item.documentClass`, posé au hook `i18nInit` : à `setup`, les documents du monde sont déjà préparés. Il passe
  après la préparation du système, qui peut tirer `system.id` du nom.
- ✔ Modifier un drapeau de l'acteur réinitialise et prépare tous ses items, actions portées par un item comprises.
  Foundry ne rend alors que la fiche de l'acteur (lu dans son code) : le module rend lui-même les fiches d'items ouvertes,
  en donnant le titre de fenêtre.
- ✔ La fiche ouvre les **copies** portées par l'acteur (`src/system/applications/actor/components/character/paths.ts`).
  L'onglet Talents d'un Path lit l'arbre et ses items d'origine par `fromUuid` : au survol, nom, description et
  prérequis viennent de là, pas de l'acteur (`src/system/applications/item/components/talent-tree/talent-tree-view.ts`) :
  d'où `src/tree.ts`.
- Titres de sections des actions : dérivés du nom du Path ou du pouvoir, ou étiquettes enregistrées par les modules de
  règles (`src/system/applications/actor/components/actions-list.ts`). Les premiers suivent les données préparées ; ✔ les
  étiquettes enregistrées se changent au rendu.
- Une description est enrichie sans l'option `secrets` : un bloc secret non révélé est absent, même pour le MJ
  (`src/system/applications/item/base.ts`).
- ✔ Le champ du nom de la fiche d'item est lié à `item.name` (`src/templates/item/parts/header.hbs`) et le formulaire est
  envoyé entier : modifier n'importe quel champ enregistre le nom affiché. D'où deux protections : champs désactivés
  (`disabled`) dans la fiche, et `preUpdateItem` qui retire nom et description d'un item réécrit.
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

## cosmere-rpg 3.2 (#57)

- ✔ Droit Limité : la fiche ne rend que ce que permet le réglage du monde `limitedVisibility`
  (`src/system/applications/ownership-visibility-menu.ts`) ; des onglets et des éléments manquent. Le module ne suppose la
  présence d'aucun d'eux. Essayé, réglage par défaut puis tout montré (`limited.spec.ts`).
- Arbres de talents : les prérequis `attribute`, `skill`, `ancestry`, `culture` et `power` sont des listes, dont une entrée
  suffit ; le module ne lit que ceux de talent et de goal (`src/tree.ts`).
- Réglage `applyButtonsTo` : des mots au lieu de nombres ; le module ne le lit pas.

## Foundry 14 (#48)

Essayé en 14.371 avec le système porté (3.2.0.1) et le Handbook 3.1.1 : aucun défaut du module. Ce qui diffère pour un
essai :

- Le menu d'en-tête d'une fiche est rendu hors de la fiche, sans `data-action` sur ses entrées (`panelEntry`).
- La demande `world` répétée répond `retryAfter` : ce que le serveur a enregistré se lit par
  `SocketInterface.dispatch('modifyDocument', …)` (`storedActor`).
- Le système range les actions portées sous `system.__embedded` dans les données brutes du serveur.

## État des voiles (#5)

- Drapeau de l'acteur `flags.cosmere-veiled-paths.veils` : `{ surges, stormlight, spren, radiant, philosophy, lore }`,
  `true` = baissé. Les six sont toujours écrits ensemble ; sans drapeau, tout est révélé. L'étape n'est **pas**
  enregistrée : elle se déduit de l'état (`stageOf`), et n'existe pas quand les voiles sont réglés un par un.
- À l'achèvement d'un goal qui donne des items, l'étape suivante est proposée au seul `game.users.activeGM`. Aucun MJ
  connecté : pas de proposition, ni plus tard.
- **Arbre de talents (#7, #20, #24)** : pour un Path ou un pouvoir du catalogue, fermé au joueur tant que `surges` est
  baissé (`isTreeClosed`), ouvert dès qu'il est levé, quels que soient les autres voiles ; les autres Paths ne changent
  pas. Fermé : le module retire `talentTree` du contexte de la fiche (`_prepareContext` enveloppé à `ready`), ignore
  `onTabChange`, et remplace le paragraphe du système par `CVP.Neutral.Tree`. ✔ Aucune donnée d'item n'est touchée
  (`providesTalent` et les règles lisent toujours l'arbre).
- **Arbre ouvert, autres voiles baissés (#24, `src/tree.ts`)** : la vue du système lit les items d'origine. Le module la
  prend à la sortie de son helper Handlebars (`app-talent-tree-view`, enveloppé à `ready` chez le joueur) : le temps du
  survol ou de l'obtention, l'item d'origine porte les textes réécrits (jamais `_source`), un geste à la fois ; les
  prérequis se réécrivent dans l'infobulle, les titres de groupes dans le canevas, caché jusque-là. Un nœud qui affiche
  son nom (`showName`) n'est pas couvert : le Handbook n'en a pas.
- Le lien vers la fiche `talent-tree` (onglet Détails, `app-item-details-talents-provider`) est retiré tant que `surges`,
  `stormlight`, `spren` ou `radiant` est baissé (`isTreeSheetOpen`) : cette fiche montre l'original. Les fiches de
  talent-tree ouvertes par un autre chemin (compendium visible, lien de journal) et les embeds de journal ne sont pas
  couverts.
- ✔ Dans le Handbook, seuls les Paths portent un arbre ; les surges n'ont pas d'onglet Talents. Les arbres n'ont pas de
  `system.id` : leurs noms sont au catalogue par `type` + nom.
- ✔ Deux rafraîchissements simultanés de la vue dessinent chaque groupe deux fois (défaut du système, vu en 3.1.2, visible aussi
  chez le MJ) ; le module les met l'un après l'autre chez le joueur.
- ✔ Le système cache le titre des fenêtres de classe `sheet` : une fiche qui en a besoin le réaffiche en CSS.
- ✔ Un changement de réglage ne prépare rien à nouveau : le client du joueur appelle `actor.reset()`, qui prépare aussi ses
  items.

## Réécriture par fragments (#23)

- **Reconnaissance** : `type` + `system.id` (`isKnown`), jamais des mots ; par `type` + nom d'origine pour les rares items
  sans identifiant propre (connexions, équipement, groupes d'un arbre de talents, Shardblade et Shardplate d'un Radiant, dont l'identifiant est aussi
  celui de l'objet ordinaire). Un item hors catalogue n'est pas touché, quels que soient ses mots.
- **Bloc** (`src/blocks.ts`) : paragraphe, ligne, titre ou cellule ; son texte lisible (lien = « étiquette », jet = `#`)
  donne une empreinte, stable quand l'éditeur change classes et balises. **Fragment** (`src/fragments.ts`) : voiles,
  début, fin, texte neutre ; remplacé tant que l'un de ses voiles est baissé. Liens, jets et symboles hors du passage
  restent en place ; sans fragment actif, le texte rendu est exactement l'original.
- **Description d'un Path** : chaque section suit son voile ; un bloc qui nommerait encore ce que cache un autre voile
  attend aussi que celui-ci soit levé. Tout caché : `CVP.Neutral.Path`.
- **Catalogue** (`src/catalogue.json`) : empreintes, positions et textes neutres, jamais un texte des livres. Il ne se
  modifie pas à la main :
  `node scripts/catalogue.ts <règles.mjs> <copie des modules> <copie du système>`. Les règles citent les livres : elles
  sont **privées**, hors du dépôt, et se demandent à l'humain. Le script contrôle les 63 combinaisons et n'écrit rien
  s'il reste une anomalie.
- **Bloc inconnu** qui contient un mot des réglages `words.*` : comparé aux compendiums des modules installés
  (`src/official.ts`, jamais ceux du monde). Identique : vocabulaire remplacé (`src/vocabulary.ts`). Différent : texte du
  MJ, intact. Les deux sont signalés au MJ (panneau « Texts to check », repère `cvp-review`). Le temps de lire les
  compendiums, le vocabulaire est remplacé. ✔ Constaté avec un compendium de module modifié.
- **Étiquettes** (`actorSheetLabels`, `itemSheetLabels`) : titres de sections, type du Path, conditions, effets des items
  du catalogue, et ce qui entoure leur description. Il n'y a plus de filet sur toute la fiche, les dialogues ni le chat :
  il aurait changé les textes du MJ.
- Un autre module de contenu peut ajouter son catalogue : hook `cosmere-veiled-paths.catalogue`, appelé à `i18nInit` avec
  une fonction qui le reçoit. Le banc s'en sert (`tests/e2e/catalogue.ts`).
- ✔ Constaté avec le Handbook 3.0.1, en joueur : 264 items sans mot d'un voile baissé, actions ordinaires et talents
  héroïques intacts, rien d'enregistré. La fiche ne montre pas les compétences des surges non acquises.
- ✔ La frappe d'une arme (« Strike: … ») est un item éphémère que chaque client refait sous un autre identifiant : une
  carte de chat la retrouve par son arme.

## Récompense d'un goal (#13)

- Contournement du défaut de `cosmere-rpg` 3.1.2, toujours là en 3.2.2 (surges en double), pour les goals de tout personnage, voilé ou non :
  `src/goals.ts` enveloppe la `condition` de l'événement `goal-complete` (posé à `ready`). Seul le client qui a coché,
  connu par `updateItem`, exécute la récompense ; aucun item n'est supprimé après coup. ✔ Constaté à plusieurs clients.
- Il s'efface de lui-même si le système passe plus que le goal à `completeGoal`, ou change l'hôte de l'événement. Pour le
  retirer, une fois le minimum déclaré du système corrigé : supprimer `src/goals.ts`, `tests/goals.test.ts` et leur
  branchement dans `src/main.ts` ; `tests/e2e/compendium.spec.ts` doit rester vert.
- Si le système n'appelle un jour `completeGoal` que chez celui qui coche, la proposition d'étape au MJ (`proposal.ts`)
  est à revoir : elle compte sur ce hook chez le MJ.
- `goal-progress` a le même défaut (lu dans le code) et garde le comportement du système, comme les autres événements.

## Affichage du joueur (#6)

- ✔ `cosmere-rpg` 3.2.0 coupe en deux lignes le type d'un Path (« Radiant ⏎ Path ») : les règles du vocabulaire admettent
  tout blanc entre les deux mots (#46). Son bouton « Open Talent Tree » (onglet Talents du personnage) ouvre la fiche
  d'item : mêmes voiles, `tree.spec.ts` le vise.
- ✔ Les infobulles des conditions (`data-tooltip`, HTML tiré d'un journal du système) contiennent « Radiant » : réécrites au
  rendu, comme l'identifiant (`system.id`) et l'onglet Events d'un item du catalogue. Un champ réécrit est désactivé (non
  envoyé avec le formulaire).
- ✔ L'éditeur de description ouvert garde l'original : le module remet `updatingDescription` à faux avant le rendu.
- ✔ Effets d'un item du catalogue (#28) : réécrits au rendu sur la fiche du personnage, celle de l'item et celle de l'effet
  (`veilEffectSheet`, hook `renderActiveEffectConfig`), où nom et description réécrits sortent du formulaire. Un effet posé sur
  l'acteur ou sur un item hors catalogue est un texte du MJ : intact et sans repère.
- Le MJ voit un repère `cvp-veiled` sur les lignes, titres de sections, fiches d'items et effets que le joueur lit autrement ; l'image
  reste l'originale.
- Non résolu : un module de règles dont le filtre de section lit `item.name` voit le nom neutre (l'item change de section
  chez le joueur) ; le module ne peut pas servir deux noms.

## Options du MJ (#9)

- Textes neutres (`src/texts.ts`) : nom, description, titre/étiquette, arbre ; pour un item voilé à la main, un
  mot hors vocabulaire ou un arbre fermé. Ordre : variante du personnage (drapeau
  `texts`, saisie dans le panneau) → réglage du monde `texts.<clé>` → texte par défaut (`CVP.Neutral`). Un texte vidé
  revient au suivant. Rien n'est écrit dans un item.
- Voile à l'ajout : réglage `veilOnAdd` (défaut faux). Le client qui ajoute un Path du catalogue, joueur ou MJ, avec ou
  sans MJ connecté (#50), baisse les six voiles d'un personnage dont le drapeau `veils` n'existe pas encore.
- Annonce : réglages `announce.message` et `announce.sound` (défaut vrai). Le client du joueur propriétaire compare l'état
  des voiles au dernier connu (`announce.ts`) ; seuls les voiles levés sont nommés, rien quand on en baisse un. Son :
  `sounds/notify.wav`, fourni par Foundry.
- Autre item voilé : drapeau de l'acteur `covered` `{ idItem: voile }`, réglé dans le panneau ; l'item prend alors les
  textes neutres génériques tant que ce voile est baissé (`chosenVeil`).

## Cartes de chat, dialogues et HUD (#8)

- ✔ Une carte d'action (`message.item`, uuid ou id d'un item de l'acteur qui parle) enregistre le texte de son auteur. Le
  module enveloppe `renderHTML` de la classe de message (posé à `setup` : ✔ Foundry dessine
  le chat avant `ready` ; le hook `renderChatMessageHTML` passe avant l'enrichissement du système) : il reprend nom et description de l'item tel que ce client le prépare
  (`getDescriptionHTML`), réécrit ou original selon les voiles. Le texte
  stocké n'est jamais lu ni modifié ; une carte du joueur, enregistrée neutre, montre l'original après la révélation.
  Au changement de voile, les cartes de l'acteur sont rendues à nouveau (`ui.chat.updateMessage`).
- ✔ En Foundry 13, `updateMessage` insère au journal un message qui n'y est pas, sans regarder `visible` (#60) :
  ne lui donner ni un message invisible (chuchoté au MJ), ni un message plus vieux que ceux que le journal a chargés
  (`isInLog`). Un essai lit le journal affiché (`li.chat-message:visible`), pas `message.visible`.
- ✔ libWrapper actif : l'enveloppe lui est confiée (`src/wrap.ts`, type `WRAPPER`), sinon elle remplace la méthode. Une
  méthode remplacée à côté d'un module qui l'enveloppe par libWrapper (Advanced Cards) fait signaler un conflit à chaque
  chargement (#36). Au banc, `libwrapper.spec.ts` active libWrapper, et les règles fictives jouent l'autre module.
- ✔ Fenêtres de dialogue : rien de propre au module, elles lisent les données préparées. ✔ Essayé (#20, geste réel du joueur) sur les fenêtres de jet du système
  (`RollConfigurationDialog` par une compétence, `AttackConfigurationDialog` par l'action d'une arme) : titre et contenu
  neutres à l'étape 1, même formule que chez le MJ, original une fois révélé. Le titre d'attaque prend `item.name`, déjà
  neutre dans les données préparées.
- HUD : le système n'en a pas (le suivi de combat n'affiche que des noms de combattants). Argon
  (`enhancedcombathud-cosmere-rpg`) lit `item.name` et `item.system.description` de l'acteur, donc les données préparées :
  neutre sans code du module. ✔ Essayé avec Argon 4.1.2 et le vrai Handbook (#24), à l'étape 1.
- ✔ Argon écrit noms et infobulles à son rendu et ne se redessine que sur les changements d'items : au changement de voile,
  `src/hud.ts` demande à Argon son redessin (`refresh`) pour le HUD ouvert chez le joueur (#35). Argon 6 ignore `bind`
  quand le HUD montre déjà cette cible (#52). Essayé avec Encounter HUD 1.1.0 sur Argon 4.1.2 (Foundry 13) et 6.0.9
  (Foundry 14), règles fictives, noms, infobulles et tiroir ouvert ; le banc n'a pas Argon, `tests/e2e/hud.spec.ts` en
  joue une doublure.

## Lecteur voilé (#42)

- Demande de l'humain du 2026-12-22 : un joueur (pas MJ) propriétaire d'au moins un personnage au voile Stormlight baissé
  lit ce voile comme baissé chez **tous** les personnages. Les cinq autres voiles restent ceux du personnage.
- `src/reader.ts` le juge à chaque appel, sans cache : les items se préparent avant les hooks. `Judge.reader` le porte, et
  `shownVeils` donne l'état à appliquer ; `readVeils` reste l'état réglé (panneau, proposition, annonce, repères du MJ).
- `followReader` (`main.ts`) relit tout quand la réponse change : voile, propriété, création ou suppression d'un personnage.
- ✔ Sans canevas (banc, ou réglage du joueur), un changement de propriété échoue dans Foundry 13 chez le joueur avant
  `updateActor` : l'affichage ne suit qu'au changement suivant ou au rechargement.
- Carte dont l'item n'est pas sur l'acteur (supprimé, ou joué depuis un compendium) : texte enregistré réécrit par le
  vocabulaire, chez le lecteur voilé seulement, si l'item ou le titre est au catalogue.
- API publique (`src/api.ts`, décrite dans le README) : `isVeiledReader`, `readerText`. Noms à garder stables.

## Suivi de combat d'Advanced Encounters (#44)

- Son suivi enregistre le nom d'une action tel que l'a lu celui qui l'a jouée, et le montre dans `data-tooltip-text`.
  `src/tracker.ts` réécrit cet attribut seul, au hook `renderCombatTracker` (barre latérale et fenêtre détachée) ;
  `action-name` et `action-group-name` rendent l'action : intacts. Rien à faire quand ces attributs n'existent pas.
- Voiles : celui du lecteur voilé partout, et tous ceux du combattant si le joueur en est propriétaire. Un joueur non voilé
  lit le vrai nom.
- Le texte d'origine de chaque bouton est gardé en mémoire : `followReader` relit les suivis ouverts sans les rendre.
- ✔ `tests/e2e/tracker.spec.ts` joue avec le vrai module et son socle `cosmere-enhanced-system`, servis par l'instance à
  leur **dernière release** (`kit/BANCS.md`, « Dépendances servies par l'instance ») : il échoue si elle écrit ces noms
  ailleurs. Rien n'est téléchargé.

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

Ce qui servirait au-delà de ce module (Foundry, système, modules tiers) se fait savoir aussitôt par l'outil `remonter`
du gouverneur (skill `remontee`) : un sujet par appel, compréhensible seul.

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

### Bancs

Le banc e2e passe par le **service de bancs** du poste, avec le kit de `tests/e2e/kit/` (version dans `VERSION`). Le
module ne lance jamais Foundry. Le guide `tests/e2e/kit/BANCS.md` dit la mise en place, la remise à zéro, l'attente de
repos et le suivi : le lire avant de toucher au banc. Les fichiers du kit ne se modifient pas ici (une nouvelle version
arrive par une issue de ce dépôt) ; un défaut se signale par l'outil `remonter`.

- Le banc vise `cosmere-rpg` 3.2.2, servie par défaut par le service de bancs : `npm run test:e2e`.
- Foundry 14 : `FOUNDRY_BANCS_GENERATION=14 npm run test:e2e` (système porté, contenu officiel) ; les deux générations
  se jouent avant une release.
- `official.spec.ts` active le Handbook de l'instance et ne porte que des items du catalogue ; les autres gardent leurs
  mots.
- Environnement de l'utilisateur, jamais dans le dépôt : `FOUNDRY_BANCS_JETON`. Sans lui, ou sans service : « banc en jeu
  non disponible », sans repli. Licence de Foundry : **pas en CI**.
- `npm run test:e2e` construit le module, réserve une place, joue tous les essais et la libère, même en échec. Pendant le
  travail : `npm run build` puis `npx playwright test --grep "<motif>"`. Avant de fusionner une PR qui change ce qui se
  voit en jeu : le banc complet, en arrière-plan.
- Essai à la main : il n'y a plus d'instance lancée par ce dépôt ; le geste réel se joue par un essai du banc.
- Un MJ (`Gamemaster`) et un joueur (`Joueur e2e`), connectés une fois par worker ; un joueur sans personnage
  (`Autre joueur e2e`), connecté au premier essai qui le demande, puis gardé (`fixtures.ts`). Un essai qui les veut
  absents les déconnecte (`disconnect`). Sans mot de passe.
- Entre deux essais, rien n'est rechargé : les personnages sont marqués et refaits (`seed.ts`, `resetHeroes`), un réglage
  se change par `reglages.poser`, et un essai qui remplace une fonction de la page la remet (ou recharge la page). Les
  gestes sont dans `sheets.ts`.
- Pas d'attente fixe : un état, ou le repos des pages (`settle`, `repos.mjs` copié dans `regles/`, qui enveloppe les
  gestionnaires de `Hooks` : la fonction d'origine est sous `Symbol.for('banc.repos.origine')`).
- `boot.spec.ts` démarre le module **sans** le module d'essai, en MJ et en joueur, sans aucune erreur.
- Sans canevas, aucun essai ne crée de scène ni de jeton : la remise à zéro n'a ni vision ni vue à rendre. Un essai qui le
  ferait donne une `remiseAZero()` au module d'essai.
- Items fictifs dans `content.ts`, types et sections que donnerait un module de règles dans `regles/` (module d'essai
  `cvp-e2e-rules`). Aucun texte ni image sous licence. Un autre contenu de l'instance reste inactif (`global-setup.ts`
  le contrôle).
- « Enregistré » se juge sur `_source` des deux clients **et** sur ce que le serveur donne à un nouvel arrivant
  (`readItems`).
- Navigateur absent : `npx playwright install chromium`.
