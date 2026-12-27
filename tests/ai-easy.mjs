/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* EASY, GENTLER (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, section 5: "slow, never senseless"). Rob's range for his win rate at
 * Easy is 45 to 65%, and two of his decks fell short of it against his own AI decks. So an Easy seat of a new match makes the three
 * mistakes it always made, more often: here each is counted over many seeds, beside an older match's and Normal's, with what it never does.
 */
import assert from "node:assert/strict";
import {LADDER, EASIER, EASY_RULES} from "../game/engine/pilots/ladder.mjs";
import {seatPilot, PILOT_RULES} from "../game/room/room.mjs";
import {table, moment, cast, cards, counted} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const N = 200, SEEDS = Array.from({length: N}, (_, i) => `seed-${i}`), OLD = EASY_RULES - 1;
const pilot = (level, seed, rules) => seatPilot({seat: 0, cards, level, persona: null, seed, ladder: true, pressure: true, rules});
const seen = (t, at, rules) => ({...moment(t, at), pilotRules: rules, pilotDeeds: {did: {}, gained: {}}, pilotGoing: []});
const share = (is) => SEEDS.filter(is).length / N, near = (a, b) => Math.abs(a - b) < 0.1;

ok(PILOT_RULES >= EASY_RULES, "a new match has it");
ok(EASIER.oneSpell > LADDER.easy.oneSpell && EASIER.block < LADDER.easy.block && EASIER.finish < LADDER.easy.finish, "each mistake is more frequent than it was");

/* ---- One spell when two were affordable ---- */
{
  const t = table(); t.hand("Divination"); t.lands(5); const tapped = t.lands(2); for (const id of tapped) t.state.objects[id].tapped = true;
  const second = (level, rules, from = "hand") => share((s) => pilot(level, s, rules).choose(seen(t, {}, rules), [{kind: "pass"}, cast("Divination", [], {from, payment: {mana: {U: 1, C: 2}, life: 0}})]).kind === "cast");
  const [now, before, normal] = [second("easy", PILOT_RULES), second("easy", OLD), second("normal", PILOT_RULES)];
  ok(near(now, 1 - EASIER.oneSpell) && near(before, 1 - LADDER.easy.oneSpell), `a second spell it could pay for: ${now} of the time, ${before} in an older match`);
  ok(now < before && before < normal, `and Normal oftener than either: ${normal}`);
}

/* ---- A good block missed, one that saves it never ---- */
{
  const blocks = (life, level, rules) => {
    const t = table({lives: [life, 40, 40, 40]}), big = t.creature(1, 3, 3, [], {tapped: true}), wall = t.creature(0, 4, 5);
    const view = seen(t, {phase: "COMBAT_DECLARE_BLOCKERS", turn: 1, combat: {attacks: [{attacker: big, defender: 0, blockers: []}]}}, rules);
    return share((s) => (pilot(level, s, rules).answer(view, {id: "declare-blockers:0:17", options: [{index: 0, cardId: wall, attackerId: big}], min: 0, max: 1})?.indices ?? []).length === 1);
  };
  const [now, before] = [blocks(40, "easy", PILOT_RULES), blocks(40, "easy", OLD)];
  ok(near(now, EASIER.block) && near(before, LADDER.easy.block), `a block that kills and costs nothing: ${now} of the time, ${before} in an older match`);
  eq(blocks(3, "easy", PILOT_RULES), 1, "one that would kill it is always blocked");
}

/* ---- A kill not seen ---- */
{
  const t = table({lives: [40, 40, 4, 40]}), mine = t.creature(0, 4, 4); t.creature(1, 1, 1); t.creature(3, 1, 1);
  const options = [1, 2, 3].map((defenderId, index) => ({index, cardId: mine, defenderId}));
  const kills = (level, rules) => share((s) => pilot(level, s, rules).answer(seen(t, {phase: "COMBAT_DECLARE_ATTACKERS"}, rules), {id: "declare-attackers:0:17", options, min: 0, max: 3})?.indices[0] === 1);
  const [now, before] = [kills("easy", PILOT_RULES), kills("easy", OLD)];
  ok(now < before && now >= EASIER.finish - 0.1, `a seat it could kill: taken ${now} of the time, ${before} in an older match`);
  eq([kills("normal", PILOT_RULES), kills("hard", PILOT_RULES)], [1, 1], "and by Normal and Hard always");
}
eq(["normal", "hard"].map((level) => LADDER[level].oneSpell), [0.25, 0], "no other level is touched");

console.log(`ai-easy: ${t0.checks} checks passed.`);
