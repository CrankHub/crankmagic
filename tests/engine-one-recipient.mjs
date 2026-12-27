/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* SEND ALL TO ONE: EACH COPY STILL RESOLVES ON ITS OWN (ROB-711; Rob, 2026-12-27: "if there's 11 planeswalkers, that means I had
 * to press 22 buttons total. I want to be able to press 2").
 *
 * The board's "Send all to one" answers the first copy of a trigger with `allRemaining: true` (ROB-702), so one answer aims every
 * copy still unaimed. This suite proves the rules did not change with it (game/engine/rules/trigger.mjs):
 *   - ten copies of one trigger (Niv-Mizzet, Parun and Thought Reflection, a spell that draws five) all ask the same question; the
 *     first says ten remain and marks every recipient as one all ten can take;
 *   - one answer aims all ten at Maya's Grizzly Bears, and nothing more is asked;
 *   - they resolve one at a time, newest first, each its own resolution: the stack goes down by one per resolution;
 *   - each checks its own target as it resolves (CR 608.2b): the second kills the Bears, and the eight after it find no legal
 *     target and do nothing -- Maya's life never moves, nor does anyone else's;
 *   - the same ten aimed at a player land all ten, one point each.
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
const fixtures = {
  "Fivefold Peek": {types: ["Instant"], manaCost: "{C}", spell: {id: "s", text: "Draw five cards.", targets: [], effects: [{effect: "draw", count: 5}]}},
  "Grizzly Bears": {types: ["Creature"], power: 2, toughness: 2, manaCost: "{1}{G}"},
};
const ROB = 0, MAYA = 1, TREY = 2;
const at = (choice, label) => { const o = choice.options.find((x) => x.label === label); if (!o) throw new Error(`no option ${label}: ${choice.options.map((x) => x.label)}`); return o.index; };

/* Up to the spell's ten triggers, each waiting for its target; the cast trigger's pair sent to Trey with one answer, and resolved
   (their draws are what make the ten). */
function table() {
  const {state} = runScenario({name: "one-recipient", seats: 3,
    setup: [{seat: ROB, zone: "battlefield", cards: ["Niv-Mizzet, Parun", "Thought Reflection", "Wastes"], sick: true}, {seat: ROB, zone: "hand", cards: ["Fivefold Peek"]},
      {seat: MAYA, zone: "battlefield", cards: ["Grizzly Bears"], sick: true}],
    steps: [{tap: "Wastes"}, {cast: "Fivefold Peek"}]}, catalog.definition, fixtures);
  for (let n = 0; n < 80; n += 1) {
    while (state.awaiting?.kind === "order-triggers") resolveAwaiting(state, awaitingChoice(state).options.map((o) => o.index));
    if (state.awaiting?.kind === "trigger-targets") {
      if (state.stack.filter((e) => e.stage === "targeting").length === 10) return state;
      resolveAwaiting(state, [at(awaitingChoice(state), "Trey")], null, null, {allRemaining: true});
      continue;
    }
    if (state.awaiting) throw new Error(`the game asks ${state.awaiting.kind}`);
    if (state.priorityPlayer === null) { advance(state); continue; }
    passPriority(state, null);
  }
  throw new Error("the ten triggers never asked for their targets");
}
const bears = (state) => state.zones.battlefield.find((id) => state.objects[id].card === "Grizzly Bears");
const nivs = (state) => state.stack.filter((e) => e.name === "Niv-Mizzet, Parun").length;
const life = (state) => state.players.map((p) => p.life);

/* 1. Ten copies, one question each, all alike: the first offers all ten. */
{
  const state = table();
  const c = awaitingChoice(state);
  eq(c.remaining, 10, "the first of the spell's triggers: ten still to aim, this one with them");
  ok(c.options.length >= 4 && c.options.every((o) => o.allRemaining === true), "every recipient suits all ten");
  ok(c.options.some((o) => o.label === "Grizzly Bears"), "Maya's Grizzly Bears is one of them");
}

/* 2. One answer aims all ten at the Bears; each resolves on its own and checks its own target. */
{
  const state = table();
  const before = life(state), id = bears(state);
  resolveAwaiting(state, [at(awaitingChoice(state), "Grizzly Bears")], null, null, {allRemaining: true});
  eq(state.awaiting, null, "one answer: nothing more is asked");
  eq(state.stack.filter((e) => e.stage === "targeting").length, 0, "no copy is left unaimed");
  ok(state.stack.filter((e) => e.name === "Niv-Mizzet, Parun" && e.stage === "waiting").every((e) => JSON.stringify(e.targets) === JSON.stringify([{kind: "object", id}])),
    "every copy is aimed at the Bears");
  /* One resolution at a time: the copies on the stack go down by one per resolution. */
  const counts = [nivs(state)], resolved = [];
  for (let n = 0; n < 400 && state.stack.length; n += 1) {
    if (state.awaiting) throw new Error(`still asked ${state.awaiting.kind}`);
    const {events = []} = passPriority(state, null) ?? {};
    resolved.push(...events.filter((ev) => ev.kind === "GameEventSpellResolved" && ev.data?.fields?.card?.name === "Niv-Mizzet, Parun").map((ev) => ev.data.fields.hasFizzled));
    if (nivs(state) !== counts.at(-1)) counts.push(nivs(state));
  }
  /* Each copy's own resolution says whether its target was still legal (CR 608.2b): two dealt their damage, eight found the Bears
     gone and did nothing. */
  eq(resolved, [false, false, true, true, true, true, true, true, true, true], "two copies resolve; the eight after the Bears die fizzle, each on its own");
  eq(counts[0], 10, "ten copies on the stack before the first resolves");
  ok(counts.every((n, i) => i === 0 || counts[i - 1] - n === 1), `each copy leaves the stack in its own resolution (${counts.join(" → ")})`);
  eq(counts.at(-1), 0, "all of them resolved");
  ok(!state.zones.battlefield.includes(id), "the Bears died to the second point");
  eq(life(state), before, "the eight after it, their target gone, did nothing: nobody's life moved, Maya's least of all");
}

/* 3. All ten at a player: each lands, one point apiece. */
{
  const state = table();
  const before = life(state);
  resolveAwaiting(state, [at(awaitingChoice(state), "Maya")], null, null, {allRemaining: true});
  eq(state.awaiting, null, "one answer, nothing more asked");
  for (let n = 0; n < 400 && state.stack.length; n += 1) passPriority(state, null);
  eq(life(state), [before[ROB], before[MAYA] - 10, before[TREY]], "Maya takes ten, one per copy");
}

console.log(`engine-one-recipient: ${checks} checks passed -- ten copies of one trigger aimed with one answer, each resolving on its own and checking its own target (ROB-711).`);
