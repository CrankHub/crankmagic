/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT EACH AI SEAT HELD AND DID, IN THE GAME'S RECORD (Linear ROB-693, B7): the hand and the mana unspent as each of its turns ended, the
 * cards held at the end, counterspell chances and uses, blockers able against blockers declared. Counted as the game goes, in room.mjs;
 * the same after the room is closed and opened again; given only once the game is over, and never in a seat's own record of a shared table.
 */
import assert from "node:assert/strict";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, openRoom} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {tableOn} from "../game/room/table.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";

let checks = 0;
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const ok = (a, m) => {assert.ok(a, m); checks += 1;};
const deck = (commander, land, spells, body) => ({commander: [commander], cards: [...Array(40).fill(land), ...spells.flatMap((name) => Array(8).fill(name)), ...Array(99).fill(body)].slice(0, 99)});
const ISLAND = deck("Talrand, Sky Summoner", "Island", ["Counterspell", "Negate"], "Harrier Strix"), FOREST = deck("Ezuri, Renegade Leader", "Forest", ["Beast Within", "Doubling Season"], "Steel Leaf Champion");
const pod = (extra = {}) => ({pilotLadder: true, ...extra, passEmpty: true, seats: [
  {seatId: "s0", name: "Person", pilot: "human", ...FOREST}, {seatId: "s1", name: "Ember", pilot: "house", level: "hard", ...ISLAND}, {seatId: "s2", name: "Onyx", pilot: "house", level: "normal", ...FOREST}]});

/* A person who plays what is first offered, to the end; `every`: the room closed and opened again after that many answers. */
async function play(storage, extra, every = 0) {
  const args = {storage, cards: tableDefinition, matchId: "m"};
  let room = await startRoom({...args, seed: "behavior", pod: pod(extra)}), n = 0;
  eq(room.behavior, null, "while the game goes on, what the seats hold is given to nobody");
  while (room.status !== "finished") {
    const v = room.view(room.waitingOn), o = v.decision.options;
    const option = o.find((x) => /keep/i.test(x.label ?? "")) ?? o.find((x) => x.act === "play-land") ?? o.find((x) => x.act === "cast") ?? o.find((x) => x.act === "pass");
    const indices = option ? [option.index] : Array.from({length: v.decision.min ?? 0}, (_, i) => o[i].index);
    n += 1;
    await room.act(v.seatId, {kind: "answer", actionId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, revision: v.revision, choiceId: v.decision.id, indices});
    if (every && n % every === 0) room = await openRoom(args);
    if (n > 900) throw new Error("the game did not end");
  }
  return room;
}

const [straight, broken, old] = await Promise.all([[{}, 0], [{}, 7], [{pilotLadder: false}, 0]].map(async ([extra, every]) => {const storage = memoryStorage(); return {storage, room: await play(storage, extra, every)};}));
{
  const b = straight.room.behavior;
  eq(Object.keys(b), ["s1", "s2"], "each AI seat has its counts, and the person none");
  for (const [seatId, t] of Object.entries(b)) {
    ok(t.turns.length > 2 && t.turns.every((x, i) => (i === 0 || x.turn > t.turns[i - 1].turn) && Number.isInteger(x.hand) && Number.isInteger(x.unspent)), `${seatId}: the hand and the mana unspent at the end of each of its own turns, in order`);
    eq(t.held.length, t.turns.at(-1).hand, "and by name what it held at the last");
    ok(t.blocks.able >= t.blocks.blocked && t.counters.chances >= t.counters.used, "no more blocks than could be, nor counterspells than chances");
    eq(t.dead, [], "nothing cast that did nothing");
    eq(["seen", "lastTop"].filter((k) => k in t), [], "and none of the count's own notes");
  }
  ok(b.s1.counters.held > 0 && b.s1.counters.chances > 0 && b.s1.counters.used > 0, "the seat with counterspells held some, had chances, and used one");
  eq(b.s2.counters.chances, 0, "the seat with none had no chance");
  ok(b.s1.blocks.asked + b.s2.blocks.asked > 0, "and somebody was asked to block");
  eq(broken.room.behavior, b, "a room closed and opened every seven answers counts the same");
  const again = await openRoom({storage: straight.storage, cards: tableDefinition, matchId: "m"});
  eq(again.behavior, b, "a finished game opened again gives the same");
  ok((await replayMatch({storage: straight.storage, cards: tableDefinition, matchId: "m"})).same, "and the game replays the same");
  eq(old.room.behavior, null, "a match launched before it was kept has none");
}

/* ---- The table's records ---- */
{
  const HOST = "host@example.com", now = Date.parse("2026-12-24T18:00:00Z"), random = (n) => new Uint8Array(n).fill(7);
  const launch = async (playtest) => {
    const storage = memoryStorage(), t = tableOn(storage, {cards: tableDefinition, random});
    await t.create({tableId: "behavior", host: HOST, hostName: "Host", seats: [{kind: "ai", name: "Ember"}], playtest, now});
    await t.deck(HOST, 1, {name: "Islands", bracket: 3, ...ISLAND}, now); await t.deck(HOST, 0, {name: "Forests", bracket: 3, ...FOREST}, now);
    await t.ready(HOST, true, now); await t.start(HOST, now);
    const matchId = await t.tick(now + 10000);
    ok(matchId, "a table's game is launched");
    eq(JSON.parse(await storage.get(`room/${matchId}`)).pilotLadder, true, "a new game's AI seats play by the ladder");
    await t.endGame(HOST, now + 12000);
    return {t, matchId};
  };
  const test = await launch(true), full = await test.t.record(HOST, test.matchId), exported = await test.t.exportGame(test.matchId, {admin: true});
  eq([full.schema, full.kind, Object.keys(full.behavior)], ["CrankGameRecord@1", "full", ["s1"]], "a playtest table's full record has the block");
  eq(exported.behavior, full.behavior, "and the owner's export the same");
  const shared = await launch(false), mine = await shared.t.record(HOST, shared.matchId);
  eq([mine.kind, "behavior" in mine], ["seat", false], "a seat's own record of a shared table does not say what another seat held");
}

console.log(`room-behavior-record: ${checks} checks passed`);
