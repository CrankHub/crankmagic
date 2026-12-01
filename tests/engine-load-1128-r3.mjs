/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, RULES PATH R3: exert as it attacks (ROB-559) and a "becomes unattached" trigger that looks back
 * (ROB-566) -- the cards they load played, and what their scenarios cannot reach.
 *
 * - Every scenario of Glorybringer, Combat Celebrant and Grafted Exoskeleton, run here on its own.
 * - Exert (CR 701.43a, 701.43d): asked before an attack tax whose payment is a choice, and still exerted once it is paid
 *   (rules/combat.mjs carries the answer through the tax's question); an answer naming no attacker refused; one creature's
 *   exert is not another's "when you do".
 * - Becomes unattached (CR 701.3d, 603.10a): by an "unattach" cost (Sunforger's, rules/actions.mjs); never for another
 *   Equipment moving; the Equipment's own departure once, however much else leaves with it, and not at all when it was
 *   attached to nothing.
 */
import assert from "node:assert/strict";
import {compileScript} from "../game/engine/cards/index.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };

/* ---- the path's cards, every scenario ---- */
const CARDS = ["Glorybringer", "Combat Celebrant", "Grafted Exoskeleton"];
const cards = loadCardIndex();
for (const name of CARDS) ok(cards.resolve(name)?.playable === true, `${name} is a definition every table plays`);
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => CARDS.includes(f.card));
ok(files.length === CARDS.length, "each has its scenarios");
for (const file of files) for (const scenario of file.scenarios) { runScenario(scenario, cards.definition, file.fixtures ?? {}); checks += 1; }

const bear = (name) => ({types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2, card: name});
const FIX = {Bear: bear("Bear"), Wolf: bear("Wolf")};
const objectNamed = (state, name) => Object.values(state.objects).find((o) => o.card === name && o.zone === "battlefield");

/* ---- exert, then an attack tax whose payment is a choice: the answer kept through the tax's question ---- */
{
  const {state} = runScenario({name: "Glorybringer exerted into Propaganda", setup: [
    {seat: 0, zone: "battlefield", cards: ["Glorybringer", "Mountain", "Island", "Forest"]},
    {seat: 1, zone: "battlefield", cards: ["Propaganda", "Bear"]}],
  steps: [{attack: ["Glorybringer"]}, {expect: [{asks: {seat: 0, options: ["Exert Glorybringer"], min: 0}}]}, {choose: ["Exert Glorybringer"]}], expect: []}, cards.definition, FIX);
  ok(state.awaiting?.kind === "attack-tax", "the tax is asked after the exert, its payment a choice of three lands");
  resolveAwaiting(state, [0, 1]);
  ok(objectNamed(state, "Glorybringer").exerted === 0, "paid, the attack is declared with Glorybringer exerted (CR 701.43a)");
  ok(state.awaiting?.kind === "trigger-targets" && awaitingChoice(state).options.map((o) => o.label).join() === "Bear", "and its \"when you do\" asks its target");
}

/* ---- exerted at a planeswalker, and at a battle: what it attacks kept through the exert question (CR 506.3, 310.9) ---- */
{
  const {state} = runScenario({name: "Glorybringer exerted at Jace", setup: [{seat: 0, zone: "battlefield", cards: ["Glorybringer"]}, {seat: 1, zone: "battlefield", cards: ["Jace Beleren"]}],
    steps: [{attack: ["Glorybringer"], at: "Jace Beleren (Maya)"}, {choose: ["Exert Glorybringer"]}], expect: []}, cards.definition, FIX);
  ok(state.combat?.attacks?.[0]?.planeswalker === objectNamed(state, "Jace Beleren").id, "exerted, it attacks the planeswalker it was declared at");
}
{
  const {state} = runScenario({name: "Glorybringer exerted at a Siege", setup: [{seat: 0, zone: "battlefield", cards: ["Plains", "Wastes", "Wastes", "Glorybringer"]},
    {seat: 0, zone: "hand", cards: ["Invasion of Dominaria // Serra Faithkeeper"]}],
  steps: [{tap: "Plains"}, {tap: "Wastes"}, {tap: "Wastes"}, {cast: "Invasion of Dominaria"}, {resolve: true}, {resolve: true},
    {attack: ["Glorybringer"], at: "Invasion of Dominaria (Maya)"}, {choose: ["Exert Glorybringer"]}], expect: []}, cards.definition, FIX);
  ok(state.combat?.attacks?.[0]?.battle === objectNamed(state, "Invasion of Dominaria").id, "and the battle it was declared at");
}

/* ---- an answer naming no attacker is refused ---- */
{
  const {state} = runScenario({name: "Glorybringer asked", setup: [{seat: 0, zone: "battlefield", cards: ["Glorybringer"]}],
    steps: [{attack: ["Glorybringer"]}], expect: []}, cards.definition, FIX);
  ok(state.awaiting?.kind === "exert-attackers", "asked which to exert");
  assert.throws(() => resolveAwaiting(state, [3]), /Invalid selection/, "an answer naming no attacker is refused"); checks += 1;
  assert.throws(() => resolveAwaiting(state, [0, 0]), /Invalid selection/, "and one naming the same attacker twice"); checks += 1;
}

/* ---- one creature exerted, another's "when you do" not triggered ---- */
{
  const {state} = runScenario({name: "Celebrant exerted beside Glorybringer", setup: [
    {seat: 0, zone: "battlefield", cards: ["Glorybringer", "Combat Celebrant"]}, {seat: 1, zone: "battlefield", cards: ["Bear"]}],
  steps: [{attack: ["Glorybringer", "Combat Celebrant"]}, {expect: [{asks: {seat: 0, options: ["Exert Glorybringer", "Exert Combat Celebrant"], min: 0}}]},
    {choose: ["Exert Combat Celebrant"]}, {expect: [{stack: 1}]}, {resolve: true}], expect: [{seat: 0, tapped: "Glorybringer", is: false}]}, cards.definition, FIX);
  ok(objectNamed(state, "Glorybringer").exerted === undefined, "Glorybringer, not exerted, is not marked, and its trigger never asked a target");
}

/* ---- unattached by a cost ("Unattach this Equipment", Sunforger's; CR 701.3d) ---- */
{
  const text = ["Whenever this Equipment becomes unattached from a permanent, sacrifice that permanent.", "Unattach this Equipment: You gain 1 life.", "Equip {0}"];
  const compiled = compileScript({schema: "CrankCardScript@1", identity: {name: "Loose Graft", oracleId: "x", types: ["Artifact"], subtypes: ["Equipment"], manaCost: "{1}", colors: [], colorIdentity: [], power: null, toughness: null},
    oracleText: text.join("\n"), source: "hand", abilities: [
      {kind: "triggered", text: text[0], trigger: {on: "becomes unattached", who: "self"}, effects: [{effect: "moveZone", targets: "that card", sacrifice: true, by: "you"}]},
      {kind: "activated", text: text[1], cost: [{atom: "unattach", self: true}], effects: [{effect: "gainLife", amount: 1}]},
      {kind: "activated", text: text[2], cost: [{atom: "mana", cost: "{0}"}], timing: "sorcery", targets: [{what: "permanent", types: ["Creature"], controller: "you"}], effects: [{effect: "attach", targets: {target: 0}}]}]});
  ok(compiled.definition !== null, `a card with the trigger and an unattach cost is a definition (${compiled.problems.join("; ")})`);
  const definition = (name) => (name === "Loose Graft" ? compiled.definition : cards.definition(name));
  runScenario({name: "Loose Graft unattached by its cost", setup: [{seat: 0, zone: "battlefield", cards: ["Loose Graft", "Bear"]}],
    steps: [{activate: "Loose Graft", ability: "a2", targets: [{card: "Bear"}]}, {resolve: true}, {expect: [{stack: 0}]},
      {activate: "Loose Graft", ability: "a1"}, {expect: [{stack: 2}]}, {resolve: true}],
    expect: [{seat: 0, zone: "graveyard", cards: ["Bear"]}, {seat: 0, zone: "battlefield", cards: ["Loose Graft"]}]}, definition, FIX);
  checks += 1;
}

/* ---- another Equipment moving is not this one becoming unattached ---- */
runScenario({name: "Accorder's Shield moved beside an Exoskeleton", setup: [
  {seat: 0, zone: "battlefield", cards: ["Grafted Exoskeleton", "Accorder's Shield", "Bear", "Wolf", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes"]}],
steps: [{tap: "Wastes"}, {tap: "Wastes"}, {activate: "Grafted Exoskeleton", targets: [{card: "Bear"}]}, {resolve: true},
  {tap: "Wastes"}, {tap: "Wastes"}, {tap: "Wastes"}, {activate: "Accorder's Shield", targets: [{card: "Wolf"}]}, {resolve: true},
  {tap: "Wastes"}, {tap: "Wastes"}, {tap: "Wastes"}, {activate: "Accorder's Shield", targets: [{card: "Bear"}]}, {resolve: true}, {expect: [{stack: 0}]}],
expect: [{seat: 0, stats: {card: "Bear", power: 4, toughness: 7}}, {seat: 0, stats: {card: "Wolf", power: 2, toughness: 2}}]}, cards.definition, FIX);
checks += 1;

/* ---- the Equipment's own departure: once, whatever leaves with it; and none when it was attached to nothing ---- */
runScenario({name: "Shatterstorm takes the Exoskeleton and the Shield together", setup: [
  {seat: 0, zone: "battlefield", cards: ["Grafted Exoskeleton", "Accorder's Shield", "Bear", "Wastes", "Wastes", "Mountain", "Mountain", "Wastes", "Wastes"]},
  {seat: 0, zone: "hand", cards: ["Shatterstorm"]}],
steps: [{tap: "Wastes"}, {tap: "Wastes"}, {activate: "Grafted Exoskeleton", targets: [{card: "Bear"}]}, {resolve: true},
  {tap: "Mountain"}, {tap: "Mountain"}, {tap: "Wastes"}, {tap: "Wastes"}, {cast: "Shatterstorm"}, {resolve: true}, {expect: [{stack: 1}]}, {resolve: true}],
expect: [{seat: 0, zone: "graveyard", cards: ["Accorder's Shield", "Bear", "Grafted Exoskeleton", "Shatterstorm"]}]}, cards.definition, FIX);
checks += 1;
runScenario({name: "Shatter takes an Exoskeleton attached to nothing", setup: [
  {seat: 0, zone: "battlefield", cards: ["Grafted Exoskeleton", "Bear", "Mountain", "Wastes"]}, {seat: 0, zone: "hand", cards: ["Shatter"]}],
steps: [{tap: "Mountain"}, {tap: "Wastes"}, {cast: "Shatter", targets: [{card: "Grafted Exoskeleton"}]}, {resolve: true}, {expect: [{stack: 0}]}],
expect: [{seat: 0, zone: "battlefield", cards: ["Bear", "Mountain", "Wastes"]}]}, cards.definition, FIX);
checks += 1;

console.log(`engine-load-1128-r3: ${checks} checks passed (exert as it attacks, a look-back "becomes unattached", and their three cards)`);
