/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT WOULD AN AI SEAT ANSWER HERE (ROB-738)? A saved room where one seat is being asked, opened a second time with that
   seat made an AI seat, so the pilot answers through the room's own path (`houseAnswer`) and sees exactly what an AI seat
   would see. Every write stays in a copy: whatever saved the room is not disturbed. capture.mjs asks while it replays a
   record; rescore.mjs asks again from the snapshots capture.mjs kept, without replaying, which is what makes fitting a
   pilot quick enough to do. */
import {mod} from "./lib.mjs";

const {openRoom, PILOT_RULES} = await mod("game/room/room.mjs");
const {tableCards, tableCandidates} = await mod("cloud/game-room.mjs");
const {memoryStorage} = await mod("game/engine/storage.mjs");

const options = {cards: tableCards, candidates: tableCandidates};

/* A copy of a room's store: reads fall through to it, writes stay in the copy. */
function copyOf(from) {
  const overlay = new Map();
  return {
    get: async (k) => (overlay.has(k) ? overlay.get(k) : from.get(k)),
    put: async (k, v) => {overlay.set(k, v);},
    delete: async (k) => overlay.delete(k),
    list: async (p) => [...new Set([...(await from.list(p)), ...[...overlay.keys()].filter((k) => k.startsWith(p ?? ""))])].sort(),
  };
}

/* The keys a room is reopened from: everything it keeps but the journal and the tape, and only its latest checkpoint. */
export async function snapshot(storage) {
  const keys = await storage.list("");
  /* `checkpoint/latest` points at the newest numbered one; both are kept, the older numbered ones are not. */
  const newest = keys.filter((k) => /\/checkpoint\/\d+$/.test(k)).sort().at(-1);
  const out = {};
  for (const k of keys) {
    if (k.includes("/journal/") || k.includes("/tape/")) continue;
    if (/\/checkpoint\/\d+$/.test(k) && k !== newest) continue;
    out[k] = await storage.get(k);
  }
  return out;
}
export async function fromSnapshot(keys) {
  const storage = memoryStorage();
  for (const [k, v] of Object.entries(keys)) await storage.put(k, v);
  return storage;
}

/* The offers a person has and an AI seat has not: taps and plays taken back, and Resolve all. */
const PERSONS = ["undo-mana", "undo-land", "undo-play", "resolve-all"];

/**
 * `{indices, amounts?, value?, cancel?, after?}`: what the AI seat would answer to the question `seatId` is being asked in
 * `storage`, the indices being the person's own offers. `after` is what a cast paid for by hand turned out to be.
 * `makePilot` replaces the room's own pilot maker (a fitted pilot); `level` is the AI seat's difficulty.
 */
export async function askPilot({storage, matchId, seatId = "s0", makePilot, level = "hard"}) {
  const roomKey = `room/${matchId}`;
  const open = (from) => openRoom({storage: from, matchId, ...options, ...(makePilot ? {pilot: makePilot} : {})});

  async function asPilot(from) {
    const view = copyOf(from);
    const saved = JSON.parse(await from.get(roomKey));
    const seat = saved.seats.findIndex((s) => s.seatId === seatId);
    saved.seats[seat] = {...saved.seats[seat], pilot: "house", level};
    /* The pilot of a match started today, whatever the record was made with: a record keeps the pilot flags of its own
       day (most of these predate `pilotRules` and the ladder), and the question here is what today's pilot would do. */
    Object.assign(saved, {pilotPicks: true, pilotProvocation: true, pilotPressure: true, pilotLadder: true, pilotRules: PILOT_RULES});
    const offered = saved.pendingActions;
    const shown = offered ? offered.map((a, i) => ({a, i})).filter(({a}) => !PERSONS.includes(a.kind)) : null;
    if (shown) saved.pendingActions = shown.map(({a}) => a);
    await view.put(roomKey, JSON.stringify(saved));
    return {room: await open(view), actions: saved.pendingActions, back: (indices) => (shown ? indices.map((i) => shown[i]?.i ?? i) : indices)};
  }

  const first = await asPilot(storage);
  const question = first.room.view(seatId).decision;
  const given = first.room.houseAnswer(seatId);
  const answer = {indices: first.back(given.indices), ...(given.amounts ? {amounts: given.amounts} : {}), ...(given.value !== undefined ? {value: given.value} : {}), ...(given.cancel ? {cancel: true} : {})};
  if (!question.id.startsWith("priority:")) return answer;

  /* A pilot that pays a cast by hand answers with the first tap. The taps are played on a copy where the seat is still a
     person (an AI seat would play the game on to its end), and the pilot is asked again after each, until it says what
     they were for, so "it cast Sol Ring" can be compared with what a person did. */
  const work = copyOf(storage);
  const person = await openRoom({storage: work, matchId, ...options});
  let asked = first, now = given;
  for (let taps = 0; taps < 40; taps += 1) {
    const action = asked.actions?.[now.indices?.[0]];
    if (action?.kind !== "activate-mana") {
      const option = asked.room.view(seatId).decision?.options?.[now.indices?.[0]];
      if (taps && option) answer.after = {act: option.act ?? option.action ?? null, label: option.label ?? null};
      return answer;
    }
    const want = JSON.stringify(action);
    const at = JSON.parse(await work.get(roomKey)).pendingActions.findIndex((a) => JSON.stringify(a) === want);
    if (at < 0) return answer;
    await person.replay({n: -1, kind: "answer", seat: seatId, answer: {indices: [at]}});
    if (person.waitingOn !== seatId) return answer;
    asked = await asPilot(work);
    now = asked.room.houseAnswer(seatId);
  }
  return answer;
}
