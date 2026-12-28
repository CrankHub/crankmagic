/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A WAY TO TAP THAT IS OFFERED PAYS (ROB-722; rules/actions.mjs, `countedTaps`, inPayingOrder).
 *
 * A seeded game stopped (2026-12-27): Jumbo Cactuar was offered for two Forests and Loot, the Nexus, whose "one mana for each
 * different power among creatures you control" was read as five. The Forests' mana, unspent, gave Omnath, Locus of the Void a
 * power another creature had, Loot made four, and the cast could not be paid.
 *
 *   The game     that board: the counted source tapped first, the cast paid, by each way it may be;
 *   Abilities    an activated ability and a permanent turned face up, the same;
 *   Order        two sources that change: tapped in the order that pays;
 *   None         no order that pays: not offered, and a dearer way that does is found in its place;
 *   Condition    a source that may be tapped only while something holds is tapped while it holds;
 *   Before       a match without the key offers, and refuses, what it did;
 *   The room     the key is kept with the match, and a table's new match carries it.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createState, addObject} from "../game/engine/state/index.mjs";
import {beginGame, advance, awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {legalActions, applyAction, castTapPlans} from "../game/engine/rules/actions.mjs";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {startRoom, basicCards} from "../game/room/room.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const card = (name) => ({...index.definition(name), card: name});
const land = (name, key) => ({card: name, types: ["Land"], supertypes: ["Basic"], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {[key]: 1}}]});
const WASTES = land("Wastes", "C"), FOREST = land("Forest", "G");
const body = (name, power) => ({card: name, types: ["Creature"], manaCost: "{1}", colors: [], power, toughness: 9});
const spell = (name, manaCost) => ({card: name, types: ["Sorcery"], manaCost, colors: [], effects: [{effect: "draw", count: 1}]});
/* An artifact that makes one mana of any color for each `count`. */
const counts = (name, count, more = {}) => ({card: name, types: ["Artifact"], manaCost: "{1}", colors: [], abilities: [{id: "m", kind: "mana", tapSelf: true, anyColor: true, count, ...more}]});
const POWERS = {differentPowers: {what: "permanent", types: ["Creature"], controller: "you"}};
const UNTAPPED = {count: {what: "permanent", types: ["Creature"], controller: "you", tapped: false}};
const BEFORE = {pooledTaps: true, xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, abilityManaTaps: true, manaSplits: true, hybridTaps: true, flashbackTaps: true};
const NOW = {...BEFORE, countedTaps: true};

/* Seat 0's main phase with `field` on its battlefield, in that order, and `hand` in hand. */
function play(flags, field, hand = []) {
  const s = createState({matchId: "m", seed: "counted-taps", players: [{name: "Rob"}, {name: "Maya"}], ...flags});
  for (let seat = 0; seat < 2; seat += 1) for (let i = 0; i < 12; i += 1) addObject(s, {...WASTES, owner: seat, controller: seat}, "library", seat);
  const ids = {};
  for (const o of field) ids[o.card] = addObject(s, {...o, owner: 0, controller: 0}, "battlefield", null);
  for (const o of hand) ids[o.card] = addObject(s, {...o, owner: 0, controller: 0}, "hand", 0);
  beginGame(s);
  for (let n = 0; n < 50 && !(s.phase === "MAIN1" && s.priorityPlayer === 0); n += 1) advance(s);
  for (const id of s.zones.battlefield) s.objects[id].controlledSinceTurn = 0;
  return {s, ids};
}
const offer = (s, kind, name) => legalActions(s, 0).find((a) => a.kind === kind && a.label === name);
const names = (s, plan) => plan.taps.map((t) => s.objects[t.id].card);
const tapped = (s) => s.zones.battlefield.map((id) => s.objects[id]).filter((o) => o.controller === 0 && o.tapped).map((o) => o.card).sort();
/* Every way it may be paid, each taken in a game of its own: what it tapped. Throws where one is refused. */
function everyWay(s, action) {
  const first = structuredClone(s);
  applyAction(first, 0, action);
  if (!first.awaiting) return [tapped(first)];
  return awaitingChoice(first).options.map((o) => { const t = structuredClone(first); resolveAwaiting(t, [o.index]); return tapped(t); });
}
const LOOT = card("Loot, the Nexus"), OMNATH = card("Omnath, Locus of the Void"), CACTUAR = card("Jumbo Cactuar");
/* Powers 2 (Loot), 6 (Omnath), 1, 3 and 8: five, until two unspent mana make Omnath's 8. */
const BOARD = [FOREST, {...FOREST}, LOOT, OMNATH, body("One", 1), body("Three", 3), body("Eight", 8)];

/* ---- 1. The board that stopped the game ---- */
{
  const {s} = play(NOW, BOARD, [CACTUAR]);
  const cast = offer(s, "cast", "Jumbo Cactuar");
  eq(cast?.autoTap, true, "Jumbo Cactuar, {5}{G}{G}, is offered: two Forests, and five from Loot");
  const plans = castTapPlans(s, 0, cast, 24);
  ok(plans.length > 1 && plans.every((p) => names(s, p)[0] === "Loot, the Nexus"), "each way taps Loot before the Forests, while it makes five");
  eq(everyWay(s, cast), plans.map(() => ["Forest", "Forest", "Loot, the Nexus"]), "and every way it is asked for is paid");
  const paid = structuredClone(s);
  applyAction(paid, 0, cast);
  resolveAwaiting(paid, [0]);
  eq([paid.stack.length, Object.values(paid.players[0].manaPool).reduce((n, v) => n + v, 0)], [1, 0], "the spell on the stack, no mana left over");
}

/* ---- 2. A match launched before ---- */
{
  const {s} = play(BEFORE, BOARD, [CACTUAR]);
  const cast = offer(s, "cast", "Jumbo Cactuar");
  eq(names(s, castTapPlans(s, 0, cast, 24)[0]), ["Forest", "Forest", "Loot, the Nexus"], "a match without the key offers what it did, the Forests first");
  assert.throws(() => everyWay(s, cast), /Jumbo Cactuar cannot be paid for from this pool/); checks += 1;
}

/* ---- 3. An ability, and a permanent turned face up ---- */
{
  const TOTEM = {card: "Totem", types: ["Enchantment"], colors: [], abilities: [{id: "d", kind: "activated", text: "{5}{G}{G}: Draw a card.", cost: [{atom: "mana", cost: "{5}{G}{G}"}], effects: [{effect: "draw", count: 1}]}]};
  const {s} = play(NOW, [...BOARD, TOTEM]), ways = everyWay(s, offer(s, "activate", "Totem"));
  ok(ways.length > 0 && ways.every((w) => w.join() === "Forest,Forest,Loot, the Nexus"), "an ability's {5}{G}{G}: every way offered is paid");
  /* Face down it is a 2/2, a power Loot has already: five still, and four once Omnath is 8/8. */
  const HIDDEN = {card: "Hidden", types: ["Creature"], manaCost: "{5}{G}{G}", colors: ["G"], power: 3, toughness: 3};
  const down = play(NOW, [...BOARD, HIDDEN]), id = down.ids.Hidden;
  down.s.objects[id] = {...down.s.objects[id], card: "Face-down creature", manaCost: "", colors: [], power: 2, toughness: 2, faceDown: true, faceDownCard: structuredClone(HIDDEN)};
  const up = legalActions(down.s, 0).find((a) => a.kind === "turn-face-up");
  ok(up?.autoTap === true && everyWay(down.s, up).every((w) => w.includes("Loot, the Nexus")), "and so is a permanent turned face up");
}

/* ---- 4. Two sources that change ---- */
{
  /* The Census counts untapped creatures, Loot among them: Census first makes 2 and Loot 2; Loot first leaves the Census 1. */
  const {s} = play(NOW, [LOOT, body("One", 1), counts("Census", UNTAPPED)], [spell("Four", "{4}")]);
  const plans = castTapPlans(s, 0, offer(s, "cast", "Four"), 24);
  ok(plans.length > 0 && plans.every((p) => names(s, p).join() === "Census,Loot, the Nexus"), "the Census is tapped before Loot, which would leave it one creature fewer");
  ok(everyWay(s, offer(s, "cast", "Four")).every((w) => w.length === 2), "and each way pays {4}");
}
{
  /* Each Prism reads two powers, 6 and 8; two mana from either make Omnath's 8, and the other then makes one. */
  const PRISMS = [counts("Prism", POWERS), counts("Other Prism", POWERS), OMNATH, body("Eight", 8)];
  const short = play(NOW, PRISMS, [spell("Four", "{4}"), spell("Three", "{3}")]);
  eq(offer(short.s, "cast", "Four"), undefined, "two Prisms make three between them, in either order: {4} is not offered");
  ok(offer(play(BEFORE, PRISMS, [spell("Four", "{4}")]).s, "cast", "Four"), "though it was before");
  const three = offer(short.s, "cast", "Three");
  ok(three && everyWay(short.s, three).every((w) => w.length === 2), "{3} is, and is paid: what matters is what the way pays, not all it was read to make");
  const more = play(NOW, [...PRISMS, WASTES, land("Plains", "W")], [spell("Four", "{4}")]);
  const four = offer(more.s, "cast", "Four");
  ok(four, "with two lands besides, {4} is offered: one Prism and both lands");
  const ways = everyWay(more.s, four);
  ok(ways.length > 0 && ways.every((w) => w.includes("Wastes") && w.includes("Plains") && w.length === 3), "and each way pays");
}

{
  /* A triggered mana ability's {C} floats too: two from a Prism and one more make Omnath's 9, which the Nine has. */
  const WELL = {card: "Well", types: ["Enchantment"], colors: [], abilities: [{id: "t", kind: "triggered", trigger: {on: "tappedForMana", tapper: "you", filter: {types: ["Artifact"]}, manaAbility: {mana: {C: 1}}}, effects: []}]};
  const field = [counts("Prism", POWERS), counts("Other Prism", POWERS), OMNATH, body("Nine", 9)];
  const cast = (more) => { const {s} = play(NOW, [...field, ...more], [spell("Colors", "{W}{W}{W}{W}")]); return [s, offer(s, "cast", "Colors")]; };
  ok(everyWay(...cast([])).every((w) => w.length === 2), "two Prisms pay {W}{W}{W}{W} when neither changes the other");
  eq(cast([WELL])[1], undefined, "and are not offered for it when the mana their taps trigger would");
}

/* ---- 5. "Activate only if" ---- */
{
  /* The Gate may be tapped only while an untapped creature is there, and the Dork is the only one. */
  const DORK = {...body("Dork", 1), abilities: [{id: "m", kind: "mana", tapSelf: true, produces: {G: 1}}]};
  const GATE = {card: "Gate", types: ["Land"], abilities: [{id: "m", kind: "mana", tapSelf: true, produces: {G: 1}, condition: {present: {what: "permanent", types: ["Creature"], controller: "you", tapped: false}}}]};
  const {s} = play(NOW, [DORK, GATE], [spell("Pair", "{G}{G}")]);
  const cast = offer(s, "cast", "Pair");
  eq([names(s, castTapPlans(s, 0, cast, 24)[0]), everyWay(s, cast)], [["Gate", "Dork"], [["Dork", "Gate"]]], "the Gate is tapped before the Dork whose tapping would close it");
}

/* ---- 6. Nothing that changes: as before ---- */
{
  const field = [FOREST, card("Sol Ring"), land("Plains", "W"), WASTES], hand = [spell("Plain", "{2}{G}")];
  const plans = (flags) => { const {s} = play(flags, field, hand); return castTapPlans(s, 0, offer(s, "cast", "Plain"), 24); };
  eq(plans(NOW), plans(BEFORE), "lands and a Sol Ring are tapped for as they were, in the same order");
}

/* ---- 7. The room ---- */
{
  const seat = (seatId, pilot) => ({seatId, name: seatId, pilot, commander: [], cards: Array(60).fill("Wastes")});
  const kept = async (flags) => { const storage = memoryStorage(); await startRoom({storage, matchId: "k", cards: basicCards, seed: "k", pod: {...flags, seats: [seat("rob", "human"), seat("ai", "house")]}});
    const store = createMatchStore(storage, "k"); return (await store.loadMatch()).pod.countedTaps; };
  eq([await kept(NOW), await kept(BEFORE)], [true, undefined], "a match's saved pod keeps the key, and one without it says nothing of it");
  ok(/^ {6}countedTaps: true,$/m.test(readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8")), "a table's new match carries the key");
}

console.log(`engine-counted-taps: ${checks} checks passed — a way to tap that is offered pays: a source whose mana changes as the others are tapped goes first, two in the order that pays, and a way with none is not offered; a match launched before offers what it did.`);
