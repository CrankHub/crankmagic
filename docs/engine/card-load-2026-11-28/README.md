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

## Wave 2 (ROB-558): batch 2a, W2-S01 to S05

Wave 2 is the 257 Tier 3–4 cards, in ten groups integrated in two batches of five (ROB-558's notes allow it): 2a, W2-S01
to S05, here; 2b, W2-S06 to S10, after. Each group branched from main `ad03b6e5` (Wave 1 at 94 of 94).
`tests/engine-handoff-load-1128-w2.mjs` holds the groups integrated so far; 2b adds its lanes and its stopped cards to it.

| | T3 | T4 | Total |
| --- | ---: | ---: | ---: |
| On the list (2a's five lanes, review included) | 91 | 33 | 124 |
| Promoted from the compiler's candidates | 2 | 1 | 3 |
| **Loaded** | **83** | **29** | **112** |
| Stopped on | 8 | 4 | 12 |

`--check-lane` on the merged tree: S01 23 of 24, S02 19 of 24, S03 21 of 25, S04 25 of 25, S05 24 of 26.

| Group | Theme | Cards | Loaded | Stopped on | Branch |
| --- | --- | ---: | ---: | --- | --- |
| W2-S01 | graveyard & recursion; tokens | 24 | 23 | Deeproot Wayfinder | `claude/engine-load-1128-w2-s01` |
| W2-S02 | planeswalkers & multi-face; graveyard | 24 | 19 | Liliana of the Veil; Tamiyo, Collector of Tales; Fighter Class; Lady Octopus, Inspired Inventor; Protean Hulk | `claude/engine-load-1128-w2-s02` |
| W2-S03 | planeswalkers & multi-face; graveyard | 25 | 21 | Karn Liberated; Neoform; Ajani, Mentor of Heroes; Nissa, Resurgent Animist | `claude/engine-load-1128-w2-s03` |
| W2-S04 | planeswalkers & multi-face; spells | 25 | 25 | — | `claude/engine-load-1128-w2-s04` |
| W2-S05 | stack, copies, control; lands & mana | 26 (3 review) | 24 | We Say Thee Nay!; Necromancy | `claude/engine-load-1128-w2-s05` |

Promoted after review (W2-S05): Mugato, Topiary Panther, Muddle the Mixture.

### Wave 2a: what was built

- **Retrace** as a card's own keyword (CR 702.81a; Worm Harvest; S01): a cast from its owner's graveyard with a land card
  discarded besides (`cards/index.mjs`, `rules/actions.mjs`), beside the retrace Six grants (wave 4d). **Intimidate**
  (CR 702.13b; Mikaeus, Nim Deathmantle; S01): `keywords/combat.mjs` and the blockers record. A dying card's **owner** in a
  last-known filter (CR 400.3, 603.10a; Nim Deathmantle, Nether Traitor; `script/filter.mjs`): one key, kept once at merge.
- **"If no spells were cast last turn" / "if a player cast two or more"** (CR 603.4, 701.27a; Duskwatch Recruiter; S02):
  condition `spellsCastLastTurn`, each player's count kept as a turn ends (`rules/turn.mjs`, `script/condition.mjs`).
  `cards/sentences.mjs`: a loyalty cost learned from another walker is the card's own (CR 606.4), and a layer is never a slot.
- **Planeswalkers on the framework as it is** (S02, S03, S04): Sorin, Lord of Innistrad's emblem a layer-7c static from the
  command zone (CR 114.4); Sarkhan, Fireblood's mana in any combination for Dragon spells (CR 106.6); Dack Fayden's emblem's
  cast trigger keeping the objects its spell targets (`rules/trigger.mjs`); an emblem for each player named (Chandra; CR
  114.2; `script/effects/permanents.mjs`). A cost returning two lands (Multani; CR 602.2b). An Aura returned with others
  enchants none of them (CR 303.4f).
- **Stack, control, mana** (S05): a mana ability paid with {Q} (CR 107.6; Pili-Pala); transmute's mana value read from the
  card as it last was; council's dilemma voters kept and ranged over (CR 701.38; Expropriate), extra turns (CR 500.7); a
  cast forbidden this turn for spells a selector fits (Ranger-Captain of Eos; CR 601.3); control for as long as you
  control the source (CR 611.2b); "a trigger that targets only Zada" (`targetsOnly`); a mana value exactly an amount
  (Blast Zone; `script/filter.mjs`).

No new effect primitive; `vocabulary.mjs` gains the keywords `retrace` and `intimidate`.

### Wave 2a: stopped on, and the rule each needs

Each is in `docs/engine/gameplay-gaps-2026-10-21.md` §8 and filed in Linear as one issue per missing rule.

| Card | Tier | The rule it needs |
| --- | --- | --- |
| Deeproot Wayfinder | T3 | Combat damage "to a player or battle" as a trigger (CR 510.1c) |
| Liliana of the Veil | T3 | A player's permanents separated into two piles (CR 700.3) |
| Tamiyo, Collector of Tales | T3 | Naming a card (CR 201.3); a static stopping opponents making you discard or sacrifice |
| Fighter Class | T3 | A target creature that must block this turn (CR 509.1c) |
| Lady Octopus, Inspired Inventor | T3 | `nthThisTurn` over a set ("your first or second card") |
| Karn Liberated | T3 | Restarting the game (CR 726) |
| Neoform | T3 | A search for mana value exactly an amount; the card entering with an extra +1/+1 counter (CR 122.6) |
| We Say Thee Nay! | T3 | Teamwork: creatures with total power N tapped as a cost, "cast using teamwork" |
| Protean Hulk | T4 | `chooseCard` within a total mana value budget |
| Ajani, Mentor of Heroes | T4 | Counters divided among targets as an ability is activated (CR 601.2d, 602.2b) |
| Nissa, Resurgent Animist | T4 | "The second time this ability has resolved this turn"; `digUntil`'s rest to the bottom at random |
| Necromancy | T4 | An instant-speed cast remembered; a sacrifice at the next cleanup (CR 514.3a); an enchantment becoming an Aura |

### Wave 2a: at integration, and outside the card lane

- `script/filter.mjs`: S01 and S04 each added "owner" to the last-known keys; merged, both stayed and neither break could be
  caught. One kept, S04's break re-anchored on it.
- Roar of Reclamation (S05) had one scenario; a second added here, for a graveyard with no artifact card.
- Outside the card files: `cards/sentences.mjs` (S02), `tools/library-engine-index.mjs` finds a double-faced card by its
  front face (S02), `tests/engine-wave4b-j1.mjs` expects Animate Dead's attach to be refused (CR 701.3b; S03),
  `tests/choice-cards.mjs` (S05), and `data/manifest.json` (the deck-intelligence lane's file, regenerated).
- Known gap, filed: Swarm Intelligence copies nothing once the copied spell has left the stack (ROB-570).

## Wave 2 (ROB-558): batch 2b, W2-S06 to S10

Integrated from main `023d38a6` (batch 2a merged). With it, all of Wave 2 is in: 257 cards, 227 loaded, 30 stopped on.

| | T3 | T4 | Total |
| --- | ---: | ---: | ---: |
| On the list (2b's five lanes) | 85 | 48 | 133 |
| **Loaded** | **73** | **42** | **115** |
| Stopped on | 12 | 6 | 18 |
| **Wave 2 whole (2a and 2b)**: on the list / loaded / stopped on | 176 / 156 / 20 | 81 / 71 / 10 | 257 / 227 / 30 |

`--check-lane` on the merged tree: S06 23 of 27, S07 23 of 26, S08 26 of 28, S09 23 of 26, S10 20 of 26.

| Group | Theme | Cards | Loaded | Stopped on | Branch |
| --- | --- | ---: | ---: | --- | --- |
| W2-S06 | combat & equipment; spells | 27 | 23 | Akiri, Fearless Voyager; Klauth, Unrivaled Ancient; Dragonlord Atarka; Coat of Arms | `claude/engine-load-1128-w2-s06` |
| W2-S07 | graveyard & recursion; combat | 26 | 23 | Forge Anew; Underrealm Lich; Oswald Fiddlebender | `claude/engine-load-1128-w2-s07` |
| W2-S08 | spells, draw, tutors; combat | 28 | 26 | Comeuppance; Rocket Launcher | `claude/engine-load-1128-w2-s08` |
| W2-S09 | tokens, counters, sacrifice; combat | 26 | 23 | Urza's Ruinous Blast; Birthing Pod; Urza's Bauble | `claude/engine-load-1128-w2-s09` |
| W2-S10 | tokens, counters, sacrifice; combat | 26 | 20 | Magma Opus; Bruenor Battlehammer; Kaldra Compleat; Skirge Familiar; Kodama of the East Tree; Runic Armasaur | `claude/engine-load-1128-w2-s10` |

### Wave 2b: what was built

- **A cast trigger carries its own spell's X** (CR 107.3, 601.2b; Hydroid Krasis; S06; `rules/trigger.mjs`), beside 2a's
  "those targets" on the same return.
- **Effect primitive `unattach`** (CR 701.3d; S07): the vocabulary's count 101 to 102, PLAN.md §12.2. **Reconfigure**
  (CR 702.151; Lion Sash): `rules/layers.mjs` removes types before it adds corresponding subtypes. **Swampwalk and
  mountainwalk** (CR 702.14; Sheoldred, Whispering One, Goblin King; `keywords/combat.mjs`). **Beam me up** (Federation
  Resupply): a creature returned as a cost (`rules/actions.mjs`). "At the beginning of the upkeep of enchanted creature's
  controller" (Dance of the Dead; `script/condition.mjs`, one line with 2a's "that player").
- **Destroy remembers each permanent's controller** (S08; `script/effects/zones.mjs`); `sharesCardTypeWith: "exiled"`
  (`script/filter.mjs`); a reveal from the hand alone (`fromHand`, Thunderherd Migration; `cards/index.mjs`, `rules/actions.mjs`).
- **Outlast** (CR 702.107a; Abzan Falconer; S09) and **miracle** (CR 702.94a; Entreat the Angels): a drawn card's miracle
  asked of its owner alone (`rules/trigger.mjs`, `rules/turn.mjs`); `play` with `instead`, `chooseCard` with `attach: "self"`
  (Breath of Fury). `game/tools/engine-constructs.mjs` credits Outlast, Miracle and Devour.
- **What a cost sacrificed, read as it last existed** (CR 608.2h; Eldritch Evolution; S10; `script/effects/asking.mjs`); a
  counted target of players counts only those still legal (Call the Coppercoats; `script/amount.mjs`).

### Wave 2b: stopped on, and the rule each needs

| Card | Tier | The rule it needs |
| --- | --- | --- |
| Akiri, Fearless Voyager | T3 | "Whenever you attack a player with one or more equipped creatures", once for each player (CR 508.3e) |
| Klauth, Unrivaled Ancient | T3 | Mana in any combination of colors lasting until end of turn, added as a trigger resolves (CR 106.4) |
| Dragonlord Atarka | T3 | A trigger's damage divided among its targets as it goes on the stack (CR 603.3d, 601.2d) |
| Forge Anew | T3 | Equip at instant speed in your turn; {0} for the first equip each turn (CR 702.6a, 118.9) |
| Bruenor Battlehammer | T3 | {0} for the first equip each turn (CR 118.9, 702.6a): the same rule as Forge Anew's second |
| Underrealm Lich | T3 | A draw replacement asking the drawing player mid-draw (CR 614.11, 121.6) |
| Comeuppance | T3 | Damage from sources you don't control prevented and reflected by the source's type (CR 615) |
| Rocket Launcher | T3 | "Controlled continuously since the beginning of your most recent turn" (CR 302.6) |
| Urza's Ruinous Blast | T3 | The legendary sorcery's casting restriction (CR 205.4e) |
| Magma Opus | T3 | Damage divided among any targets, players included (CR 601.2d) |
| Kaldra Compleat | T3 | A granted "deals combat damage to a creature" trigger with a source check (CR 510.2, 603.2) |
| Skirge Familiar | T3 | A mana ability with a discard cost (CR 605.1a, 605.3a) |
| Coat of Arms | T4 | A layer-7 amount counted for each affected creature (CR 613.4c) |
| Oswald Fiddlebender; Birthing Pod | T4 | "1 plus the sacrificed one's mana value" in a search: 2a's `manaValue.exactly` with a cost's last-known value. Stopped before 2a was on main; retried as a rule, not reloaded here |
| Urza's Bauble | T4 | A card at random in a target player's hand, looked at by the looker alone |
| Kodama of the East Tree | T4 | "Wasn't put onto the battlefield with this ability": a permanent's entry provenance (CR 603.6a) |
| Runic Armasaur | T4 | An "ability activated" trigger filtered by the ability's source |

### Wave 2b: at integration

- Six code conflicts, each resolved as the coordinator's trial did and checked here: `rules/trigger.mjs` (S03×S06: S06's X
  on its own line, `own`, spread into S03's return; S06's two breaks re-anchored on it), `cards/scenario.mjs` (S03×S07: one
  cost-key list with `returnToHand` and `return`; both breaks re-anchored), `script/condition.mjs` (S03×S07: S03's line,
  both comments; S07's break re-anchored), `keywords/combat.mjs` (intimidate, then the landwalks), `rules/trigger.mjs`'s
  import (S06×S09, a union), `vocabulary.mjs` (S01×S09, both keyword blocks).
- Token art rebuilt from the merged tree: Call the Skybreaker becomes a compiler candidate only once the rules merge.
- Known limits, named in `docs/engine/gameplay-gaps-2026-10-21.md` §4: Beorn's Hospitality's set power and toughness is a
  lasting `effectUntil` on itself; filter lands (Wooded Bastion) offer only {C} until another land is tapped (before Wave 2).

## Proof

See the pull request: the card checker, the generated files' checks, the wave's suite and each group's, the four breaks
files (`game/tools/batch/breaks-1128-*.py`), `--check-lane` for each lane, the census, the engine suites the changes
touch, the full suite run and the local gate.
