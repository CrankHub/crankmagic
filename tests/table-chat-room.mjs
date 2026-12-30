/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE LOBBY'S CHAT CONNECTION, AND WHO IS TYPING (docs/ui-lane/lounge-contract.md §5; Rob, 2026-12-29), through the Worker's real front door
 * and the real table object:
 *   1. before a game is on, each person at a table holds a socket that brings what is said, and nothing else: no view, no action.
 *   2. "typing" reaches the others with the seat's name, at most once a second a person, never the sender, and is kept nowhere.
 *   3. only people who may read the table hear it: a stranger is refused, and someone removed from a private table hears no more.
 *   4. a lobby socket is not a seat: open as the game starts it is sent no view, and its closing drops nobody.
 * Run: node tests/table-chat-room.mjs */
import {world, socket, running, ok, eq, count, everyString, ROB, MAYA, SAM, EVE} from "./helpers/lounge-harness.mjs";

const w = await world({db: true});
const T = (id, tail = "") => `/api/tables/${id}${tail}`;
const headers = {upgrade: "websocket", origin: "https://crankmagic.test"};
const connect = async (id, as, how = "?lobby=1") => {
  const table = w.env.TABLES.get(id), s = Object.assign(socket(), {serializeAttachment(v) {this.kept = structuredClone(v);}, deserializeAttachment() {return this.kept ?? null;}}), pair = table.socketPair;
  table.socketPair = () => [{client: true}, s];
  const r = await w.call("GET", T(id, `/connect${how}`), {as, headers});
  table.socketPair = pair;
  const ctx = w.contexts.get(id);
  if (!ctx.prunes) {ctx.prunes = true; const all = ctx.getWebSockets; ctx.getWebSockets = () => all().filter((x) => !x.closed);}
  return {status: r.status, s, of: (type) => s.frames.filter((f) => f.type === type)};
};
const types = (id, c, on) => w.objects.get(id).webSocketMessage(c.s, JSON.stringify({type: "typing", on}));
const say = (id, as, text) => w.call("POST", T(id, "/chat"), {as, body: {text}});

const g = await running(w, MAYA, {privacy: "private", people: [{name: "Sam", email: SAM}]}), id = g.id;
/* 1 */
const maya = await connect(id, MAYA), sam = await connect(id, SAM);
eq([maya.status, sam.status], [200, 200], "both people in a lobby connect before any game is on");
await say(id, SAM, "hi Maya");
eq(maya.of("chat").map((f) => [f.message.name, f.message.text]), [["Sam", "hi Maya"]], "what one says reaches the other at once, under their name");
eq([...new Set([...maya.s.frames, ...sam.s.frames].map((f) => f.type))].sort(), ["chat", "chat-open"], "and nothing else is sent on it");
await w.objects.get(id).webSocketMessage(sam.s, JSON.stringify({type: "act", actionId: "x", option: 0}));
eq(sam.of("refused").length, 1, "an action sent on it is refused");
/* 2 */
w.clock.t += 5000;
await types(id, sam, true);
eq(maya.of("typing").map(({seatId, name, on}) => [seatId, name, on]), [[1, "Sam", true]], "typing is told with the seat and its name");
eq(sam.of("typing").length, 0, "and not to the one typing");
for (let i = 0; i < 20; i += 1) {await types(id, sam, false); await types(id, sam, true);}
eq(maya.of("typing").length, 2, "a page that says it over and over is passed on once a second: the one stop, no second start");
w.clock.t += 1100; await types(id, sam, true); await types(id, sam, false);
eq(maya.of("typing").slice(-2).map((f) => f.on), [true, false], "a second later it is told again, and that it stopped");
eq([...w.contexts.get(id).map.values()].some((v) => /typing/.test(typeof v === "string" ? v : JSON.stringify(v))), false, "who is typing is kept nowhere");
ok(![...everyString([maya.s.frames, sam.s.frames])].some((x) => x.includes("@")), "no address is in any frame");
/* 3 */
eq((await connect(id, EVE)).status, 403, "a stranger to a private table is refused");
const heard = sam.s.frames.length;
for (const as of [MAYA, SAM]) await w.call("POST", T(id, "/ready"), {as, body: {ready: false}});   /* the seats change only while nobody is ready */
eq((await w.call("POST", T(id, "/seat"), {as: MAYA, body: {op: "remove", seatId: 1}})).status, 200, "the host removes Sam");
w.clock.t += 5000; await say(id, MAYA, "just us now");
eq([sam.s.frames.length, sam.s.closed], [heard, true], "someone removed from a private table hears no more, and their line is closed");
const open = await running(w, MAYA, {privacy: "public"}), eve = await connect(open.id, EVE), host = await connect(open.id, MAYA);
await types(open.id, eve, true);
eq([eve.status, host.of("typing").length], [200, 0], "someone looking in on a public lobby reads it, and is never shown as typing: they may not write");
const five = []; for (let i = 0; i < 6; i += 1) five.push(await connect(open.id, EVE));
eq(five.filter((c) => !c.s.closed).length <= 4, true, "one person holds four lobby lines at most");
/* 4 */
const play = await running(w, MAYA, {people: [{name: "Sam", email: SAM}]});
const lobby = await connect(play.id, SAM);
await play.start();
const seat = await connect(play.id, MAYA, ""), samSeat = await connect(play.id, SAM, "");
eq(seat.of("view").length > 0, true, "the game is on, and a seat's own connection has its view");
await w.objects.get(play.id).broadcast(w.objects.get(play.id).wake("test"));
eq(lobby.of("view").length, 0, "a lobby line still open is sent no view of the game");
lobby.s.closed = true; await w.objects.get(play.id).webSocketClose(lobby.s, 1001);
eq((await w.call("GET", T(play.id), {as: MAYA})).json.table.away, [], "and its closing marks nobody as dropped");
eq([seat.of("away").length, samSeat.of("away").length], [0, 0], "and tells nobody that someone left");
w.clock.t += 5000; await types(play.id, samSeat, true);
eq(seat.of("typing").map((f) => f.name), ["Sam"], "at the table, typing goes over the seat's own connection");
const watching = await connect(play.id, ROB, "?watch=1");
w.clock.t += 5000; await types(play.id, watching, true);
eq(/^Watching: /.test(seat.of("typing").at(-1).name), true, "the owner, watching, may write, so is shown typing as a watcher");
console.log(`table-chat-room: ${count()} checks passed — the lobby's chat connection (what is said and who is typing, never a view or an action), typing passed on once a second and kept nowhere, only to people who may read the table, and no seat dropped by it.`);
