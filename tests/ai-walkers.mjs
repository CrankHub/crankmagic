/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A PLANESWALKER CLOSE TO ITS ULTIMATE (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 6.3). Over the seeded games with a
 * planeswalker deck in the first seat, Hard went at walkers less than Normal, and half of those within two turns of an ultimate got there.
 * Here removal at Normal and Hard is worth spending on one, over a bigger body, and every Hard seat watches for it, whatever its persona.
 */
import assert from "node:assert/strict";
import {playedDials, WALKER_RULES} from "../game/engine/pilots/ladder.mjs";
import {dialsOf, WATCHES_STRONG} from "../game/engine/pilots/pressure.mjs";
import {dispositionFor} from "../game/engine/pilots/roster.mjs";
import {seatPilot, PILOT_RULES} from "../game/room/room.mjs";
import {table, moment, cast, on, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const dials = (id, level, rules = PILOT_RULES) => playedDials(dialsOf(dispositionFor(level, id)), level, WATCHES_STRONG, rules);
const pilot = (level, persona, rules = PILOT_RULES) => seatPilot({seat: 0, cards, level, persona, seed: "s", ladder: true, pressure: true, rules});

/* ---- Who watches ---- */
{
  const everyone = ["vera", "dane", "rook", "marcus", "sable", "benny", "june"];
  ok(everyone.every((id) => dials(id, "hard").walkerPressure >= 0.6 && dials(id, "hard").ultimateWatch >= 0.6), "every Hard seat goes at walkers and watches their ultimates");
  ok(dials("vera", "hard").ultimateWatch > dials("dane", "hard").ultimateWatch && dials("vera", "hard").walkerPressure > dials("dane", "hard").walkerPressure, "and Vera, who is known for it, still more than Dane");
  eq([dials("sable", "hard", WALKER_RULES - 1).walkerPressure, dials("sable", "normal").walkerPressure < 0.6], [0.3, true], "a match from before, and Normal, play the persona's own");
}

/* ---- What removal is kept for ---- */
{
  /* Seat 3's body attacks while seat 2's planeswalker sits there; or it is the end of the turn before this seat's own. */
  const at = (level, {loyalty = 7, big = [5, 5], persona = "dane", rules = PILOT_RULES, end = false} = {}) => {
    const t = table(), walker = t.real(2, "Elspeth, Sun's Champion", {counters: {loyalty}}), body = t.creature(3, ...big);
    const v = {...moment(t, {turn: 3, ...(end ? {phase: "END_OF_TURN"} : {phase: "COMBAT_DECLARE_ATTACKERS", combat: {attacks: [{attacker: body, defender: 0}], blocks: []}})}), pilotRules: rules, pilotDeeds: {did: {}, gained: {}}, pilotGoing: []};
    const a = pilot(level, persona, rules).choose(v, [{kind: "pass"}, ...[walker, body].map((id) => cast("Anguished Unmaking", on(id), {hostile: true}))]);
    return a.kind !== "cast" ? "waits" : a.targets[0].id === walker ? "walker" : "body";
  };
  eq(LEVELS.map((level) => at(level)), ["body", "waits", "waits"], "with a walker next to its ultimate, Normal and Hard let an attacker through; Easy shoots it");
  eq(LEVELS.slice(1).map((level) => at(level, {end: true})), ["walker", "walker"], "and take the walker at the end of the turn before their own");
  eq(LEVELS.slice(1).map((level) => at(level, {loyalty: 1})), ["body", "body"], "a walker far from its ultimate is not waited for");
  eq(LEVELS.slice(1).map((level) => at(level, {rules: WALKER_RULES - 1})), ["body", "body"], "and a match from before shoots the attacker");
}

console.log(`ai-walkers: ${t0.checks} checks passed`);
