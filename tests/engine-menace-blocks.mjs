/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* AN AI SEAT BLOCKS A CREATURE WITH MENACE (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.2, case 2). At 30 life with three
 * untapped creatures a seat took thirty-three from one menace attacker and died; at 4 life another blocked three attackers and left the
 * same one. Menace asks for two blockers (CR 702.111b), and the model gave one to an attacker. A match from before `pilotRules` 2 plays
 * as it did.
 */
import assert from "node:assert/strict";
import {projectFor} from "../game/engine/projection.mjs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {scoredPilot, defend, absorb, fightTwo, mayBlock, pairing} from "../game/engine/pilots/scored-pilot.mjs";
import {reserveFor} from "../game/engine/pilots/reserve.mjs";
import {housePilot} from "../game/engine/pilots/house-pilot.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {blockers as declared} from "../game/engine/rules/combat.mjs";
import {startRoom, seatPilot, PILOT_RULES} from "../game/room/room.mjs";
import {table, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const M = ["Menace"], worth = (c) => (c.power ?? 0) + (c.toughness ?? 0);
const pilotAt = (level) => (level ? scoredPilot({seat: 0, cards, setting: level, seed: "s", ladder: true}) : housePilot({seat: 0, cards}));
const FLOOR = [null, ...LEVELS];

/* The rules engine's own question, its answer checked by the rules: what each pilot blocks, as {attacker: [blockers]}. */
function blocks(t, attacking, level, {rules = 2, change = (c) => c} = {}) {
  const {state} = t;
  Object.assign(state, {phase: "COMBAT_DECLARE_BLOCKERS", activePlayer: 1});
  state.combat = {attackingPlayer: 1, defenders: [0], attacks: attacking.map((attacker) => ({attacker, defender: 0, blocked: false, blockers: []}))};
  state.awaiting = {kind: "declare-blockers", player: 0};
  const choice = change(declared.choice(state, state.awaiting));
  const view = {...projectFor(state, 0, {combat: true}), turnPlayerId: 1, phase: state.phase, ...(rules ? {pilotRules: rules} : {}),
    combat: {attackingPlayerId: 1, defenders: [0], attacks: attacking.map((attacker) => ({attacker, defender: 0, blocked: false, blockers: []}))}};
  const {indices} = pilotAt(level).answer(view, choice), out = {};
  eq(declared.check(state, state.awaiting, indices).reasons, [], `the rules take the ${level ?? "floor"}'s blocks`);
  for (const i of indices) {const o = choice.options[i]; (out[o.attackerId] ??= []).push(o.cardId);}
  return out;
}

/* ---- Case 2: thirty-three with menace, thirty life, three creatures ---- */
for (const level of FLOOR) {
  const t = table({lives: [30, 40, 40, 40]}), big = t.creature(1, 33, 33, M);
  const [cheap, small] = [t.creature(0, 1, 1), t.creature(0, 2, 2)];
  t.creature(0, 4, 4);
  eq(blocks(t, [big], level), {[big]: [cheap, small]}, `${level ?? "the floor"} puts its two least creatures in front of it`);
  eq(blocks(t, [big], level, {rules: 0}), {}, "a match from before leaves it unblocked, as it did");
}

/* ---- Four life, three others attacking beside it ---- */
for (const level of FLOOR) {
  const t = table({lives: [4, 40, 40, 40]}), big = t.creature(1, 33, 33, M), others = [t.creature(1, 1, 1), t.creature(1, 1, 1), t.creature(1, 1, 1)];
  for (let i = 0; i < 4; i += 1) t.creature(0, 2, 2);
  const got = blocks(t, [big, ...others], level);
  eq(got[big]?.length, 2, `${level ?? "the floor"} at four life blocks the one that kills it, whatever else is good to block`);
}

/* ---- One creature alone, one that cannot reach, and one only one may block: no block, never half of one ---- */
for (const level of FLOOR) {
  const alone = table({lives: [5, 40, 40, 40]}), a = alone.creature(1, 9, 9, M);
  alone.creature(0, 3, 3);
  eq(blocks(alone, [a], level), {}, `${level ?? "the floor"} with one creature declares no block`);
  const air = table({lives: [5, 40, 40, 40]}), f = air.creature(1, 9, 9, ["Menace", "Flying"]);
  air.creature(0, 3, 3); air.creature(0, 3, 3, ["Reach"]);
  eq(blocks(air, [f], level), {}, "nor with one that reaches a flyer and one that does not");
  const two = table({lives: [5, 40, 40, 40]}), b = two.creature(1, 9, 9, M);
  two.creature(0, 1, 1); two.creature(0, 1, 1);
  eq(blocks(two, [b], level, {change: (c) => ({...c, capped: {by: "attackerId", most: {[b]: 1}}})}), {}, "nor two where one may block it at most");
  eq(blocks(two, [b], level, {change: (c) => {c.options.forEach((o) => {o.mana = 1;}); return {...c, budget: {by: "mana", most: 1}};}}), {}, "nor one of two when it can pay for only one");
}

/* ---- The model: which pair, and when it is worth it ---- */
const C = (cardId, power, toughness, keywords = [], more = {}) => ({cardId, power, toughness, keywords, ...more});
const on = pairing({pilotRules: 2}), run = (attackers, blockers, life = 40) => {
  const out = defend({attackers, blockers, life, canPair: on, worth});
  return [[...out.blocks].map(([a, b]) => [a, [b].flat().map((c) => c.cardId)]), out.through, out.attackersLost.map((c) => c.cardId), out.blockersLost.map((c) => c.cardId)];
};
eq([pairing({}), pairing({pilotRules: 1}), pairing(null)], [null, null, null], "an older match has no pairs");
eq(run([C(1, 3, 3, M)], [C(11, 2, 4), C(12, 2, 4)]), [[[1, [11, 12]]], 0, [1], []], "at forty life two that kill it and live block it");
eq(run([C(1, 5, 5, M)], [C(11, 3, 3), C(12, 3, 3)]), [[[1, [11, 12]]], 0, [1], [11]], "and two that kill it for one of them");
eq(run([C(1, 6, 9, M)], [C(11, 2, 2), C(12, 2, 2)]), [[], 6, [], []], "but not two that die for nothing, while its life can take it");
eq(run([C(1, 10, 10, M), C(2, 9, 9), C(3, 9, 9)], [C(11, 1, 1), C(12, 1, 1)], 15).slice(0, 2), [[[2, [11]], [3, [12]]], 10], "two blockers stop two nines, not one ten");
eq(run([C(1, 8, 4, ["Menace", "Trample"])], [C(11, 1, 3), C(12, 1, 2)], 5).slice(0, 2), [[[1, [12, 11]]], 3], "a trampler goes over the toughness of both");
eq(absorb([C(1, 9, 9, M)], [C(11, 1, 1), C(12, 1, 1)], mayBlock, on), 0, "and the reserve's model knows two stop it");
eq([fightTwo(C(1, 4, 4), [C(11, 2, 2), C(12, 2, 2)], worth), fightTwo(C(1, 2, 2, ["Deathtouch"]), [C(11, 1, 5), C(12, 1, 6)], worth).lost.length], [{attackerDies: true, lost: [C(11, 2, 2), C(12, 2, 2)]}, 2], "four damage kills both of two 2/2s, and deathtouch any two");
eq(fightTwo(C(1, 3, 2), [C(11, 2, 1, ["First Strike"]), C(12, 5, 1)], worth), {attackerDies: true, lost: []}, "a first striker that kills it first loses nothing");
eq(fightTwo(C(1, 3, 6, ["First Strike"]), [C(11, 1, 9), C(12, 5, 3)], worth).attackerDies, false, "and one it kills first never hits back");
eq(fightTwo(C(1, 9, 9, ["Indestructible"]), [C(11, 9, 9), C(12, 12, 9, ["Indestructible"])], worth), {attackerDies: false, lost: [C(11, 9, 9)]}, "nothing indestructible dies");

const held = (pairs) => reserveFor({candidates: [C(11, 2, 2), C(12, 1, 1), C(13, 4, 4)], guards: [], foes: [{playerId: 1, life: 40}], myLife: 30, theirs: () => [C(1, 33, 33, M)], blockersOf: () => [],
  threatOf: () => 1, through: (at, by) => absorb(at, by, mayBlock, pairs ? on : null), worth, risk: 0.25, pairs}).sort();
eq([held(true), held(false)], [[11, 12], []], "the two least are held home together, though neither alone would help");

/* ---- Planning: two held home for it, and an attack with one of its own ---- */
{
  const t = table({lives: [30, 40], players: 2});
  t.creature(1, 33, 33, M, {tapped: true});
  const mine = [t.creature(0, 2, 2), t.creature(0, 2, 2), t.creature(0, 2, 2)];
  const choice = {id: "declare-attackers:17:0", min: 0, max: 3, exclusiveBy: "cardId", options: mine.map((cardId, index) => ({index, cardId, defenderId: 1}))};
  const sent = (rules) => pilotAt("hard").answer({...projectFor(t.state, 0, {combat: true}), phase: "COMBAT_DECLARE_ATTACKERS", turnPlayerId: 0, ...(rules ? {pilotRules: rules} : {})}, choice).indices.length;
  ok(sent(2) <= 1, "Hard keeps two home for thirty-three with menace");
  eq(sent(0), 3, "where nothing it held used to help, so all three went");
}
{
  const t = table({lives: [40, 5], players: 2}), mine = t.creature(0, 6, 1, M);
  t.creature(1, 1, 1); t.creature(1, 1, 1);
  const view = (rules) => ({...projectFor(t.state, 0, {combat: true}), phase: "COMBAT_DECLARE_ATTACKERS", turnPlayerId: 0, pilotRules: rules});
  const choice = {id: "declare-attackers:17:0", min: 0, max: 1, options: [{index: 0, cardId: mine, defenderId: 1}]};
  const note = (rules) => pilotAt("hard").behaviorOf(view(rules), {choice, answer: {indices: [0]}}).filter((n) => n.note === "lethal").length;
  eq([note(1), note(2)], [1, 0], "and six with menace at five life is no sure kill where two could block it");
}

/* ---- The match says it to its seats ---- */
{
  ok(PILOT_RULES >= 2, "a new match's seats block with two");
  const deck = {commander: ["Felothar the Steadfast"], cards: Array(99).fill("Forest")}, told = async (extra) => {
    const views = [];
    const seats = [{seatId: "s0", name: "A", pilot: "house", level: "normal", ...deck}, {seatId: "s1", name: "B", pilot: "human", ...deck}];
    await startRoom({storage: memoryStorage(), cards: tableDefinition, matchId: "told", seed: "told", pod: {...extra, passEmpty: true, seats},
      pilot: (options) => {const p = seatPilot(options); return {...p, answer: (view, choice) => {views.push(view.pilotRules); return p.answer(view, choice);}};}});
    return [...new Set(views)];
  };
  eq([await told({pilotRules: PILOT_RULES}), await told({pilotRules: 1}), await told({})], [[PILOT_RULES], [undefined], [undefined]], "and only a match launched with it");
}

console.log(`engine-menace-blocks: ${t0.checks} checks passed`);
