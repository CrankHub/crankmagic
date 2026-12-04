/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S07 (graveyard & recursion; combat & equipment): the path's cards played, and what
 * their scenarios cannot reach.
 *
 * - Every scenario of the path's cards (docs/engine/card-load-2026-11-28/lane-W2-S07.json) that are defined, run here on its
 *   own; and each card stopped on, listed with the rule it needs, so this suite fails the day one is loaded without being moved.
 * - Reconfigure (CR 702.151; Lion Sash): attached, it is no creature and has no creature subtype (702.151b), unattached it is
 *   both again; `unattach` (CR 701.3d) attached to nothing does nothing; the compiler's guard on `correspondingSubtypes`.
 * - Swampwalk and mountainwalk (CR 702.14; Sheoldred, Whispering One; Goblin King): who may block.
 * - "Up to three target cards from their graveyard" after "target player" (Gaea's Blessing; CR 115.1): only that player's
 *   cards are offered.
 * - Beam me up countered (Federation Resupply): "then exile this spell" -- exiled, not put into the graveyard.
 * - "The upkeep of enchanted creature's controller" (Dance of the Dead): the present condition's `that player`.
 * - The interaction census reads a list of tokens one token at a time (Triplicate Titan).
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {compileScript} from "../game/engine/cards/index.mjs";
import {canBlockAttacker, KEYWORD_FAMILIES} from "../game/engine/keywords/combat.mjs";
import {legalActions, applyAction} from "../game/engine/rules/actions.mjs";
import {awaitingChoice} from "../game/engine/rules/turn.mjs";
import {typesOf, subtypesOf} from "../game/engine/rules/layers.mjs";
import {conditionHolds} from "../game/engine/script/condition.mjs";
import {unattach} from "../game/engine/script/effects/permanents.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };

/* ---- the path's cards, every scenario; and the ones stopped on ---- */
/* Each card stopped on, with the rule it needs. Load one, and move it out of this list. */
const STOPPED = {
  "Underrealm Lich": "a draw replacement that asks the drawing player as each draw happens -- look at the top three, one into the hand and the "
    + "rest into the graveyard (CR 614.11, 121.6): dredge's pause, compulsory and with a choice; a draw rule, not this path's",
  "Forge Anew": "a static letting equip abilities be activated at instant speed in your turn (lifting CR 702.6a's sorcery timing), and {0} as "
    + "the cost of the first equip ability activated each turn (CR 118.9): equip timing and cost rules, not this path's",
  "Oswald Fiddlebender": "an amount of 1 plus the sacrificed artifact's mana value for a search (CR 202.3): built on branch "
    + "claude/engine-load-1128-w2-s05 (Blast Zone's manaValue exactly), not built twice",
};
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S07.json", import.meta.url), "utf8"));
const cards = loadCardIndex();
const names = lane.cards.map((c) => c.name);
const defined = new Set(names.filter((n) => cards.resolve(n)?.playable === true));
for (const name of Object.keys(STOPPED)) ok(names.includes(name) && !defined.has(name), `${name} is the path's and still stopped on: ${STOPPED[name]}`);
ok(names.every((n) => defined.has(n) || STOPPED[n]), `every card of the path is loaded or stopped on (${defined.size} of ${names.length} loaded)`);
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => defined.has(f.card));
ok(files.length === defined.size && defined.size >= 23, `every defined card of the path has its scenarios (${files.length} of ${defined.size})`);
for (const file of files) for (const scenario of file.scenarios) {
  runScenario(scenario, cards.definition, file.fixtures ?? {});
  checks += 1;
}

const TABLE = {pooledTaps: true, xTaps: true, phyrexianTaps: true, preparedTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true};
const creature = (subtypes, more = {}) => ({types: ["Creature"], subtypes, manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2, ...more});
const FIX = {Bear: creature(["Bear"]), "Their Bear": creature(["Bear"])};
const at = (seat, zone, ...list) => ({seat, zone, cards: list});
const play = (setup, steps = [], more = {}) => runScenario({name: "w2s07", ...more, setup, steps, expect: []}, cards.definition, FIX).state;
const idOf = (state, name, zone = "battlefield") => (zone === "battlefield" ? state.zones.battlefield : Object.values(state.zones[zone]).flat())
  .find((id) => state.objects[id].card === name);

/* ---- reconfigure (Lion Sash) ---- */
{
  const s = play([at(0, "battlefield", "Lion Sash", "Bear", "Wastes", "Wastes", "Wastes", "Wastes")], [], TABLE);
  const sash = idOf(s, "Lion Sash");
  ok(typesOf(s, sash).includes("Creature") && subtypesOf(s, sash).includes("Cat"), "unattached, Lion Sash is an Equipment Cat creature");
  const attach = legalActions(s, 0).find((a) => a.kind === "activate" && a.objectId === sash && a.abilityId === "a2");
  ok(attach && !legalActions(s, 0).some((a) => a.kind === "activate" && a.abilityId === "a3"), "attaching is offered from untapped lands; unattaching is not, attached to nothing");
  applyAction(s, 0, attach);
  const s2 = runScenario({name: "attached", setup: [at(0, "battlefield", "Lion Sash", "Bear", "Wastes", "Wastes")],
    steps: [{activate: "Lion Sash", ability: "a2", targets: [{card: "Bear"}]}, {resolve: true}], expect: [], ...TABLE}, cards.definition, FIX).state;
  const sash2 = idOf(s2, "Lion Sash");
  ok(s2.objects[sash2].attachedTo === idOf(s2, "Bear"), "reconfigured onto the Bear");
  ok(!typesOf(s2, sash2).includes("Creature"), "attached, it is no creature (CR 702.151b)");
  ok(!subtypesOf(s2, sash2).includes("Cat") && subtypesOf(s2, sash2).includes("Equipment"), "and loses its creature subtype, Cat, keeping Equipment (CR 702.151b, 205.3d)");
  ok(unattach(s2, {}, {source: sash2}).length === 1 && s2.objects[sash2].attachedTo === null, "unattach takes it off the Bear (CR 701.3d)");
  ok(!(s2.objects[idOf(s2, "Bear")].attachments ?? []).includes(sash2), "and the Bear no longer has it attached");
  ok(typesOf(s2, sash2).includes("Creature") && subtypesOf(s2, sash2).includes("Cat"), "unattached, it is a Cat creature again");
  ok(unattach(s2, {}, {source: sash2}).length === 0, "unattach attached to nothing does nothing");
  /* The compiler: correspondingSubtypes beside setTypes, or beside removing Creature -- nothing else. */
  const identity = {name: "Test", oracleId: "test", types: ["Artifact", "Creature"], subtypes: ["Equipment", "Cat"], manaCost: "{1}", colors: [], colorIdentity: [], power: 1, toughness: 1};
  const withApply = (apply) => compileScript({schema: "CrankCardScript@1", identity, oracleText: "x", source: "hand",
    abilities: [{kind: "static", text: "x", layer: 4, affects: {what: "permanent", self: true}, apply}]});
  const refused = (apply) => withApply(apply).problems.some((p) => p.includes("correspondingSubtypes"));
  ok(withApply({removeTypes: ["Creature"], correspondingSubtypes: true}).definition && !refused({removeTypes: ["Creature"], correspondingSubtypes: true}),
    "the compiler takes correspondingSubtypes beside removing Creature");
  ok(refused({removeTypes: ["Artifact"], correspondingSubtypes: true}), "and refuses it beside removing another type alone");
}

/* ---- swampwalk and mountainwalk ---- */
{
  ok(KEYWORD_FAMILIES.evasion.includes("Swampwalk") && KEYWORD_FAMILIES.evasion.includes("Mountainwalk"), "swampwalk and mountainwalk are evasion keywords");
  const s = play([at(0, "battlefield", "Sheoldred, Whispering One"), at(1, "battlefield", "Their Bear", "Swamp")]);
  ok(!canBlockAttacker(s, idOf(s, "Their Bear"), idOf(s, "Sheoldred, Whispering One")), "Maya controls a Swamp: her Bear cannot block Sheoldred (CR 702.14c)");
  const s2 = play([at(0, "battlefield", "Sheoldred, Whispering One", "Swamp"), at(1, "battlefield", "Their Bear", "Mountain")]);
  ok(canBlockAttacker(s2, idOf(s2, "Their Bear"), idOf(s2, "Sheoldred, Whispering One")), "a Swamp of Rob's own, and Maya's Mountain, change nothing: she may block");
}

/* ---- Gaea's Blessing: the targeted player's graveyard alone ---- */
{
  const s = play([at(0, "battlefield", "Forest", "Wastes"), at(0, "hand", "Gaea's Blessing"), at(0, "graveyard", "Bear"), at(1, "graveyard", "Their Bear")], [{tap: "Forest"}, {tap: "Wastes"}]);
  const casts = legalActions(s, 0).filter((a) => a.kind === "cast" && s.objects[a.objectId].card === "Gaea's Blessing");
  ok(casts.length === 2, "cast at Rob or at Maya");
  const atMaya = casts.find((a) => a.targets[0].kind === "player" && a.targets[0].id === 1);
  applyAction(s, 0, atMaya);
  const choice = awaitingChoice(s);
  ok(choice && choice.options.length === 1 && s.objects[choice.options[0].targets[0].id].owner === 1, "targeting Maya, only cards of her graveyard are offered -- her Bear, not Rob's (CR 115.1)");
}

/* ---- beam me up, countered ---- */
{
  const s = runScenario({name: "beam me up countered", library: ["Ship"], ...TABLE,
    setup: [at(0, "battlefield", "Bear", "Plains", "Wastes", "Wastes", "Wastes"), at(0, "graveyard", "Federation Resupply"), at(1, "battlefield", "Island", "Island", "Wastes"), at(1, "hand", "Cancel")],
    steps: [{cast: "Federation Resupply"}, {pass: 1}, {cast: "Cancel", seat: 1, targets: [{card: "Federation Resupply"}]}, {resolve: true}], expect: []},
  cards.definition, {...FIX, Ship: {types: ["Artifact"], subtypes: ["Spacecraft"], manaCost: "{3}", colors: []}}).state;
  ok(idOf(s, "Federation Resupply", "exile") !== undefined && idOf(s, "Federation Resupply", "graveyard") === undefined,
    "beam me up countered: exiled, not put into the graveyard (\"then exile this spell\")");
  ok(idOf(s, "Bear", "hand") !== undefined, "the Bear returned as the cost stays returned");
}

/* ---- Dance of the Dead's condition: the enchanted creature is that player's ---- */
{
  const s = runScenario({name: "dance", setup: [at(0, "battlefield", "Swamp", "Wastes"), at(0, "hand", "Dance of the Dead"), at(0, "graveyard", "Bear")],
    steps: [{tap: "Swamp"}, {tap: "Wastes"}, {cast: "Dance of the Dead", targets: [{card: "Bear"}]}, {resolve: true}, {resolve: true}], expect: []}, cards.definition, FIX).state;
  const aura = idOf(s, "Dance of the Dead");
  const condition = {present: {what: "permanent", attachedBy: "self", controller: "that player"}};
  ok(conditionHolds(s, condition, {controller: 0, source: aura, about: {player: 0}}), "about Rob, who controls the enchanted Bear: it holds");
  ok(!conditionHolds(s, condition, {controller: 0, source: aura, about: {player: 1}}), "about Maya: it does not");
}

/* ---- the census reads a list of tokens one at a time ---- */
{
  const out = execFileSync(process.execPath, ["game/tools/interaction-census.mjs", "--card", "Triplicate Titan"], {cwd: new URL("..", import.meta.url), encoding: "utf8"});
  ok(/No findings for Triplicate Titan/.test(out), "Triplicate Titan's three Golem tokens, each with its own keyword, read as its definition makes them");
}

console.log(`engine-load-1128-w2s07: ${checks} checks passed -- the path's ${defined.size} loaded cards through their scenarios, three stopped on; reconfigure (CR 702.151) `
  + "no creature and no Cat while attached, unattach; swampwalk and mountainwalk; Gaea's Blessing's targeted graveyard; beam me up countered into exile; "
  + "Dance of the Dead's upkeep condition; the census's token list");
