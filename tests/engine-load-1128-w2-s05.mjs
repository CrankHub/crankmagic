/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S05 (STACK, COPIES, COUNTERS, CONTROL; LANDS AND MANA): THE PATH'S CARDS, AND WHAT THEIR
 * SCENARIOS CANNOT REACH.
 *
 * The path's rules are each held by a card's scenarios: a mana ability paid with the untap symbol (Pili-Pala; CR 107.6). This
 * suite runs the path's cards' scenarios -- fast, so the path's breaks are caught without the whole card suite -- and holds what
 * a scenario cannot say: what a script may not say.
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
export const PATH = ["Mugato", "Topiary Panther", "Muddle the Mixture", "Confusticate and Bebother", "Kinnan, Bonder Prodigy", "Staff of Compleation",
  "Blighted Woodland", "Pili-Pala", "Ragamuffin Raptor", "Roar of Reclamation", "Saurian Explorer", "Spine of Ish Sah", "Temporal Conqueror",
  "Summer Bloom", "Swarm Intelligence"];

/* ---- every card of the path playable, and each of its scenarios passing ---- */
{
  for (const name of PATH) ok(index.resolve(name)?.playable === true, `${name} is playable`);
  const files = loadCardScenarios().filter((f) => PATH.includes(f.scenarios.card));
  eq(files.length, PATH.length, "each card of the path has its scenarios");
  /* And an older card whose definition the path changed: Drift of Phantasms's transmute, "the same mana value as this card". */
  files.push(...loadCardScenarios().filter((f) => ["Drift of Phantasms"].includes(f.scenarios.card)));
  for (const {scenarios: file} of files) for (const scenario of file.scenarios) {
    runScenario(scenario, index.definition, file.fixtures ?? {});
    checks += 1;
  }
}

/* ---- what a script may say ---- */
const script = (abilities, more = {}) => ({schema: "CrankCardScript@1", identity: {name: "Odd", oracleId: "x", types: ["Artifact"], subtypes: [], manaCost: "{2}", colors: [],
  colorIdentity: [], ...more}, oracleText: "Odd.", abilities});
{
  /* The untap symbol in a mana ability (Pili-Pala; CR 107.6): a mana ability that untaps its source. */
  const q = compileScript(script([{kind: "activated", mana: true, text: "Odd.", cost: [{atom: "mana", cost: "{2}"}, {atom: "{Q}"}], effects: [{effect: "addMana", anyColor: true}]}]));
  eq(q.problems, [], "{2}, {Q}: Add one mana of any color compiles");
  const ability = q.definition?.abilities?.find((a) => a.kind === "mana");
  eq([ability?.untapSelf, ability?.tapSelf], [true, false], "as a mana ability that untaps its source and does not tap it");
}

{
  /* Transmute's "a card with the same mana value as this card" (Muddle the Mixture; CR 702.53a): an amount, counted as the search begins. */
  const transmute = (exactly) => compileScript(script([{kind: "activated", zone: "hand", timing: "sorcery", text: "Odd.", cost: [{atom: "mana", cost: "{1}{U}{U}"}, {atom: "discard", self: true}],
    effects: [{effect: "chooseCard", zone: "library", selector: {manaValue: {exactly}}, to: "hand", reveal: true, shuffle: true}]}]));
  eq(transmute({manaValueOf: "self"}).problems, [], "the same mana value as this card compiles");
}

console.log(`engine-load-1128-w2-s05: ${checks} checks passed`);
