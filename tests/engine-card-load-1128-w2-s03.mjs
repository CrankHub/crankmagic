/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, WAVE 2, PATH W2-S03 (planeswalkers and multi-face cards; graveyard and recursion; ROB-558):
 * every card the path loaded playable, each through its scenarios and offered from untapped lands, and what the scenarios
 * cannot reach of the engine changes it made.
 *
 * - The cards are the lane file `docs/engine/card-load-2026-11-28/lane-W2-S03.json` (25, Tiers 3 and 4). Each loaded one is
 *   a definition every table plays (`tableDefinition`), with its scenarios run here on its own. STOPPED names each card the
 *   path stopped on with the rule it needs, so loading one without moving it fails here.
 * - The engine words the path added are held directly: a "return two lands you control" cost (`returnToHand` `count`,
 *   Multani, Yavimaya's Avatar).
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios, loadCardScripts} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* What the path stopped on, each with the rule it needs. */
const STOPPED = {
  "Sarkhan, Fireblood": "not yet written",
  "Dack Fayden": "not yet written",
  "Karn Liberated": "not yet written",
  "Nicol Bolas, Dragon-God": "not yet written",
  "Sorin, Lord of Innistrad": "not yet written",
  "Teferi, Master of Time": "not yet written",
  "Halvar, God of Battle // Sword of the Realms": "not yet written",
  "Neoform": "not yet written",
  "Ajani, Mentor of Heroes": "not yet written",
  "Gideon Blackblade": "not yet written",
  "Vivien, Monsters' Advocate": "not yet written",
  "Nissa, Resurgent Animist": "not yet written",
};

/* ---- the list: 25 cards, every one either loaded and played or stopped on with its rule ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S03.json", import.meta.url), "utf8"));
eq(lane.schema, "library-load-lane@1", "the lane file's schema");
const names = lane.cards.map((c) => c.name);
eq(names.length, 25, "the lane has 25 cards");
eq(new Set(names).size, 25, "each once");
eq(Object.keys(STOPPED).filter((n) => !names.includes(n)), [], "each card stopped on is one of the lane's");
const loaded = names.filter((n) => !STOPPED[n]);
eq(loaded.filter((n) => !tableDefinition(n)).sort(), [], "every loaded card is a definition the table plays");
eq(Object.keys(STOPPED).filter((n) => tableDefinition(n)), [], "none of the stopped cards is defined: one loaded is moved off STOPPED");

/* ---- each card's scenarios, run ---- */
const cards = loadCardIndex();
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => loaded.includes(f.card));
eq(files.map((f) => f.card).sort(), [...loaded].sort(), "each has its scenarios");
const fromUntapped = (s) => s.pooledTaps === true && s.abilityTaps === true && s.xTaps === true && s.hybridTaps === true;
for (const file of files) {
  ok(file.scenarios.length >= 2, `${file.card}: at least two scenarios`);
  /* AGENTS.md, "A card's ways are checked from the state a player is in": one offer from untapped lands, the table's flags. */
  ok(file.scenarios.some(fromUntapped), `${file.card}: one scenario offers it from untapped lands, with the table's flags`);
  for (const scenario of file.scenarios) { runScenario(scenario, cards.definition, file.fixtures ?? {}); checks += 1; }
}

const scriptOf = (name) => structuredClone(loadCardScripts().find((f) => f.script.identity.name === name).script);

/* ---- "Return two lands you control to their owner's hand" (Multani; CR 602.2b, 118.3): a set of `count`, one offer each ---- */
{
  const multani = "Multani, Yavimaya's Avatar";
  eq(compileScript(scriptOf(multani)).problems, [], "Multani compiles");
  for (const bad of [0, 1.5, "two"]) {
    const loose = scriptOf(multani);
    loose.abilities[3].cost[1].count = bad;
    ok(compileScript(loose).problems.length > 0, `a returnToHand count of ${JSON.stringify(bad)} is refused`);
  }
  /* Three lands: three sets of two, each returning both lands of its set and no other. */
  const setup = [{seat: 0, zone: "battlefield", cards: ["Forest", "Island", "Mountain"]}, {seat: 0, zone: "graveyard", cards: [multani]}, {seat: 0, zone: "hand", cards: ["Wastes", "Wastes"]}];
  const {state} = runScenario({name: "multani sets", setup, steps: [{tap: "Forest"}, {tap: "Island"},
    {expect: [{offers: {kind: "activate", card: multani}, count: 3, costs: [["Forest", "Island"], ["Forest", "Mountain"], ["Island", "Mountain"]]}]},
    {activate: multani, returnToHand: ["Forest", "Mountain"]}, {resolve: true}]}, cards.definition);
  const where = (name) => Object.values(state.objects).filter((o) => o.card === name).map((o) => o.zone);
  eq([where("Forest"), where("Island"), where("Mountain"), where(multani)], [["hand"], ["battlefield"], ["hand"], ["hand"]], "the two of the set chosen return, and Multani with them");
}

console.log(`engine-card-load-1128-w2-s03: ${checks} checks passed (${loaded.length} of 25 loaded, ${Object.keys(STOPPED).length} stopped on)`);
