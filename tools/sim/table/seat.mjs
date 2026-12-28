/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* ONE GAME WITH A PLAYER IN THE DECK'S SEAT (ROB-738, ROB-747). The deck under test is seated as a person, so the room
   stops at each of its decisions and offers what it offers a person; the other three seats are the scored pilots, at the
   same table a batch draws for the slot and seed (batch-game.mjs, `tableFor`). The player -- an agent, or a person --
   reads the seat's view as text and answers by number. Nothing here chooses for it, and nothing here calls a model.

     node tools/sim/table/seat.mjs --decks <decks.json> --guides <deck-guides.json> --out <dir> --slot D1 --seed 2 --port 8701 --player <label>

   GET  /brief            the deck's plan and its list
   GET  /look             the table and the question
   POST /answer           {"q":n,"i":[n]} | {"q":n,"amounts":[..]} | {"q":n,"value":n} | {"q":n,"text":".."}, with an optional
                          "why"; q is the question's number, so a stale answer is refused
   POST /cancel  /yield   the board's own Cancel and Yield turn
   GET  /card?name=..     a card's printed text (repeat name= for several)
   POST /note             {"text":".."}: a finding, kept with the game

   Every answer is written to decisions.jsonl as it is given, and a restart replays them, which the engine's determinism
   makes the same game. record.json, which holds hidden cards, is written only once the game is over. */
import {createServer} from "node:http";
import {appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import path from "node:path";
import {mod, arg} from "./lib.mjs";
import {tableFor, deckOf, lacking, PILOT_RULES} from "./batch-game.mjs";
import {tableFlags} from "./play.mjs";
import {renderView, cardText, shortCost} from "./seat-view.mjs";

const {tableCards, tableCandidates} = await mod("cloud/game-room.mjs");
const {startRoom} = await mod("game/room/room.mjs");
const {memoryStorage, createMatchStore} = await mod("game/engine/storage.mjs");
const {tableDefinition} = await mod("game/engine/cards/definitions.mjs");
const {PERSONAS} = await mod("game/engine/pilots/roster.mjs");

const decksFile = arg("decks"), out = arg("out"), slot = arg("slot"), seed = Number(arg("seed", 2)), port = Number(arg("port", 8701)), player = arg("player", "unnamed");
if (!decksFile || !out || !slot) {console.error("--decks, --out and --slot are needed"); process.exit(2);}
const decks = JSON.parse(readFileSync(decksFile, "utf8")), guides = arg("guides") ? JSON.parse(readFileSync(arg("guides"), "utf8")) : {};
/* With --quit the service ends itself once the game is over and the player has left its report, so a queue of games can
   follow on one port; ten minutes after the last move it ends without one. */
const quit = process.argv.includes("--quit");
const dir = path.join(out, `${slot}-${seed}`);
mkdirSync(dir, {recursive: true});
const file = (name) => path.join(dir, name);
const log = (name, entry) => appendFileSync(file(name), `${JSON.stringify(entry)}\n`);

const table = tableFor(decks, slot, seed), seated = table.map((s) => deckOf(decks, s.slot)), me = table.findIndex((s) => s.tested), seatId = `s${me}`;
const names = table.map((s) => (s.tested ? "Trey" : PERSONAS.find((p) => p.id === s.persona).name));
/* The table plays on to its end when this seat is out, as a batch's table does, so the two can be set side by side. */
const pod = {...tableFlags(), endWhenNoPerson: false, seats: table.map((s, i) => ({seatId: `s${i}`, name: names[i], pilot: s.tested ? "human" : "house", ...(s.tested ? {} : {level: "hard", persona: s.persona}), commander: [seated[i].commander], cards: seated[i].library}))};

const storage = memoryStorage(), matchId = `b-${slot}-${seed}`, started = Date.now();
const counts = {decisions: 0, refused: 0, yields: 0, cancels: 0};
const boards = [], seatsTurns = [0, 0, 0, 0], castable = [null, null, null, null], missingAt = [];
let last = null, present = [new Set(), new Set(), new Set(), new Set()], seen = -1, failed = null, written = false;
const memo = {};

const room = await startRoom({storage, matchId, cards: tableCards, candidates: tableCandidates, pod, seed: `base-${slot}-${seed}`, slice: 20});

const creature = (name) => Boolean(tableDefinition(name)?.types?.includes("Creature"));
/* The same turn-by-turn reading a batch takes (batch-game.mjs): what each seat had when its turn ended. */
function look() {
  const state = room.view(seatId).state;
  if (!state.turn) return;
  if (!last) {last = {turn: state.turn, active: state.turnPlayerId}; return;}
  if (state.turn === last.turn) return;
  closeTurn(state);
  present = state.players.map((p) => new Set(p.zones.Battlefield.cards.map((c) => c.cardId)));
  last = {turn: state.turn, active: state.turnPlayerId};
}
function closeTurn(now) {
  const seat = last.active;
  seatsTurns[seat] += 1;
  const fields = now.players.map((p) => p.zones.Battlefield.cards.filter((c) => !c.faceDown));
  const usable = fields[seat].filter((c) => !creature(c.name) || present[seat].has(c.cardId));
  const lack = lacking(usable, seated[seat].commander);
  if (!lack && castable[seat] === null) castable[seat] = seatsTurns[seat];
  if (seat === me) missingAt.push(lack);
  boards.push({turn: last.turn, active: seat, lost: now.players.map((p) => Boolean(p.lost)),
    power: fields.map((f) => f.reduce((n, c) => n + (c.types?.includes("Creature") ? Math.max(0, c.power ?? 0) : 0), 0)),
    walkers: fields.map((f) => f.filter((c) => c.types?.includes("Planeswalker")).length),
    mine: fields[me].map((c) => c.name), hand: now.players[me].zones.Hand.count});
}
/* The other seats play on until this seat is asked again or the game ends. */
async function playOn() {
  look();
  const from = Date.now();
  while (room.continuing) {
    if (Date.now() - from > 600000) {failed = "the other seats ran past ten minutes without a question"; break;}
    await room.resume();
    look();
  }
}
async function finish() {
  if (written || (room.status !== "finished" && !failed)) return;
  written = true;
  const view = room.view(seatId), state = view.state;
  if (!failed && last) closeTurn(state);
  const journal = await createMatchStore(storage, matchId).readJournal();
  writeFileSync(file("record.json"), JSON.stringify({schema: "CrankSeatRecord@1", slot, seed, player, rules: PILOT_RULES, seat: me,
    table: table.map((s) => ({slot: s.slot, persona: s.persona})), finished: room.status === "finished" && !failed, error: failed,
    turns: state.turn, life: state.players.map((p) => p.life), lost: state.players.map((p) => Boolean(p.lost)), result: view.result ?? null,
    ...counts, refusals: room.refusals, ms: Date.now() - started, commanderCastable: castable, missingAt: missingAt.slice(0, 8), boards, pod, history: room.history, journal}));
  console.log(`game over after ${state.turn} turns, ${counts.decisions} decisions`);
  if (quit) setTimeout(() => process.exit(0), 600000);
}

/* One input of the player's, applied. `entry` is what decisions.jsonl keeps. */
async function apply(entry) {
  const view = room.view(seatId), d = view.decision;
  if (entry.kind === "yield") {await room.yieldTurn(seatId, {on: true}); counts.yields += 1;}
  else if (entry.kind === "cancel") {await room.cancel(seatId, {choiceId: d?.id}); counts.cancels += 1;}
  else {
    if (!d) throw new Error("Nothing is being asked of you.");
    await room.act(seatId, {actionId: randomUUID(), revision: view.revision, kind: "answer", choiceId: d.id, ...entry.answer});
    counts.decisions += 1;
  }
  await playOn();
}

async function input(body, kind) {
  if (room.status === "finished" || failed) return "The game is over. Nothing more to answer.";
  const view = room.view(seatId), d = view.decision;
  /* An answer names the question it answers, so one sent without reading the screen is refused, not applied. */
  if (kind === "answer" && body.q !== view.revision) {
    counts.refused += 1;
    return `REFUSED: an answer must carry "q" with the number of the open question (it is ${view.revision}). Read the screen, then answer it.\n\n${screen(true)}`;
  }
  const entry = kind === "answer"
    ? {kind, answer: {...(Array.isArray(body.i) ? {indices: body.i} : {}), ...(Array.isArray(body.amounts) ? {amounts: body.amounts} : {}), ...(Number.isInteger(body.value) ? {value: body.value} : {}), ...(typeof body.text === "string" ? {text: body.text} : {})}}
    : {kind};
  const meta = {turn: view.state.turn, phase: view.state.phase, title: d?.title ?? null, options: d?.options?.length ?? 0, chosen: (entry.answer?.indices ?? []).map((i) => d?.options?.[i]?.label ?? i), ...(typeof body.why === "string" ? {why: body.why} : {})};
  try {
    await apply(entry);
  } catch (e) {
    counts.refused += 1;
    log("refused.jsonl", {...meta, ...entry, error: String(e?.message ?? e)});
    if (!e?.status || e.status >= 500) console.log(`error: ${String(e?.stack ?? e).split("\n").slice(0, 5).join(" | ")}`);
    return `REFUSED: ${String(e?.message ?? e)}\n\n${screen(true)}`;
  }
  log("decisions.jsonl", {...meta, ...entry});
  await finish();
  return screen();
}

function screen(full = false) {
  const view = room.view(seatId);
  /* A view carries only the newest lines of the log; the room keeps them all, public and the same for every seat. */
  const text = renderView(full ? view : {...view, history: room.history}, {since: full ? Infinity : seen, yourTurn: view.yourTurn ?? null, memo, full});
  seen = Math.max(seen, ...(view.history ?? []).map((l) => l.seq));
  return failed ? `THE GAME STOPPED: ${failed}\n${text}` : text;
}

function brief() {
  const g = guides[slot] ?? {}, deck = seated[me];
  const list = [deck.commander, ...deck.library];
  const lands = list.filter((n) => tableDefinition(n)?.types?.includes("Land"));
  const spells = list.filter((n) => !lands.includes(n));
  return [`# Your deck: ${deck.title ?? slot}`, `Commander: ${deck.commander}`, `Strategy: ${g.strategy ?? ""}`, `How it works: ${g.how_it_works ?? ""}`, `How it wins: ${g.how_it_wins ?? ""}`, ...(g.notes ? [`Notes: ${g.notes}`] : []),
    `## Spells and permanents (${spells.length})`, spells.map((n) => `${n} ${shortCost(n)}`).join("; "), `## Lands (${lands.length})`, lands.join("; "),
    `## The table, in turn order`, names.map((n, i) => `${n}${i === me ? " (you)" : ""}: commander ${seated[i].commander}`).join("; ")].join("\n");
}

/* A restart plays the answers already given, in order, before it listens. */
await playOn();
if (existsSync(file("decisions.jsonl"))) {
  for (const line of readFileSync(file("decisions.jsonl"), "utf8").split("\n")) if (line.trim()) await apply(JSON.parse(line));
  console.log(`replayed ${counts.decisions} decisions`);
}
await finish();

const read = (req) => new Promise((resolve, reject) => {
  let text = "";
  req.on("data", (d) => {text += d; if (text.length > 20000) reject(new Error("too much"));});
  req.on("end", () => {try {resolve(text.trim() ? JSON.parse(text) : {});} catch {reject(new Error("The body is not JSON"));}});
});

/* One input at a time: a second request waits for the first. */
let queue = Promise.resolve();
createServer((req, res) => {
  queue = queue.then(async () => {
    let text = "";
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      if (req.method === "GET" && url.pathname === "/look") text = screen(true);
      else if (req.method === "GET" && url.pathname === "/brief") text = brief();
      else if (req.method === "GET" && url.pathname === "/card") text = url.searchParams.getAll("name").map(cardText).join("\n\n");
      else if (req.method === "POST" && url.pathname === "/note") {
        const note = await read(req);
        log("notes.jsonl", {turn: room.view(seatId).state.turn, ...note});
        text = "noted";
        if (quit && written && note.report !== undefined) setTimeout(() => process.exit(0), 2000);
      }
      else if (req.method === "POST" && ["/answer", "/cancel", "/yield"].includes(url.pathname)) text = await input(await read(req), url.pathname.slice(1));
      else {res.statusCode = 404; text = "Use /brief /look /answer /cancel /yield /card /note";}
    } catch (e) {res.statusCode = 400; text = String(e?.message ?? e);}
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end(`${text}\n`);
  });
}).listen(port, "127.0.0.1", () => console.log(`${slot} seed ${seed}: listening on ${port}; you are seat ${me + 1} of 4`));
