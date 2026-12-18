# Cosmere Veiled Paths

A Foundry VTT module for the [Cosmere RPG](https://github.com/the-metalworks/cosmere-rpg) system: a character starts
walking a Radiant Path, and their player does not stumble on the spoilers written all over the sheet.

> [!WARNING]
> **AI notice:** this module is written by an AI (Claude), under human direction.

**Status:** in development, nothing to install yet.

## What it will do

The GM veils or reveals six topics for each character, one by one or by stage: the surges to come, Stormlight, spren,
the Radiants, the philosophy of the order, and its lore. The player keeps the rules of every item; only the passages about
a veiled topic are rewritten. The GM always reads the originals. The rules are never changed, and neither are the items.

The module recognises the items of the official content modules without containing any of their text. It never changes a
text the GM wrote: it points out the words that still give something away.

## What it is not

This is not a security feature. A player's browser receives all the data of their character, and compendiums are left
alone. The module keeps players who play fair from being spoiled by accident.

## About this module

A personal module, shared publicly in case it helps someone else. It is written with AI assistance and developed
separately: it is not affiliated with The Metalworks or with any community module, and it does not aim to replace any of
them. No contributions or requests are sent to those projects.

## Requirements

Foundry VTT 13 and the `cosmere-rpg` system 3.0.0 or later.

## Development

```
npm ci
npm run build      # the module, in dist/
npm run typecheck
npm run lint
npm test
```
