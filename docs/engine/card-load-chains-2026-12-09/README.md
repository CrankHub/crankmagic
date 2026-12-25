# Card load for Chains, wave 1 (2026-12-09; ROB-629)

Rob decided on the 2026-12-09 walk that the engine's card scripts are the source of truth for the lines the Chains view
draws (ROB-624). A card the engine has not scripted is loaded into the engine, not read from its text, so Play and the
CMD builds gain it too.

## What was asked, measured on main `ea08c95e`

| Priority | Cards | Unscripted |
| --- | ---: | ---: |
| 1. Rob's D1 to D9 chains with no engine definition | 3 | 3 |
| 2. Graph loop engines (`data/graph.json` roles `untap`, `copy`, `blink`) | 964 | 763 (283 copy, 436 untap, 46 blink) |
| 3. Cards with the `tap-ability` mechanic | 3,057 | about 2,523 (not started) |

The card compiler (`game/tools/card-compiler.mjs`) on the 766 cards of priorities 1 and 2:

- 6 were candidates;
- 210 were one sentence short (62 copy, 130 untap, 15 blink);
- 39 had another layout;
- the rest were two or more sentences short.

Four graph names are not Commander deck cards to the compiler: Eternal Acrobat Toast, Familiar Beeble Mascot, Hall of
Mirrors and Swinging Ship.

## Loaded (24)

| Group | Cards | How |
| --- | --- | --- |
| D3/D7 chain cards | Armorcraft Judge, Sphinx's Revelation, Thought Reflection | Written by hand |
| Compiler candidates (untap, copy) | Blossom Dryad, Juniper Order Druid, Ley Druid, Voyaging Satyr, Conclave Evangelist, Waves of Aggression | Promoted with `card-waves.mjs --promote` (review sheet `docs/engine/waves/2026-12-09-chains-w1.md`), plus hand-written scenarios |
| Copy engines, one sentence short | Quantum Misalignment, Skyclave Relic, Impostor Syndrome, Necroduality, Relm's Sketching, Urza, Prince of Kroog, Compy Swarm, Donatello, Gadget Master, Followed Footsteps, Multiversal Incursion, Myr Propagator, Spitting Image, Schema Thief, Homunculus Horde, Clone Legion | The library wrote the known sentences (`partialTranslate`); the missing one was written by hand from a defined card's shape |

For each card:

- `node game/tools/interaction-census.mjs --card` is clean;
- every way the card has (each ability, kicker, retrace, rebound, sneak) is taken by a scenario;
- one scenario asserts the offer from untapped lands, with the table's flags.

## One rule fixed

**The draw step's draw is replaced by "draw two instead"** (CR 614.11a, 614.5; `game/engine/rules/turn.mjs`, `draw`).

- The turn's draw went past every `draws-more` static, so only an effect's draw was doubled.
- Teferi's Ageless Insight and Alhammarret's Archive never showed it, because both leave the step's first card alone.
- Thought Reflection's scenario was red before the fix ("Rob's hand holds 1, not 2") and green after.
- The draw-replacement cards nearby still pass their scenarios: Teferi's Ageless Insight, Alhammarret's Archive,
  Laboratory Maniac, Underrealm Lich, Narset and Life from the Loam.

## Left (738), and why

Each card left is in `left.json`, with its roles, its EDHREC rank and the compiler's reason.

| Why | Cards |
| --- | ---: |
| One sentence short, not yet written | 191 |
| Two or more sentences short | 507 |
| Another layout (second face, Adventure, split): not this wave | 39 |
| Held for a rule: Self-Reflection, whose flashback is not offered from untapped lands (ROB-630) | 1 |

By role, the cards left are 266 copy, 428 untap and 45 blink. A card can have more than one role.

The cheapest next wave is the 191 cards one sentence short: 46 copy, 130 untap and 15 blink. Priority 3 (tap abilities)
has not started.

Ignores and untested edges named in `docs/engine/gameplay-gaps-2026-10-21.md` §4:

- every flashback card's untapped offer (ROB-630);
- Thought Reflection beside a dredge card.
