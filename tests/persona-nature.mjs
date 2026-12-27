/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* SABLE, BENNY, MARCUS AND JUNE ON SET BOARDS (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 6.2). In whole games what these four
 * do follows the deck they hold, so who they are is checked here: Sable hits back at whoever hit her last, Benny keeps off a seat that is
 * not the one to stop, Marcus takes the same best attack every time, June varies hers. And what none of it ever outranks, at any level:
 * an attack that would kill them is blocked, a kill that is there is taken, and a spell that would end their game is stopped.
 */
import assert from "node:assert/strict";
import {seatPilot, PILOT_RULES} from "../game/room/room.mjs";
import {GRUDGE_RULES} from "../game/engine/pilots/ladder.mjs";
import {table, moment, cast, spell, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const FOUR = ["sable", "benny", "marcus", "june"], SEEDS = Array.from({length: 40}, (_, i) => `seed-${i}`);
const pilotOf = (id, level, seed = "s") => seatPilot({seat: 0, cards, level, persona: id, seed, ladder: true, rules: PILOT_RULES});
const seen = (t, at, more = {}) => ({...moment(t, at), pilotRules: PILOT_RULES, pilotDeeds: {did: {}, gained: {}}, pilotGoing: [], ...more});
/** Whom each of its creatures is sent at: the seats, one an attacker. */
const swing = (id, level, t, mine, more, seed) => {
  const options = mine.flatMap((cardId, i) => [1, 2, 3].map((defenderId, k) => ({index: 3 * i + k, cardId, defenderId})));
  const a = pilotOf(id, level, seed).answer(seen(t, {phase: "COMBAT_DECLARE_ATTACKERS"}, more), {id: "declare-attackers:0:17", options, min: 0, max: options.length});
  return (a?.indices ?? []).map((i) => options[i].defenderId);
};

/* ---- What no persona outranks ---- */
{
  /* Eleven life, a 9/9 and a 3/3 coming: the 9/9 must be met, at the cost of a creature. */
  const t = table({lives: [11, 40, 40, 40]}), big = t.creature(1, 9, 9, [], {tapped: true}), small = t.creature(1, 3, 3, [], {tapped: true}), mine = [t.creature(0, 2, 2), t.creature(0, 2, 2)];
  const attacks = [big, small].map((attacker) => ({attacker, defender: 0, blockers: []}));
  const options = mine.flatMap((cardId, i) => [big, small].map((attackerId, k) => ({index: 2 * i + k, cardId, attackerId})));
  const met = (id, level, seed) => {const a = pilotOf(id, level, seed).answer(seen(t, {phase: "COMBAT_DECLARE_BLOCKERS", turn: 1, combat: {attacks}}), {id: "declare-blockers:0:17", options, min: 0, max: 2}); return (a?.indices ?? []).some((i) => options[i].attackerId === big);};
  for (const id of FOUR) eq(LEVELS.map((level) => SEEDS.filter((s) => met(id, level, s)).length), [40, 40, 40], `${id}: an attack that would kill is blocked at every level, whatever the seed`);
}
{
  /* Seat 2 at three life with nothing back; seat 1 hit her hard, and seat 3 is the biggest board. */
  const t = table({lives: [40, 40, 3, 40]}), mine = [t.creature(0, 4, 4)];
  t.creature(1, 1, 1); t.creature(3, 6, 6); t.creature(3, 6, 6);
  const grudge = {pilotCombat: {taken: {1: 20}, dealt: {}}};
  for (const id of FOUR) eq(["normal", "hard"].map((level) => SEEDS.filter((s) => swing(id, level, t, mine, grudge, s)[0] === 2).length), [40, 40], `${id}: a kill that is there is taken at Normal and Hard`);
}
{
  const t = table({lives: [20, 40, 40, 40]}); t.hand("Counterspell"); t.lands(3); for (let i = 0; i < 3; i += 1) t.creature(0, 5, 5);
  const stops = (id, level, seed) => {const stack = [spell(1, "Wrath of God")]; return pilotOf(id, level, seed).choose(seen(t, {turn: 1, stack}), [{kind: "pass"}, cast("Counterspell", [{kind: "object", id: stack[0].cardId}])]).kind === "cast";};
  for (const id of FOUR) eq(["normal", "hard"].map((level) => SEEDS.filter((s) => stops(id, level, s)).length), [40, 40], `${id}: a spell that would sweep their board is stopped, the group hug's too`);
}

/* ---- Who each of them is ---- */
const often = (id, level, t, mine, more, is) => SEEDS.filter((s) => is(swing(id, level, t, mine, more, s))).length;
const hitBy = (n) => ({pilotCombat: {taken: {[n]: 10}, dealt: {}}});
{
  /* Three seats alike, but for who hit whom. */
  const t = table(), mine = [t.creature(0, 4, 4, ["Flying"])];
  for (const seat of [1, 2, 3]) t.creature(seat, 2, 2);
  const at = (id, level, n, more = hitBy(n)) => often(id, level, t, mine, more, (s) => s[0] === n);
  eq([1, 2, 3].map((n) => at("sable", "hard", n)), [40, 40, 40], "Sable at Hard goes at whoever hit her last");
  ok([1, 2, 3].every((n) => at("sable", "normal", n) >= 20 && at("sable", "normal", n) >= 1.5 * at("sable", "normal", n, {})), "and at Normal most often, where it never showed before");
  ok([1, 2, 3].every((n) => at("sable", "normal", n) < 40), "though never every time: within reason");
  eq(at("sable", "normal", 2, {pilotCombat: {taken: {2: 10}, dealt: {2: 10}}}), at("sable", "normal", 2, {}), "one paid back in full is as if they never had");
  eq(["normal", "hard"].map((level) => [1, 2, 3].map((n) => at("marcus", level, n) === at("marcus", level, n, {}))), [[true, true, true], [true, true, true]], "Marcus holds none: being hit changes nothing");
  eq([often("marcus", "hard", t, mine, {}, (s) => s[0] === 1), often("june", "hard", t, mine, {}, (s) => s[0] === 1) < 40], [40, true], "at Hard he makes the same best attack every time, and June varies hers");
  ok(often("benny", "normal", t, mine, {}, (s) => s.length === 0) > often("marcus", "normal", t, mine, {}, (s) => s.length === 0), "Benny holds back more than Marcus does");
  /* An older match: the grudge at the weight it had. */
  const before = (n, more) => {const options = [1, 2, 3].map((defenderId, index) => ({index, cardId: mine[0], defenderId}));
    return SEEDS.filter((seed) => {const p = seatPilot({seat: 0, cards, level: "normal", persona: "sable", seed, ladder: true, rules: GRUDGE_RULES - 1});
      return options[p.answer(seen(t, {phase: "COMBAT_DECLARE_ATTACKERS"}, more), {id: "declare-attackers:0:17", options, min: 0, max: 3}).indices[0]]?.defenderId === n;}).length;};
  ok([1, 2, 3].every((n) => before(n, hitBy(n)) < 20), "a match from before plays the grudge as it did");
}
{
  /* Seat 3 clearly ahead, and it was somebody else who hit her. */
  const t = table(), mine = [t.creature(0, 4, 4, ["Flying"]), t.creature(0, 4, 4, ["Flying"])];
  for (let i = 0; i < 5; i += 1) t.creature(3, 6, 6, ["Defender"]);
  t.creature(1, 2, 2); t.creature(2, 2, 2);
  eq([1, 2].map((n) => often("sable", "hard", t, mine, hitBy(n), (s) => s.every((d) => d === 3) && s.length > 0)), [40, 40], "with a seat clearly ahead Sable goes at it, whoever hit her");
  ok([1, 2].every((n) => often("sable", "normal", t, mine, hitBy(n), (s) => s[0] === n) < 20), "and at Normal a grudge does not take over from who must be stopped");
  eq(often("benny", "hard", t, mine, {}, (s) => s.length > 0 && s.every((d) => d === 3)), 40, "Benny goes at the one who has to be stopped");
  ok(often("benny", "normal", t, mine, {}, (s) => s[0] === 1 || s[0] === 2) < often("marcus", "normal", t, mine, {}, (s) => s[0] === 1 || s[0] === 2), "and off the others more than Marcus does");
}

console.log(`persona-nature: ${t0.checks} checks passed.`);
