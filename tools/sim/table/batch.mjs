/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A DECK FILE PLAYED MANY TIMES, ON SEVERAL PROCESSES, ONE LINE A GAME (ROB-738).

   Usage: node tools/sim/table/batch.mjs --decks <file.json> --out <dir> [--slots D1,D2] [--games 300] [--first-seed 1]
          [--jobs <cores - 1>] [--limit-s <seconds a game>] [--deadline-s <seconds the whole run may take>] [--pilot hard|trey]

   Writes <out>/games.jsonl (appended, so a run that is interrupted is taken up where it was), <out>/run.json, and whole
   records in <out>/records for a game that failed, had an answer refused, or is one in fifty. A game that reaches the
   time limit is stopped, kept with what it had reached, and marked; it has no winner. */
import {appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {fork} from "node:child_process";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {arg} from "./lib.mjs";

const self = fileURLToPath(import.meta.url);
const deckFile = arg("decks"), out = arg("out"), pilotName = arg("pilot", "hard");
if (!deckFile || !out) throw new Error("Say which decks and where to write: --decks <file> --out <dir>.");
const bytes = readFileSync(deckFile), decks = JSON.parse(bytes), deckHash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
const limitMs = arg("limit-s") ? Number(arg("limit-s")) * 1000 : Infinity;

if (process.argv.includes("--worker")) {
  const {playOne} = await import("./batch-game.mjs");
  const makePilot = pilotName === "trey" ? (await import("./trey-pilot.mjs")).treyMaker : undefined;
  process.on("message", async ({slot, seed}) => {
    const {line, full} = await playOne({decks, slot, seed, limitMs, pilotName, ...(makePilot ? {makePilot} : {}), onProgress: (at) => process.send({type: "progress", slot, seed, at})});
    if (line.error || line.refusals || seed % 50 === 1) writeFileSync(path.join(out, "records", `${slot}-${seed}.json`), JSON.stringify(full));
    process.send({type: "result", line: {...line, deckHash}, rss: process.memoryUsage().rss});
  });
  process.send({type: "ready"});
} else {
  mkdirSync(path.join(out, "records"), {recursive: true});
  const log = path.join(out, "games.jsonl");
  const slots = arg("slots") ? String(arg("slots")).split(",") : Object.keys(decks);
  const games = Number(arg("games", 300)), first = Number(arg("first-seed", 1)), jobs = Math.max(1, Number(arg("jobs", os.availableParallelism() - 1)));
  const deadlineMs = arg("deadline-s") ? Number(arg("deadline-s")) * 1000 : Infinity;
  const done = new Set(existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => {const g = JSON.parse(l); return `${g.slot}:${g.seed}`;}) : []);
  /* One game of each deck before the next seed of any, so a run cut short has the decks level. */
  const queue = [];
  for (let k = 0; k < games; k += 1) for (const slot of slots) if (!done.has(`${slot}:${first + k}`)) queue.push({slot, seed: first + k});
  const total = queue.length, started = Date.now();
  let finished = 0, stopped = 0, errors = 0, peak = 0;
  const say = () => console.log(`${new Date().toISOString()} ${finished}/${total} games, ${stopped} stopped, ${errors} errors, ${((Date.now() - started) / 60000).toFixed(1)} min, peak worker ${(peak / 1e6).toFixed(0)} MB`);
  const keep = (line) => {
    appendFileSync(log, JSON.stringify(line) + "\n");
    finished += 1;
    if (line.stopped) stopped += 1;
    if (line.error) errors += 1;
    if (finished % 100 === 0 || finished === total) say();
  };
  console.log(`${total} games to play (${done.size} already there), ${jobs} processes, limit ${limitMs / 1000} s a game, decks ${deckHash}`);
  const args = ["--worker", "--decks", deckFile, "--out", out, "--pilot", pilotName, ...(arg("limit-s") ? ["--limit-s", String(arg("limit-s"))] : [])];
  await Promise.all(Array.from({length: Math.min(jobs, total)}, () => new Promise((end) => {
    let child = null, game = null, at = null, guard = null, played = 0;
    const next = () => {
      clearTimeout(guard);
      at = null;
      game = Date.now() - started < deadlineMs ? queue.shift() : null;
      if (!game) {child.removeAllListeners("exit"); child.kill(); end(); return;}
      /* A worker is replaced now and then, so memory it holds on to does not add up over hundreds of games. */
      if (played >= 60) {child.removeAllListeners("exit"); child.kill(); queue.unshift(game); game = null; spawn(); return;}
      played += 1;
      /* The backstop: a game that does not come back between slices is ended from outside, with what it last said. */
      if (limitMs !== Infinity) guard = setTimeout(() => {
        keep({...game, pilot: pilotName, deckHash, finished: false, stopped: "time limit (process ended)", winner: null, error: null, reached: at, ms: limitMs + 45000});
        child.removeAllListeners("exit");
        child.kill();
        game = null;
        spawn();
      }, limitMs + 45000);
      child.send(game);
    };
    const spawn = () => {
      played = 0;
      child = fork(self, args, {stdio: ["ignore", "ignore", "inherit", "ipc"], windowsHide: true, execArgv: ["--max-old-space-size=2048"]});
      try {os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);} catch { /* the priority is a courtesy */ }
      child.on("message", (m) => {
        if (m.type === "ready") next();
        else if (m.type === "progress") at = m.at;
        else if (m.type === "result") {peak = Math.max(peak, m.rss); keep(m.line); next();}
      });
      child.on("exit", (code) => {
        clearTimeout(guard);
        if (game) keep({...game, pilot: pilotName, deckHash, finished: false, stopped: null, winner: null, error: `the process exited ${code}`, reached: at});
        game = null;
        spawn();
      });
    };
    spawn();
  })));
  say();
  const run = {deckFile: path.basename(deckFile), deckHash, pilot: pilotName, slots, games, firstSeed: first, jobs, limitSeconds: limitMs === Infinity ? null : limitMs / 1000,
    played: finished, stopped, errors, left: queue.length, seconds: Math.round((Date.now() - started) / 1000), started: new Date(started).toISOString(), ended: new Date().toISOString(), cores: os.availableParallelism(), node: process.version};
  writeFileSync(path.join(out, "run.json"), JSON.stringify(run, null, 2) + "\n");
  process.exit(0);
}
