# Rob's nine decks, December 28, 2026: lane B, the four that might need something new

Four of the eight cards of Rob's nine decks the engine could not play (Linear ROB-728, under ROB-726). Each is a final
definition (`source: "hand"`), so every table plays it by its own name. `tests/engine-rob-decks-load-1228-b.mjs` holds all four.

| Card | Decks | Written as | Scenarios |
| --- | --- | --- | ---: |
| Herd Heirloom | D3, D4 | Humble Naturalist's creature-only mana; a target creature of power 4 or greater; Supernatural Stamina's granted ability | 10 |
| On Wings of Gold | D7 | one static for "Zombies and/or tokens" (`anyOf`, so a Zombie token counts once), in layers 6 and 7c; Quintorius's batched "leave your graveyard" trigger | 7 |
| My Precious // Allure of Power | D5 | Two-Handed Axe's Adventure shape; Whispersilk Cloak's "can't be blocked" with hexproof; Village Rites' sacrifice as a cost; Equip for {2} and 2 life | 10 |
| Deification | D7 | a planeswalker type chosen as it enters (new); hexproof for that type; "all but one of those counters" (new) | 9 |

The first three needed no change to the engine: a definition was all that was missing.

## What was built, for Deification

- **"Choose a planeswalker type"** (`rules/entering.mjs`; `script/effects/asking.mjs`, `planeswalkerTypesFor`; CR 205.3j,
  614.12): the question names every planeswalker type, the chooser's own cards' first, then the rest by name. Every type,
  because any may be chosen, and because a list of only the types in the game would tell a player what is in an opponent's
  library.
- **"Instead all but one of those counters are removed"** (`rules/replacement.mjs`, the `loyalty-loss` event;
  `script/effects/resources.mjs`, `damagePermanent`; `script/schema.mjs`; CR 614.1a, 120.3c, 306.8): a replacement of what damage
  results in, not of the damage. The damage is dealt in full, so lifelink, excess damage and "was dealt damage" are as they
  were. It is asked only where damage takes loyalty, combat or not, so loyalty paid as a cost (CR 606.4) is never touched. A
  planeswalker on 1 loyalty stays on 1.
- **An AI seat names a planeswalker type** as it names a creature type: the one most of its own planeswalkers are
  (`pilots/naming.mjs`).

## Ignores, named

- Herd Heirloom's mana is not counted while the Heirloom is untapped: a creature spell that needs it is offered once the player
  taps the Heirloom. That is so of every source whose mana pays for one kind of spell only (`rules/actions.mjs`, `tapUnits`),
  and is finding R2 of the same playtest, another lane's. The scenarios tap the Heirloom by hand and leave the lands untapped,
  so they hold before and after that change.
- "Chosen type" on a planeswalker that is every planeswalker type: no card is, so nothing reads it.

## Proof

    node --stack-size=4000 tests/engine-rob-decks-load-1228-b.mjs
    python -u game/tools/batch/breaks.py game/tools/batch/breaks-rob-decks-load-1228-b.py
    node game/tools/interaction-census.mjs --card "Herd Heirloom"     (and each of the others: no findings)

The suite needs the generated definitions: `node game/tools/engine-definitions.mjs --write`.
