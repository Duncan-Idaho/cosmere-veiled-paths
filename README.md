# Cosmere Veiled Paths

A Foundry VTT module for the [Cosmere RPG](https://github.com/the-metalworks/cosmere-rpg) system: a character starts
walking a Radiant Path, and their player does not stumble on the spoilers written all over the sheet.

> [!WARNING]
> **AI notice:** this module is written by an AI (Claude), under human direction.

## Install

In Foundry, _Add-on Modules_ → _Install Module_, paste this address in _Manifest URL_, then enable the module in your
world:

```
https://github.com/Duncan-Idaho/cosmere-veiled-paths/releases/latest/download/module.json
```

## Use

Nothing is veiled at first. As the GM, open the character's sheet, then the menu of its window → _Veiled Paths_, and
choose a stage:

| Stage | What the player learns |
| --- | --- |
| 1. First signs | nothing yet |
| 2. Stormlight | where the power comes from, and the philosophy of the order |
| 3. Choosing talents | the spren, the Radiants, the surges to come and the talent trees |
| 4. Full story | the lore of the order |

A stage is only a shortcut: each veil can be raised or lowered alone, in any order. When the character completes a goal
that grants items, the module suggests the next stage to the GM and changes nothing by itself. An option in the module
settings veils a character as soon as they receive a Radiant Path.

## What it does

The GM veils or reveals six topics for each character, one by one or by stage: the surges to come, Stormlight, spren,
the Radiants, the philosophy of the order, and its lore. The player keeps the rules of every item; only the passages about
a veiled topic are rewritten. The GM always reads the originals. The rules are never changed, and neither are the items.

The module recognises the items of the official content modules without containing any of their text. It never changes a
text the GM wrote: it points out the words that still give something away.

A player whose own character does not know about Stormlight yet should not learn it from a neighbour. While the
_Stormlight_ veil is lowered on at least one character they own, that player also reads the neutral words on everybody
else's actions: chat cards, including those already in the log, any sheet they can open, and the action names in the
combat tracker of Cosmere Advanced Encounters. The other five veils only
concern the character they are set on. The GM and the other players see no change.

## For module developers

If your module shows an action name that it stored itself, ask this one how the current user should read it:

```js
const veiledPaths = game.modules.get('cosmere-veiled-paths')?.api;
const label = veiledPaths?.readerText(name) ?? name;
```

The `api` object exists from the `init` hook on, and only while the module is active. Call it from `ready` or later.

| Function | Returns |
| --- | --- |
| `isVeiledReader(user = game.user)` | `true` if this user is not a GM and owns a character whose _Stormlight_ veil is lowered |
| `readerText(text, user = game.user)` | the plain text (no HTML) as this user should read it; unchanged if they are not a veiled reader |

Use the result for display only, never save it. The answer changes when a veil is raised or lowered: render again on
`updateActor` when the change touches `flags.cosmere-veiled-paths`.

## What it is not

This is not a security feature. A player's browser receives all the data of their character, and compendiums are left
alone. The module keeps players who play fair from being spoiled by accident.

## About this module

A personal module, shared publicly in case it helps someone else. It is written with AI assistance and developed
separately: it is not affiliated with The Metalworks or with any community module, and it does not aim to replace any of
them. No contributions or requests are sent to those projects.

## Requirements

Foundry VTT 13 or later (tried on 13.351 and 14.371) and the `cosmere-rpg` system 3.0.0 or later.

## Development

```
npm ci
npm run build      # the module, in dist/
npm run typecheck
npm run lint
npm test
```
