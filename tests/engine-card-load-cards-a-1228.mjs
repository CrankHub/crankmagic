/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF ROB'S DECEMBER 28 HAND-OFF, LANE CARDS-A (ROB-727): four cards his decks use that no table could seat --
 * Thermo-Alchemist (D9 Ashling), Privileged Position (D1 Atraxa), Hydra's Growth (D3 Selvala) and United Front (D8 Odric).
 * Each is a definition every table plays by its own name, written by hand, with its scenarios run here, the hand-off's
 * "Prove:" clauses among them. docs/engine/card-load-rob-decks-2026-12-28/cards-a.md is the lane note.
 */
import assert from "node:assert/strict";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {legalActions} from "../game/engine/rules/actions.mjs";
import {tableCards} from "../cloud/game-room.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const names = ["Thermo-Alchemist", "Privileged Position", "Hydra's Growth", "United Front"];
for (const name of names) {
  ok(tableDefinition(name), `${name}: a definition the table plays`);
  ok(tableCards(name), `${name}: seated by its own name at a table (cloud/game-room.mjs)`);
}

/* ---- each card's scenarios, run ---- */
const cards = loadCardIndex();
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => names.includes(f.card));
eq(files.map((f) => f.card).sort(), [...names].sort(), "each card has its scenarios");
for (const file of files) {
  ok(file.scenarios.length >= 2, `${file.card}: a way and an edge, two scenarios or more`);
  for (const scenario of file.scenarios) { runScenario(scenario, cards.definition, file.fixtures ?? {}); checks += 1; }
}

/* ---- United Front's X is asked as Secure the Wastes' is: one offer for each X the untapped lands pay ---- */
const {state} = runScenario({name: "X offers", pooledTaps: true, xTaps: true,
  setup: [{seat: 0, zone: "battlefield", cards: ["Plains", "Plains", "Plains", "Plains", "Plains"]},
    {seat: 0, zone: "hand", cards: ["United Front", "Secure the Wastes"]}]}, cards.definition);
const offers = (card) => legalActions(state, 0).filter((a) => a.kind === "cast" && a.label === card);
eq(offers("United Front").map((a) => a.x), [0, 1, 2, 3], "United Front: X from 0 to 3, {W}{W} kept back");
eq(offers("Secure the Wastes").map((a) => a.x), [0, 1, 2, 3, 4], "Secure the Wastes: X from 0 to 4, {W} kept back");
eq(Object.keys(offers("United Front")[1]).sort(), Object.keys(offers("Secure the Wastes")[1]).sort(), "the two offers have the same shape, so the board asks for X the same way");

console.log(`engine-card-load-cards-a-1228: ${checks} checks passed`);
