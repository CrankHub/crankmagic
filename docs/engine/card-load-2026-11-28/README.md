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
| **Loaded here** | **39** | **46** | **85** |
| Stopped on | 4 | 5 | 9 |

Measured on the merged tree with `node --stack-size=4000 tools/library-engine-index.mjs --check-lane` for each lane: S01
19 of 22 final, S02 23 of 23, S03 21 of 24, S04 22 of 25.

| Group | Theme | Cards | Loaded | Stopped on | Branch |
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

## Wave 1: stopped on, and the rule each needs

Each is listed in `docs/engine/gameplay-gaps-2026-10-21.md` §8 and filed in Linear as one issue per missing rule.

| Card | Tier | The rule it needs |
| --- | --- | --- |
| Baral, Chief of Compliance | T1 | A trigger on "a spell or ability you control counters a spell" (CR 701.5a, 603.2) |
| Bonus Round | T1 | A spell copy controlled, and retargeted, by the triggering spell's caster (CR 707.10c) |
| Expansion // Explosion | T1 | Split cards (CR 709), with Expansion's spell copy |
| Turnabout | T1 | A `tapAll` effect primitive over a chosen type, tap or untap (CR 701.26a) |
| Combat Celebrant; Glorybringer | T2 | Exert as it attacks, with its "when you do" trigger (CR 701.43a) |
| Rith, Liberated Primeval | T2 | A turn-long record of excess damage dealt to an opponent's creature or planeswalker (CR 120.4a) |
| Desolation of Smaug | T2 | A resolving spell adding mana in any combination of colors, its player choosing (CR 106.1); today a spell compiles it to a silent no-op |
| Grafted Exoskeleton | T2 | A "becomes unattached" trigger that looks back, the Equipment leaving included (CR 603.10a) |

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
