---
name: export-game-logs
description: Export every CrankMagic game that ended in the last 24 hours (or another window up to 7 days) and turn it into an AI-ready deck-tuning dataset — opening hands and mulligans, the hand behind every land and spell by round, each turn's lands and mana, every card's numbers and groups (ramp, draw, removal…), and each deck's engine. Use when Rob says "export the game logs", "pull yesterday's games", "how did the decks play", or asks for data to tune or evaluate decks.
---

# Exporting the game logs for deck tuning

Rob, 2026-12-21 (ROB-668): *"have a way or set up a skill that I can run to export game logs from the prior 24 hours for
all games played on Crank Magic. It needs the detail that an AI system would need to evaluate and fine-tune the decks by
identifying the cards that did not play well, the groups, types of cards such as ramp and draw and similar, how well its
engine performed, the choice of cards when any given 7 cards were in the hand, the round that those occurred on, and
similar."*

Two steps: **save the export** (the site, as CrankMagic's owner), then **build the report** (this repository, any machine
with Node). The export holds every card that was hidden during play, so it is the owner's alone: it is never committed,
posted or pasted anywhere public, and reading production games is Rob's go, asked for in the conversation.

## 1 · Save the export (Rob, in the browser)

Signed in to CrankMagic as its owner, open:

| Site | Address |
| --- | --- |
| Production | `https://crankmagic.com/api/admin/games?hours=24` |
| Staging | `https://staging.crankmagic.com/api/admin/games?hours=24` |

The browser saves `crankmagic-games-<site>-<time>Z-24h.json`. `hours` is 1 to 168. One file holds up to 100 games; when
more ended, the file says `"truncated": true` and a shorter window takes the rest. A game a table would not give is
listed in `skipped` with why.

Why the browser: production admits a person, never a service token, to the owner's routes (`cloud/worker.mjs`,
`administrator`). A session cannot fetch production's export itself, and must not try to work around that.

- **Staging or a local `wrangler dev`** can be fetched by the tool where the site admits this machine (Access service
  token from the environment, `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET`, never on a command line):
  `node tools/game-log-report.mjs --fetch <site> --hours 24`. Staging's administrator gate refuses a service token too, so
  in practice this is a local `wrangler dev`; Rob's browser is the way for both sites.

## 2 · Build the report

```bash
node tools/game-log-report.mjs <path to the saved export.json>
```

It writes `game-logs-<time>Z/` beside the export (or `--out <dir>`):

| File | One line is | What an evaluator reads it for |
| --- | --- | --- |
| `summary.md` | — | Start here: each deck's record, engine, groups, worst and best cards |
| `games.jsonl` | a game | Seats (deck, commander, pilot), winner, turns, rounds, how it ended, refused AI answers |
| `openings.jsonl` | a seat's opening | Every seven seen, the mulligans, the cards bottomed, the hand kept and its lands |
| `turns.jsonl` | a seat's own turn | The round, the hand as the turn began, what it drew, played and held, castable cards held, lands, mana made |
| `plays.jsonl` | one choice | Each land played and spell cast with the hand it was chosen from, the round, the phase, whose turn, lands in play, rounds the card waited |
| `cards.jsonl` | a card of a deck | Seen, drawn, cast, average round, games stranded in hand, damage, win rate when cast, groups, and `flags` for cards that played badly |
| `decks.jsonl` | a deck | Record, mulligans, the engine (round to 3–6 lands, most mana by rounds 3/5/7, commander's first cast, extra cards drawn, turns holding a castable card and casting nothing), each group's numbers |

Groups are the catalog's roles from `data/graph.json` (ramp, draw, removal, wipe, tutor, protection, recursion, finisher,
counters, cost-reduction, sac-outlet, untap, copy, blink, graveyard, extra-turn) plus card types, with the pilots' flags
(`game/engine/pilots/roles.mjs`) beside them.

## 3 · Hand it over

- Give Rob `summary.md` (attach it, or paste it in the conversation) and the folder's path. The JSON Lines files are
  what an AI evaluator is handed for tuning.
- **Read a rate beside its count.** One game is an anecdote: a card "never on the winning side" after two casts is a
  question, not a cut. Say how many games stand behind any recommendation.
- Tuning the decks from it is a separate ask (`simulate-deck` for a deck's swaps; the house decks are Rob's file,
  `data/ai-players/house-decks.json`). Nothing here changes a deck.

## What this skill never does

- Commits, uploads or posts an export or a report: they hold every hidden card of real games and the players' display names.
- Reads production without Rob's go in the conversation, or reaches for a service token to read the owner's routes.
- Adds an email address: the export carries none (the tables know seats as `s0`–`s3`), and the report adds none.
