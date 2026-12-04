/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S10 (TOKENS, COUNTERS, SACRIFICE; COMBAT AND EQUIPMENT): THE PATH'S CARDS, AND WHAT THEIR
 * SCENARIOS CANNOT REACH.
 *
 * The path built two rules, both read as a sacrifice or a strive spell resolves:
 *   - "where X is 2 plus the sacrificed creature's mana value" (Eldritch Evolution; CR 608.2h): a search's selector is counted with
 *     what the spell's additional cost sacrificed, as it last existed (script/effects/asking.mjs, chooseCard);
 *   - "choose any number of target opponents ... the number of creatures those opponents control" (Call the Coppercoats, strive;
 *     CR 601.2c, 608.2h): a counted selector's `controller` a counted target of players, each chosen and still legal counted once
 *     (script/amount.mjs, matching).
 * Everything else the path's cards do was built before them. This suite runs the path's cards' scenarios -- fast, so the path's
 * breaks are caught without the whole card suite -- and lists the cards stopped on, each with the rule it needs, so it fails the
 * day one is loaded without being moved.
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {amountOf} from "../game/engine/script/amount.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
export const PATH = ["Gearbane Orangutan", "Call the Coppercoats", "Eldritch Evolution", "Ravenous Amulet", "Rite of Replication",
  "Antagonist Incorporator", "Batterskull", "Bloodforged Battle-Axe", "Maul of the Skyclaves", "Pathbreaker Ibex", "Raging Swordtooth",
  "Ral's Reinforcements", "Selesnya Guildmage", "Song of the Worldsoul", "Tendershoot Dryad", "Urban Evolution", "Wirewood Lodge",
  "Wooded Bastion", "Knight of the Stampede", "Otepec Huntmaster"];

/* The path's cards stopped on, each with the rule it needs: none plays yet, so this fails the day one is loaded without being moved. */
export const STOPPED = {
  "Magma Opus": "a spell's damage divided among any number of targets, players among them (CR 601.2d): rules/actions.mjs dividedTargets keeps the objects chosen only, so a player chosen is dealt nothing and the division is not asked -- a damage rule",
  "Bruenor Battlehammer": "\"you may pay {0} rather than pay the equip cost of the first equip ability you activate each turn\": an alternative cost for an activated ability (CR 118.9, 602.2b, 702.6a), the first equip of each turn counted whether or not it is taken -- an equip rule (its anthem, +2/+0 for each Equipment attached, is `attachedTo: \"it\"` on main)",
  "Kaldra Compleat": "a granted \"whenever this creature deals combat damage to a creature, exile that creature\": the trigger `damage dealt` `to: \"creature\"` has no source of its own (cards/index.mjs damageDealt, rules/trigger.mjs GameEventCardDamaged), so any creature dealt damage would trigger it (CR 510.2, 603.2) -- a combat trigger rule",
  "Skirge Familiar": "a mana ability whose cost discards a card (CR 605.1a, 605.3a): cards/index.mjs manaAbility refuses a mana ability with a discard in its cost -- a mana rule",
  "Kodama of the East Tree": "\"if it wasn't put onto the battlefield with this ability\": a permanent's entering remembered with the ability that put it there (CR 603.4, 603.6a), which no zone change records -- a trigger rule",
  "Runic Armasaur": "\"whenever an opponent activates an ability of a creature or land that isn't a mana ability\": the trigger `ability activated` has no selector of the ability's source (cards/index.mjs, rules/trigger.mjs; only `of: \"equipped\"`) -- a trigger rule",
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

/* ---- "the number of creatures those opponents control": each target player chosen and still legal, once ---- */
{
  const bear = {types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2};
  const {state} = runScenario({name: "w2-s10 those opponents", seats: 4,
    setup: [{seat: 1, zone: "battlefield", cards: ["Bear", "Bear"]}, {seat: 2, zone: "battlefield", cards: ["Bear"]}, {seat: 3, zone: "battlefield", cards: ["Bear", "Bear", "Bear"]}],
    steps: []}, index.definition, {Bear: bear});
  const creatures = {count: {what: "permanent", types: ["Creature"], controller: {target: 0}}};
  const p = (id) => ({kind: "player", id});
  eq(amountOf(state, creatures, {controller: 0, targets: [[p(1), p(3)]]}), 5, "two target opponents: their creatures together");
  eq(amountOf(state, creatures, {controller: 0, targets: [[p(1), null]]}), 2, "a target no longer legal (null) counts nothing, the rest still counted");
  eq(amountOf(state, creatures, {controller: 0, targets: [[]]}), 0, "no target chosen: nothing counted");
  eq(amountOf(state, creatures, {controller: 0, targets: [p(2)]}), 1, "one target player, not counted: as before (Borrowed Knowledge's shape)");
}

console.log(`engine-load-1128-w2-s10: ${checks} checks passed`);
