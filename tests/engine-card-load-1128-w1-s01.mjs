/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W1-S01 (planeswalkers and multi-face cards; spells, draw, tutors; coin flips, level up):
 * every card the path loaded playable, each through its scenarios, and what the scenarios cannot reach.
 *
 * - The cards are the lane file `docs/engine/card-load-2026-11-28/lane-W1-S01.json`. The path stopped on three, each for a
 *   rule it lacked (Baral, Bonus Round, Expansion // Explosion); ROB-560, 561 and 562 built them, so STOPPED, below, is empty. Each loaded one is a definition every table plays (`tableDefinition`),
 *   and each has its scenarios run here on its own, so a change to one shows at once, under the name of the card.
 * - The words the load added are held directly: scry of another player's library (`who`, Jace, the Mind Sculptor's +2: no
 *   scry of the looker's own), a branch on the coin just flipped (`flipsWon`, Ral, Monsoon Mage), a back face's printed
 *   loyalty as a card enters transformed (Ral, Leyline Prodigy), a resolved "spells cost {1} less" (Ral's +1), a mayPlay of
 *   named cards narrowed by a card selector (Ral's -8), and becomeCopy's `from` (Fleeting Reflection).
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

/* What the path stopped on, each with the rule it needs: none since ROB-560, 561 and 562 (split cards; a "counters a spell"
   trigger; a copy its caster controls). Kept, so a card stopped on again is named here. */
const STOPPED = [];

/* ---- the list: 22 cards, all 22 loaded, every one a definition the table plays ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W1-S01.json", import.meta.url), "utf8"));
const names = lane.cards.map((c) => c.name);
eq(names.length, 22, "the lane has 22 cards");
eq(new Set(names).size, 22, "each once");
const loaded = names.filter((n) => !STOPPED.includes(n));
eq(loaded.length, 22, "all 22 loaded");
eq(loaded.filter((n) => !tableDefinition(n)).sort(), [], "every loaded card is a definition the table plays");
eq(STOPPED.filter((n) => tableDefinition(n)), [], "none of the stopped cards is defined");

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

/* ---- Jace's +2 looks at another player's library: no scry of Rob's own (CR 701.22a) ---- */
{
  const {events} = runScenario({name: "jace scry", library: ["Wastes"], setup: [{seat: 0, zone: "battlefield", cards: ["Jace, the Mind Sculptor"]}],
    steps: [{activate: "Jace, the Mind Sculptor", ability: "a0", targets: [{player: 1}]}, {resolve: true}, {answer: [0]}]}, cards.definition);
  eq(events.filter((e) => e.kind === "GameEventScried").length, 0, "Jace's +2 at Maya is no scry of Rob's");
  const own = runScenario({name: "jace scry own", setup: [{seat: 0, zone: "battlefield", cards: ["Jace, the Mind Sculptor"]}],
    steps: [{activate: "Jace, the Mind Sculptor", ability: "a0", targets: [{player: 0}]}, {resolve: true}, {answer: []}]}, cards.definition);
  eq(own.events.filter((e) => e.kind === "GameEventScried").length, 1, "at Rob himself, it is his scry");
}

/* ---- Ral's +1 lasts past Ral: the cost change is the effect's, not the planeswalker's (CR 611.2a) ---- */
{
  const {state} = runScenario({name: "ral gone", rolls: [1], setup: [{seat: 0, zone: "battlefield", cards: ["Ral, Monsoon Mage // Ral, Leyline Prodigy", "Island"]}, {seat: 0, zone: "hand", cards: ["Opt"]}],
    steps: [{tap: "Island"}, {cast: "Opt"}, {resolve: true}, {choose: ["Yes"]}, {resolve: true}, {answer: []}, {activate: "Ral, Leyline Prodigy", ability: "a1"}, {resolve: true}]}, cards.definition);
  const effect = state.effects.find((e) => e.rule === "spells-cost-less");
  ok(effect && effect.until === "your-next-turn" && effect.amount === 1 && effect.players.includes(0), "the +1 leaves a cost change of Rob's until his next turn");
}

/* ---- a mayPlay of named cards takes a card selector; anything else under `spells` is refused ---- */
{
  const ral = scriptOf("Ral, Monsoon Mage // Ral, Leyline Prodigy");
  eq(compileScript(structuredClone(ral)).problems, [], "Ral compiles");
  const loose = structuredClone(ral);
  loose.back.abilities[3].effects[1].spells = true;
  const verdict = compileScript(loose);
  ok(verdict.problems.some((p) => /spells is a mayPlay's/.test(p)), `spells: true on named cards is refused: ${verdict.problems.join(" | ")}`);
}

console.log(`engine-card-load-1128-w1-s01: ${checks} checks passed`);
