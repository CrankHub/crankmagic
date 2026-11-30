/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W1-S02 (STACK, COPIES, COUNTERS, CONTROL; LANDS AND MANA): THE PATH'S CARDS, AND WHAT THEIR
 * SCENARIOS CANNOT REACH.
 *
 * The path's rules are each held by a card's scenarios: buyback (Reiterate; CR 702.27a), "as though it had flash if you pay {2}
 * more" (Harbinger of the Tides; CR 601.3), a kicked trigger's effect read once its source is gone (Sea Gate Stormcaller; CR
 * 702.33d), a mana ability that taps two or three creatures (Birchlore Rangers, Heritage Druid; CR 605.1a, 302.6), mana that
 * gives haste for good (Hall of the Bandit Lord; CR 611.2a), and a spell's sacrificed creature as it last existed (Fling; CR
 * 608.2h). This suite runs those cards' scenarios -- fast, so the path's breaks are caught without the whole card suite -- and
 * holds the rest: what a script may not say, why a card is not offered, and the room's "nothing to do".
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {legalActions, nothingToDo, whyNot} from "../game/engine/rules/actions.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const PATH = ["Canopy Tactician", "Hard-Hitting Question", "Reiterate", "Sea Gate Stormcaller", "Increasing Vengeance", "Mind's Desire", "Naru Meha, Master Wizard",
  "Voidmage Prodigy", "Birchlore Rangers", "Harbinger of the Tides", "Patron Wizard", "Riptide Laboratory", "Runaway Steam-Kin", "Basking Broodscale",
  "Elvish Harbinger", "Fling", "Gathering Place", "Good-Fortune Unicorn", "Hall of the Bandit Lord", "Herd Baloth", "Heritage Druid", "Ivy Lane Denizen",
  "Wirewood Channeler"];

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

/* ---- what a script may not say ---- */
const script = (abilities, more = {}) => ({schema: "CrankCardScript@1", identity: {name: "Odd", oracleId: "x", types: ["Instant"], subtypes: [], manaCost: "{R}", colors: ["R"],
  colorIdentity: ["R"], ...more}, oracleText: "Odd.", abilities});
const spell = {kind: "spell", text: "Odd.", targets: [], effects: [{effect: "draw", count: 1}]};
{
  /* Buyback (CR 702.27a): a mana cost, on an instant or sorcery; the spell then has its additional cost. */
  const bought = compileScript(script([{kind: "keyword", text: "Buyback {3}", keyword: "buyback", cost: "{3}"}, spell]));
  eq(bought.problems, [], "buyback {3} on an instant compiles");
  eq(bought.definition?.spell?.additionalCost, [{atom: "buyback", cost: "{3}"}], "and its spell carries the buyback cost");
  ok(compileScript(script([{kind: "keyword", text: "Buyback {X}", keyword: "buyback", cost: "{X}"}, spell])).problems.some((p) => /buyback is a mana cost/.test(p)), "buyback {X} is refused");
  ok(compileScript(script([{kind: "keyword", text: "Buyback {3}", keyword: "buyback", cost: "{3}"}], {types: ["Creature"], power: 1, toughness: 1}))
    .problems.some((p) => /not an instant or sorcery/.test(p)), "buyback on a creature is refused");
  /* Flash for more (Harbinger of the Tides): how much more, a mana cost. */
  const more = (amount) => compileScript(script([{kind: "static", text: "Odd.", rule: "flash-for-more", ...(amount !== undefined ? {amount} : {}), affects: {what: "card", self: true}}],
    {types: ["Creature"], power: 1, toughness: 1}));
  eq(more("{2}").problems, [], "flash for {2} more compiles");
  ok(more(undefined).problems.some((p) => /Flash for more says how much more/.test(p)), "flash for more with no amount is refused");
  ok(more("two").problems.some((p) => /Flash for more says how much more/.test(p)), "flash for more with an amount that is no mana cost is refused");
  /* Mana that gives haste for good (Hall of the Bandit Lord): `lasting` is what a spell gains, never a trigger's. */
  const land = (whenSpent) => compileScript(script([{kind: "activated", mana: true, text: "Odd.", cost: [{atom: "{T}"}], effects: [{effect: "addMana", mana: {C: 1}, whenSpent}]}],
    {types: ["Land"], manaCost: "", colors: []}));
  eq(land({spell: {types: ["Creature"]}, gains: ["Haste"], lasting: true, text: "Odd."}).problems, [], "lasting gains compile");
  ok(land({spell: {types: ["Creature"]}, effects: [{effect: "draw", count: 1}], lasting: true, text: "Odd."}).problems.some((p) => /`lasting` is true, on what a spell gains/.test(p)),
    "lasting on a trigger's effects is refused");
  ok(land({spell: {types: ["Creature"]}, gains: ["Haste"], lasting: "yes", text: "Odd."}).problems.some((p) => /`lasting` is true/.test(p)), "lasting is true or absent");
  /* A mana ability tapping two creatures (Birchlore Rangers): its count kept. */
  const elves = compileScript(script([{kind: "activated", mana: true, text: "Odd.", cost: [{atom: "tapCreature", count: 2, selector: {subtypes: ["Elf"]}}], effects: [{effect: "addMana", anyColor: true}]}],
    {types: ["Creature"], power: 1, toughness: 1}));
  eq(elves.problems, [], "tap two Elves: Add one mana compiles");
  const ability = elves.definition?.abilities?.find((a) => a.kind === "mana");
  eq([ability?.tapCount, ability?.tapCreature], [2, {subtypes: ["Elf"]}], "as a mana ability tapping two of them");
}

/* ---- why Harbinger of the Tides is not offered, and the room's "nothing to do" ---- */
{
  const turnOfMaya = (lands, more = []) => runScenario({name: "Maya's turn", at: {turn: 2, phase: "MAIN1"},
    setup: [{seat: 0, zone: "battlefield", cards: lands}, {seat: 0, zone: "hand", cards: ["Harbinger of the Tides"]}], steps: [{pass: 1}, ...more]}, index.definition, {}).state;
  const three = turnOfMaya(["Island", "Island", "Island"]);
  const harbinger = three.zones.hand.find((id) => three.objects[id].card === "Harbinger of the Tides");
  eq(whyNot(three, 0, harbinger), "It isn't an instant: cast it in your main phase, or pay {2} more to cast it as though it had flash.",
    "in another's turn, it says it may be cast for {2} more");
  ok(nothingToDo(three, 0, legalActions(three, 0)), "three lands: {U}{U} and {2} more is four, so there is nothing to do");
  const four = turnOfMaya(["Island", "Island", "Island", "Island"]);
  ok(!nothingToDo(four, 0, legalActions(four, 0)), "four lands: it could be cast for {2} more, so the player is asked");
  /* One Island tapped and its {U} floating: the cast is not offered as one that taps for itself (the pool is not empty), and
     the count of the pool and the three untapped Islands -- four -- is what says there is something to do. */
  const floating = turnOfMaya(["Island", "Island", "Island", "Island"], [{tap: "Island", seat: 0}]);
  ok(!legalActions(floating, 0).some((a) => a.kind === "cast"), "with {U} floating and three Islands untapped, no cast is offered as such");
  ok(!nothingToDo(floating, 0, legalActions(floating, 0)), "yet the pool and the Islands could pay {U}{U} and {2} more, so the player is asked");
}

console.log(`engine-load-1128-w1-s02: ${checks} checks passed`);
