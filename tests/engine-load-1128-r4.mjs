/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* CARD LOAD 2026-11-28, PATH R4 (ROB-563, ROB-564, ROB-565): what the three cards' scenarios cannot reach.
 *
 * `tapAll` (CR 701.26a; Turnabout): every untapped permanent a selector matches tapped as it resolves, each once -- one
 * already tapped is not tapped again, nor reported (script/effects/resources.mjs).
 *
 * EXCESS DAMAGE THIS TURN (CR 120.4a, 120.10; Rith, Liberated Primeval): kept on the player who controlled the creature or
 * planeswalker as it was dealt it (effects/resources.mjs recordExcess, rules/combat.mjs), cleared as a turn begins
 * (rules/turn.mjs), and read by the condition `opponentExcessDamaged` (script/condition.mjs): an opponent's, never its
 * controller's own. All of one combat damage step is dealt at once (CR 510.2): two blockers' damage together past lethal is
 * excess though neither's alone is. Three players: any opponent counts.
 *
 * MANA IN ANY COMBINATION OF COLORS AS A SPELL RESOLVES (CR 106.1, 106.4; Desolation of Smaug): `anyCombination`, each mana
 * its controller's choice (script/resolution.mjs into effects/asking.mjs manaColors), of the five or of the colors it lists.
 * A shape not built -- "of different colors" (`distinct`) anywhere but a mana ability, a listed color alone, a count of none,
 * anything beside it but a spending restriction -- is refused by the schema (script/schema.mjs) and the compiler
 * (cards/index.mjs), never a spell that adds nothing.
 *
 * And the three cards' own scenarios, each run here, so a break in the engine is caught without the whole library's.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {conditionHolds, conditionProblems} from "../game/engine/script/condition.mjs";
import {tapAll} from "../game/engine/script/effects/resources.mjs";
import {EFFECTS} from "../game/engine/script/effects/index.mjs";
import {isPrimitive} from "../game/engine/vocabulary.mjs";
import {awaitingChoice} from "../game/engine/rules/turn.mjs";

let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks += 1; };
const eq = (a, b, message) => { assert.deepEqual(a, b, message); checks += 1; };

const index = loadCardIndex();
const at = (seat, zone, ...cards) => ({seat, zone, cards});
const creature = (p, t, subtypes = ["Bear"], more = {}) => ({types: ["Creature"], subtypes, manaCost: "{2}", colors: ["G"], power: p, toughness: t, ...more});
const FIX = {Bear: creature(2, 2), Cub: creature(2, 2), Wall: creature(0, 3, ["Wall"]), Ogre: creature(3, 3, ["Ogre"]), Stinger: creature(2, 2, ["Snake"], {keywords: ["Deathtouch"]}),
  Giant: creature(4, 4, ["Giant"]), Relic: {types: ["Artifact"], subtypes: [], manaCost: "{2}", colors: []}};
const table = (setup, steps = [], extra = {}, cards = index.definition) => runScenario({name: "r4", setup, steps, ...extra}, cards, FIX);
const ids = (s, card, seat) => Object.keys(s.objects).map(Number).filter((id) => s.objects[id].card === card && s.objects[id].zone === "battlefield" && (seat === undefined || s.objects[id].controller === seat));

/* ---- the three cards' scenarios ---- */
const CARDS = ["Turnabout", "Rith, Liberated Primeval", "Desolation of Smaug"];
const slug = (name) => name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
for (const card of CARDS) {
  const file = path.join("game", "engine", "cards", slug(card)[0], `${slug(card)}.scenarios.json`);
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  ok(index.resolve(card).playable, `${card}: a definition the table plays`);
  for (const scenario of doc.scenarios) { runScenario(scenario, index.definition, doc.fixtures ?? {}); checks += 1; }
}

/* ---- tapAll (CR 701.26a) ---- */
{
  ok(isPrimitive("tapAll") && EFFECTS.tapAll === tapAll, "tapAll is a primitive of the catalog, and the one the registry calls");
  const {state: s} = table([at(0, "battlefield", "Bear"), at(1, "battlefield", "Bear", "Ogre", "Relic")]);
  const [mayaBear] = ids(s, "Bear", 1), [ogre] = ids(s, "Ogre", 1), [relic] = ids(s, "Relic", 1), [robBear] = ids(s, "Bear", 0);
  s.objects[mayaBear].tapped = true;
  const events = tapAll(s, {selector: {what: "permanent", types: ["Creature"], controller: 1}}, {controller: 0, source: null});
  eq(events.map((e) => e.kind), ["GameEventCardTapped"], "one tap reported: the Ogre's -- the Bear already tapped is not tapped again");
  eq([s.objects[mayaBear].tapped, s.objects[ogre].tapped, Boolean(s.objects[relic].tapped), Boolean(s.objects[robBear].tapped)], [true, true, false, false],
    "Maya's creatures tapped, her artifact and Rob's creature not");
}

/* ---- excess damage this turn (CR 120.4a, 120.10) ---- */
{
  /* Two blockers' damage at once (CR 510.2): Maya's 0/3 Wall attacks, Rob's Bear and Cub block it -- 4 to a 3-toughness
     creature, 1 excess, on Maya's record; neither blocker was dealt any. */
  const both = table([at(0, "battlefield", "Bear", "Cub"), at(1, "battlefield", "Wall")],
    [{to: {turn: 2, phase: "MAIN1"}}, {attack: ["Wall"], seat: 1}, {block: [["Bear", "Wall"], ["Cub", "Wall"]]}, {to: {turn: 2, phase: "MAIN2"}}]).state;
  eq(Object.values(both.objects).filter((o) => o.card === "Wall").map((o) => o.zone), ["graveyard"], "the Wall died");
  eq([Boolean(both.players[0].excessDamagedThisTurn), both.players[1].excessDamagedThisTurn], [false, true], "two blockers together past lethal: excess, on the Wall's controller");
  const one = table([at(0, "battlefield", "Bear"), at(1, "battlefield", "Wall")],
    [{to: {turn: 2, phase: "MAIN1"}}, {attack: ["Wall"], seat: 1}, {block: [["Bear", "Wall"]]}, {to: {turn: 2, phase: "MAIN2"}}]).state;
  eq(Boolean(one.players[1].excessDamagedThisTurn), false, "one blocker's 2 to a 0/3: no excess");
  /* As the next turn begins, the record is gone (rules/turn.mjs). */
  const next = table([at(0, "battlefield", "Bear", "Cub"), at(1, "battlefield", "Wall")],
    [{to: {turn: 2, phase: "MAIN1"}}, {attack: ["Wall"], seat: 1}, {block: [["Bear", "Wall"], ["Cub", "Wall"]]}, {to: {turn: 3, phase: "MAIN1"}}]).state;
  eq(Boolean(next.players[1].excessDamagedThisTurn), false, "cleared as Rob's turn 3 begins");
}
{
  /* Deathtouch in combat (CR 702.2c): Rob's 2/2 Stinger blocked by Maya's 4/4 deals it 1 lethal and 1 excess -- a Dragon. */
  const {state: s} = table([at(0, "battlefield", "Rith, Liberated Primeval", "Stinger"), at(1, "battlefield", "Giant")],
    [{attack: ["Stinger"]}, {block: [["Giant", "Stinger"]]}, {to: {turn: 1, phase: "END_OF_TURN"}}, {resolve: true}]);
  ok(s.players[1].excessDamagedThisTurn === true, "a deathtouch source's damage past 1 is excess");
  eq(ids(s, "Dragon", 0).length, 1, "and Rith makes a Dragon");
}
{
  /* Three players: Trey is an opponent too. Rob bolts Trey's Bear: a Dragon at Rob's end step. */
  const {state: s} = table([at(0, "battlefield", "Rith, Liberated Primeval", "Mountain"), at(0, "hand", "Lightning Bolt"), at(2, "battlefield", "Bear")],
    [{tap: "Mountain"}, {cast: "Lightning Bolt", targets: [{card: "Bear", seat: 2}]}, {resolve: true}, {to: {turn: 1, phase: "END_OF_TURN"}}, {resolve: true}], {seats: 3});
  eq([Boolean(s.players[0].excessDamagedThisTurn), Boolean(s.players[1].excessDamagedThisTurn), s.players[2].excessDamagedThisTurn], [false, false, true], "on Trey's record alone");
  eq(ids(s, "Dragon", 0).length, 1, "any opponent's counts: a Dragon");
}
{
  /* The condition itself: any player but its controller, and only true. */
  const state = {players: [{id: 0}, {id: 1}, {id: 2}]};
  ok(!conditionHolds(state, {opponentExcessDamaged: true}, {controller: 0}), "no record: false");
  state.players[0].excessDamagedThisTurn = true;
  ok(!conditionHolds(state, {opponentExcessDamaged: true}, {controller: 0}), "its controller's own: false");
  ok(conditionHolds(state, {opponentExcessDamaged: true}, {controller: 1}), "another player's, for that player's ability: true");
  state.players[2].excessDamagedThisTurn = true;
  ok(conditionHolds(state, {opponentExcessDamaged: true}, {controller: 0}), "Trey's, for Rob: true");
  ok(conditionProblems({opponentExcessDamaged: false}).length > 0 && conditionProblems({opponentExcessDamaged: true}).length === 0, "only true is a condition");
}

/* ---- mana in any combination of colors, as it resolves (CR 106.1) ---- */
const script = (abilities, name = "Test Ritual") => ({schema: "CrankCardScript@1", identity: {name, oracleId: "00000000-0000-4000-8000-000000000465", types: ["Sorcery"], subtypes: [], manaCost: "{R}", colors: ["R"], power: null, toughness: null},
  oracleText: "Add two mana in any combination of {U} and/or {R}.", source: "hand", abilities});
const spell = (addMana) => [{kind: "spell", text: "Add two mana in any combination of {U} and/or {R}.", targets: [], effects: [{effect: "addMana", count: 2, ...addMana}]}];
{
  /* A spell of {U} and/or {R}: only those two colors asked, each mana its own question, both added. */
  const compiled = compileScript(script(spell({anyCombination: ["U", "R"]})));
  eq(compiled.problems, [], "anyCombination of two listed colors compiles");
  const cards = (name) => (name === "Test Ritual" ? structuredClone(compiled.definition) : index.definition(name));
  const {state: s} = table([at(0, "battlefield", "Mountain"), at(0, "hand", "Test Ritual")], [{tap: "Mountain"}, {cast: "Test Ritual"}, {resolve: true}], {}, cards);
  eq(awaitingChoice(s).options.map((o) => o.label), ["Blue", "Red"], "asked: blue or red");
  const after = table([at(0, "battlefield", "Mountain"), at(0, "hand", "Test Ritual")],
    [{tap: "Mountain"}, {cast: "Test Ritual"}, {resolve: true}, {choose: ["Blue"]}, {choose: ["Red"]}], {}, cards).state;
  eq([after.players[0].manaPool.U, after.players[0].manaPool.R], [1, 1], "one blue and one red, as chosen");
}
{
  /* Refused by the schema: "of different colors" as a spell or a triggered ability resolves (nested in a branch too), a color
     that is none of the five, a single listed color. */
  const schemaErrors = (abilities) => validateScript(script(abilities)).errors.filter((e) => /anyCombination$/.test(e.path));
  ok(schemaErrors(spell({anyCombination: true, distinct: true})).length === 1, "a spell's distinct: refused");
  ok(schemaErrors(spell({anyCombination: ["U", "X"]})).length === 1, "a color that is none of the five: refused");
  ok(schemaErrors(spell({anyCombination: ["R"]})).length === 1, "one listed color: refused");
  ok(schemaErrors([{kind: "triggered", text: "At the beginning of your upkeep, add two mana of different colors.", trigger: {on: "upkeep"},
    effects: [{effect: "branch", if: {handEmpty: true}, then: [{effect: "addMana", anyCombination: true, distinct: true, count: 2}]}]}]).length === 1,
    "a triggered ability's, nested in a branch: refused");
  eq(schemaErrors(spell({anyCombination: true})), [], "anyCombination true: no error");
}
{
  /* Refused by the compiler: what the schema passes but the resolution cannot do. */
  const problems = (abilities) => compileScript(script(abilities)).problems.filter((p) => /any combination of colors, as it resolves/.test(p));
  ok(problems(spell({anyCombination: true, mana: {R: 1}})).length === 1, "beside a fixed mana: refused");
  ok(problems(spell({anyCombination: true, count: 0})).length === 1, "a count of none: refused");
  /* RW-5 (ROB-604): untilEndOfTurn is a rider the question now carries (Klauth, Unrivaled Ancient); untilEndOfCombat still is not. */
  ok(problems(spell({anyCombination: true, untilEndOfCombat: true})).length === 1, "with a rider the question does not carry: refused");
  ok(problems(spell({anyCombination: true, untilEndOfTurn: true})).length === 0, "kept until end of turn: the question carries it (RW-5, ROB-604)");
  /* An activated ability that targets is no mana ability (CR 605.1a): its "of different colors" resolves, and is refused. */
  const targeted = [{kind: "activated", text: "{T}: Target player gains 1 life. Add two mana of different colors.", cost: [{atom: "{T}"}], targets: [{what: "player"}],
    effects: [{effect: "gainLife", amount: 1, who: {target: 0}}, {effect: "addMana", anyCombination: true, distinct: true, count: 2}]}];
  ok(problems(targeted).length === 1, "a targeted ability's distinct: refused");
  const oneColor = structuredClone(targeted);
  oneColor[0].effects[1] = {effect: "addMana", anyCombination: ["R"], count: 2};
  ok(problems(oneColor).length === 1, "a targeted ability's single listed color: refused");
  oneColor[0].effects[1] = {effect: "addMana", anyCombination: ["U", "R"], count: 2};
  eq(problems(oneColor), [], "a targeted ability's two listed colors: built");
  eq(problems(spell({anyCombination: true, spendOnly: {spell: {subtypes: ["Dragon"]}}})), [], "restricted (spendOnly): built");
  ok(index.resolve("Interplanar Beacon").playable && index.resolve("Great Hall of the Citadel").playable, "a mana ability's combination, distinct or restricted, still plays");
}

console.log(`engine-load-1128-r4: ${checks} checks passed`);
