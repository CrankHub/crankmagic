/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S06 (COMBAT AND EQUIPMENT; SPELLS, DRAW, TUTORS): THE PATH'S CARDS, AND WHAT THEIR
 * SCENARIOS CANNOT REACH.
 *
 * The path built one rule: "when you cast this spell" carries the X the spell was cast for (Hydroid Krasis; CR 107.3, 603.2;
 * rules/trigger.mjs), its own cast's alone -- a "whenever you cast a spell" of another permanent's is told no X. Everything else
 * the path's cards do was built before them. This suite runs the path's cards' scenarios -- fast, so the path's breaks are caught
 * without the whole card suite -- and lists the cards stopped on, each with the rule it needs, so it fails the day one is loaded
 * without being moved.
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
export const PATH = ["Titan of Industry", "Kogla, the Titan Ape", "Hydra Omnivore", "Hydroid Krasis", "Iron Hills Blacksmith", "Oberth-Class Starship",
  "Quicksilver Amulet", "Seeker of Skybreak", "Stroke of Genius", "Trostani, Selesnya's Voice", "Wild Mongrel", "Bonehoard Dracosaur", "Palani's Hatcher",
  "Treasonous Ogre", "Zacama, Primal Calamity", "Elvish Champion", "Elvish Promenade", "Forth Eorlingas!", "Galadhrim Ambush", "Gishath, Sun's Avatar",
  "Hellrider", "Legion Loyalist", "Razaketh, the Foulblooded"];

/* The path's cards stopped on, each with the rule it needs: none plays yet, so this fails the day one is loaded without being moved. */
export const STOPPED = {
  "Akiri, Fearless Voyager": "a selector of the permanent an Equipment is attached to (\"an Equipment ... from a creature you control\"; `attachedTo`, built on claude/engine-load-1128-w2-s03 for Halvar, God of Battle), then an effect that unattaches the Equipment chosen (CR 701.3d) and names \"that creature\"; and \"whenever you attack a player with one or more equipped creatures\" once for each player attacked by an equipped creature (CR 508.3e)",
  "Klauth, Unrivaled Ancient": "mana in any combination of colors added as a triggered ability resolves, restricted to spells and kept until end of turn (`anyCombination` beside `untilEndOfTurn`, CR 106.4, 500.4): a mana rule",
  "Dragonlord Atarka": "damage divided as its controller chooses among any number of targets of a triggered ability, announced as the trigger is put on the stack (CR 603.3d, 601.2d)",
  "Coat of Arms": "a layer-7 amount counted for each creature it affects: the other creatures that share a creature type with it (a selector `sharesCreatureTypeWith` of the affected object, as `sharesNameWithIt` is for Mirror Box): an anthem",
};
for (const name of Object.keys(STOPPED)) ok(index.resolve(name)?.playable !== true, `${name} is stopped on: ${STOPPED[name]}`);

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

/* ---- a cast trigger's X: its own spell's, and no other's ---- */
{
  const at = (seat, zone, ...cards) => ({seat, zone, cards});
  /* Hydroid Krasis cast for X=4 beside a Beast Whisperer ("whenever you cast a creature spell, draw a card"): two triggers, the
     Krasis's own carrying X=4, the Whisperer's none. */
  const {state} = runScenario({name: "w2-s06 cast X", setup: [at(0, "battlefield", "Beast Whisperer", "Forest", "Island", "Wastes", "Wastes", "Wastes", "Wastes"), at(0, "hand", "Hydroid Krasis")],
    steps: [{tap: "Forest"}, {tap: "Island"}, {tap: "Wastes"}, {tap: "Wastes"}, {tap: "Wastes"}, {tap: "Wastes"}, {cast: "Hydroid Krasis", x: 4}, {answer: [0, 1]}]}, index.definition);
  const triggers = state.stack.filter((e) => e.kind === "trigger");
  const own = triggers.find((e) => e.name === "Hydroid Krasis"), other = triggers.find((e) => e.name === "Beast Whisperer");
  ok(own && other, `both triggers on the stack: ${state.stack.map((e) => `${e.kind} ${e.name}`).join(" | ")}`);
  eq(own.x, 4, "Hydroid Krasis's own cast trigger carries the X it was cast for");
  eq(other.x ?? null, null, "another permanent's \"whenever you cast\" is told no X");
}

console.log(`engine-load-1128-w2-s06: ${checks} checks passed`);
