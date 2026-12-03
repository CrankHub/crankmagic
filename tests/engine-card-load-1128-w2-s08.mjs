/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S08 (spells, draw, tutors; combat and equipment): every card the path loaded playable,
 * each through its scenarios, and what the scenarios cannot reach.
 *
 * - The cards are the lane file `docs/engine/card-load-2026-11-28/lane-W2-S08.json`: 28, of which 26 are loaded and two
 *   stopped on, each named in STOPPED with the rule it needs -- so this suite fails the day one is loaded without being moved.
 * - The words the load added are held directly: a destroy's `remember` keeps who controlled each permanent it put into a
 *   graveyard (Terastodon's "its controller creates"), a selector's `sharesCardTypeWith: "exiled"` (Semblance Anvil's imprint,
 *   read by a cost change), and a behold's `fromHand` (Thunderherd Migration's "reveal a Dinosaur card from your hand").
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {compileSelector} from "../game/engine/script/filter.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {awaitingChoice} from "../game/engine/rules/turn.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* What the path stopped on, each with the rule it needs (neither is a rule this path owns). */
export const STOPPED = {
  "Comeuppance": "A prevention shield over you and the planeswalkers you control from sources you don't control, for the turn (CR 615.1a), "
    + "each prevented damage reflected by its source's type -- to that creature if it is one, else to the source's controller (CR 615.5)",
  "Rocket Launcher": "An activation restriction: \"activate only if you've controlled this artifact continuously since the beginning of your "
    + "most recent turn\" (CR 602.5b, read as CR 302.6 reads a creature) -- the delayed destroy at the next end step exists",
};

/* ---- the list: 28 cards, 26 loaded, every one a definition the table plays ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S08.json", import.meta.url), "utf8"));
const names = lane.cards.map((c) => c.name);
eq(names.length, 28, "the lane has 28 cards");
eq(new Set(names).size, 28, "each once");
ok(Object.keys(STOPPED).every((n) => names.includes(n)), "each card stopped on is on the lane");
const loaded = names.filter((n) => !(n in STOPPED));
eq(loaded.length, 26, "26 loaded");
eq(loaded.filter((n) => !tableDefinition(n)).sort(), [], "every loaded card is a definition the table plays");
const cards = loadCardIndex();
for (const name of Object.keys(STOPPED)) ok(cards.resolve(name)?.playable !== true && !tableDefinition(name), `${name} is stopped on: ${STOPPED[name]}`);

/* ---- each card's scenarios, run ---- */
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => loaded.includes(f.card));
eq(files.map((f) => f.card).sort(), [...loaded].sort(), "each has its scenarios");
const fromUntapped = (s) => s.pooledTaps === true && s.abilityTaps === true && s.xTaps === true && s.hybridTaps === true;
for (const file of files) {
  ok(file.scenarios.length >= 2, `${file.card}: at least two scenarios`);
  /* AGENTS.md, "A card's ways are checked from the state a player is in": one offer from untapped lands, the table's flags. */
  ok(file.scenarios.some(fromUntapped), `${file.card}: one scenario offers it from untapped lands, with the table's flags`);
  for (const scenario of file.scenarios) { runScenario(scenario, cards.definition, file.fixtures ?? {}); checks += 1; }
}

/* ---- Terastodon at a table of four: each player's Elephants, one for each of their permanents destroyed (CR 608.2h) ---- */
{
  const tera = ["Forest", "Forest", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes"];
  const {state} = runScenario({name: "terastodon four", seats: 4,
    setup: [{seat: 0, zone: "battlefield", cards: tera}, {seat: 0, zone: "hand", cards: ["Terastodon"]},
      {seat: 1, zone: "battlefield", cards: ["Plains"]}, {seat: 2, zone: "battlefield", cards: ["Island", "Swamp"]}, {seat: 3, zone: "battlefield", cards: ["Mountain"]}],
    steps: [...tera.map((tap) => ({tap})), {cast: "Terastodon"}, {resolve: true}, {choose: ["Plains (Maya's)", "Island (Trey's)", "Swamp (Trey's)"]}, {resolve: true}, {choose: ["Yes"]}]},
  cards.definition);
  const elephants = (seat) => state.zones.battlefield.filter((id) => state.objects[id].card === "Elephant" && state.objects[id].controller === seat).length;
  eq([0, 1, 2, 3].map(elephants), [0, 1, 2, 0], "Maya one, Trey two, Rob and Sam none");
}

/* ---- the selector and cost words, held to their grammar ---- */
{
  ok(typeof compileSelector({what: "card", sharesCardTypeWith: "exiled"}) === "function", "sharesCardTypeWith \"exiled\" compiles");
  assert.throws(() => compileSelector({what: "card", sharesCardTypeWith: "imprinted"}), /sharesCardTypeWith/, "another word is refused, by name");
  checks += 1;
  /* A behold's fromHand is true or absent: a card that says otherwise compiles to no definition, by name. */
  const thunder = JSON.parse(readFileSync(new URL("../game/engine/cards/t/thunderherd-migration.json", import.meta.url), "utf8"));
  ok(compileScript(thunder).definition !== null, "Thunderherd Migration compiles, revealing from the hand alone");
  thunder.abilities[0].additionalCost[0].options[0][0].fromHand = "yes";
  const refused = compileScript(thunder);
  ok(refused.definition === null && refused.problems.some((p) => /fromHand/.test(p)), "a fromHand other than true is refused, by name");
  /* And its cost is asked as a reveal, not a behold: the hand alone, said so. */
  const {state} = runScenario({name: "thunderherd reveal", setup: [{seat: 0, zone: "battlefield", cards: ["Forest", "Wastes"]},
    {seat: 0, zone: "hand", cards: ["Thunderherd Migration", "Small Dino", "Grizzly"]}],
    steps: [{tap: "Forest"}, {tap: "Wastes"}, {cast: "Thunderherd Migration", extraMana: ""}]}, cards.definition,
  {"Small Dino": {types: ["Creature"], subtypes: ["Dinosaur"], manaCost: "{W}", colors: ["W"], power: 0, toughness: 3}, Grizzly: {types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2}});
  const asked = awaitingChoice(state);
  eq([asked.title, asked.options.map((o) => o.label)], ["Thunderherd Migration: reveal one Dinosaur card from your hand", ["Small Dino (reveal it from your hand)"]], "a reveal of a Dinosaur card, the Grizzly not among them");
}

console.log(`engine-card-load-1128-w2-s08: ${checks} checks passed -- 26 of 28 loaded, each through its scenarios and offered from untapped lands, two stopped on with the rule each needs; Terastodon's Elephants by controller at four seats, an imprint's card types, a reveal from the hand`);
