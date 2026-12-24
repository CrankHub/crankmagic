/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT TO TAP FOR A CAST, WORKED OUT ONCE (Linear ROB-688).
 *
 * A seeded AI game stopped answering on turn 41: each cast took from six to seventeen seconds, one after another. Nothing
 * looped. A cast that taps for itself is worked out again as its answer is taken (rules/actions.mjs, castTapPlans), and
 * there no question that only reads was open around it, so every object was derived from nothing for every way every source
 * could be tapped -- fifteen lands of any color under a Chromatic Lantern -- and Sting's "as long as it's blocking or blocked
 * by a Goblin or Orc" has each of those derivations look over the whole battlefield. The triggered mana abilities were read
 * the same way at each source tapped (rules/trigger.mjs, manaTriggered), and so was what could pay for "unless you pay {2}" as
 * an effect resolves (rules/mana.mjs, plainSources): seventeen seconds, once. So was whatever a selector
 * matches (script/filter.mjs, selectMatching) -- a trigger's targets, where counters go -- and what may be kept of each type
 * (script/effects/asking.mjs, keepCandidates): thirty seconds. Each is now one question, every object derived once in it
 * (rules/layers.mjs, deriving).
 *
 * The board is that one's shape, built from its cards: the Lantern and lands on one side, Sting and a crowd of Goblins on the
 * other. The work is counted, not timed, so a slow machine does not fail it. And the answers are the same with the memo off,
 * which is how they were read before: the same ways to tap, and the same game after.
 */
import assert from "node:assert/strict";
import {legalActions, applyAction, castTapPlans, tapUnits} from "../game/engine/rules/actions.mjs";
import {awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {canPayGeneric, paymentUnits} from "../game/engine/rules/mana.mjs";
import {targetCandidates, targetChoices} from "../game/engine/script/bind.mjs";
import {selectMatching} from "../game/engine/script/filter.mjs";
import {keepCandidates} from "../game/engine/script/effects/asking.mjs";
import {deriveMemo} from "../game/engine/rules/layers.mjs";
import {hashState} from "../game/engine/journal.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const GOBLIN = {types: ["Creature"], subtypes: ["Goblin"], manaCost: "{R}", colors: ["R"], power: 1, toughness: 1};
const WISP = {types: ["Creature"], manaCost: "{4}{W}{U}", colors: ["W", "U"], power: 2, toughness: 2};
const LANDS = ["Plains", "Island", "Swamp", "Underground River", "Glacial Fortress", "Plains", "Island", "Swamp", "Sunpetal Grove", "Plains", "Island", "Swamp"];
/* `lands` of the caster's and `goblins` of the other seat's, as a table's new match is set. */
const board = (lands, goblins) => runScenario({name: "a crowded board", pooledTaps: true, xTaps: true, abilityTaps: true, steps: [], setup: [
  {seat: 0, zone: "battlefield", cards: ["Chromatic Lantern", "Sol Ring", "Karn's Bastion", ...LANDS.slice(0, lands)]},
  {seat: 0, zone: "hand", cards: ["Wisp"]},
  {seat: 1, zone: "battlefield", cards: ["Sting, the Glinting Dagger", ...Array.from({length: goblins}, () => "Goblin")]},
]}, index.definition, {Goblin: GOBLIN, Wisp: WISP}).state;
const without = (fn) => { deriveMemo.off(true); try { return fn(); } finally { deriveMemo.off(false); } };
const work = (fn) => { deriveMemo.reset(); fn(); return deriveMemo.count(); };

const cast = (s) => legalActions(s, 0).find((a) => a.kind === "cast" && a.label === "Wisp");
const proliferate = (s) => legalActions(s, 0).find((a) => a.kind === "activate" && a.label === "Karn's Bastion" && a.autoTap === true);

{
  /* The crowded board: one question about it derives each object a time or two, however many ways each source taps. */
  const s = board(12, 50), size = s.zones.battlefield.length, action = cast(s);
  ok(action?.autoTap === true, "the Wisp is offered, tapping for itself");
  const units = work(() => tapUnits(s, 0, undefined, true)), plans = work(() => castTapPlans(s, 0, action, 24));
  ok(units <= 4 * size, `what could be tapped: ${units} derivations on a board of ${size}, no more than four each`);
  ok(plans <= 4 * size, `the ways to tap for the cast: ${plans} derivations, no more than four each`);
  /* Taken, and which way answered: the cast that took seconds. Six sources tapped, each looked at by what triggers on it. */
  applyAction(s, 0, action);
  eq([s.awaiting?.kind, awaitingChoice(s).title], ["choose-cost", "Wisp: what to tap for it"], "more than one way: asked");
  const answered = work(() => resolveAwaiting(s, [0]));
  eq(s.stack.map((e) => s.objects[e.objectId]?.card), ["Wisp"], "answered: the Wisp on the stack");
  ok(answered <= 60 * size, `the answer taken: ${answered} derivations on a board of ${size}, no more than sixty each`);
}
{
  /* An ability tapped for the same way (`abilityTaps`): Karn's Bastion's {4}. */
  const s = board(12, 50), size = s.zones.battlefield.length, action = proliferate(s);
  ok(action, "the Bastion's proliferate is offered, tapping for itself");
  const taken = work(() => { applyAction(s, 0, action); if (s.awaiting?.kind === "choose-cost") resolveAwaiting(s, [0]); });
  eq(s.stack.length, 1, "taken: the ability on the stack");
  ok(taken <= 60 * size, `an ability tapped for: ${taken} derivations, no more than sixty each`);
}
{
  /* "Unless you pay {2}", asked of each side: the lands' and the Goblins'. */
  const s = board(12, 50), size = s.zones.battlefield.length;
  for (const seat of [0, 1]) {
    const asked = work(() => canPayGeneric(s, seat, 2));
    ok(asked <= 4 * size, `whether seat ${seat} could pay {2}: ${asked} derivations, no more than four each`);
  }
  eq([canPayGeneric(s, 0, 2), canPayGeneric(s, 1, 2)], [true, false], "the lands pay it, the Goblins cannot");
}
const CREATURE = {what: "permanent", types: ["Creature"], target: true}, AIM = {controller: 0, source: null};
{
  /* What may be targeted, as a trigger's targets are: every creature there. */
  const s = board(12, 50), size = s.zones.battlefield.length;
  const one = work(() => targetCandidates(s, CREATURE, AIM)), ways = work(() => targetChoices(s, [CREATURE], AIM));
  ok(one <= 4 * size, `what one target may be: ${one} derivations on a board of ${size}, no more than four each`);
  ok(ways <= 4 * size, `the ways to choose it: ${ways} derivations, no more than four each`);
  eq(targetChoices(s, [CREATURE], AIM).length, 50, "each Goblin a way to choose it");
  const matched = work(() => selectMatching(s, {what: "permanent", types: ["Creature"]}, AIM)), kept = work(() => keepCandidates(s, 1, "Creature"));
  ok(matched <= 4 * size, `what a selector matches: ${matched} derivations, no more than four each`);
  ok(kept <= 4 * size, `which creature to keep: ${kept} derivations, no more than four each`);
  eq(keepCandidates(s, 1, "Creature").length, 50, "any Goblin may be kept");
}
{
  /* The same answers as without the memo, on a smaller board: without it the work is what it was. */
  const both = (read) => [read(board(4, 4)), without(() => read(board(4, 4)))];
  const [ways, before] = both((s) => castTapPlans(s, 0, cast(s), 24));
  ok(ways.length > 1, "more than one way on the small board");
  eq(ways, before, "the same ways to tap, in the same order");
  const [sources, sourcesBefore] = both((s) => tapUnits(s, 0, undefined, true));
  eq(sources, sourcesBefore, "the same sources, each making the same mana");
  const [units, unitsBefore] = both((s) => paymentUnits(s, 0));
  eq([units, units.length > 4], [unitsBefore, true], "the same sources to pay {2} with");
  const [aims, aimsBefore] = both((s) => targetChoices(s, [CREATURE, CREATURE], AIM));
  eq([aims, aims.length], [aimsBefore, 16], "the same ways to choose two targets, in the same order");
  const [keep, keepBefore] = both((s) => ["Artifact", "Creature", "Land"].map((type) => keepCandidates(s, 0, type)));
  eq([keep, keep.map((k) => k.length)], [keepBefore, [2, 0, 5]], "the same permanents to keep of each type");
  const [after, afterBefore] = both((s) => { applyAction(s, 0, cast(s)); resolveAwaiting(s, [ways.length - 1]); return hashState(s); });
  eq(after, afterBefore, "the cast taken the last way: the same game after");
  const [used, usedBefore] = both((s) => { applyAction(s, 0, proliferate(s)); if (s.awaiting?.kind === "choose-cost") resolveAwaiting(s, [0]); return hashState(s); });
  eq(used, usedBefore, "the ability taken: the same game after");
}

console.log(`engine-funding-derived-once: ${checks} checks passed`);
