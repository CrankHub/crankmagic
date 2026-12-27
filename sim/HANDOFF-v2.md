# Sim engine v2.1 — run record and handoff

Branch: `claude/sim-engine-v2-opponents-fun-combat` (base: `claude/mtg-deck-builder-simulation-r710vp`)

This note is the durable record of the v2/v2.1 simulation campaign. The raw run
outputs are **not** in the repo — `sim/results/`, `sim/requests/`, `sim/cache/`
and `sim/sim-ledger.json` are gitignored by design and live only on the machine
that ran them. `sim/status.json` holds the final run's state only.

## What changed in the engine

- **Opponent field.** `sim/opponents.json` went from 3 power tiers to 9 curves:
  the original tiers plus `combo`, `stax`, `aristocrats`, `voltron`, `tokens`
  and `group-hug`, each with a `wipeVulnerability` multiplier. `mixed-pod` was
  enriched in place because `app.js` `buildSimRequest()` hardcodes
  `table: "mixed-pod"`.
- **Fun signal.** A `funScore` (participation rate, peak board, reasonable pace)
  now contributes 0.10 of the composite; `winRate` dropped from 0.40 to 0.30.
- **Combat fidelity.** Blocking is toughness-weighted, and creatures with
  Defender no longer attack unless an effect lifts the restriction. Regression
  coverage is in `tests/sim-engine.mjs`.

**Scores from before and after this change are not comparable.** v1 faced three
archetypes under the old weights; v2.1 faces nine under the new ones, so v2.1
numbers are systematically lower for the same deck. Never rank a v1 column
against a v2.1 column.

## Campaign

All 30 catalogue variants (6 deck slots x 5 variants, where the 5 variants are
5 different commanders), plus fun-tuned builds, plus three user-approved
alternative commanders. ~809,000 games total. Verdicts across the workbook:
26 confirmed, 9 within-noise, 7 no-change. A verdict is set only by the
finalize step, which replays old-vs-new on 5,000 holdout seeds.

### Alternative commanders (all six runs confirmed on holdout)

| Build | Commander | Start | Final |
|---|---|---|---|
| D1 tuned | Teneb, the Harvester | 80.2 | 86.3 |
| D1 maxed | Teneb, the Harvester | 75.3 | 84.6 |
| D3 tuned | Hazel of the Rootbloom | 66.9 | 79.1 |
| D3 maxed | Hazel of the Rootbloom | 66.6 | 78.8 |
| D5 tuned | Iroas, God of Victory | 71.3 | 82.7 |
| D5 maxed | Iroas, God of Victory | 74.8 | 84.5 |

### Two cautions that the numbers do not carry

- **Iroas's margin is a model artifact.** The engine has no devotion rule, so it
  treats Iroas as a permanent 7/4. Forced to behave as the enchantment it
  usually is, it scores 59.6 — the same as Quintorius. Deck 5's 50 nonland
  permanents average 1.22 R/W pips, so a typical 4-5 permanent board reaches
  about 5.5 devotion against the 7 required. The entire +13.2 is blind spot.
- **Hazel is a rebuild, not a tweak.** The gain is real, but the optimizer's
  route to it is cutting ten lands from a 48-land lands-matter deck (48 to 38
  tuned, 48 to 39 maxed), because Hazel pays off tokens rather than landfall.
  Legal and confirmed, but it is no longer the Golgari Land Engine.

## QA

60 build columns graded on 10 dimensions: 0 FAIL, 2 WARN, 7 INFO. The 2 WARNs
are both the deck-3 land-strip caution above. The 7 INFOs are 4 deck-3
land-ceiling-by-design notes and 3 cases where the **site's own published**
Enhance/Max tiers drop a board wipe before any simulation runs.

Note for future audits: `effectiveFloors()` in `tools/sim/run-sim.mjs` is
`Math.min(configFloor, deck's own census)`. Role floors are deck-relative, not
absolute — grading against `sim/config.json` values directly produces false
failures.

## Deliverables that live outside this repo

- `MTG-Deck-Decision-Matrix.xlsx` — the decision workbook (100 lineup slots x
  11 build columns per deck, plus Summary, Card Data, Final List, Prices,
  Notes, and per-deck rationale grids). Delivered to the user as a file.
  **It cannot be regenerated from this repo**; the scripts that built it were
  scratch files, and the per-run result JSONs are gitignored.
- Report card and 30-variant ranking write-ups were published as artifacts.

## Operational constraints

- Simulation processes must run **strictly sequentially**. `sim/sim-ledger.json`
  is written non-atomically and concurrent runs corrupt it.
- Do not edit `sim/config.json` or the ledger to raise the game budget.
