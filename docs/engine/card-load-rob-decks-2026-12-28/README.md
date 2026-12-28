# Card load, 2026-12-28: the eight cards Rob's nine decks were missing

Rob, 2026-12-28, with his deck session's hand-off and two rounds of playtest findings: *"Update the engine to make the
missing cards and the attached playable, and resolve the errors found in the simulation runs."* The hand-off was written
against main `59b59c425`; the lanes were cut from `0adf9a613` (7,333 definitions). Linear: ROB-726, with ROB-727 and
ROB-728 for the cards.

The hand-off's review of the nine decks (D1 Atraxa to D9 Ashling) found eight cards no table could seat, so each deck that
used one was refused by name. Round 1 of the simulations played them as stand-ins.

## The review

| | Cards |
| --- | ---: |
| On the list | 8 |
| Playable before this load | 0 |
| **Loaded** | **8**, each a final definition written by hand (`source: "hand"`), played by its own name |
| Scenarios | 60 |
| Definitions after | 7,341 |

Two workers wrote them in parallel, each on its own branch; the train (PR #1167) merged both and regenerated the shared
files once.

| Lane | Cards | Decks | Scenarios | Note |
| --- | --- | --- | ---: | --- |
| cards-a (ROB-727) | Thermo-Alchemist; Privileged Position; Hydra's Growth; United Front | D9; D1; D3; D8 | 24 | [cards-a.md](cards-a.md) |
| cards-b (ROB-728) | Herd Heirloom; On Wings of Gold; My Precious // Allure of Power; Deification | D3, D4; D7; D5; D7 | 36 | [cards-b.md](cards-b.md) |

Each lane note says how each card is written, which existing card it follows, and what its scenarios prove against the
hand-off's "Prove:" clauses.

## What was built

- **Seven of the eight needed no engine change**: a definition was all that was missing.
- **Deification** needed two rules (cards-b.md): a planeswalker type chosen as it enters (CR 205.3j, 614.12), and "all but
  one of those counters are removed" as a replacement of what damage results in (CR 614.1a, 120.3c, 306.8). An AI seat
  names the type most of its own planeswalkers are.
- **My Precious // Allure of Power** is seated by its full name, as every Adventure is; Rob's deck lists use the full name.

## Ignores, named

- **Herd Heirloom's mana is counted for a creature spell in a table's new matches only.** That is finding R2 of the same
  playtest (ROB-730, `pricedTaps`): with it, a creature spell is offered with the Heirloom tapped for it and a spell that
  is not a creature is not. A match from before still asks the player to tap the Heirloom by hand.
- **Not on a screen for cards-a.** No board code changed for those four; the X question for United Front was checked on
  the offers, not rendered. Cards-b's My Precious and Deification questions were rendered (the pull request has them).
- Out of the lanes, found while rendering: Allure of Power's sacrifice picker is titled "My Precious" and does not say
  "sacrifice"; Deification's question is titled only "Deification: choose"; the chosen type is not shown on the board.

## Proof

```bash
node --stack-size=4000 game/tools/engine-definitions.mjs --write   # the table's module and the support ledger
node --stack-size=4000 tests/engine-cards.mjs                      # 7,341 definitions, each played by its scenarios
node --stack-size=4000 tests/engine-card-load-cards-a-1228.mjs     # 40 checks
node --stack-size=4000 tests/engine-rob-decks-load-1228-b.mjs      # 53 checks
python -u game/tools/batch/breaks.py game/tools/batch/breaks-card-load-cards-a-1228.py
python -u game/tools/batch/breaks.py game/tools/batch/breaks-rob-decks-load-1228-b.py
```
