/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* MANA IN ANY COMBINATION OF COLORS IS ASKED FOR, NOT LISTED (ROB-708; rules/actions.mjs, `manaSplits`, splitOf).
 *
 * A seeded game stopped on its turn 25 every time (2026-12-27): Selvala, Heart of the Wilds could make 81 mana in any combination of
 * colors, and each way to split it was an offer -- 2,024,785 of them, more than one call takes as arguments.
 *
 *   Large      Selvala beside an 81-power creature: a handful of offers, quickly, and the game goes on;
 *   Uneven     a person makes any split, of the ability's colors only, all of it, before anything is paid, and may back out;
 *   Few        two mana is still listed a way at a time;
 *   Before     a match without the key lists what it did, in the same order -- but for more ways than its list could hold;
 *   Doubled    Mana Reflection; a land under Damping Sphere; a pick a triggered mana ability leaves, asked after;
 *   Casts      still tap such a source for themselves (Axebane Guardian), for the split the cost needs;
 *   Seats      an AI seat splits for what it holds, and taps a filter by hand for it;
 *   The room   a person's split over the wire, untapped again, reopened mid-question, backed out and replayed.
 */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {randomUUID} from "node:crypto";
import {createState, addObject} from "../game/engine/state/index.mjs";
import {beginGame, advance, awaitingChoice, resolveAwaiting, cancelAwaiting} from "../game/engine/rules/turn.mjs";
import {passPriority} from "../game/engine/rules/priority.mjs";
import {legalActions, applyAction, manaSources, SPLITS_LISTED} from "../game/engine/rules/actions.mjs";
import {splitsFor, parseManaCost} from "../game/engine/rules/mana.mjs";
import {handTaps, splitAnswer} from "../game/engine/rules/hand-taps.mjs";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {startRoom, openRoom, basicCards, leastAnswer, offerDetails, PILOT_RULES} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const refuses = (f, m) => { assert.throws(f, m); checks += 1; };

const index = loadCardIndex();
const card = (name) => ({...index.definition(name), card: name});
const land = (name, key) => ({card: name, types: ["Land"], supertypes: ["Basic"], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {[key]: 1}}]});
const WASTES = land("Wastes", "C"), FOREST = land("Forest", "G");
const body = (name, power, more = {}) => ({card: name, types: ["Creature"], manaCost: "{1}", colors: [], power, toughness: Math.max(1, power), ...more});
const spell = (name, manaCost) => ({card: name, types: ["Sorcery"], manaCost, colors: [], effects: [{effect: "draw", count: 1}]});
const BEFORE = {pooledTaps: true, xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, abilityManaTaps: true, hybridTaps: true, flashbackTaps: true};
const NOW = {...BEFORE, manaSplits: true};

/* Seat 0's main phase with `field` on its battlefield, `hand` in hand and `pool` floating. */
function play(flags, field, {hand = [], pool = {}} = {}) {
  const s = createState({matchId: "m", seed: "mana-splits", players: [{name: "Rob"}, {name: "Maya"}], ...flags});
  for (let seat = 0; seat < 2; seat += 1) for (let i = 0; i < 12; i += 1) addObject(s, {...WASTES, owner: seat, controller: seat}, "library", seat);
  const ids = {};
  for (const o of field) ids[o.card] = addObject(s, {...o, owner: 0, controller: 0}, "battlefield", null);
  for (const o of hand) ids[o.card] = addObject(s, {...o, owner: 0, controller: 0}, "hand", 0);
  beginGame(s);
  for (let n = 0; n < 50 && !(s.phase === "MAIN1" && s.priorityPlayer === 0); n += 1) advance(s);
  for (const id of s.zones.battlefield) s.objects[id].controlledSinceTurn = 0;
  Object.assign(s.players[0].manaPool, pool);
  return {s, ids};
}
const taps = (s, id, abilityId) => legalActions(s, 0).filter((a) => a.kind === "activate-mana" && a.objectId === id && (abilityId === undefined || a.abilityId === abilityId));
const pool = (s) => Object.fromEntries(Object.entries(s.players[0].manaPool).filter(([, n]) => n > 0));
const sum = (mana) => Object.values(mana).reduce((n, v) => n + v, 0);
const SELVALA = card("Selvala, Heart of the Wilds");

/* Run by section 2 in a process of its own: a match without the key and 44 mana, counted. */
if (process.argv[2] === "--listed") {
  const {s, ids} = play(BEFORE, [SELVALA, body("Colossus", 44)], {pool: {G: 1}});
  console.log(taps(s, ids[SELVALA.card]).length);
  process.exit(0);
}

/* ---- 1. Selvala beside an 81-power creature ---- */
{
  const {s, ids} = play(NOW, [SELVALA, body("Colossus", 81)], {pool: {G: 1}});
  const id = ids[SELVALA.card], started = Date.now(), all = legalActions(s, 0), took = Date.now() - started;
  const offered = all.filter((a) => a.objectId === id);
  eq(offered.map((a) => [a.kind, a.split, a.mana]), [["activate-mana", {total: 81, colors: ["W", "U", "B", "R", "G"], times: 1}, undefined]], "81 mana in any combination of colors is one offer, the split not said yet");
  ok(all.length < 10 && took < 1000, `the offers are listed quickly (${all.length} in ${took} ms)`);
  eq(offerDetails(s, 0, offered), ["81 mana in any combination of colors"], "and it says how much it makes");
  ok(manaSources(s, 0) && JSON.stringify(manaSources(s, 0)).length < 5000, "the board's Mana Pool is told of it in a few words, not two million");

  applyAction(s, 0, offered[0]);
  const q = awaitingChoice(s);
  eq([q.player ?? s.awaiting.player, q.mode, q.total, q.minEach, q.options.map((o) => [o.label, o.max])],
    [0, "amount", 81, 0, ["White", "Blue", "Black", "Red", "Green"].map((c) => [c, 81])], "taken, how much of each color is asked");
  eq([pool(s), s.objects[id].tapped === true], [{G: 1}, false], "before anything is paid (CR 602.2b)");
  for (const [amounts, why] of [[[81, 1, 0, 0, 0], "more than it makes"], [[80, 0, 0, 0, 0], "less"], [[82, -1, 0, 0, 0], "a negative amount"], [[80.5, 0.5, 0, 0, 0], "half a mana"], [[81], "not said for each color"], [undefined, "nothing said"]])
  {
    const t = structuredClone(s);
    refuses(() => resolveAwaiting(t, [], amounts), `refused: ${why}`);
    ok(t.awaiting, `and still asked: ${why}`);
  }
  const back = structuredClone(s);
  cancelAwaiting(back);
  eq([pool(back), back.objects[id].tapped === true, back.priorityPlayer, back.awaiting, taps(back, id).length], [{G: 1}, false, 0, null, 1], "backed out, nothing is paid and it is offered again");
  resolveAwaiting(s, [], [0, 7, 1, 30, 43]);
  eq([pool(s), s.objects[id].tapped, s.awaiting], [{U: 7, B: 1, R: 30, G: 43}, true, null], "an uneven split: exactly what was said, the {G} spent and Selvala tapped");
  const turn = s.turn;
  for (let n = 0; n < 200 && s.turn === turn; n += 1) {
    if (s.awaiting) resolveAwaiting(s, awaitingChoice(s).options.slice(0, awaitingChoice(s).min).map((o) => o.index));
    else if (s.priorityPlayer !== null) passPriority(s);
    else advance(s);
  }
  ok(s.turn > turn, "and the game goes on to the next turn");

  /* A split said with the offer, as a plan of taps makes it: checked as an answer is. */
  const {s: t, ids: at} = play(NOW, [SELVALA, body("Colossus", 81)], {pool: {G: 1}});
  const [offer] = taps(t, at[SELVALA.card]);
  for (const mana of [{G: 82}, {G: 80}, {C: 81}, {G: 82, W: -1}]) refuses(() => applyAction(structuredClone(t), 0, {...offer, mana}), `a tap that says ${JSON.stringify(mana)} is refused`);
  applyAction(t, 0, {...offer, mana: {W: 80, U: 1}});
  eq(pool(t), {W: 80, U: 1}, "one that says all of it is made so");
}

/* ---- 2. Few ways are listed, and a match launched before ---- */
{
  const few = (flags, power, more = {G: 1}) => {const {s, ids} = play(flags, [SELVALA, body("Colossus", power)], {pool: more}); return taps(s, ids[SELVALA.card]);};
  eq(few(NOW, 2), few(BEFORE, 2), "two mana: listed as it was");
  eq([few(NOW, 2).length, SPLITS_LISTED, few(NOW, 3).length, few(BEFORE, 3).length], [15, 15, 1, 35], "its 15 ways are the most listed; three mana's 35 are asked for, and were listed");
  const thirty = few(BEFORE, 30);
  eq([thirty.length, thirty.every((a, i) => a.produce === i && a.split === undefined && sum(a.mana) === 30), thirty[0].mana, thirty.at(-1).mana], [46376, true, {W: 30}, {G: 30}], "a match without the key lists thirty mana's 46,376 ways, in the order its tape counts them");
  eq(few(BEFORE, 81).map((a) => a.split?.total), [81], "but not two million, where it could only stop");
  /* 45 mana, 211,876 ways: a list that always overflowed. 44, 194,580: one that did too, spread into one call; it is listed now. */
  eq(few(BEFORE, 45).length, 1, "nor any list that only ever stopped it");
  /* With the stack Node gives a game's process, whatever this suite was given. */
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--listed"], {encoding: "utf8", env: {...process.env, NODE_OPTIONS: ""}});
  eq([child.status, child.stdout.trim()], [0, "194580"], "and what it lists, however long, stops nothing");
}

/* ---- 3. Colors of its own, twice as much, a land made to make {C}, and a triggered mana ability's pick ---- */
{
  const VIVI = card("Vivi Ornitier"), {s, ids} = play(NOW, [{...VIVI, power: 20}]);
  const [offer, ...rest] = taps(s, ids[VIVI.card]);
  eq([offer.split, rest.length, offerDetails(s, 0, [offer])], [{total: 20, colors: ["U", "R"], times: 1}, 0, ["20 mana in any combination of blue and red"]], "Vivi Ornitier's: blue and red only");
  applyAction(s, 0, offer);
  eq(awaitingChoice(s).options.map((o) => o.label), ["Blue", "Red"], "and only those are asked for");
  resolveAwaiting(s, [], [19, 1]);
  eq(pool(s), {U: 19, R: 1}, "made as said");
}
{
  const {s, ids} = play(NOW, [SELVALA, body("Colossus", 10), card("Mana Reflection")], {pool: {G: 1}});
  const [offer] = taps(s, ids[SELVALA.card]);
  eq(offerDetails(s, 0, [offer]), ["20 mana in any combination of colors"], "with Mana Reflection, twice as much");
  applyAction(s, 0, offer);
  eq([awaitingChoice(s).total, /2 times as much/.test(awaitingChoice(s).title)], [10, true], "the ten asked for, and that each is doubled said");
  resolveAwaiting(s, [], [1, 9, 0, 0, 0]);
  eq(pool(s), {W: 2, U: 18}, "each doubled");
}
{
  const CATARACTS = card("Cascading Cataracts");
  const damped = play(NOW, [CATARACTS, card("Damping Sphere")], {pool: {C: 5}});
  const [offer] = taps(damped.s, damped.ids[CATARACTS.card], "a2");
  eq([offer.split, offer.mana], [undefined, {C: 1}], "a land under Damping Sphere makes {C}: nothing to split");
  const {s, ids} = play(NOW, [CATARACTS, card("Heartbeat of Spring")], {pool: {C: 5}});
  const land = taps(s, ids[CATARACTS.card], "a2");
  eq([land.length, land[0].split.total, land[0].extra], [1, 5, undefined], "Cascading Cataracts beside Heartbeat of Spring: one offer");
  const one = structuredClone(s);
  applyAction(s, 0, land[0]);
  resolveAwaiting(s, [], [2, 0, 3, 0, 0]);
  eq([awaitingChoice(s).options.map((o) => o.label), pool(s)], [["one more {W}", "one more {B}"], {C: 5}], "split, which it adds one more of is asked, of the types made, still before the {5} is paid");
  resolveAwaiting(s, [1]);
  eq([pool(s), s.awaiting], [{W: 2, B: 4}, null], "and added");
  applyAction(one, 0, taps(one, ids[CATARACTS.card], "a2")[0]);
  resolveAwaiting(one, [], [0, 5, 0, 0, 0]);
  eq([pool(one), one.awaiting], [{U: 6}, null], "all one color: nothing more to ask");
}

/* ---- 4. Casts that tap for themselves ---- */
{
  const WALL = (i) => body(`Wall ${i}`, 0, {keywords: ["Defender"]}), AXEBANE = card("Axebane Guardian");
  const guard = (flags, cost, lands = []) => {
    const {s, ids} = play(flags, [AXEBANE, ...Array.from({length: 7}, (_, i) => WALL(i)), ...lands], {hand: [spell("Rainbow", cost)]});
    return {s, ids, cast: legalActions(s, 0).find((a) => a.kind === "cast" && a.objectId === ids.Rainbow)};
  };
  for (const cost of ["{W}{W}{U}{B}{R}{R}{G}", "{3}{W}{U}", "{W/U}{W/U}{B}{4}", "{8}", "{G}{G}{G}{G}{G}{G}{G}{G}"]) {
    const {s, ids, cast} = guard(NOW, cost);
    ok(cast?.autoTap, `${cost}: offered, Axebane Guardian's eight mana tapped for it`);
    applyAction(s, 0, cast);
    while (s.awaiting) resolveAwaiting(s, [awaitingChoice(s).options[0].index]);
    eq([s.stack.length, s.objects[ids[AXEBANE.card]].tapped, sum(pool(s))], [1, true, 8 - parseManaCost(cost).symbols.reduce((n, x) => n + (x.amount ?? 1), 0)], `${cost}: cast with it, what is left over floating`);
  }
  {
    /* What is left over is any one color, the caster's to say, each way in words. */
    const {s, cast} = guard(NOW, "{3}{W}{U}");
    applyAction(s, 0, cast);
    eq(awaitingChoice(s).options.map((o) => o.label).sort(), ["1 white and 1 blue and 6 black", "1 white and 1 blue and 6 green", "1 white and 1 blue and 6 red", "1 white and 7 blue", "7 white and 1 blue"].map((w) => `Axebane Guardian for ${w}`),
      "{3}{W}{U}: which color the rest is, asked, each way saying what it makes");
  }
  eq(guard(NOW, "{W}{W}{W}{W}{W}{W}{W}{W}{U}").cast, undefined, "nine mana is not eight");
  ok(guard(NOW, "{W}{W}{W}{W}{W}{W}{W}{W}{G}", [FOREST]).cast?.autoTap, "but it is with a Forest");
  /* Every cost a split pays, a split the planner is given pays: against every split there is. */
  const every = (n, k) => (k === 1 ? [[n]] : Array.from({length: n + 1}, (_, i) => every(n - i, k - 1).map((r) => [i, ...r])).flat());
  const KEYS = ["W", "U", "B", "R", "G"];
  let missed = 0, tried = 0;
  for (const text of ["{W}{U}", "{W/U}{U/B}{B}", "{W}{W}{U/R}{G}", "{W}{U}{B}{R}{G}{G}{G}", "{2}{R/G}{R}", "{W}{W}{W}{W}{W}{W}"]) for (const times of [1, 2]) for (const total of [3, 5]) for (const have of [{}, {W: 1}, {U: 2}]) {
    const cost = parseManaCost(text);
    const pays = (mana) => {
      const left = cost.symbols.filter((x) => x.kind !== "generic").map((x) => x.either ?? [x.color]).sort((a, b) => a.length - b.length);
      const go = (i, m) => (i === left.length ? sum(m) >= (cost.generic ?? 0) : left[i].some((c) => (m[c] ?? 0) > 0 && go(i + 1, {...m, [c]: m[c] - 1})));
      return go(0, KEYS.reduce((m, k) => ({...m, [k]: (mana[k] ?? 0) + (have[k] ?? 0)}), {}));
    };
    const any = every(total, 5).some((v) => pays(Object.fromEntries(v.map((n, i) => [KEYS[i], n * times]))));
    tried += 1;
    const some = splitsFor({total, colors: KEYS, times}, cost);
    if (any !== some.some(pays) || some.some((m) => sum(m) !== total * times)) missed += 1;
  }
  eq([missed, tried], [0, 72], "the few splits a plan is given pay every cost that any split would");
}

/* ---- 5. An AI seat ---- */
{
  const CATARACTS = card("Cascading Cataracts"), five = Array.from({length: 5}, (_, i) => ({...WASTES, card: `Wastes ${i}`}));
  const {s, ids} = play(NOW, [CATARACTS, ...five], {hand: [spell("Rainbow", "{W}{U}{B}{R}{G}"), spell("Small", "{W}")]});
  const found = handTaps(s, 0, legalActions(s, 0)).find((a) => a.objectId === ids.Rainbow);
  ok(found && found.taps.length === 6, "a cast that needs a filter's five colors is found, its lands tapped by hand");
  Object.assign(s.players[0].manaPool, {C: 5});
  applyAction(s, 0, taps(s, ids[CATARACTS.card], "a2")[0]);
  eq(splitAnswer(s), {indices: [], amounts: [1, 1, 1, 1, 1]}, "asked, it splits them for the largest spell it can pay for");
  const small = structuredClone(s);
  small.objects[ids.Rainbow].manaCost = "{W}{W}{W}{W}{W}{W}";
  eq(splitAnswer(small).amounts[0] >= 1, true, "or a smaller one, that one out of reach");
  resolveAwaiting(s, [], splitAnswer(s).amounts);
  eq(pool(s), {W: 1, U: 1, B: 1, R: 1, G: 1}, "and makes them");
  eq(splitAnswer(s), null, "nothing asked, nothing answered");
}

/* ---- 6. The room ----
   Prism makes six mana in any combination of colors; Lens needs {1} first; Ray costs one of each color. */
{
  const DEFS = {
    Prism: {types: ["Artifact"], manaCost: "{0}", colors: [], abilities: [{id: "m", kind: "mana", tapSelf: true, anyCombination: true, count: 6}]},
    Lens: {types: ["Artifact"], manaCost: "{0}", colors: [], abilities: [{id: "m", kind: "mana", tapSelf: true, cost: "{1}", anyCombination: true, count: 6}]},
    Ray: {types: ["Creature"], manaCost: "{W}{U}{B}{R}{G}{G}", colors: [], power: 1, toughness: 1},
  };
  const cards = (name) => DEFS[name] ?? basicCards(name);
  const deck = (names) => Array.from({length: 60}, (_, i) => names[i % names.length]);
  const pod = (more = {}) => ({...NOW, passEmpty: true, endAsks: true, untapMana: true, pilotRules: PILOT_RULES,
    seats: [{seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: deck(["Prism", "Ray"])}, {seatId: "ai", name: "House", pilot: "house", commander: [], cards: deck(["Lens", "Ray", "Wastes"])}], ...more});
  const storage = memoryStorage();
  let room = await startRoom({storage, matchId: "split", cards, pod: pod(), seed: "split-1"});
  const send = (more) => {const v = room.view("rob"); return room.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id, indices: [], ...more});};
  const option = (test) => room.view("rob").decision?.options.find(test);
  const mine = () => Object.fromEntries((room.view("rob").state.players[0].mana || []).map((m) => [m.color, m.amount]));
  for (let n = 0; n < 60 && !option((o) => o.act === "activate-mana"); n += 1) {
    const d = room.view("rob").decision, prism = option((o) => o.act === "cast" && o.label === "Prism");
    await send({indices: d.kind === "priority" ? [(prism ?? option((o) => o.act === "pass")).index] : leastAnswer(d).indices});
  }
  const tap = () => option((o) => o.act === "activate-mana"), was = room.fingerprint().hash;
  eq([room.view("rob").decision.options.filter((o) => o.act === "activate-mana" && o.cardId === tap().cardId).length, tap().detail], [1, "6 mana in any combination of colors"], "at the table, Prism's six mana is one offer that says so");
  await send({indices: [tap().index]});
  eq([room.view("rob").decision.mode, room.view("rob").decision.total], ["amount", 6], "taken, the person is asked how much of each color");
  room = await openRoom({storage, matchId: "split", cards});
  eq(room.view("rob").decision.total, 6, "opened again mid-question, it is still asked");
  await send({indices: [], amounts: [0, 1, 0, 2, 3]});
  eq(mine(), {U: 1, R: 2, G: 3}, "an uneven split, made as said");
  ok(option((o) => o.act === "undo-mana"), "its mana unspent, it may be untapped");
  await send({indices: [option((o) => o.act === "undo-mana").index]});
  eq([mine(), room.fingerprint().hash], [{}, was], "and is, the game as it was");
  await send({indices: [tap().index]});
  {const v = room.view("rob"); await room.cancel("rob", {actionId: randomUUID(), revision: v.revision, choiceId: v.decision.id});}
  eq([mine(), room.fingerprint().hash, room.view("rob").decision.kind], [{}, was, "priority"], "backed out of, nothing happened");
  await send({indices: [tap().index]});
  await send({indices: [], amounts: [2, 1, 1, 1, 1]});
  eq(mine(), {W: 2, U: 1, B: 1, R: 1, G: 1}, "and split another way");

  const field = () => room.view("rob").state.players[1].zones.Battlefield.cards.map((c) => c.name);
  for (let n = 0; n < 120 && !field().includes("Ray"); n += 1) {
    const d = room.view("rob").decision;
    await send(d.kind === "priority" ? {indices: [option((o) => o.act === "pass").index]} : leastAnswer(d));
  }
  ok(field().includes("Ray"), "the AI seat taps its Wastes and then its Lens by hand, says the colors, and casts Ray");
  eq(room.refusals.total, 0, "nothing it answered refused");
  eq((await openRoom({storage, matchId: "split", cards})).fingerprint(), room.fingerprint(), "opened again, the same game");
  ok((await replayMatch({storage, matchId: "split", cards})).same, "and it replays to the same game");
  eq((await createMatchStore(storage, "split").loadMatch()).pod.manaSplits, true, "its saved pod keeps the key");

  /* A match launched before: listed, its answers positions in that list, and replayed so. */
  const {manaSplits: _new, ...older} = pod(), old = memoryStorage();
  room = await startRoom({storage: old, matchId: "older", cards, pod: older, seed: "split-1"});
  for (let n = 0; n < 60 && !option((o) => o.act === "activate-mana"); n += 1) {
    const d = room.view("rob").decision, prism = option((o) => o.act === "cast" && o.label === "Prism");
    await send({indices: d.kind === "priority" ? [(prism ?? option((o) => o.act === "pass")).index] : leastAnswer(d).indices});
  }
  const listed = room.view("rob").decision.options.filter((o) => o.act === "activate-mana" && o.cardId === tap().cardId);
  eq(listed.length, 210, "a match launched before lists six mana's 210 ways");
  await send({indices: [listed[100].index]});
  eq([sum(mine()), room.view("rob").decision.kind], [6, "priority"], "and one of them, taken, asks nothing");
  ok((await replayMatch({storage: old, matchId: "older", cards})).same, "and replays to the same game");
}

/* ---- 7. A table's new match ---- */
{
  const {readFileSync} = await import("node:fs");
  ok(/^ {6}manaSplits: true,$/m.test(readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8")), "a table's new match carries the key");
}

console.log(`engine-mana-splits: ${checks} checks passed — Selvala's 81 mana is one offer that asks how much of each color; every split is still a person's to make; casts and AI seats find the split they need; a match launched before lists what it did.`);
