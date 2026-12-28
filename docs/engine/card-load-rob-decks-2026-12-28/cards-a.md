# Card load, 2026-12-28, lane cards-a (ROB-727)

The first four of the eight cards Rob's decks use that no table could seat (the deck session's hand-off of 2026-12-28;
parent ROB-726). Each is a final definition written by hand, played by its own name, with its scenarios beside it.
`tests/engine-card-load-cards-a-1228.mjs` holds the four.

| Card | Deck | Written as | Scenarios |
| --- | --- | --- | ---: |
| Thermo-Alchemist | D9, Ashling | defender; `{T}` 1 damage to each opponent; "you cast an instant or sorcery" untaps it (Electrostatic Field, Guttersnipe, Brass Man) | 9 |
| Privileged Position | D1, Atraxa | a layer-6 grant of hexproof to every other permanent its controller has (Avacyn, Asceticism) | 7 |
| Hydra's Growth | D3, Selvala | an Aura; a counter when it enters; at your upkeep, double the enchanted creature's +1/+1 counters (`multiplyCounters`, Mossborn Hydra) | 5 |
| United Front | D8, Odric | X 1/1 white Ally tokens, then a +1/+1 counter on each creature you control (Secure the Wastes) | 3 |

No engine change and no new vocabulary: all four are existing rules.

## What the scenarios prove (the hand-off's "Prove:" clauses)

- **Thermo-Alchemist:** in a four-player game each of three opponents loses 1; an instant or a sorcery untaps it and it
  taps again in the same turn; a creature spell, an opponent's instant and a copy (Reverberate; CR 707.10) do not; it is
  never offered as an attacker; it cannot tap the turn it arrives (CR 302.6).
- **Privileged Position:** an opponent cannot target the controller's creature, planeswalker, artifact, enchantment or
  land, with a spell or an ability; Privileged Position itself they can; its controller still targets everything; two
  protect each other. Cast from untapped lands with its `{G/W}` symbols.
- **Hydra's Growth:** the enters trigger adds one; 1 becomes 2 and 2 becomes 4; 5 becomes 10; nothing on an opponent's
  upkeep; a counter added in response is doubled; the Aura destroyed with the trigger waiting still doubles (CR 608.2h).
- **United Front:** X = 3 makes three Allies that end 2/2 with a counter each; X = 0 makes none and still counters each
  creature; an opponent's creatures get nothing; its X is offered from untapped lands as Secure the Wastes' is (one
  offer for each value).

## Not done here

- **The other four** (Herd Heirloom, On Wings of Gold, My Precious // Allure of Power, Deification) are lane cards-b's.
- **The generated files** are the orchestrator's to rebuild once, on the train.
- **Not looked at on a screen.** No board code changed; the X question was checked on the offers, not rendered.

## Proof

```bash
node game/tools/engine-definitions.mjs --write   # the table's module and the support ledger
node tests/engine-card-load-cards-a-1228.mjs
node game/tools/interaction-census.mjs --card "Thermo-Alchemist"   # and each of the other three: no findings
python -u game/tools/batch/breaks.py game/tools/batch/breaks-card-load-cards-a-1228.py
```
