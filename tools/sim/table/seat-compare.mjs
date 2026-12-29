/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A SEATED PLAYER'S GAMES BESIDE THE SCORED PILOT'S SAME TABLES (ROB-738, ROB-747). Each finished game of seat.mjs
   (<dir>/<slot>-<seed>/record.json) becomes the line a batch writes for a game, plus the player and its count of
   decisions, and is set beside the batch's line for the same slot and seed.

   Usage: node tools/sim/table/seat-compare.mjs --seat <seat dir> --batch <batch dir> --decks <file.json>
          --guides <deck-guides.json> --out <dir> */
import {existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import path from "node:path";
import {arg} from "./lib.mjs";
import {deckOf, readJournal} from "./batch-game.mjs";
import {piecesOf} from "./pieces.mjs";

const seatDir = arg("seat"), batchDir = arg("batch"), deckFile = arg("decks"), out = arg("out");
if (!seatDir || !batchDir || !deckFile || !out) throw new Error("Say --seat <dir> --batch <dir> --decks <file> --out <dir>.");
const decks = JSON.parse(readFileSync(deckFile, "utf8"));
const guides = arg("guides") ? JSON.parse(readFileSync(arg("guides"), "utf8")) : {};
const batch = new Map(readFileSync(path.join(batchDir, "games.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((g) => [`${g.slot}-${g.seed}`, g]));

function lineOf(r) {
  const seated = r.table.map((s) => deckOf(decks, s.slot));
  const state = {turn: r.turns, players: r.lost.map((lost) => ({lost}))};
  const winner = r.result?.winner;
  return {slot: r.slot, seed: r.seed, pilot: r.player, rules: r.rules, seat: r.seat, table: r.table, finished: r.finished, stopped: null, error: r.error, turns: r.turns, life: r.life,
    winner: r.finished && winner !== null && winner !== undefined ? Number(String(winner).replace(/^s/, "")) : null, reason: r.result?.reason ?? null,
    ...readJournal(r.journal, {me: r.seat, seated, boards: r.boards, state, ending: r.result?.ending ?? null}),
    commanderCastable: r.commanderCastable, missingAt: r.missingAt, refusals: r.refusals?.total ?? 0, ms: r.ms, decisions: r.decisions, refusedToPlayer: r.refused};
}

function measured(g) {
  const deck = decks[g.slot], pieces = piecesOf(deck, guides[g.slot]);
  const listed = new Map();
  const {asListed} = deckOf(decks, g.slot);
  for (const n of deck.cards) listed.set(n, n);
  const inPlay = g.fields.map((f) => [...new Set(f.map((n) => asListed.get(n) ?? listed.get(n)).filter((n) => pieces.includes(n)))]);
  const most = inPlay.reduce((a, b) => (b.length > a.length ? b : a), []);
  const out = g.eliminated.find((e) => e.seat === g.seat);
  const turns = g.meTurns || 1;
  return {
    result: g.winner === g.seat ? "won" : out ? `out on own turn ${out.ownTurn}` : g.finished ? "lost" : "stopped",
    ownTurns: g.meTurns, commanderTurn: g.commanderTurn[g.seat], castsPerTurn: Math.round((g.spells.reduce((a, b) => a + b, 0) / turns) * 100) / 100,
    turnsWithNothingCast: g.noCast, piecesCast: pieces.filter((p) => g.cards[p]?.[1] !== null && g.cards[p]?.[1] !== undefined), mostPiecesTogether: most, namedPieces: pieces.length,
    landsByTurn: g.lands.slice(0, 8), manaSpentShare: g.available.reduce((a, b) => a + b, 0) ? Math.round((g.spent.reduce((a, b) => a + b, 0) / g.available.reduce((a, b) => a + b, 0)) * 100) / 100 : null,
    damageDealt: Object.values(g.damageBy).reduce((a, b) => a + b, 0),
  };
}

const rows = [], lines = [];
for (const entry of readdirSync(seatDir, {withFileTypes: true})) {
  const file = path.join(seatDir, entry.name, "record.json");
  if (!entry.isDirectory() || !existsSync(file)) continue;
  const line = lineOf(JSON.parse(readFileSync(file, "utf8")));
  lines.push(line);
  const twin = batch.get(`${line.slot}-${line.seed}`);
  rows.push({slot: line.slot, seed: line.seed, player: line.pilot, commander: decks[line.slot].commander, decisions: line.decisions, minutes: Math.round(line.ms / 6000) / 10,
    seated: measured(line), hard: twin && twin.table ? measured(twin) : null});
}
rows.sort((a, b) => a.slot.localeCompare(b.slot) || a.seed - b.seed);

mkdirSync(out, {recursive: true});
writeFileSync(path.join(out, "games.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
writeFileSync(path.join(out, "compare.json"), JSON.stringify(rows, null, 2) + "\n");
const cell = (m) => (m ? `${m.result}; commander turn ${m.commanderTurn ?? "never"}; ${m.castsPerTurn} casts a turn; ${m.piecesCast.length}/${m.namedPieces} pieces cast, ${m.mostPiecesTogether.length} together` : "no twin game yet");
const md = ["| Deck | Seated player | Hard pilot, same table | Decisions | Minutes |", "| --- | --- | --- | --- | --- |",
  ...rows.map((r) => `| ${r.slot} ${r.commander} (seed ${r.seed}) | ${cell(r.seated)} | ${cell(r.hard)} | ${r.decisions} | ${r.minutes} |`)].join("\n");
writeFileSync(path.join(out, "compare.md"), md + "\n");
console.log(md);
