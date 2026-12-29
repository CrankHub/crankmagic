/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* ONE SEEDED FOUR-SEAT GAME THROUGH THE REAL ROOM, every seat an AI seat (ROB-738). The kit's harness
   (sim-harness.mjs) is where this comes from: the same room calls, the same table flags read off game/room/table.mjs so a
   simulated table follows the app, with `pilotRules` set as well (the harness left it unset, so its AI seats read none of
   the rules that came with it). */
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {mod, REPO} from "./lib.mjs";
import path from "node:path";

const {tableCards, tableCandidates} = await mod("cloud/game-room.mjs");
const {startRoom, PILOT_RULES} = await mod("game/room/room.mjs");
const {memoryStorage, createMatchStore} = await mod("game/engine/storage.mjs");

/** The flags a real table launches a match with. */
export function tableFlags() {
  const src = readFileSync(path.join(REPO, "game/room/table.mjs"), "utf8"), from = src.indexOf("const pod = {seats:"), to = src.indexOf("candidates: true", from);
  if (from < 0 || to < 0) throw new Error("game/room/table.mjs no longer writes its pod the way this reads it");
  const flags = Object.fromEntries([...src.slice(from, to).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?:^|[\s,{])([a-zA-Z]+): true/g)].map((m) => [m[1], true]));
  return {...flags, candidates: true, passStack: true, houseRules: {undoLastPlay: true}, keepStepMana: true, startingLife: 40, pilotRules: PILOT_RULES};
}

/**
 * Plays one game to its end. `seats` is in turn order (seat 0 goes first), each `{name, commander, cards, level,
 * persona?}`. `makePilot` replaces the room's pilot maker (to seat a fitted pilot). Returns how it went and its journal.
 */
export async function playGame({seats, seed, matchId, flags = tableFlags(), makePilot, turnLimit = 120, answerLimit = 60000}) {
  const storage = memoryStorage(), started = Date.now();
  const pod = {...flags, seats: seats.map((s, i) => ({seatId: `s${i}`, name: s.name, pilot: "house", level: s.level ?? "hard", ...(s.persona ? {persona: s.persona} : {}), commander: s.commander, cards: s.cards}))};
  const out = {status: null, stopped: null, error: null, turns: 0, winner: null, reason: null, life: [], eliminated: [], answers: 0};
  let room = null;
  const look = () => {
    const state = room.view("s0").state;
    state.players.forEach((p, i) => {if (p.lost && !out.eliminated.some((e) => e.seat === i)) out.eliminated.push({seat: i, turn: state.turn});});
    return state;
  };
  try {
    room = await startRoom({storage, matchId, cards: tableCards, candidates: tableCandidates, pod, seed, ...(makePilot ? {pilot: makePilot} : {})});
    while (room.waitingOn && room.status !== "finished") {
      const who = room.waitingOn, view = room.view(who);
      if (view.state.turn > turnLimit) {out.stopped = `turn limit ${turnLimit}`; break;}
      if ((out.answers += 1) > answerLimit) {out.stopped = `answer limit ${answerLimit}`; break;}
      await room.act(who, {actionId: randomUUID(), revision: view.revision, kind: "answer", choiceId: view.decision.id, ...room.houseAnswer(who)});
      look();
    }
  } catch (e) {out.error = String(e?.stack ?? e).split("\n").slice(0, 6).join(" | ");}
  out.ms = Date.now() - started;
  if (!room) return {...out, journal: [], refusals: {total: 0}, record: null};
  const state = look(), view = room.view("s0"), store = createMatchStore(storage, matchId);
  const journal = await store.readJournal(), meta = await store.loadMatch();
  const winner = view.result?.winner;
  Object.assign(out, {status: room.status, turns: state.turn, life: state.players.map((p) => p.life),
    winner: winner === null || winner === undefined ? null : Number(String(winner).replace(/^s/, "")), reason: view.result?.reason ?? null});
  return {...out, journal, refusals: room.refusals,
    record: {schema: "CrankGameRecord@1", kind: "sim", matchId, seed: meta?.seed, pod: meta?.pod, seats: room.seats, result: view.result ?? null, refusals: room.refusals, history: room.history, journal}};
}
