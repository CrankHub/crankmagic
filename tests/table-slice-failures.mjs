/* AN AI SLICE THAT FAILS DOES NOT DROP THE TABLE (ROB-575; Rob, 2026-12-03: "When it starts lagging like this, I often get
 * kicked out of game and told it was a cloud problem"). cloud/game-room.mjs, GameTable `playOn` and `schedule`;
 * game/room/table.mjs `forgetRoom`; game/room/room.mjs `halt`; cloud/worker.mjs `serve`; tools/release-pages.mjs TABLE_CPU_MS
 * (tests/release-pages.mjs holds the CPU allowance itself).
 *
 *   Caught     a slice that throws is caught by the table's alarm, which goes on with the table's own clocks; the room in
 *              memory is let go (what the slice changed was never saved) and reopened from storage.
 *   Waits      the next try is not at once: the alarm is set for after a wait that doubles, and an alarm before then does not
 *              play on.
 *   Smaller    the next try plays a smaller slice; once one plays on, the whole slice again, and the failures forgotten.
 *   Told       at the second failure in a row every seat is told, in the board's notice; at the sixth the AI seats stop
 *              (room.halt), the history says why, and End game -- refused while they play on -- is open.
 *   Platform   an alarm the platform runs again (its retryCount: the object reset mid-slice, its CPU spent) is played in a
 *              smaller slice from the first try.
 *   Words      a table's call that throws is "the game table", never "the cloud library"; the library keeps its own words.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {basicCards} from "../game/room/room.mjs";
import {createRng} from "../game/engine/rng.mjs";
import {randomLegalPilot} from "../game/engine/pilots/random-legal.mjs";
import {GameTable, SLICE_STEPS, FAILED_SLICE_STEPS, SLICE_RETRY_MS, TELL_AFTER, HALT_AFTER} from "../cloud/game-room.mjs";
import {serve} from "../cloud/worker.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

const DEFS = new Map();
const def = (name, d) => {DEFS.set(name, d); return name;};
const cards = (name) => DEFS.get(name) ?? basicCards(name);
const FOREST = {types: ["Land"], abilities: [{id: "t-g", kind: "mana", tapSelf: true, produces: {G: 1}}]};
const deck = (tag) => ({commander: [def(`General ${tag}`, {types: ["Creature"], supertypes: ["Legendary"], power: 3, toughness: 3, manaCost: "{2}{G}"})],
  cards: [...Array.from({length: 38}, () => def(`Grove ${tag}`, FOREST)), ...Array.from({length: 61}, (_, i) => def(`Bear ${tag}-${i}`, {types: ["Creature"], power: 2, toughness: 2, manaCost: "{1}{G}"}))]});
const answerer = (seed) => {const p = randomLegalPilot(createRng(seed)); return (d) => {const a = p.answer(d); return {kind: "answer", choiceId: d.id, ...(a.indices ? {indices: a.indices} : {}), ...(a.amounts ? {amounts: a.amounts} : {})};};};
const SLICE = 25;
/* The table logs each failure for the operator (wrangler tail); the suite keeps those lines to read, not print. */
const logged = [];
console.error = (line) => {logged.push(line);};

/* The table's object, with its slices made to fail on demand: `failing` the next resumes that throw. */
class Flaky extends GameTable {
  constructor(...args) {super(...args); this.failing = 0; this.resumed = 0; this.thrown = 0;}
  async load() {
    const room = await super.load();
    if (!room) return room;
    const self = this;
    return new Proxy(room, {get(target, key) {
      if (key === "resume") return async () => {
        if (self.failing > 0) {self.failing -= 1; self.thrown += 1; throw new TypeError("a slice that broke");}
        self.resumed += 1;
        return target.resume();
      };
      const value = target[key];
      return typeof value === "function" ? value.bind(target) : value;
    }});
  }
}

const ROB = "rob@example.com";
async function aTable(name) {
  const map = new Map(), sockets = [], alarms = [];
  let seq = 0;
  const clock = {now: Date.parse("2026-12-03T12:00:00Z")};
  const random = (n) => {seq += 1; return new Uint8Array(n).map((_, i) => (seq * 13 + i * 5) % 256);};
  const ctx = {storage: {get: async (k) => map.get(k), put: async (k, v) => {map.set(k, v);}, delete: async (k) => map.delete(k),
    list: async ({prefix}) => new Map([...map].filter(([k]) => k.startsWith(prefix)).sort()), setAlarm: async (t) => {alarms.push(t);}, deleteAlarm: async () => {alarms.push(null);}},
  acceptWebSocket: (s, tags) => {s.tags = tags; sockets.push(s);}, getWebSockets: () => sockets, getTags: (s) => s.tags};
  const object = new Flaky(ctx, {}, {cards, random, now: () => clock.now, slice: SLICE});
  const steps = [];
  const forget = object.table.forgetRoom;
  object.table.forgetRoom = (options = {}) => {steps.push(options.steps ?? null); return forget(options);};
  const call = async (path, body) => {
    const r = await object.fetch(new Request(`https://table.internal${path}`, {method: body === undefined ? "GET" : "POST", headers: {"content-type": "application/json", "x-crankmagic-email": ROB}, ...(body !== undefined ? {body: JSON.stringify(body)} : {})}));
    return {status: r.status, json: await r.json()};
  };
  await call("/table/create", {tableId: name, hostName: "Rob", seats: [{kind: "ai", name: "House"}, {kind: "ai", name: "House 2"}]});
  await call("/table/deck", {seatId: 0, deck: deck(`${name}r`)}); await call("/table/deck", {seatId: 1, deck: deck(`${name}h`)}); await call("/table/deck", {seatId: 2, deck: deck(`${name}i`)});
  await call("/table/ready", {ready: true});
  await call("/table/start", {});
  clock.now += 10000; await object.alarm();
  const rob = {frames: [], send(f) {this.frames.push(JSON.parse(f));}, close() {}};
  await object.load(); object.accept(rob, "s0");
  /* Rob answers until one of his answers leaves the AI seats playing on. */
  const person = answerer(`${name}-person`);
  let room = await object.load();
  for (let guard = 0; guard < 500 && !room.continuing && room.waitingOn === "s0"; guard += 1) {
    const v = room.view("s0");
    await object.webSocketMessage(rob, JSON.stringify({type: "act", actionId: randomUUID(), revision: v.revision, ...person(v.decision)}));
    room = await object.load();
  }
  assert.ok(room.continuing, `${name}: one of Rob's answers leaves the AI seats playing on`);
  return {object, map, alarms, steps, clock, call, rob};
}
const notices = (rob) => rob.frames.filter((f) => f.type === "refused").map((f) => f.error);

/* 1. ONE FAILURE: CAUGHT, A WAIT, A SMALLER SLICE, THEN THE WHOLE SLICE AGAIN. */
{
  const {object, map, alarms, steps, clock, rob} = await aTable("tableslipone");
  const before = await object.load();
  const was = JSON.stringify(before.fingerprint());
  object.failing = 1;
  await object.alarm();
  eq(object.thrown, 1, "the slice threw");
  ok(true, "and the alarm did not: it caught it and went on with the table's own clocks");
  eq(map.get("slice-failures"), {count: 1, retryAt: clock.now + SLICE_RETRY_MS(1)}, "the failure is kept, with when to try again");
  eq(alarms.at(-1), clock.now + SLICE_RETRY_MS(1), `the alarm is set for after the wait (${SLICE_RETRY_MS(1) / 1000} s), not for now`);
  ok(steps.includes(null), "the room in memory was let go");
  const after = await object.load();
  eq(JSON.stringify(after.fingerprint()), was, "and the room reopened from storage is the game as it was saved");
  ok(after.continuing, "the AI seats still have their turns to play");
  eq(notices(rob), [], "one failure is not worth telling anyone about");
  eq([logged.at(-1)?.ops, logged.at(-1)?.failures, logged.at(-1)?.error], ["slice-failed", 1, "TypeError"], "but it is logged, with its count and the kind of error");
  ok(/game-room\.mjs/.test(logged.at(-1)?.at), "and where it was thrown from");
  clock.now += 1000; await object.alarm();
  eq(object.resumed, 0, "an alarm before the wait is over does not play on");
  eq(steps.at(-1), FAILED_SLICE_STEPS[1], `but the room it reopens plays a smaller slice (${FAILED_SLICE_STEPS[1]} steps)`);
  clock.now += SLICE_RETRY_MS(1); await object.alarm();
  eq(object.resumed, 1, "after the wait the next alarm plays on");
  eq([map.has("slice-failures"), steps.at(-1)], [false, SLICE], "and once it has, the failure is forgotten and the whole slice is back");
}

/* 2. A SLICE THAT KEEPS FAILING: THE PLAYERS TOLD, THEN THE AI SEATS STOPPED, AND END GAME OPEN. */
{
  const {object, map, clock, call, rob} = await aTable("tableslipmany");
  object.failing = Infinity;
  for (let n = 1; n < HALT_AFTER; n += 1) {
    await object.alarm();
    eq(map.get("slice-failures")?.count, n, `failure ${n} is counted`);
    eq(notices(rob).length, n >= TELL_AFTER ? 1 : 0, n >= TELL_AFTER ? `from failure ${TELL_AFTER} the seats have been told, once` : `failure ${n} tells no one`);
    clock.now += SLICE_RETRY_MS(n);
  }
  ok(/AI players hit a problem/.test(notices(rob)[0]) && /as it was before their turn/.test(notices(rob)[0]), "what they are told: a problem, a retry, and the game as it was");
  await object.alarm();
  const room = await object.load();
  eq(object.thrown, HALT_AFTER, `the ${HALT_AFTER}th failure in a row`);
  ok(!room.continuing, "stops the AI seats");
  ok(/could not go on from here/.test(room.history.at(-1).text) && /End game in Settings/.test(room.history.at(-1).text), "and the history says so, and how to end the game");
  ok(/could not go on from here/.test(notices(rob).at(-1)), "every seat is told");
  eq(map.has("slice-failures"), false, "the failures are forgotten");
  const ended = await call("/table/end", {});
  eq(ended.status, 200, "End game, refused while the AI seats played on, now ends it");
}

/* 3. THE PLATFORM'S OWN RETRY: THE OBJECT RESET MID-SLICE, SO THE FIRST TRY IS ALREADY SMALLER. */
{
  const {object, steps} = await aTable("tablesliprst");
  await object.alarm({retryCount: 1, isRetry: true});
  eq(steps[0], FAILED_SLICE_STEPS[1], "an alarm the platform runs again reopens the room in a smaller slice before it plays");
  eq(object.resumed, 1, "and plays on at once: the platform has already waited");
  await object.alarm({retryCount: 3, isRetry: true});
  eq(steps.slice(-2), [FAILED_SLICE_STEPS[3], SLICE], `a third retry, smaller still (${FAILED_SLICE_STEPS[3]} step), and the whole slice once it has played`);
  eq(FAILED_SLICE_STEPS[0], SLICE_STEPS, "the ladder starts at the whole slice");
}

/* 4. WHOSE PROBLEM IT WAS, IN THE ERROR'S WORDS. */
{
  const throwing = new Proxy({}, {get(_, key) {if (key === "then") return undefined; throw new Error("the object is gone");}});
  const quiet = {error() {}, log() {}};
  const table = await serve(new Request("https://crankmagic.test/api/tables/tableabc/act", {method: "POST"}), throwing, {}, quiet);
  eq([table.status, (await table.json()).error], [500, "The game table had a problem, and nothing was changed. Try again in a moment."], "a table's call that throws names the table");
  const library = await serve(new Request("https://crankmagic.test/api/library", {method: "GET"}), throwing, {}, quiet);
  eq([library.status, (await library.json()).error], [500, "The cloud library had a problem, and nothing was changed. Try again in a moment."], "the library keeps its own words");
}

console.log(`table-slice-failures: ${checks} checks passed -- an AI slice that fails is caught, retried smaller after a wait, told to the table at the ${TELL_AFTER === 2 ? "second" : `${TELL_AFTER}th`} failure and stopped at failure ${HALT_AFTER} with End game open, a platform retry plays smaller at once, and a table's failure names the table.`);
