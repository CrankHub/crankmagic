# tools/sim/table: playing a deck many times (ROB-738)

Seeded four-seat games through the real room (`game/room/room.mjs`), every seat a scored pilot. No model is asked. A
person's game records are **private**: they are read from outside the repository and nothing made from them is committed.

Set `SIM_KIT` to the folder holding `records/` and `decks_raw.json`, and `SIM_RUNS` to a local folder for output (never a
synced folder). `CRANKMAGIC_REPO` points at another checkout when needed.

| File | What it does |
| --- | --- |
| `capture.mjs` | Replays each record and, at every answer the person gave, asks a pilot what it would have answered. |
| `report.mjs` | Sorts those answers into kinds, writes `decisions.jsonl` and prints agreement by kind. |
| `rescore.mjs` | Asks another pilot at the same points from the saved snapshots, without replaying. |
| `sort.mjs` | The rules for which answers count and what kind each is. |
| `fit.mjs` | Fits the Trey pilot's choice of what to cast, on the games not held out. |
| `trey-pilot.mjs`, `features.mjs` | The fitted pilot: the Hard pilot with the person's habits in front of it. |
| `compare.mjs` | The pilot plays each record's setup; its pace is set against the person's. |
| `play.mjs` | One seeded game. |
| `metrics.mjs` | What a game did for one seat, off its journal. |
| `mana-check.mjs` | Whether an AI seat counts mana from a source with a choice. |
| `diverge.mjs` | The first journal event where a replay differs from its record. |

The order of work, and the gates between the steps, are in the program's plan and on ROB-738.
