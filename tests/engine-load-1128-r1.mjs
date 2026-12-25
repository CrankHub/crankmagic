/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH R1: A COUNTER TRIGGER AND A COPY ITS CASTER CONTROLS (ROB-561, ROB-562).
 *
 * Two rules, each held by its card's scenarios: "whenever a spell or ability you control counters a spell" (Baral, Chief of
 * Compliance; CR 701.6a, 603.2) -- by a spell, by an ability (ward), never an opponent's counter, never an ability countered --
 * and a spell copy controlled, and its targets chosen anew, by the triggering spell's caster (Bonus Round; CR 707.10c). This
 * suite runs those cards' scenarios -- fast, so the path's breaks are caught without the whole card suite -- and holds what
 * the scenarios cannot reach: what a script may not say, and the coverage tool's reading of Forge's `Countered`, which serves
 * Lullmage Mentor too.
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {FORGE_TRIGGER, missingFor} from "../game/tools/engine-constructs.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const PATH = ["Baral, Chief of Compliance", "Bonus Round"];

/* ---- every card of the path playable, and each of its scenarios passing ---- */
{
  for (const name of PATH) ok(index.resolve(name)?.playable === true, `${name} is playable`);
  const files = loadCardScenarios().filter((f) => PATH.includes(f.scenarios.card));
  eq(files.length, PATH.length, "each card of the path has its scenarios");
  for (const {scenarios: file} of files) for (const scenario of file.scenarios) {
    runScenario(scenario, index.definition, file.fixtures ?? {});
    checks += 1;
  }
}

/* ---- what a script may say ---- */
const creature = (trigger) => compileScript({schema: "CrankCardScript@1", identity: {name: "Odd", oracleId: "x", types: ["Creature"], subtypes: [], manaCost: "{U}",
  colors: ["U"], colorIdentity: ["U"], power: 1, toughness: 1}, oracleText: "Odd.",
  abilities: [{kind: "triggered", text: "Odd.", trigger, effects: [{effect: "draw", count: 1}]}]});
{
  const yours = creature({on: "countered", by: "you"});
  eq(yours.problems, [], "\"whenever a spell or ability you control counters a spell\" compiles");
  eq(yours.definition.abilities[0].trigger, {on: "GameEventSpellResolved", countered: true, by: "you"}, "to a countered spell, by you");
  eq(creature({on: "countered"}).definition.abilities[0].trigger.by, "you", "by you when it says no one");
  ok(creature({on: "countered", by: "opponent"}).problems.length > 0, "an opponent's counter is not built, and refused");
}

/* ---- the coverage tool: Forge's Countered is the engine's "countered" (Baral, Lullmage Mentor) ---- */
{
  eq(FORGE_TRIGGER.Countered, "countered", "Forge's Countered trigger maps to \"countered\"");
  /* Lullmage Mentor's needs as the inventory records them: no trigger missing. */
  const lullmage = {apis: ["Token", "Counter"], triggers: ["Countered"], statics: [], replacements: [], keywords: [], options: ["OptionalDecider"], counts: []};
  eq(missingFor(lullmage).filter((gap) => gap.kind === "trigger"), [], "Lullmage Mentor's trigger is one the engine builds");
}

console.log(`engine-load-1128-r1: ${checks} checks passed -- Baral's counter trigger (yours, a spell's or an ability's, never an opponent's, never an ability countered) and Bonus Round's copy, the caster's to control and aim.`);
