# Card load, 2026-11-28: Trey's Master Table handoff

Rob, 2026-11-28, with the handoff `crankmagic-engine-card-load-handoff-2026-11-28.md` (Trey's MtG): every card in any deck
column of `MtG Master Table v3.xlsx`, **1,580 distinct cards** in four tiers. Its rule: Tier 1 (the six S0x decks) is what
Rob builds next, and Tier 3 does not start before Tiers 1 and 2 are playable.

On main `fa7091a2`, measured with `tools/library-engine-index.mjs` (`tableDefinition`, names resolved front face first),
**1,229 played and 351 did not**. Every name resolves in the oracle data. The 351 are loaded in two waves:

| Wave | Tiers | Cards | Groups | Linear |
| --- | --- | ---: | ---: | --- |
| 1 | T1 (six S0x decks), T2 (D1–D8, C0, S0, G0, G0x, G9) | 94 | 4 | ROB-557 |
| 2 | T3 (C1–C4, S1–S5, G1–G8), T4 (Crown Jewels, stand-alone lists) | 257 | 10 | ROB-558, after Wave 1 merges |

Each group wrote its cards on its own branch and opened no PR; one integration branch per wave merged the groups in order
with merge commits, resolved the code, and regenerated every generated file once from the merged tree.

`lane-W1-S0N.json` here are the lists (`library-load-lane@1`, read by `--check-lane`): each card with its tier, its
complexity band, its theme and the sentences the card compiler could not write on main. `tests/engine-handoff-load-1128-w1.mjs`
holds the wave: every card loaded is a definition every table plays and runs its scenarios, and each card stopped on is
listed with the rule it needs, so the suite fails the day one is loaded without being moved.

## Wave 1 (ROB-557): the review

| | T1 | T2 | Total |
| --- | ---: | ---: | ---: |
| In the tier | 428 | 481 | 909 |
| Already played on main `fa7091a2` | 385 | 430 | 815 |
| **On the list** (not played) | **43** | **51** | **94** |
| In the oracle data | 43 | 51 | 94 |
| Compiler candidates, promoted after review | 0 | 2 | 2 |
| Written by hand | 39 | 44 | 83 |
| Loaded at first (main `4d1a5605`) | 39 | 46 | 85 |
| Stopped on, then built (ROB-559 to ROB-566) | 4 | 5 | 9 |
| **Loaded** | **43** | **51** | **94** |

Measured with `node --stack-size=4000 tools/library-engine-index.mjs --check-lane` for each lane: at the first merge S01
19 of 22 final, S02 23 of 23, S03 21 of 24, S04 22 of 25; with the stopped rules built, 22/22, 23/23, 24/24, 25/25.

| Group | Theme | Cards | Loaded at first | Stopped on, then built | Branch |
| --- | --- | ---: | ---: | --- | --- |
| W1-S01 | planeswalkers & multi-face; spells, draw, tutors | 22 | 19 | Baral, Chief of Compliance; Bonus Round; Expansion // Explosion | `claude/engine-load-1128-w1-s01` |
| W1-S02 | stack, copies, counters, control; lands & mana | 23 (2 promoted) | 23 | — | `claude/engine-load-1128-w1-s02` |
| W1-S03 | lands & mana; combat & equipment | 24 | 21 | Turnabout; Combat Celebrant; Rith, Liberated Primeval | `claude/engine-load-1128-w1-s03` |
| W1-S04 | tokens, counters, sacrifice; graveyard & recursion | 25 | 22 | Desolation of Smaug; Glorybringer; Grafted Exoskeleton | `claude/engine-load-1128-w1-s04` |

Promoted from the compiler's candidates after review (`docs/engine/waves/2026-11-28-W1-S02.md`): Canopy Tactician,
Hard-Hitting Question, each with hand-written scenarios beside its drafted one.

## Wave 1: what was built (the Claude · Engine lane)

Each new or thin mechanic belonged to one group, so no rule was built twice; the merge kept the union of every group's
additions. The two code conflicts were additive (two cast-offer fields in `rules/actions.mjs` castOffers, two suite
entries in `README.md`), both kept.

- **Buyback** (CR 702.27a; Reiterate; W1-S02): an optional additional cost paid once at most (`cards/index.mjs`), its cast
  variant (`rules/actions.mjs`), and the card put into its owner's hand as it resolves (`rules/stack.mjs`, finishTop).
  Countered or fizzled, it goes where any spell would. Keyword `buyback` in `vocabulary.mjs`.
- **"As though it had flash if you pay {2} more"** (CR 601.3, 601.2f; Harbinger of the Tides; W1-S02): static rule
  `flash-for-more` (`rules/statics.mjs`, `script/schema.mjs`), offered with the extra mana only when the card is not
  otherwise timely, counted by the room's nothing-to-do and said by whyNot.
- **A kicked trigger's condition read once its source is gone** (CR 702.33d; Sea Gate Stormcaller's "copy that spell twice
  instead"; W1-S02): `rules/stack.mjs` context, `script/resolution.mjs`.
- **A mana ability tapping N creatures** (CR 605.1a, 302.6; Birchlore Rangers, Heritage Druid; W1-S02): `cards/index.mjs`
  tapCount, one offer per set (`rules/actions.mjs`). **Mana that gives haste for good** (CR 611.2a; Hall of the Bandit
  Lord): `whenSpent.lasting`, a layer-6 effect for as long as it is that permanent (`rules/stack.mjs`). A spell's
  additional-cost sacrifice remembered as it last existed (CR 608.2h; Fling).
- **Splice onto Arcane** (CR 702.47a–b; Desperate Ritual; W1-S03): each set of splice cards in hand a cast variant of an
  Arcane spell, its cost added, the cards revealed and their effects carried on the stack entry and done after the
  spell's own (`cards/index.mjs`, `rules/actions.mjs`, `rules/stack.mjs`); a copy of a spliced spell carries the splice
  (CR 707.10). A spliced card that targets is refused by the compiler. Keyword `splice` in `vocabulary.mjs`.
- **"You may behold a Jace. If you don't, this land enters tapped"** (CR 701.4a, 614.12; Theorist's Sanctum; W1-S03):
  `change.unlessBehold` (`rules/replacement.mjs`, `rules/entering.mjs`), a permanent controlled chosen as well as a card
  revealed. **"After the second main phase this turn"** (CR 505.1, 500.8; World at War): `addPhase` `afterSecondMain`,
  main phases counted as they begin (`rules/turn.mjs` mainsThisTurn), nothing once it is over
  (`script/effects/permanents.mjs`).
- **Eminence** (CR 113.6, 903.3; Inalla, Archmage Ritualist; W1-S04): a triggered ability marked eminence works from its
  owner's command zone too (`rules/trigger.mjs`), its eminence alone and never a card's other triggered abilities.
- **Strive** (CR 601.2c, 601.2f, 207.2c; Twinflame; W1-S04): a cost once for each target beyond the first, each count its
  own cast (`rules/actions.mjs` additionalVariants, static rule `strive` in `rules/statics.mjs`), the counted target then
  exact (`script/bind.mjs` countOf).
- **A counted target in a triggered ability's chosen mode** (CR 603.3c, 601.2c; Oracle of Tragedy; W1-S04):
  `cards/index.mjs` stops refusing it for "choose one"; `rules/trigger.mjs` already picks it once the mode is chosen.
- **Ral, Monsoon Mage // Ral, Leyline Prodigy** (W1-S01): branch conditions see the coin flipped before them (`flipsWon`,
  CR 705.2; `script/condition.mjs`, `script/resolution.mjs`); a permanent entering transformed has its back face's printed
  loyalty (CR 712.14a, 306.5b; `rules/replacement.mjs` enteringModifications); "until your next turn, instant and sorcery
  spells you cast cost {1} less" as an `effectUntil` rule `spells-cost-less` read by `costReduction` (CR 601.2f, 611.2a;
  `rules/statics.mjs`, `script/effects/permanents.mjs`), the planeswalker gone or not; mayPlay of named cards takes a card
  selector (`spells`; `script/effects/zones.mjs`, schema-checked).
- **Jace, the Mind Sculptor's +2** (CR 701.22a; W1-S01): scry gains `who`, the top card of target player's library looked
  at and put back into the owner's library, no scry of the looker's own (`script/effects/asking.mjs`).
  **Fleeting Reflection** (CR 707.2): becomeCopy takes `from`, the object that becomes the copy, bound from another target.

No new effect primitive, so the count in `tests/engine-vocabulary.mjs` and `docs/engine/PLAN.md` §12.2 is unchanged.
`vocabulary.mjs` gains the keywords `buyback` and `splice`; §12.2's keyword list is tier 0's and is not extended by
loads (as retrace, spree and boast before them).

## Wave 1: stopped on, then built

Nine cards were stopped on at the first merge (CrankHub/crankmagic#1041, main `4d1a5605`), each for a rule the engine
lacked. One issue per rule was filed and built on its own branch, and the four were integrated as one:

| Card | Tier | The rule | Issue | Where |
| --- | --- | --- | --- | --- |
| Baral, Chief of Compliance | T1 | Trigger `countered`: "a spell or ability you control counters a spell" (CR 701.6a, 603.2); Forge's `Countered` now maps | ROB-561 | `rules/trigger.mjs`, `vocabulary.mjs`, `game/tools/engine-constructs.mjs` |
| Bonus Round | T1 | `copySpell` with a `controller`: the copy is the triggering spell's caster's, its targets theirs to choose (CR 707.10c) | ROB-562 | `script/effects/zones.mjs`, `script/bind.mjs` |
| Expansion // Explosion | T1 | Split cards: each half its own cast and offer, the whole card's facts off the stack (CR 709.3, 709.4). Fuse is not built | ROB-560 | `cards/compile.mjs`, `cards/index.mjs`, `rules/actions.mjs`, `state/index.mjs` |
| Turnabout | T1 | Effect primitive `tapAll`, every permanent a selector fits (CR 701.26a); the vocabulary's count 100 to 101 | ROB-563 | `script/effects/resources.mjs`, `vocabulary.mjs`, PLAN.md §12.2 |
| Combat Celebrant; Glorybringer | T2 | Exert as it attacks: the `exert-attackers` question at declare attackers, trigger `exerted`, its untap skipped (CR 701.43a) | ROB-559 | `rules/combat.mjs`, `rules/trigger.mjs`, `rules/turn.mjs` |
| Rith, Liberated Primeval | T2 | Excess damage dealt this turn to an opponent's creature or planeswalker, recorded (CR 120.4a) | ROB-564 | `rules/combat.mjs`, `rules/turn.mjs`, `script/condition.mjs` |
| Desolation of Smaug | T2 | A resolving spell's `addMana` `anyCombination`, each mana's color asked; the shapes not built are refused, not compiled to nothing (CR 106.1) | ROB-565 | `script/resolution.mjs`, `script/schema.mjs` |
| Grafted Exoskeleton | T2 | Trigger `becomes unattached`, looking back, the state-based unattach included (CR 701.3d, 603.10a) | ROB-566 | `rules/trigger.mjs`, `rules/sba.mjs` |

Each rule has its suite (`tests/engine-load-1128-r1.mjs`, `engine-split-cards.mjs`, `engine-load-1128-r3.mjs`,
`engine-load-1128-r4.mjs`) and its breaks file (`game/tools/batch/breaks-rules-1128-r1.py` … `-r4.py`).
`tests/engine-handoff-load-1128-w1.mjs` keeps its STOPPED list, now empty.

## Wave 1: ignores, named

Recorded in `docs/engine/gameplay-gaps-2026-10-21.md` §4. None is a fix:

- Buyback beside a rule that exiles a resolving spell (flashback, rebound): the exile wins; no card yet has both.
- Splice and strive both add cast-offer fields side by side in castOffers; no card has both, and the two are untested together.

Found outside the groups' rules and filed as their own issues, not fixed here: flashback is not offered from untapped lands
at the table (W1-S02, W1-S04); `chooseCard` ignores selector keys beside `anyOf` (W1-S03); cast planning does not count
triggered mana such as Nissa, Who Shakes the World's (W1-S01).

## Proof

See the pull request: the card checker, the generated files' checks, the wave's suite and each group's, the four breaks
files (`game/tools/batch/breaks-1128-*.py`), `--check-lane` for each lane, the census, the engine suites the changes
touch, the full suite run and the local gate.
