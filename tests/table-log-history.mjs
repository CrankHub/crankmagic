/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* ROB-661: A FINISHED GAME'S WHOLE LOG, BY MATCH (game/room/lounge.mjs `log`, cloud/game-room.mjs GET /table/log,
 * cloud/tables.mjs GET /api/tables/:id/log).
 *
 * Rob, 2026-12-16, after a 33-turn game whose Game log began at turn 25: "Pull turns 1–24", and then "Make the change".
 * The room keeps only a tail of its history and seals the rest into pages a socket's "Load earlier" reads -- and a socket
 * opens only while a game is played. So the log route pages back itself:
 *
 *   Plain     asked with nothing, the log is what it always was: the lobby's lines and the newest game's kept tail -- which,
 *             in a game this long, does NOT reach the first turn (the defect, shown before it is mended)
 *   Whole     asked with `match`, `before` and `limit`, page after page, it reaches seq 0 ("Turn 1"): no line missing, none
 *             twice, oldest first, and the same lines the room itself holds -- after the game is over
 *   Rematch   once the next game is on, the plain log is the new game's, and the past one is still read whole by its id
 *   Who       only the host or the owner; a game the table did not play, a bad `before` or `limit`, refused, saying why
 *   Object    the table object's route turns the query into the same pages, and refuses what the room refuses
 *   Door      the front door forwards `match` in its own shape and the numbers as digits, and refuses anything else
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createRng} from "../game/engine/rng.mjs";
import {randomLegalPilot} from "../game/engine/pilots/random-legal.mjs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {basicCards, openRoom, HISTORY_TAIL, HISTORY_SEGMENT} from "../game/room/room.mjs";
import {tableOn} from "../game/room/table.mjs";
import {GameTable} from "../cloud/game-room.mjs";
import {tables} from "../cloud/tables.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const refuses = async (p, status, re, m) => {await assert.rejects(p, (e) => e.status === status && (!re || re.test(e.message)), m); checks += 1;};

const FOREST = {types: ["Land"], abilities: [{id: "t-g", kind: "mana", tapSelf: true, produces: {G: 1}}]};
const DEFS = new Map();
const def = (name, d) => {DEFS.set(name, d); return name;};
const cards = (name) => DEFS.get(name) ?? basicCards(name);
const deck = (tag) => ({name: `${tag} deck`, commander: [def(`General ${tag}`, {types: ["Creature"], supertypes: ["Legendary"], power: 3, toughness: 3, manaCost: "{2}{G}"})],
  cards: [...Array.from({length: 38}, () => def(`Grove ${tag}`, FOREST)), ...Array.from({length: 61}, (_, i) => def(`Bear ${tag}-${i}`, {types: ["Creature"], power: 2, toughness: 2, manaCost: "{1}{G}"}))]});
const answerer = (seed) => {const p = randomLegalPilot(createRng(seed)); return (d) => {const a = p.answer(d); return {kind: "answer", choiceId: d.id, ...(a.indices ? {indices: a.indices} : {}), ...(a.amounts ? {amounts: a.amounts} : {}), ...(a.value !== undefined ? {value: a.value} : {})};};};

const ROB = "rob@example.com", MAYA = "maya@example.com", EVE = "eve@example.com";
let now = Date.parse("2026-12-16T20:00:00Z");
let seq = 0;
const random = (n) => {seq += 1; return new Uint8Array(n).map((_, i) => (seq * 17 + i * 3) % 256);};

/* Every page of a game's log through the route, the way a client pages back: the newest first, then the lines before the oldest
   held, until nothing older comes back. Fails on a page that repeats a line or leaves a gap. */
async function wholeLog(read, match, limit = 120) {
  const pages = [];
  for (let before, n = 0; n < 100; n += 1) {
    const page = await read({match, limit, ...(before === undefined ? {} : {before})});
    if (!page.log.length) return {lines: pages.flat(), first: page.first};
    if (pages.length) eq(page.log.at(-1).seq + 1, pages[0][0].seq, `page ${n + 1} ends on the line just before the one the last page began with`);
    pages.unshift(page.log);
    before = page.log[0].seq;
  }
  throw new Error("the log paged forever");
}

/* A table of Rob, Maya and an AI, played until its history is well past what the room keeps in its own record. */
async function longTable(tableId) {
  const storage = memoryStorage(), t = tableOn(storage, {cards, random});
  await t.create({tableId, host: ROB, hostName: "Rob", seats: [{kind: "human", name: "Maya"}, {kind: "ai", name: "Bot"}]});
  await t.join(MAYA, (await t.invite(ROB, 1, now)).code, now);
  await t.deck(ROB, 0, deck(`${tableId}r`), now); await t.deck(MAYA, 1, deck(`${tableId}m`), now); await t.deck(ROB, 2, deck(`${tableId}c`), now);
  await t.ready(ROB, true, now); await t.ready(MAYA, true, now);
  await t.start(ROB, now);
  const matchId = await t.tick(now + 10000);
  const room = await t.currentRoom(), people = answerer(tableId);
  const total = async () => (await room.historyBefore({limit: 1})).before;
  for (let i = 0; i < 20000 && room.waitingOn && await total() < HISTORY_TAIL + 2 * HISTORY_SEGMENT + 50; i += 1) {
    const who = room.waitingOn, v = room.view(who);
    await room.act(who, {actionId: randomUUID(), revision: v.revision, ...people(v.decision)});
  }
  return {t, storage, matchId, room, total: await total()};
}

/* 1. ONE LONG GAME, ENDED: THE PLAIN LOG STOPS SHORT; THE PAGED LOG IS THE WHOLE GAME. */
const {t, storage, matchId, room, total} = await longTable("longlog01");
ok(total > HISTORY_TAIL + 2 * HISTORY_SEGMENT, `the game ran to ${total} lines, past the ${HISTORY_TAIL + HISTORY_SEGMENT} the room's own record can hold`);
const held = JSON.parse(await storage.get(`room/${matchId}`)).history.length;
ok(held < total, `the room's record holds only its newest ${held} of them; the rest are sealed pages`);
await t.endGame(ROB, now + 20000);
eq((await t.view(ROB)).phase, "rematch", "the game is over and the table is on Play again, where no socket opens");
/* What the log must match: every line the room itself reads, its ending line included, seq 0 to the last. */
const finished = await openRoom({storage, matchId, cards});
const last = (await finished.historyBefore({limit: 1})).before;
const truth = [];
for (let before = last; before > 0;) {const p = await finished.historyBefore({before, limit: 200}); truth.unshift(...p.lines); before = p.lines[0].seq;}
eq(truth.map((l) => l.seq), Array.from({length: last}, (_, i) => i), `(the finished game, reopened from storage, reads every line, seq 0 to ${last - 1}: what the log must match)`);

const plain = await t.lounge.log({email: ROB});
eq([plain.match, plain.matches], [matchId, [matchId]], "the plain log names the game it read and the table's games");
ok(!plain.log.some((l) => /^Turn 1\b/.test(l.text)), "and, as before, it does not reach the first turn: the defect Rob hit");
ok(plain.log.some((l) => l.text === truth.at(-1).text), "it is the newest game's tail, as the Pre-lobby's Game log has always read it");
eq(Object.keys(plain).sort(), ["chat", "log", "match", "matches"], "asked with nothing, it carries no page fields");

const read = (who) => (q) => t.lounge.log(who, q);
const whole = await wholeLog(read({email: ROB}), matchId);
eq(whole.lines.map((l) => l.seq), truth.map((l) => l.seq), `paged by match, the log is every line, seq 0 to ${last - 1}, none twice and none missing`);
eq(whole.lines.map((l) => [l.turn, l.text]), truth.map((l) => [l.turn, l.text]), "the same turns and words the room holds, sealed pages included");
ok(/^Turn 1\b/.test(whole.lines.find((l) => l.kind === "turn")?.text ?? ""), "and it begins at the first turn");
eq(whole.first, 0, "the answer says where the game begins, so a client knows it has it all");
ok(whole.lines.every((l) => l.at === null && typeof l.kind === "string"), "each line in the log's own shape: {at, turn, seq, text, kind}");
const newest = await t.lounge.log({email: ROB}, {limit: 5});
eq([newest.match, newest.log.map((l) => l.seq), newest.before], [matchId, truth.slice(-5).map((l) => l.seq), last], "with no match named, a page is the latest game's, newest lines first asked");
eq((await t.lounge.log({email: EVE, admin: true}, {match: matchId, before: 3})).log.map((l) => l.seq), [0, 1, 2], "CrankMagic's owner reads it too");

/* 2. WHO, AND WHAT IS REFUSED. */
await refuses(t.lounge.log({email: MAYA}, {match: matchId}), 403, /^Only the host or CrankMagic's owner can read the table's log\.$/, "a guest at the table does not read the host's log");
await refuses(t.lounge.log({email: EVE}, {match: matchId}), 403, null, "nor does anyone else");
await refuses(t.lounge.log({email: ROB}, {match: "longlog01g9"}), 404, /^There is no such game at this table\.$/, "a game this table did not play is not found");
await refuses(t.lounge.log({email: ROB}, {match: "othertable1g1"}), 404, /no such game/, "nor another table's");
await refuses(t.lounge.log({email: ROB}, {match: matchId, before: "ten"}), 400, /^Ask for the lines before a line number/, "a `before` that is not a number is refused, saying what to send");
await refuses(t.lounge.log({email: ROB}, {match: matchId, before: -1}), 400, /line number/, "nor a negative one");
await refuses(t.lounge.log({email: ROB}, {match: matchId, limit: 2.5}), 400, /^Ask for a whole number of lines\.$/, "a `limit` is a whole number");
eq((await t.lounge.log({email: ROB}, {match: matchId, limit: 999})).log.length, 200, "and at most 200 lines a page, whatever is asked");
const emptyStorage = memoryStorage(), fresh = tableOn(emptyStorage, {cards, random});
await fresh.create({tableId: "nogames01", host: ROB, hostName: "Rob", seats: [{kind: "ai", name: "Bot"}]});
eq([(await fresh.lounge.log({email: ROB})).match, (await fresh.lounge.log({email: ROB})).matches], [null, []], "a table that has played nothing names no game");
await refuses(fresh.lounge.log({email: ROB}, {limit: 10}), 404, /no such game/, "and has no game to page");

/* 3. A REMATCH: THE NEW GAME IS THE PLAIN LOG'S; THE PAST ONE IS STILL WHOLE BY ITS ID. */
{
  const endedAt = now + 20000;
  await t.rematch(ROB, true, endedAt + 1000); await t.rematch(MAYA, true, endedAt + 2000);
  const second = await t.tick(endedAt + 2000 + 10000);
  ok(typeof second === "string" && second !== matchId, `the next game launches (${second})`);
  const now2 = await t.lounge.log({email: ROB});
  eq([now2.match, now2.matches], [second, [matchId, second]], "the plain log is the new game's, and names both");
  const again = await wholeLog(read({email: ROB}), matchId, 150);
  eq(again.lines.map((l) => [l.seq, l.text]), truth.map((l) => [l.seq, l.text]), "and the past game is read whole by its id, with the next one being played");
  const live = await t.currentRoom(), liveTotal = (await live.historyBefore({limit: 1})).before;
  eq((await t.lounge.log({email: ROB}, {match: second})).log.at(-1).seq, liveTotal - 1, "the game being played is read from the live room, up to its newest line");
}

/* 4. THE TABLE OBJECT'S ROUTE. */
function objectCtx() {
  const map = new Map();
  return {storage: {get: async (k) => map.get(k), put: async (k, v) => {map.set(k, v);}, delete: async (k) => map.delete(k),
    list: async ({prefix}) => new Map([...map].filter(([k]) => k.startsWith(prefix)).sort()), setAlarm: async () => {}, deleteAlarm: async () => {}},
  acceptWebSocket: () => {}, getWebSockets: () => [], getTags: () => []};
}
{
  const table = new GameTable(objectCtx(), {}, {cards, random, now: () => now});
  const call = async (method, path, email, body) => {
    const r = await table.fetch(new Request(`https://table.internal${path}`, {method, headers: {"content-type": "application/json", "x-crankmagic-email": email}, ...(body !== undefined ? {body: JSON.stringify(body)} : {})}));
    return {status: r.status, json: await r.json()};
  };
  await call("POST", "/table/create", ROB, {tableId: "objlog0001", hostName: "Rob", seats: [{kind: "ai"}]});
  await call("POST", "/table/deck", ROB, {seatId: 0, deck: deck("or")}); await call("POST", "/table/deck", ROB, {seatId: 1, deck: deck("oc")});
  await call("POST", "/table/ready", ROB, {ready: true}); await call("POST", "/table/start", ROB);
  now += 10000; await table.alarm();
  await call("POST", "/table/end", ROB);
  const got = await call("GET", "/table/log?match=objlog0001g1&before=2&limit=1", ROB);
  eq([got.status, got.json.match, got.json.log.map((l) => l.seq), got.json.before, got.json.first], [200, "objlog0001g1", [1], 2, 0], "GET /table/log?match&before&limit answers one page of that game, the numbers read as numbers");
  const bare = await call("GET", "/table/log", ROB);
  eq([bare.status, bare.json.match, "before" in bare.json], [200, "objlog0001g1", false], "with no query, the log as it always was");
  const bad = await call("GET", "/table/log?match=objlog0001g1&before=x1", ROB);
  eq([bad.status, /line number/.test(bad.json.error)], [400, true], "a `before` that is not digits reaches the room and is refused there, saying why");
  eq((await call("GET", "/table/log?match=objlog0001g7", ROB)).status, 404, "a game the table did not play is not found");
  eq((await call("GET", "/table/log?match=objlog0001g1", EVE)).status, 403, "and no one but the host or the owner reads it");
}

/* 5. THE FRONT DOOR. */
{
  const seen = [];
  const TABLES = {idFromName: (n) => n, get: () => ({fetch: async (r) => {seen.push([r.method, new URL(r.url).pathname + new URL(r.url).search, r.headers.get("x-crankmagic-email")]); return new Response("{}");}})};
  const who = {email: ROB};
  const go = (method, path) => tables(new Request(`https://crankmagic.test${path}`, {method}), {TABLES}, who);
  await go("GET", "/api/tables/tablealpha1/log");
  eq(seen.at(-1), ["GET", "/table/log", ROB], "GET /api/tables/:id/log with nothing asked reaches the table as it always did");
  await go("GET", "/api/tables/tablealpha1/log?match=tablealpha1g2&before=150&limit=100");
  eq(seen.at(-1), ["GET", "/table/log?match=tablealpha1g2&before=150&limit=100", ROB], "with a match and the numbers, they are forwarded as asked");
  await go("GET", "/api/tables/tablealpha1/log?before=0&junk=1");
  eq(seen.at(-1)[1], "/table/log?before=0", "anything else in the query is left behind");
  const n = seen.length;
  const badMatch = await go("GET", "/api/tables/tablealpha1/log?match=../../x");
  eq([badMatch.status, seen.length], [404, n], "a match not in its own shape is refused at the door, not read as the newest game");
  const badBefore = await go("GET", "/api/tables/tablealpha1/log?before=-3");
  eq([badBefore.status, /line number/.test((await badBefore.json()).error), seen.length], [400, true, n], "a `before` that is not digits is refused at the door, saying why");
  const badLimit = await go("GET", "/api/tables/tablealpha1/log?limit=lots");
  eq([badLimit.status, seen.length], [400, n], "and so is such a `limit`");
}

console.log(`table-log-history: ${checks} checks passed — a finished game's whole log, page by page by match, from its first turn: after the game is over and after a rematch, through the table's route and the front door; the plain log unchanged; the host and the owner only.`);
