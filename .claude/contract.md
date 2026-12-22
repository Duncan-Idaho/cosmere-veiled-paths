---
contract: 1
delivery: preproduction
merge: auto
close:
  default: agent
central: false
---

# Contrat du projet

Ce fichier est importé par le `CLAUDE.md` du dépôt (ligne `@.claude/contract.md`) : toute session ouverte ici le lit.

## Livraison

Une session livre jusqu'à `main` : PR vers `main`, puis fusion. Une publication est une release GitHub **stable**
(`gh release create <tag> --target main --title <tag> --generate-notes`), publiée seulement sur demande de l'humain : elle
devient « latest », et Foundry la propose en mise à jour. Publiée, l'Action `release.yml` y attache `module.json` et
`module.zip`. Pas de pré-release.

## Validation

`npm run build`, `npm run typecheck`, `npm run lint` et `npm test` verts en local, puis la CI verte. Un changement
visible en jeu est essayé dans une instance de test ; ce qui n'a pas pu l'être est dit dans l'issue.

## Fusion

La session fusionne elle-même sa PR, sans `--admin`, **après** la CI verte : `gh pr checks <n> --watch`, puis
`gh pr merge <n> --merge`. Pas de `--auto` : `main` n'exige aucune vérification, donc `--auto` fusionnerait sans attendre
la CI. Si la CI échoue, corriger et pousser.

## Fermeture

La session ferme l'issue quand sa PR est fusionnée et la CI verte. Une issue dont le champ `Fermeture` vaut `humain` reste ouverte. Statut et champs natifs de GitHub (`Attente`, `Modele`, `Priority`, `Fermeture`), jamais de label d'état.

## Quand solliciter l'humain

- Décision irréversible ou structurante (format des données, identifiants publics), publication d'une release, exigence ambiguë.
- Recette en jeu sur une fiche de personnage (fin de jalon).
- Tout ce qui toucherait au contenu sous licence (textes et images des livres et des modules payants).
- Sinon, décider seul et écrire la décision dans l'issue.

## Modèles

Opus pour une conception ou un arbitrage délicat ; Sonnet pour le travail courant.
