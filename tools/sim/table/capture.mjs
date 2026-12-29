/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* PHASE 1 OF THE DECK PROGRAM (ROB-738): Rob's recorded answers beside what a pilot would have answered at the same
   point. Each record's tape is replayed on a fresh in-memory room; before each answer of the seat under study, the
   room's question and its offers are read, and the same saved game is opened a second time with that seat made an AI
   seat, so the pilot answers through the room's own path (`houseAnswer`) and sees exactly what a Hard seat would see.
   The second room is read through an overlay that keeps every write to itself, so the replay is not disturbed.

   One line of JSON per answer is written, raw: the question, every offer, what Rob chose, what the pilot chose and
   enough of the board to explain a difference. Sorting them into kinds is report.mjs's job, so it can be done again
   without replaying.

   Usage: node tools/sim/table/capture.mjs [--jobs 6] [--pilot hard|trey] [--out <dir>] [--only <short id>] */
import {mkdirSync, writeFileSync, createWriteStream} from "node:fs";
import {spawn} from "node:child_process";
import {pipeline} from "node:stream/promises";
import {createGzip} from "node:zlib";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {arg, mod, readRecords, shortId, RUNS} from "./lib.mjs";

const SEAT = "s0";
const pilotName = arg("pilot", "hard");
const outDir = arg("out", path.join(RUNS, "phase1", pilotName));

/* ------------------------------------------------------------------ the parent: one child a record, `jobs` at once */
if (!arg("only")) {
  const jobs = Math.max(1, Number(arg("jobs", 6)));
  mkdirSync(outDir, {recursive: true});
  const queue = readRecords().map((r) => shortId(r.record.matchId));
  const failed = [];
  await Promise.all(Array.from({length: jobs}, async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const code = await new Promise((done) => {
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url), "--only", id, "--pilot", pilotName, "--out", outDir], {stdio: ["ignore", "inherit", "inherit"], windowsHide: true});
        child.on("close", done);
      });
      if (code !== 0) failed.push(id);
    }
  }));
  console.log(failed.length ? `FAILED: ${failed.join(", ")}` : "every record captured");
  process.exit(failed.length ? 1 : 0);
}

/* ------------------------------------------------------------------ the child: one record */
const {startRoom} = await mod("game/room/room.mjs");
const {askPilot, snapshot} = await import("./ask.mjs");
const {memoryStorage, createMatchStore} = await mod("game/engine/storage.mjs");
const {tableCards, tableCandidates} = await mod("cloud/game-room.mjs");
const {hashState} = await mod("game/engine/journal.mjs");
const makePilot = pilotName === "trey" ? (await import("./trey-pilot.mjs")).treyMaker : undefined;

const want = arg("only");
const found = readRecords().find((r) => shortId(r.record.matchId) === want);
if (!found) throw new Error(`No record ${want}`);
const record = found.record;

const options = {cards: tableCards, candidates: tableCandidates};
const storage = memoryStorage();
const room = await startRoom({storage, matchId: record.matchId, pod: record.pod, seed: record.seed, ...options});
const roomKey = `room/${record.matchId}`;

/* The board, as much as is needed to explain a difference: the seat's own hand, everyone's permanents and life. */
function board(view) {
  const s = view.state;
  return {
    life: s.players.map((p) => p.life),
    hand: s.players[0].zones.Hand.cards.map((c) => c.name),
    command: s.players[0].zones.Command.cards.filter((c) => c.commander).map((c) => c.name),
    battlefield: s.players.map((p) => p.zones.Battlefield.cards.map((c) => `${c.name}${c.tapped ? " (T)" : ""}`)),
    graveyardSize: s.players.map((p) => p.zones.Graveyard.cards.length),
    handSize: s.players.map((p) => p.zones.Hand.count ?? p.zones.Hand.cards.length),
    lands: s.players.map((p) => p.zones.Battlefield.cards.filter((c) => c.types?.includes("Land")).length),
    untappedSources: view.manaSources.filter((m) => m.ready && !m.tapped).length,
    landsPlayed: s.players[0].landsPlayed,
    stack: s.stack.map((e) => ({name: e.name, by: e.playerId, kind: e.kind})),
    combat: s.combat ? s.combat.attacks.map((a) => ({attacker: a.attacker, defender: a.defender})) : null,
  };
}

/* One offer as what it is, so two answers can be compared by what they do and not by their place in a list. */
function offerOf(option, action, view) {
  const card = option.cardId !== undefined ? nameOf(view, option.cardId) : null;
  return {
    act: option.act ?? option.action ?? null,
    label: option.label ?? null,
    ...(card ? {card} : {}),
    ...(option.cardId !== undefined ? {cardId: option.cardId} : {}),
    ...(option.playerId !== undefined ? {playerId: option.playerId} : {}),
    ...(option.detail ? {detail: option.detail} : {}),
    ...(action?.targets ? {targets: action.targets} : {}),
    ...(action?.from ? {from: action.from} : {}),
  };
}
function nameOf(view, cardId) {
  for (const p of view.state.players) for (const z of Object.values(p.zones)) {
    const c = z.cards?.find((x) => x.cardId === cardId);
    if (c) return c.name;
  }
  return null;
}

mkdirSync(outDir, {recursive: true});
const out = createWriteStream(path.join(outDir, `${want}.jsonl`));
const snaps = createGzip();
const snapsDone = pipeline(snaps, createWriteStream(path.join(outDir, `${want}.snaps.gz`)));
let asked = 0, error = null, at = -1, acknowledged = 0;
/* A record saved before ROB-707 has no answer for "these are the cards you looked at, none can be taken", which today's
   room asks. That question has one answer, so it is given here, counted, and the journal is still compared whole. */
async function acknowledge(entry) {
  while (entry.kind === "answer" && entry.seat === SEAT && room.waitingOn === SEAT) {
    const id = room.view(SEAT).decision?.id ?? "";
    if (!id.startsWith("dig-look:") || entry.answer.choiceId === id) return;
    await room.replay({n: entry.n, kind: "answer", seat: SEAT, answer: {indices: []}});
    acknowledged += 1;
  }
}
for (const entry of record.tape) {
  at += 1;
  /* The room's storage is memory, so nothing here waits on the machine: without this the files are not opened, and every
     line and snapshot is held until the record is done. */
  await new Promise((done) => setImmediate(done));
  try {
    await acknowledge(entry);
    if (entry.kind === "answer" && entry.seat === SEAT && room.waitingOn === SEAT) {
      const view = room.view(SEAT), decision = view.decision;
      const saved = JSON.parse(await storage.get(roomKey));
      const actions = saved.pendingActions;
      let pilot = null, pilotError = null;
      try {
        /* The room as it stands, kept so another pilot can be asked here later without replaying (rescore.mjs). */
        snaps.write(JSON.stringify({n: entry.n, keys: await snapshot(storage)}) + "\n");
        pilot = await askPilot({storage, matchId: record.matchId, seatId: SEAT, ...(makePilot ? {makePilot} : {})});
      } catch (x) {pilotError = String(x.message || x).slice(0, 300);}
      out.write(JSON.stringify({
        game: want, n: entry.n, turn: view.state.turn, phase: view.state.phase, ownTurn: view.state.turnPlayerId === 0, round: view.state.round,
        choiceId: decision.id, title: decision.title, mode: decision.mode, min: decision.min ?? null, max: decision.max ?? null,
        options: decision.options.map((o, i) => offerOf(o, actions?.[i], view)),
        rob: {indices: entry.answer.indices ?? [], ...(entry.answer.amounts ? {amounts: entry.answer.amounts} : {}), ...(entry.answer.value !== undefined ? {value: entry.answer.value} : {})},
        pilot, ...(pilotError ? {pilotError} : {}),
        state: board(view),
      }) + "\n");
      asked += 1;
    }
    await room.replay(entry);
  } catch (x) {error = `entry ${at} (${entry.kind}): ${String(x.message || x).slice(0, 300)}`; break;}
}
await new Promise((done) => out.end(done));
snaps.end();
await snapsDone;

/* Fields an event has gained since the oldest record here was saved (departedSource: a damage source that has left). */
function without(events) {
  return JSON.parse(JSON.stringify(events, (key, value) => (key === "departedSource" ? undefined : value)));
}

/* Proved against what the record holds: the same journal, the same history, the same result. */
const store = createMatchStore(storage, record.matchId);
const journal = await store.readJournal();
const view = room.view(SEAT);
const summary = {
  game: want, matchId: record.matchId, commander: record.pod.seats[0].commander, tape: record.tape.length, replayed: error ? at : record.tape.length, error, asked, acknowledged,
  journalEvents: {record: record.journal?.length ?? null, replay: journal.length},
  journalSame: record.journal ? hashState(record.journal) === hashState(journal) : null,
  /* The same again with the fields a later build added to an event left out, so "the same game, written down more
     fully" is told apart from a different game. */
  journalSameButNewFields: record.journal ? hashState(without(record.journal)) === hashState(without(journal)) : null,
  resultSame: record.result ? JSON.stringify(record.result.winner ?? null) === JSON.stringify(view.result?.winner ?? null) : null,
  result: view.result?.winner ?? null, refusals: room.refusals.total,
};
writeFileSync(path.join(outDir, `${want}.summary.json`), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary));
