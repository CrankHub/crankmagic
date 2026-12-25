/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W1-S04 (tokens, counters, sacrifice, graveyards): the path's cards played, and what their
 * scenarios cannot reach.
 *
 * - Every scenario of the path's cards (docs/engine/card-load-2026-11-28/lane-W1-S04.json) that are defined, run here on its
 *   own, so a change to a rule this path built shows at once without the whole catalog's.
 * - Eminence (Inalla, Archmage Ritualist; CR 113.6, 903.3): a triggered ability marked so works from its owner's command zone,
 *   and the card's other triggered abilities do not -- a card with both, which no card of the path is, played here.
 * - Strive (Twinflame; CR 207.2c, 601.2c, 601.2f): the compiler's guards, and the schema's.
 * - A counted target in a triggered ability's mode its controller chooses (Oracle of Tragedy): "choose one" only.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };

/* ---- the path's cards, every scenario ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W1-S04.json", import.meta.url), "utf8"));
const cards = loadCardIndex();
const defined = new Set(lane.cards.map((c) => c.name).filter((n) => cards.resolve(n)?.playable === true));
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => defined.has(f.card));
ok(files.length === defined.size && defined.size >= 22, `every defined card of the path has its scenarios (${files.length} of ${defined.size})`);
for (const file of files) for (const scenario of file.scenarios) {
  runScenario(scenario, cards.definition, file.fixtures ?? {});
  checks += 1;
}

/* ---- eminence: the command zone, its eminence alone ---- */
const identity = (name, more = {}) => ({name, oracleId: "x", types: ["Creature"], subtypes: ["Human", "Wizard"], manaCost: "{1}{U}", colors: ["U"], colorIdentity: ["U"], power: 1, toughness: 1, ...more});
const script = (name, abilities, more = {}) => ({schema: "CrankCardScript@1", identity: identity(name, more), oracleText: abilities.map((a) => a.text).join("\n"), source: "hand", abilities});
const EMINENT = "Eminence — Whenever another creature you control enters, if this is in the command zone or on the battlefield, you gain 1 life.";
const PLAIN = "Whenever another creature you control enters, you gain 2 life.";
const mixed = compileScript(script("Mixed Mage", [
  {kind: "triggered", text: EMINENT, eminence: true, trigger: {on: "enters", who: "another", filter: {types: ["Creature"], controller: "you"}}, effects: [{effect: "gainLife", amount: 1}]},
  {kind: "triggered", text: PLAIN, trigger: {on: "enters", who: "another", filter: {types: ["Creature"], controller: "you"}}, effects: [{effect: "gainLife", amount: 2}]}]));
ok(mixed.definition !== null, `a card with an eminence trigger and another is a definition (${mixed.problems.join("; ")})`);
const definition = (name) => (name === "Mixed Mage" ? mixed.definition : cards.definition(name));
const bear = {Bear: {types: ["Creature"], subtypes: ["Bear"], manaCost: "{G}", colors: ["G"], power: 2, toughness: 2}};
const play = (zone) => runScenario({name: `Mixed Mage in the ${zone}`, setup: [{seat: 0, zone, cards: ["Mixed Mage"]}, {seat: 0, zone: "battlefield", cards: ["Forest"]}, {seat: 0, zone: "hand", cards: ["Bear"]}],
  steps: [{tap: "Forest"}, {cast: "Bear"}, {resolve: true}, {settle: true}], expect: []}, definition, bear).state;
ok(play("command").players[0].life === 41, "from the command zone its eminence triggers, and its other triggered ability does not (CR 113.6)");
ok(play("battlefield").players[0].life === 43, "on the battlefield both trigger");
ok(play("graveyard").players[0].life === 40, "from a graveyard neither does");
ok(compileScript(script("Odd Mage", [{kind: "triggered", text: EMINENT, eminence: "yes", trigger: {on: "enters", who: "another"}, effects: [{effect: "gainLife", amount: 1}]}])).problems
  .some((p) => /eminence is `eminence: true`/.test(p)), "eminence is true, nothing else");

/* ---- strive: the compiler's and the schema's guards ---- */
const STRIVE = "Strive — This spell costs {2}{R} more to cast for each target beyond the first.";
const COPY = "Choose any number of target creatures you control. For each of them, create a token that's a copy of that creature.";
const sorcery = {types: ["Sorcery"], subtypes: [], power: null, toughness: null};
const target = (count) => [{what: "permanent", types: ["Creature"], controller: "you", count}];
const copy = [{effect: "copyPermanent", targets: {target: 0}}];
const striving = (strive, count, more = {}) => compileScript(script("Odd Flame", [...(strive ? [{kind: "static", text: STRIVE, rule: "strive", affects: {self: true}, cost: "{2}{R}", ...more}] : []),
  {kind: "spell", text: COPY, targets: target(count), effects: copy}], sorcery));
const good = striving(true, {min: 0, strive: true});
ok(good.definition?.spell?.additionalCost?.some((a) => a.atom === "strive" && a.cost === "{2}{R}"), "strive is made an additional cost of its spell's, its mana");
ok(striving(true, {min: 0}).problems.some((p) => /strive is on a spell of one counted target/.test(p)), "strive needs its target counted by strive");
ok(striving(false, {min: 0, strive: true}).problems.some((p) => /counted by strive is a card with strive's/.test(p)), "a target counted by strive needs strive");
ok(striving(true, {min: 0, strive: true}, {cost: "{X}"}).problems.some((p) => /strive is one mana cost/.test(p)), "strive's cost is mana, without X");
ok(!validateScript(script("Odd Flame", [{kind: "static", text: STRIVE, rule: "strive", affects: {self: true}}, {kind: "spell", text: COPY, targets: target({min: 0, strive: true}), effects: copy}], sorcery)).valid,
  "the schema asks what strive costs");
ok(!validateScript(script("Odd Flame", [{kind: "static", text: STRIVE, rule: "strive", affects: {self: true}, cost: "{2}{R}"}, {kind: "spell", text: COPY, targets: target({min: 0, max: 3, strive: true}), effects: copy}], sorcery)).valid,
  "strive counts \"any number\", with no most");
ok(!validateScript(script("Odd Mage", [{kind: "activated", text: "{T}: Copy any number of target creatures you control.", cost: [{atom: "{T}"}], targets: target({min: 0, strive: true}), effects: copy}])).valid,
  "a count by strive is a spell's");

/* ---- a counted target in a mode its controller chooses: "choose one" ---- */
const MODES = [{text: "Draw a card.", targets: [], effects: [{effect: "draw", count: 1}]},
  {text: "Shuffle up to four target cards from your graveyard into your library.", targets: [{what: "card", zone: "graveyard", controller: "you", count: {min: 0, max: 4}}],
    effects: [{effect: "moveZone", targets: {target: 0}, to: "library"}, {effect: "shuffle", who: "you"}]}];
const modal = (more) => compileScript(script("Odd Oracle", [{kind: "triggered", text: "When this creature enters, choose one —", trigger: {on: "enters", who: "self"},
  effects: [{effect: "modal", choose: 1, modes: MODES, ...more}]}])).problems;
ok(!modal({}).some((p) => /counted target/.test(p)), "choose one: a counted target in a mode is a definition");
ok(modal({chooseUpTo: 2}).some((p) => /built for "choose one"/.test(p)), "choose one or more: still refused");

console.log(`engine-load-1128-w1s04: ${checks} checks passed -- the path's cards' scenarios; eminence from the command zone, its eminence alone; strive's guards; a counted target in a chosen mode.`);
