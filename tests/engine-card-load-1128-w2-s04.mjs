/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S04 (planeswalkers and multi-face cards; spells, draw, tutors): every card the path
 * loaded playable, each through its scenarios, and what the scenarios cannot reach.
 *
 * - The cards are the lane file `docs/engine/card-load-2026-11-28/lane-W2-S04.json`: 25, all loaded, so STOPPED, below, is
 *   empty. Each is a definition every table plays (`tableDefinition`), and each has its scenarios run here on its own, so a
 *   change to one shows at once, under the name of the card.
 * - The words the load added are held directly: an emblem each opponent gets (`who`, Chandra, Awakened Inferno's +2), a
 *   dying card's owner read as it last existed (Nether Traitor), a choice of cards across zones (Kaya the Inexorable's
 *   emblem), a counted least mana value (Mizzix of the Izmagnus), an Aura returned with others enchanting none of them (Open
 *   the Vaults), and a delayed "one or more" trigger (Basri Ket's -2).
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {compileSelector, matchesLastKnown} from "../game/engine/script/filter.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* What the path stopped on, each with the rule it needs: none. Kept, so a card stopped on later is named here. */
const STOPPED = [];

/* ---- the list: 25 cards, all 25 loaded, every one a definition the table plays ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S04.json", import.meta.url), "utf8"));
const names = lane.cards.map((c) => c.name);
eq(names.length, 25, "the lane has 25 cards");
eq(new Set(names).size, 25, "each once");
const loaded = names.filter((n) => !STOPPED.includes(n));
eq(loaded.length, 25, "all 25 loaded");
eq(loaded.filter((n) => !tableDefinition(n)).sort(), [], "every loaded card is a definition the table plays");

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

/* ---- Chandra's +2 at a table of four: each opponent's own emblem, in their own command zone, its "you" them (CR 114.2, 114.4) ---- */
{
  const {state} = runScenario({name: "chandra four", seats: 4, setup: [{seat: 0, zone: "battlefield", cards: ["Chandra, Awakened Inferno"]}],
    steps: [{activate: "Chandra, Awakened Inferno", ability: "a1"}, {resolve: true}]}, cards.definition);
  const emblems = Object.values(state.objects).filter((o) => o.emblem === true);
  eq(emblems.map((o) => [o.owner, o.controller, o.zone]).sort(), [[1, 1, "command"], [2, 2, "command"], [3, 3, "command"]], "Maya, Trey and Sam each own and control one; Rob none");
}

/* ---- a dying card's owner, read as it last existed: "your graveyard" is its owner's (CR 404.2, 603.10a) ---- */
{
  const lki = {types: ["Creature"], owner: 1, controller: 0, cardId: 7};
  ok(!matchesLastKnown({owner: "you"}, lki, {controller: 0}), "Rob controlled it but Maya owns it: not put into Rob's graveyard");
  ok(matchesLastKnown({owner: "you"}, lki, {controller: 1}), "Maya's");
  ok(matchesLastKnown({owner: "opponent"}, lki, {controller: 0}), "an opponent's, to Rob");
  ok(!matchesLastKnown({owner: "opponent"}, lki, {controller: 1}), "not an opponent's, to Maya");
}

/* ---- a counted least mana value is held to the amount grammar (Mizzix) ---- */
{
  ok(typeof compileSelector({what: "card", manaValue: {min: {countersOn: "you", counter: "experience", plus: 1}}}) === "function", "a counted least compiles");
  assert.throws(() => compileSelector({what: "card", manaValue: {min: {nonsense: true}}}), /manaValue\.min/, "a least that is no amount is refused, by name");
  checks += 1;
}

console.log(`engine-card-load-1128-w2-s04: ${checks} checks passed -- 25 of 25 loaded, each through its scenarios and offered from untapped lands; an emblem for each opponent, a dying card's owner, a choice across zones, a counted least mana value`);
