/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* DOES THE PILOT PLAY A DECK AT THE PACE THE PERSON DID (ROB-738, phase 2)? For every record, the pilot plays whole games
   from that record's own setup -- the same four decks and seats, the person's seat flown by the pilot, the record's seed
   first (the same shuffle the person was dealt) and seeds made from it after -- and three figures are set against the
   person's, deck by deck: the turn the commander was first cast, the share of mana spent, and spells cast per turn.

   Usage: node tools/sim/table/compare.mjs --out <dir> [--pilot trey|hard] [--games 8] [--jobs 6] */
import {appendFileSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {spawn} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {arg, mod, readRecords, shortId} from "./lib.mjs";
import {measure} from "./metrics.mjs";

const out = arg("out"), pilotName = arg("pilot", "trey");
if (!out) throw new Error("Say where to write: --out <dir>.");

if (!arg("only")) {
  mkdirSync(out, {recursive: true});
  const log = path.join(out, "games.jsonl");
  writeFileSync(log, "");
  const per = Number(arg("games", 8)), queue = [];
  for (let k = 0; k < per; k += 1) for (const {record} of readRecords()) queue.push({id: shortId(record.matchId), k});
  await Promise.all(Array.from({length: Math.max(1, Number(arg("jobs", 6)))}, async () => {
    for (let game = queue.shift(); game; game = queue.shift()) {
      await new Promise((done) => {
        let text = "";
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "--only", game.id, "--k", String(game.k), "--out", out, "--pilot", pilotName], {stdio: ["ignore", "pipe", "inherit"], windowsHide: true});
        child.stdout.on("data", (d) => { text += d; });
        child.on("close", (code) => {
          appendFileSync(log, (code === 0 ? text.trim().split("\n").at(-1) : JSON.stringify({id: game.id, k: game.k, error: `exit ${code}`})) + "\n");
          done();
        });
      });
    }
  }));
  const games = readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const rob = readRecords().map(({record}) => ({id: shortId(record.matchId), deck: record.pod.seats[0].commander.join(" + "), ...measure(record.journal, {commanders: record.pod.seats[0].commander})}));
  const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  const rows = [...new Set(rob.map((r) => r.deck))].map((deck) => {
    const theirs = rob.filter((r) => r.deck === deck), mine = games.filter((g) => !g.error && theirs.some((r) => r.id === g.id));
    const figure = (of) => {
      const a = mean(theirs.map(of)), b = mean(mine.map(of));
      return {rob: a, pilot: b, off: a ? (b - a) / a : null, within: a !== null && b !== null && Math.abs(b - a) <= 0.2 * a};
    };
    /* A commander never cast counts as the turn after the game's last: later than any turn it could have been. */
    return {deck, records: theirs.length, games: mine.length, commanderTurn: figure((g) => g.commanderTurn ?? g.turns + 1), spentShare: figure((g) => g.spentShare), spellsPerTurn: figure((g) => g.spellsPerTurn),
      neverCast: mine.filter((g) => g.commanderTurn === null).length};
  });
  const summary = {pilot: pilotName, games: games.length, errors: games.filter((g) => g.error).length, stopped: games.filter((g) => g.stopped).length,
    refusals: games.reduce((n, g) => n + (g.refusals ?? 0), 0), wins: games.filter((g) => g.winner === 0).length, decks: rows};
  writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  const cell = (f, digits) => `${f.pilot?.toFixed(digits)} vs ${f.rob?.toFixed(digits)} (${f.off === null ? "n/a" : `${f.off >= 0 ? "+" : ""}${(100 * f.off).toFixed(0)}%`})${f.within ? "" : " **out**"}`;
  console.log(`${summary.pilot}: ${summary.games} games, ${summary.errors} errors, ${summary.stopped} stopped, ${summary.refusals} refusals, won ${summary.wins}.\n`);
  console.log("| Deck | Records | Commander first cast (turn) | Mana spent share | Spells per turn |\n| --- | --- | --- | --- | --- |");
  for (const r of rows) console.log(`| ${r.deck} | ${r.records} | ${cell(r.commanderTurn, 1)}${r.neverCast ? `, never ${r.neverCast}` : ""} | ${cell(r.spentShare, 2)} | ${cell(r.spellsPerTurn, 2)} |`);
  process.exit(0);
}

const {playGame} = await import("./play.mjs");
const {PILOT_RULES} = await mod("game/room/room.mjs");
const makePilot = pilotName === "trey" ? (await import("./trey-pilot.mjs")).treyMaker : undefined;
const k = Number(arg("k", 0)), record = readRecords().find((r) => shortId(r.record.matchId) === arg("only")).record;
const commanders = record.pod.seats[0].commander;
const seats = record.pod.seats.map((s) => ({name: s.name, commander: s.commander, cards: s.cards, level: s.level ?? "hard", persona: s.persona}));
const played = await playGame({seats,
  seed: k ? `${record.seed}:${k}` : record.seed, matchId: `${record.matchId.slice(0, 24)}k${k}`, ...(makePilot ? {makePilot} : {})});
const m = measure(played.journal, {commanders});
/* A game that failed or refused an answer is kept whole, with the first of each game's setups. */
if (played.error || played.refusals?.total || k === 0) writeFileSync(path.join(out, `${arg("only")}-k${k}.json`), JSON.stringify(played.record ?? {error: played.error}));
console.log(JSON.stringify({id: arg("only"), k, winner: played.winner, turns: m.turns, commanderTurn: m.commanderTurn, spentShare: m.spentShare, spellsPerTurn: m.spellsPerTurn, idleTurns: m.idleTurns,
  refusals: played.refusals?.total ?? 0, ...(played.refusals?.total ? {refused: played.refusals.first} : {}),
  rules: PILOT_RULES, levels: seats.map((s, i) => (i === 0 && makePilot ? "trey" : s.level + (s.persona ? "/" + s.persona : ""))), stopped: played.stopped, ms: played.ms, ...(played.error ? {error: played.error} : {})}));
