/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* ALL REMAINING: ONE TARGET FOR EVERY TRIGGER STILL TO AIM (ROB-702; Rob, 2026-12-26: "instead of having to scroll down and
 * select the target for those 6 damage individually each 6 times ... When I press the all triggers button, it would be the
 * remaining unassigned triggers").
 *
 * Rob's own table: Niv-Mizzet, Parun and Thought Reflection out, Rob casts an instant that draws three. The cast trigger draws
 * two (two Niv-Mizzet triggers), then the spell draws six (six more). The engine (game/engine/rules/trigger.mjs):
 *   - each trigger's target question says how many alike are still unaimed (`remaining`, this one with them) and marks each
 *     target every one of them could take (`allRemaining`);
 *   - an answer with `allRemaining: true` aims this trigger and every other alike, still unaimed, at that target; the damage
 *     lands there, one per trigger;
 *   - partway: one at Trey, one at Rob, then all remaining at Maya -- only the four still unaimed go to Maya;
 *   - the last trigger has nothing left to share, so nothing is offered, and an "all remaining" answer to it is refused with
 *     what to do instead, the question still open and nothing aimed.
 */
import assert from "node:assert/strict";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {awaitingChoice, resolveAwaiting, advance} from "../game/engine/rules/turn.mjs";
import {passPriority} from "../game/engine/rules/priority.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const catalog = loadCardIndex();
const fixtures = {"Triple Peek": {types: ["Instant"], manaCost: "{C}", spell: {id: "s", text: "Draw three cards.", targets: [], effects: [{effect: "draw", count: 3}]}}};
const ROB = 0, MAYA = 1, TREY = 2;

/* Rob's table, up to the first of the six triggers the spell's draws make; the cast trigger's two aimed at Maya one by one. */
function table() {
  const {state} = runScenario({name: "all-remaining", seats: 3,
    setup: [{seat: ROB, zone: "battlefield", cards: ["Niv-Mizzet, Parun", "Thought Reflection", "Wastes"], sick: true}, {seat: ROB, zone: "hand", cards: ["Triple Peek"]}],
    steps: [{tap: "Wastes"}, {cast: "Triple Peek"}]}, catalog.definition, fixtures);
  const firstTwo = [];
  for (let n = 0; n < 60; n += 1) {
    while (state.awaiting?.kind === "order-triggers") resolveAwaiting(state, awaitingChoice(state).options.map((o) => o.index));
    if (state.awaiting?.kind === "trigger-targets") {
      if (state.stack.filter((e) => e.stage === "targeting").length === 6) return {state, firstTwo};
      const c = awaitingChoice(state);
      firstTwo.push(c);
      resolveAwaiting(state, [at(c, "Maya")]);
      continue;
    }
    if (state.awaiting) throw new Error(`the game asks ${state.awaiting.kind}`);
    if (state.priorityPlayer === null) { advance(state); continue; }
    passPriority(state, null);
  }
  throw new Error("the six triggers never asked for their targets");
}
const at = (choice, label) => { const o = choice.options.find((x) => x.label === label); if (!o) throw new Error(`no option ${label}: ${choice.options.map((x) => x.label)}`); return o.index; };
/* Everything on the stack resolved: everyone passes until it is empty. */
function settle(state) {
  for (let n = 0; n < 200 && state.stack.length; n += 1) {
    if (state.awaiting) throw new Error(`still asked ${state.awaiting.kind} (${awaitingChoice(state)?.title})`);
    passPriority(state, null);
  }
  eq(state.stack.length, 0, "the stack resolves empty");
}
const life = (state) => state.players.map((p) => p.life);
const askedCount = (state) => state.stack.filter((e) => e.stage === "targeting").length;

/* 1. The question offers it: the cast trigger's pair, then the spell's six. */
{
  const {state, firstTwo} = table();
  eq(firstTwo[0].remaining, 2, "the cast trigger's first question: 2 alike still to aim, this one with them");
  ok(firstTwo[0].options.every((o) => o.allRemaining === true), "each target there suits both");
  eq(firstTwo[1].remaining, undefined, "the second, the last of its pair: nothing left to share, nothing offered");
  ok(firstTwo[1].options.every((o) => o.allRemaining === undefined), "and no target is marked");
  const c = awaitingChoice(state);
  eq(c.remaining, 6, "the spell's first trigger: all six still to aim");
  eq(c.options.map((o) => o.label).sort(), ["Maya", "Niv-Mizzet, Parun", "Rob", "Trey"], "any target: the players and Niv-Mizzet");
  ok(c.options.every((o) => o.allRemaining === true), "each one suits all six");
}

/* 2. One sent, then all remaining: Trey takes one, Maya the other five. */
{
  const {state} = table();
  resolveAwaiting(state, [at(awaitingChoice(state), "Trey")]);
  const c = awaitingChoice(state);
  eq(c.remaining, 5, "after one is sent, five remain");
  resolveAwaiting(state, [at(c, "Maya")], null, null, {allRemaining: true});
  eq(state.awaiting, null, "all five aimed by one answer: nothing more is asked");
  eq(askedCount(state), 0, "no trigger is left unaimed");
  settle(state);
  eq(life(state), [40, 40 - 2 - 5, 39], "Maya takes the cast trigger's 2 and the five, Trey the one sent him");
}

/* 3. Partway: Trey, then Rob, then all remaining at Maya -- the four still unaimed. */
{
  const {state} = table();
  resolveAwaiting(state, [at(awaitingChoice(state), "Trey")]);
  resolveAwaiting(state, [at(awaitingChoice(state), "Rob")]);
  const c = awaitingChoice(state);
  eq(c.remaining, 4, "two assigned: four remain");
  resolveAwaiting(state, [at(c, "Maya")], null, null, {allRemaining: true});
  eq(askedCount(state), 0, "the four aimed at once");
  settle(state);
  eq(life(state), [39, 40 - 2 - 4, 39], "Rob 1 and Trey 1 as assigned; Maya the remaining four (and the cast trigger's 2)");
}

/* 4. The last one has nothing to share: an "all remaining" answer to it is refused, saying what to do, and nothing changes. */
{
  const {state} = table();
  for (let n = 0; n < 5; n += 1) resolveAwaiting(state, [at(awaitingChoice(state), "Maya")]);
  const last = awaitingChoice(state), before = JSON.stringify(state);
  eq(last.remaining, undefined, "the sixth: no others to aim, nothing offered");
  assert.throws(() => resolveAwaiting(state, [at(last, "Trey")], null, null, {allRemaining: true}),
    /Trey can't be the target of every remaining Niv-Mizzet, Parun trigger\. Choose a target for this one\./, "refused, with what to do instead");
  checks += 1;
  eq(JSON.stringify(state), before, "refused before anything changed: the same question open, nothing aimed");
  resolveAwaiting(state, [at(last, "Trey")]);
  settle(state);
  eq(life(state), [40, 40 - 2 - 5, 39], "answered on its own, it lands as asked");
}

console.log(`engine-all-remaining-targets: ${checks} checks passed -- six Niv-Mizzet triggers aimed with one answer, partway after two were assigned, refused where nothing is left to share (ROB-702).`);
