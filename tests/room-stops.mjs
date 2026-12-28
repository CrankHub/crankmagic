/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHEN THE TABLE STOPS FOR A PERSON (Linear ROB-733; the December 28 real-board playtest, findings B5, B6 and B7), on the
 * flags a real table sets: read off a match a real GameTable launched, never listed here.
 *
 *   1. B6, `stopForYou`: another player's spell or ability aimed at Rob, a permanent of his or a spell of his asks him before
 *      it resolves, yielding or not, response or not. The three the playtest missed by name -- Hard-Hitting Question at Teysa
 *      Karlov, Journey to Nowhere at Solemn Simulacrum, Oblivion Ring at Tekuthal -- and four that stopped then. An attack on
 *      him asks him too, before damage; one at someone else does not.
 *   2. B5, `yieldRound`: one yield passes every opponent's turn until his own begins; it still asks for what 1 says and for a
 *      spell he could answer, not for an upkeep with nothing on the stack; Stop yielding works; a decision the rules ask is his.
 *   3. B7, `mainStays`: in his own main phase the turn waits for him: a land played and nothing else castable does not move
 *      it on. A second main phase he has nothing to do in still passes by itself (plan-to-done 2026-09-30, item 11).
 *   4. Each is kept with the match: reopened and replayed it is the same game, and a match launched before plays as it did.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, openRoom} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {GameTable, tableCards} from "../cloud/game-room.mjs";

let checks = 0;
const failed = [];
const ok = (c, m) => {checks += 1; if (!c) {failed.push(m); console.log(`  FAIL ${m}`);} else if (process.env.DEBUG) console.log(`  ok   ${m}`);};
const eq = (a, b, m) => {let same = true; try {assert.deepEqual(a, b);} catch {same = false;} ok(same, same ? m : `${m} -- got ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);};

async function tableFlags() {
  let clock = Date.parse("2026-12-28T12:00:00Z");
  const map = new Map();
  const ctx = {storage: {get: async (k) => map.get(k), put: async (k, v) => {map.set(k, v);}, delete: async (k) => map.delete(k),
    list: async ({prefix}) => new Map([...map].filter(([k]) => k.startsWith(prefix)).sort()), setAlarm: async () => {}, deleteAlarm: async () => {}},
  acceptWebSocket: () => {}, getWebSockets: () => [], getTags: () => []};
  const table = new GameTable(ctx, {}, {cards: tableCards, now: () => clock});
  const call = async (p, body) => {
    const r = await table.fetch(new Request(`https://table.internal${p}`, {method: "POST", headers: {"content-type": "application/json", "x-crankmagic-email": "rob@example.com"}, body: JSON.stringify(body)}));
    assert.ok(r.status < 300, `${p}: ${r.status} ${await r.clone().text()}`);
  };
  await call("/table/create", {tableId: "stopsflags1", hostName: "Rob", seats: [{kind: "ai", name: "Maya"}]});
  for (const seatId of [0, 1]) await call("/table/deck", {seatId, deck: {name: "Deck", commander: ["Teysa Karlov"], cards: Array(40).fill("Plains")}});
  await call("/table/ready", {ready: true}); await call("/table/start", {});
  clock += 10000; await table.alarm();
  const {seats: _seats, startingLife: _life, ...flags} = JSON.parse(map.get("match/stopsflags1g1/meta")).pod;
  return flags;
}
const FLAGS = await tableFlags();
const KEYS = ["stopForYou", "yieldRound", "mainStays"];
const BEFORE = Object.fromEntries(Object.entries(FLAGS).filter(([k]) => !KEYS.includes(k)));
ok(FLAGS.askAimed && FLAGS.passStack && FLAGS.yieldTurn && FLAGS.passEmpty, "the flags are a real table's");

const BIG = {types: ["Creature"], power: 5, toughness: 5, manaCost: "{1}{G}", colors: ["G"]};
const cards = (name) => (name === "Test Bear" ? BIG : tableCards(name));
const fill = (names, n = 60) => Array.from({length: n}, (_, i) => names[i % names.length]);
const person = (seatId, name, names) => ({seatId, name, pilot: "human", commander: [], cards: fill(names)});
const ask = (room) => (room.waitingOn ? room.view(room.waitingOn) : null);
const act = (room, v, indices) => room.act(v.seatId, {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id, indices: [indices].flat()});
const option = (v, test) => (v.decision.options || []).find(test);
const isPriority = (v) => v?.decision?.kind === "priority";
const field = (v, seat) => v.state.players[seat].zones.Battlefield.cards;
const own = (v) => v.state.turnPlayerId === v.seat;
const names = (o) => `${o.label ?? ""} ${o.name ?? ""} ${o.card ?? ""} ${o.detail ?? ""}`;
/* Each person plays lands, casts what `casts` allows them now, aims at `target` whenever a choice offers it, never blocks. */
function policy(v, {casts, target, attack}) {
  const d = v.decision;
  if (d.kind === "priority") {
    const land = own(v) && /^MAIN/.test(v.state.phase) && option(v, (o) => o.act === "play-land");
    if (land) return land.index;
    if (!v.state.stack.length && own(v) && /^MAIN/.test(v.state.phase)) for (const name of casts(v)) {
      const spell = (target && option(v, (o) => o.act === "cast" && String(o.label).includes(name) && names(o).includes(target) && name !== target)) || option(v, (o) => o.act === "cast" && String(o.label).includes(name));
      if (spell) return spell.index;
    }
    return option(v, (o) => o.act === "pass").index;
  }
  if (d.id.startsWith("declare-attackers")) {
    if (!attack?.(v)) return [];
    const seen = new Set();
    return d.options.filter((o) => attack(v, o) && !seen.has(o.cardId) && seen.add(o.cardId)).map((o) => o.index);
  }
  const aimedOption = target && option(v, (o) => names(o).includes(target));
  if (d.mode === "many") return aimedOption && d.max > 0 ? [aimedOption.index, ...d.options.filter((o) => o.index !== aimedOption.index).slice(0, Math.max(0, (d.min ?? 0) - 1)).map((o) => o.index)] : d.options.slice(0, d.min).map((o) => o.index);
  return aimedOption ? aimedOption.index : 0;
}
async function until(room, stop, how, before = async () => {}, limit = 3000) {
  for (let n = 0; n < limit; n += 1) {
    await before(room);
    const v = ask(room);
    if (!v) return null;
    if (stop(v)) return v;
    try {await act(room, v, policy(v, how));}
    catch (error) {throw new Error(`${v.seatId} ${v.decision.id} "${v.decision.title}" ${JSON.stringify((v.decision.options || []).slice(0, 5).map((o) => o.label))}: ${error.message}`);}
  }
  throw new Error("the game did not get there");
}

/* ---- 1. B6: AIMED AT SOMETHING OF ROB'S ---- */
async function aimed({id, rob, maya, builds, needs = [], source, target, yielding, flags = FLAGS}) {
  const storage = memoryStorage(), matchId = `stops-${id}`;
  const room = await startRoom({storage, matchId, cards, pod: {seats: [person("rob", "Rob", rob), person("maya", "Maya", maya)], ...flags}, seed: `stops-${id}`});
  const has = (v, seat, name) => field(v, seat).some((c) => c.name === name);
  let cast = false;
  const how = {target, casts: (v) => (v.seatId === "rob" ? builds.filter((b) => !has(v, v.seat, b)) : [...needs.filter((b) => !has(v, v.seat, b)), ...(has(v, 1 - v.seat, target) ? [source] : [])])};
  const over = (v) => isPriority(v) && v.seatId === "rob" && v.state.stack.length > 0 && v.state.stack.some((e) => e.playerId !== v.seat && JSON.stringify(e.aimed ?? e.aimedModes ?? "").includes(target));
  const before = async (r) => {if (yielding && r.view("rob").mayYield) await r.yieldTurn("rob", {on: true});};
  /* `went`: the source left the stack without Rob asked (the target gone, or the turn after it was cast). */
  const v = await until(room, (x) => {
    if (over(x)) return true;
    if (x.state.stack.some((e) => e.name === source)) cast = true;
    if ((room.history ?? []).some((l) => l.text.includes(source))) cast = true;
    return cast && x.seatId === "rob" && own(x);
  }, how, before);
  return {asked: v && over(v) ? v : null, cast, room, storage, matchId};
}
const CASES = [
  {id: "question", rob: ["Plains", "Swamp", "Plains", "Swamp", "Teysa Karlov", "Viscera Seer"], maya: ["Forest", "Llanowar Elves", "Forest", "Hard-Hitting Question"], builds: ["Viscera Seer", "Teysa Karlov"], needs: ["Llanowar Elves"], source: "Hard-Hitting Question", target: "Teysa Karlov", missed: true},
  {id: "journey", rob: ["Mountain", "Mountain", "Solemn Simulacrum"], maya: ["Plains", "Plains", "Journey to Nowhere"], builds: ["Solemn Simulacrum"], source: "Journey to Nowhere", target: "Solemn Simulacrum", missed: true},
  {id: "ring", rob: ["Island", "Island", "Tekuthal, Inquiry Dominus", "Opt"], maya: ["Plains", "Plains", "Oblivion Ring"], builds: ["Tekuthal, Inquiry Dominus"], source: "Oblivion Ring", target: "Tekuthal, Inquiry Dominus", missed: true},
  {id: "deputy", rob: ["Island", "Island", "Mind Stone"], maya: ["Plains", "Island", "Deputy of Detention"], builds: ["Mind Stone"], source: "Deputy of Detention", target: "Mind Stone"},
  {id: "swords", rob: ["Mountain", "Mountain", "Solemn Simulacrum"], maya: ["Plains", "Plains", "Swords to Plowshares"], builds: ["Solemn Simulacrum"], source: "Swords to Plowshares", target: "Solemn Simulacrum"},
  {id: "mortify", rob: ["Mountain", "Mountain", "Solemn Simulacrum"], maya: ["Plains", "Swamp", "Mortify"], builds: ["Solemn Simulacrum"], source: "Mortify", target: "Solemn Simulacrum"},
  {id: "warp", rob: ["Island", "Island", "Mind Stone"], maya: ["Mountain", "Mountain", "Chaos Warp"], builds: ["Mind Stone"], source: "Chaos Warp", target: "Mind Stone"},
];
for (const c of CASES) for (const yielding of [false, true]) {
  const run = await aimed({...c, id: `${c.id}-${yielding}`, yielding});
  ok(run.cast || run.asked, `1. ${c.source} was cast at ${c.target}${yielding ? ", Rob yielding" : ""}`);
  ok(run.asked, `1. ${c.source} ⤳ ${c.target}: Rob is asked before it resolves${yielding ? ", yielding" : ""}${c.missed ? " (missed on December 28)" : ""}`);
  if (run.asked && yielding) ok(run.room.view("rob").yielding === true, `and he is still yielding after it (${c.source})`);
}

/* AN ATTACK. Maya's creatures at Rob, or at Luke. Rob has no creature to block with and nothing to respond with. */
const table3 = (id, rob, flags = FLAGS, others = [["Forest", "Test Bear"], ["Forest", "Test Bear"]]) => {
  const storage = memoryStorage(), matchId = `stops-${id}`;
  return startRoom({storage, matchId, cards, seed: `stops-${id}`, pod: {seats: [person("rob", "Rob", rob), person("maya", "Maya", others[0]), person("luke", "Luke", others[1])], ...flags}})
    .then((room) => ({room, storage, matchId}));
};
const attackSeen = (v) => isPriority(v) && v.seatId === "rob" && v.state.phase === "COMBAT_DECLARE_ATTACKERS";
const at = (seat) => (v, o) => v.seatId === "maya" && (!o || o.defender === seat || o.defenderId === seat || names(o).includes(["Rob", "Maya", "Luke"][seat]));
for (const yielding of [false, true]) {
  const t = await table3(`attack-${yielding}`, ["Plains"]);
  const before = async (r) => {if (yielding && r.view("rob").mayYield) await r.yieldTurn("rob", {on: true});};
  const how = {casts: () => ["Test Bear"], attack: at(0)};
  const v = await until(t.room, (x) => attackSeen(x) || x.state.turn > 9, how, before);
  ok(attackSeen(v) && v.state.combat.attacks.some((a) => a.defender === 0), `1. attacked with no creature to block with and no response: Rob is asked once attackers are declared${yielding ? ", yielding" : ""}`);
  if (attackSeen(v)) {
    await act(t.room, v, option(v, (o) => o.act === "pass").index);
    ok(!(ask(t.room)?.seatId === "rob" && ask(t.room)?.state.phase.startsWith("COMBAT")), "and once: his pass lets the attack go on");
    ok((await replayMatch({storage: t.storage, matchId: t.matchId, cards})).same, "and the match replays identically");
  }
}
{
  const t = await table3("attack-luke", ["Plains"]);
  let attacks = 0;
  const v = await until(t.room, (x) => {if (x.state.combat?.attacks?.length) attacks += 1; return attackSeen(x) || x.state.turn > 9;}, {casts: () => ["Test Bear"], attack: at(2)});
  ok(attacks > 0 && !attackSeen(v), "1. an attack on Luke does not ask Rob, who has nothing to do about it");
  const b = await table3("attack-block", ["Forest", "Test Bear"]);
  const seen = [];
  await until(b.room, (x) => {if (x.seatId === "rob" && x.state.combat?.attacks?.length) seen.push(x.decision.id.split(":")[0]); return x.state.turn > 9;},
    {casts: () => ["Test Bear"], attack: at(0)});
  ok(seen.includes("declare-blockers") && !seen.includes("priority"), `1. with a creature that can block and no response, Declare blockers is the one stop (${[...new Set(seen)].join(", ")})`);
}

/* ---- 2. B5: YIELD UNTIL MY TURN ---- */
{
  /* A mana rock untapped and an instant in hand: each opponent's upkeep would ask him. No attack, nothing aimed at him. */
  const rob = ["Island", "Island", "Mind Stone", "Opt"], how = {casts: (v) => (v.seatId === "rob" ? ["Mind Stone"] : [])};
  const start = (x) => x.seatId === "rob" && isPriority(x) && !own(x) && x.state.turn >= 8 && x.state.turn % 3 === 2 && x.state.phase === "UPKEEP";
  const t = await table3("round", rob, FLAGS, [["Forest"], ["Forest"]]);
  let v = await until(t.room, start, how);
  eq([v.mayYield, v.yieldUntil], [true, "your-turn"], "2. asked in Maya's empty upkeep, Rob may yield, and the view says until when");
  const from = v.state.turn;
  await t.room.yieldTurn("rob", {on: true});
  eq([t.room.view("rob").yielding, t.room.view("rob").yieldUntil, t.room.view("maya").yielding, t.room.view("maya").yieldUntil], [true, "your-turn", undefined, undefined], "yielding, said to him alone");
  const reopened = await openRoom({storage: t.storage, matchId: t.matchId, cards});
  eq(reopened.view("rob").yielding, true, "reopened from storage, he is still yielding");
  const between = [];
  v = await until(reopened, (x) => {if (x.seatId === "rob") {if (own(x)) return true; between.push(x.decision.id);} return false;}, how);
  eq([between, v.state.turn], [[], from + 2], "one press passed both opponents' turns: he is asked next in his own");
  eq([v.yielding, v.mayYield, v.yieldUntil], [undefined, undefined, undefined], "and the yield is over");
  v = await until(reopened, (x) => x.seatId === "rob" && !own(x), how);
  eq([v.state.turn, v.mayYield], [from + 3, true], "it does not carry into the next round: Maya's next upkeep asks him");
  /* Stop yielding, part way. */
  await reopened.yieldTurn("rob", {on: true});
  await until(reopened, (x) => x.state.turn === from + 4, how);
  await reopened.yieldTurn("rob", {on: false});
  v = await until(reopened, (x) => x.seatId === "rob", how);
  ok(!own(v) && v.state.turn === from + 4, "Stop yielding in Luke's turn: asked again in it");
  await assert.rejects((async () => {const mine = await until(reopened, (x) => x.seatId === "rob" && own(x), how); assert.ok(mine); await reopened.yieldTurn("rob", {on: true});})(), (e) => e.status === 409 && /your own turn/.test(e.message));
  ok((await replayMatch({storage: t.storage, matchId: t.matchId, cards})).same, "the match, its yields on the tape, replays identically");

  /* A match launched before: a yield is one turn's, as it was. */
  const old = await table3("round", rob, BEFORE, [["Forest"], ["Forest"]]);
  v = await until(old.room, start, how);
  eq(v.yieldUntil, undefined, "a match launched before says nothing of how long");
  await old.room.yieldTurn("rob", {on: true});
  v = await until(old.room, (x) => x.seatId === "rob", how);
  eq([own(v), v.state.turn], [false, from + 1], "and its yield ends with that turn: Luke's upkeep asks him");
}
{
  /* A spell he could answer: Counterspell in hand, two Islands up. And one he could not. */
  const spell = async (rob, id) => {
    const t = await table3(id, rob);
    return until(t.room, (x) => x.seatId === "rob" && x.state.turn > 6 && (own(x) ? x.state.turn > 9 && x.state.phase === "MAIN1" : isPriority(x)),
      {casts: (v) => (v.seatId === "rob" ? [] : ["Test Bear"])}, async (r) => {if (r.view("rob").mayYield) await r.yieldTurn("rob", {on: true});});
  };
  const can = await spell(["Island", "Counterspell"], "answer"), cannot = await spell(["Island", "Island"], "no-answer");
  eq([can.state.turnPlayerId === 0, can.state.stack.map((e) => e.name), can.yielding], [false, ["Test Bear"], true], "2. yielding, a spell he could counter asks him, and he is yielding still");
  ok(own(cannot), "with nothing to answer it with, the same spells pass by until his turn");
}

/* ---- 3. B7: THE MAIN PHASE WAITS ---- */
{
  /* Cast what there is, then Resolve it: his spell waits on the stack for his pass, as it may still be undone. */
  const pressed = (v) => (!isPriority(v) ? 0 : option(v, (o) => o.act === (v.state.stack.length ? "pass" : "cast")).index);
  const run = async (flags) => {
    const t = await table3("main", ["Plains"], flags, [["Forest"], ["Forest"]]);
    let v = await until(t.room, (x) => x.seatId === "rob" && own(x) && x.state.turn >= 4 && isPriority(x) && option(x, (o) => o.act === "play-land"), {casts: () => []});
    await act(t.room, v, option(v, (o) => o.act === "play-land").index);
    v = ask(t.room);
    return {t, v};
  };
  const cast = async (flags) => {
    const t = await table3("main-cast", ["Island", "Mind Stone"], flags, [["Forest"], ["Forest"]]);
    let v = await until(t.room, (x) => x.seatId === "rob" && own(x) && isPriority(x) && !option(x, (o) => o.act === "play-land") && x.state.turn >= 4 && option(x, (o) => o.act === "cast"), {casts: () => []});
    const turn = v.state.turn;
    while (v?.seatId === "rob" && v.state.turn === turn && v.state.phase === "MAIN1" && (v.state.stack.length || option(v, (o) => o.act === "cast") || !isPriority(v))) {
      await act(t.room, v, pressed(v));
      v = ask(t.room);
    }
    return {t, v, turn};
  };
  const now = await cast(FLAGS), then = await cast(BEFORE);
  ok(now.v.seatId === "rob" && now.v.state.turn === now.turn && now.v.state.phase === "MAIN1", `3. his Mind Stone resolved and nothing else to cast: he is still in Main 1 (${now.v.state.phase})`);
  eq([then.v.seatId, then.v.state.turn, then.v.state.phase], ["rob", then.turn, "END_OF_TURN"], "a match launched before: the turn moved on to his end step by itself, the finding");
  await act(now.t.room, now.v, option(now.v, (o) => o.act === "pass").index);
  const next = ask(now.t.room);
  eq([next.seatId, next.state.turn, next.state.phase], ["rob", now.turn, "END_OF_TURN"], "his own press leaves it, and one press passes the empty steps after it, an empty Main 2 among them");
  ok((await replayMatch({storage: now.t.storage, matchId: now.t.matchId, cards})).same, "and the match replays identically");
  const land = await run(FLAGS);
  eq([land.v.seatId, land.v.state.phase], ["rob", "MAIN1"], "a land played: still in Main 1");
  /* Main 2: a land held until then, played there; the turn waits there too. */
  const t2 = await table3("main-two", ["Island", "Mind Stone"], FLAGS, [["Forest"], ["Forest"]]);
  const hold = (x) => x.seatId === "rob" && own(x) && isPriority(x) && x.state.phase === "MAIN2" && option(x, (o) => o.act === "cast");
  let v = ask(t2.room);
  for (let n = 0; n < 2000 && !hold(v); n += 1) {
    const land1 = isPriority(v) && own(v) && v.state.phase === "MAIN1" && option(v, (o) => o.act === "play-land");
    await act(t2.room, v, land1 ? land1.index : isPriority(v) ? option(v, (o) => o.act === "pass").index : v.decision.mode === "many" ? v.decision.options.slice(0, v.decision.min).map((o) => o.index) : 0);
    v = ask(t2.room);
  }
  const turn2 = v.state.turn;
  while (v.seatId === "rob" && v.state.turn === turn2 && v.state.phase === "MAIN2" && (v.state.stack.length || option(v, (o) => o.act === "cast") || !isPriority(v))) {await act(t2.room, v, pressed(v)); v = ask(t2.room);}
  eq([v.seatId, v.state.turn, v.state.phase], ["rob", turn2, "MAIN2"], "a Mind Stone cast in Main 2: the turn waits there as well");
}

/* ---- 4. AI SEATS AND A YIELDING PERSON: THE TABLE NEVER WAITS ON A MAIN PHASE THAT IS NOT HIS ---- */
{
  const storage = memoryStorage(), ai = (seatId, name) => ({...person(seatId, name, ["Forest", "Test Bear"]), pilot: "house", level: "normal"});
  const room = await startRoom({storage, matchId: "stops-ai", cards, seed: "stops-ai", pod: {seats: [person("rob", "Rob", ["Plains"]), ai("maya", "Maya"), ai("luke", "Luke")], ...FLAGS}});
  let stops = 0, bad = 0;
  await until(room, (x) => {if (!own(x) && x.state.turn > 0) {stops += 1; if (!x.state.combat?.attacks?.some((a) => a.defender === 0)) bad += 1;} return x.state.turn > 15;}, {casts: () => []},
    async (r) => {if (r.waitingOn && r.view("rob").mayYield) await r.yieldTurn("rob", {on: true});});
  ok(bad === 0, `4. against AI seats the turns go round, and a yielding Rob is asked only when attacked (${stops} stops, ${bad} for anything else)`);
  ok(room.waitingOn === null || room.waitingOn === "rob", "and nobody else is waited on");
  ok((await replayMatch({storage, matchId: "stops-ai", cards})).same, "and the match replays identically");
}

console.log(`room-stops: ${checks} checks, ${failed.length} failed`);
if (failed.length) process.exit(1);
