/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF TREY'S MASTER TABLE HANDOFF, WAVE 2, PATH W2-S02 (ROB-558, 2026-11-28): planeswalkers and multi-face,
 * graveyard and recursion -- 24 cards of Tiers 3 and 4 (`docs/engine/card-load-2026-11-28/lane-W2-S02.json`).
 *
 * - Nineteen are loaded, each a definition every table plays (`tableDefinition`) with its scenarios run here. Seven
 *   planeswalkers use the loyalty and emblem framework as it is (no new walker or emblem construct); one transforming card,
 *   Duskwatch Recruiter // Krallenhorde Howler, needed the werewolves' "if no spells were cast last turn" and "if a player
 *   cast two or more spells last turn" (CR 603.4, 701.27a): rules/turn.mjs keeps each player's spells of the turn that
 *   ended, script/condition.mjs reads them (`spellsCastLastTurn`).
 * - Five are stopped on, each for a rule this path does not own (STOPPED, with the rule): the suite fails the day one is
 *   loaded without being moved.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {conditionHolds, conditionProblems} from "../game/engine/script/condition.mjs";
import {loadCardScripts} from "../game/tools/engine-cards.mjs";
import {createLibrary, partialTranslate} from "../game/engine/cards/sentences.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* ---- the cards stopped on, each with the rule it needs (known-not-final) ---- */
const STOPPED = Object.freeze({
  "Liliana of the Veil": {tier: "T3", rule: "-6: piles of a player's permanents (CR 700.3) -- twoPiles separates only the top of its controller's library; here Liliana's controller separates target player's permanents and that player chooses the pile they sacrifice (CR 701.21)"},
  "Tamiyo, Collector of Tales": {tier: "T3", rule: "naming a card (CR 201.3; +1's \"choose a nonland card name\"), and a static that keeps opponents' spells and abilities from making you discard or sacrifice (CR 701.9, 701.21; triggers-cant-remove covers only your own triggers)"},
  "Fighter Class": {tier: "T3", rule: "level 3's \"up to one target creature blocks it this combat if able\": a blocking requirement on a chosen creature (CR 509.1c); the Class levels and the level-2 equip discount exist"},
  "Lady Octopus, Inspired Inventor": {tier: "T3", rule: "\"whenever you draw your first or second card each turn\": the drawn trigger's nthThisTurn takes one number, not a set of them (rules/trigger.mjs, cards/index.mjs)"},
  "Protean Hulk": {tier: "T4", rule: "a library search for any number of cards with total mana value 6 or less (CR 701.23): chooseCard has no total-mana-value budget (dig has one, for a look at the top)"},
});

/* ---- the list: 24 names, every one in the lane file ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S02.json", import.meta.url), "utf8"));
eq(lane.schema, "library-load-lane@1", "the lane file's schema");
eq(lane.lane, "W2-S02", "this path's lane");
const cards = [...lane.cards, ...lane.review];
eq(cards.length, 24, "24 cards");
eq(["T3", "T4"].map((t) => cards.filter((c) => c.tier === t).length), [20, 4], "20 of Tier 3, 4 of Tier 4");

/* A lane name is the whole card's or its front face's (Duskwatch Recruiter): the definition is under the whole card's. */
const index = loadCardIndex();
const nameOf = (name) => (index.definition(name) ? name : index.names.find((n) => n.split(" // ")[0] === name) ?? name);

for (const [name, {tier}] of Object.entries(STOPPED)) {
  const card = cards.find((c) => c.name === name);
  ok(card, `${name}: a card of the lane`);
  eq(card.tier, tier, `${name}: at ${tier}`);
  ok(!tableDefinition(nameOf(name)), `${name}: still not played -- if it is loaded now, move it from STOPPED to the loaded cards`);
}

const loaded = cards.filter((c) => !STOPPED[c.name]);
eq(loaded.length, 19, "19 of 24 loaded");
eq(loaded.filter((c) => !tableDefinition(nameOf(c.name))).map((c) => c.name), [], "every loaded card is a definition the table plays");

/* ---- each loaded card's scenarios, run ---- */
const names = loaded.map((c) => nameOf(c.name));
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => names.includes(f.card));
eq(files.map((f) => f.card).sort(), [...names].sort(), "each loaded card has its scenarios");
for (const file of files) {
  ok(file.scenarios.length >= 2, `${file.card}: its ways and an edge, two scenarios or more`);
  /* The offer from untapped lands, at the flags a new match sets (AGENTS.md, "A card's ways are checked"). */
  ok(file.scenarios.some((s) => s.pooledTaps === true && JSON.stringify(s).includes('"offers"')), `${file.card}: one scenario asserts an offer from untapped lands`);
  for (const scenario of file.scenarios) { runScenario(scenario, index.definition, file.fixtures ?? {}); checks += 1; }
}

/* ---- the werewolves' "last turn" (Duskwatch Recruiter; CR 603.4, 701.27a) ---- */
const state = (counts) => ({players: counts.map(() => ({})), spellsLastTurn: counts, objects: {}, zones: {battlefield: []}});
const holds = (condition, counts) => conditionHolds(state(counts), condition, {controller: 0});
eq([[0, 0], [1, 0], [0, 1]].map((c) => holds({spellsCastLastTurn: "none"}, c)), [true, false, false], "none: no player cast a spell, whoever's turn it was");
eq([[1, 1], [2, 0], [0, 3]].map((c) => holds({spellsCastLastTurn: "two by a player"}, c)), [false, true, true], "two by a player: one player's two, never two players' one each");
ok(conditionHolds({players: [{}, {}], objects: {}, zones: {battlefield: []}}, {spellsCastLastTurn: "none"}, {controller: 0}), "the first turn has no turn before it: none were cast");
ok(conditionProblems({spellsCastLastTurn: "some"}).some((p) => p.includes("spellsCastLastTurn")), "any other value is refused");
eq(conditionProblems({spellsCastLastTurn: "none"}), [], "\"none\" is a condition the schema knows");

/* ---- a loyalty cost learned from another walker (Garruk, Cursed Huntsman's -6 from Elspeth, Sun's Champion's -7) ----
   The sentence library writes Garruk's emblem from Elspeth's, its numbers his own: the cost six (CR 606.4, a loyalty
   cost "-N" is the slot negated), the +3/+3 still in layer 7c (CR 613.4c; a layer is never a number of the sentence's). */
{
  const hand = loadCardScripts().map((e) => e.script), byName = (n) => hand.find((s) => s.identity.name === n);
  const garruk = byName("Garruk, Cursed Huntsman"), emblemOf = (s) => s.abilities.find((a) => /emblem/.test(a.text));
  const {known} = partialTranslate(garruk, createLibrary([byName("Elspeth, Sun's Champion")]), {except: garruk.identity.name});
  eq(known, [emblemOf(garruk)], "Garruk's -6 learned from Elspeth's -7 is his own: costs six, +3/+3 in layer 7c, trample");
}

console.log(`engine-load-1128-w2-s02: ${checks} checks passed (${loaded.length} of 24 loaded, ${Object.keys(STOPPED).length} known-not-final)`);
