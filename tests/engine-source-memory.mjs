/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* CR 113.7a, 608.2h: departure filters and stack abilities keep the correct source facts. */
import assert from "node:assert/strict";
import {table, creature, put} from "./helpers/b3-table.mjs";
import {matchesLastKnown} from "../game/engine/script/filter.mjs";
import {amountOf} from "../game/engine/script/amount.mjs";
import {pushAbility, resolveTop} from "../game/engine/rules/stack.mjs";
import {runEffect} from "../game/engine/script/effects/index.mjs";
import {runEffects} from "../game/engine/script/effects/index.mjs";
import {collectTriggers, openTriggers} from "../game/engine/rules/trigger.mjs";
import {resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {triggerRun} from "../game/room/room.mjs";
import {keepLastKnown} from "../game/engine/script/effects/zones.mjs";
const s = table(), source = put(s, creature("Source", {power: 4}));
assert.equal(matchesLastKnown({self: true}, {cardId: source}, {source}), true);
assert.equal(matchesLastKnown({self: true}, {cardId: source + 1}, {source}), false);
const card = put(s, creature("Remembered", {power: 5, toughness: 8}), "library");
assert.deepEqual([amountOf(s, {powerOf: "remembered"}, {remembered: [card]}), amountOf(s, {toughnessOf: "remembered"}, {remembered: [card]})], [5, 8]);
runEffect(s, {effect: "pump", targets: [source], power: 3, toughness: 2}, {controller: 0});
assert.equal(amountOf(s, {powerOf: "remembered"}, {remembered: [source]}), 7, "a battlefield memory uses layers");
pushAbility(s, {sourceId: source, controller: 0, abilityId: "memory", script: {effects: [{effect: "gainLife", who: "you", amount: {powerOf: "self"}}]}});
const life = s.players[0].life;
runEffect(s, {effect: "moveZone", targets: [source], to: "graveyard"}, {controller: 0});
assert.equal(s.stack[0].lastKnown.power, 7);
keepLastKnown(s, source, {cardId: source, power: 99});
assert.equal(s.stack[0].lastKnown.power, 7, "an already captured snapshot is never overwritten");
resolveTop(s);
assert.equal(s.players[0].life - life, 7, "resolution receives the departed source's layered power");

/* A TRIGGER WHOSE SOURCE HAS GONE IS CALLED BY ITS NAME (the December 28 playtest, R7: "null (Dane)" on the stack after a board
   wipe, "Trey let 8 null triggers resolve", "null (Trey)" for Pawn of Ulamog; CR 113.7a, 603.10a). Read where a player reads it:
   the stack in a seat's view, and the run Resolve all offers. */
const cards = loadCardIndex();
let named = 0;
const same = (a, b, m) => {assert.deepEqual(a, b, m); named += 1;};
const real = (t, name, extra = {}, owner = 0) => put(t, {card: name, ...cards.definition(name), ...extra}, "battlefield", owner);
const act = (t, effect, context = {controller: 1}) => collectTriggers(t, runEffects(t, [effect], context));
const onStack = (t) => {openTriggers(t); for (let n = 0; n < 20 && t.awaiting; n += 1) resolveAwaiting(t, t.awaiting.kind === "order-triggers" ? t.pendingTriggers.filter((x) => x.controller === t.awaiting.player).map((_, i) => i) : [0]);
  return projectFor(t, 1).stack.map((e) => e.name);};
const WIPE = {effect: "destroyAll", selector: {what: "permanent", types: ["Creature"]}};
{
  const t = table();
  real(t, "Elas il-Kor, Sadistic Pilgrim");
  for (let i = 0; i < 4; i += 1) put(t, creature(`Bear ${i}`));
  act(t, WIPE);
  same(onStack(t), Array(4).fill("Elas il-Kor, Sadistic Pilgrim"), "a board wipe that took Elas il-Kor too: each trigger by its source's name");
  same(triggerRun(t.stack)?.name, "Elas il-Kor, Sadistic Pilgrim", "and Resolve all, whose history line reads the same name");
}
{
  const t = table();
  real(t, "Pawn of Ulamog");
  act(t, WIPE);
  same(onStack(t), ["Pawn of Ulamog"], "Pawn of Ulamog's own death");
}
{
  const t = table();
  real(t, "Elas il-Kor, Sadistic Pilgrim", {token: true});
  put(t, creature("Bear"));
  act(t, WIPE);
  same(onStack(t), ["Elas il-Kor, Sadistic Pilgrim"], "a token that was a copy of it, which is nowhere now (CR 111.7)");
}
{
  /* "At the beginning of the next end step", its source gone by then; and "when you do", its source sacrificed for it. */
  const t = table(), maker = put(t, creature("Maker"));
  runEffects(t, [{effect: "delayedTrigger", at: "end step", effects: [{effect: "draw", count: 1}]}], {controller: 0, source: maker});
  runEffects(t, [{effect: "moveZone", targets: [maker], to: "exile"}], {controller: 1});
  collectTriggers(t, [{kind: "GameEventTurnPhase", data: {turn: 1, phase: "END_OF_TURN", fields: {phase: "END_OF_TURN", playerTurn: {playerId: 0}}}}]);
  same(onStack(t), ["Maker"], "a delayed trigger whose source left before it triggered (CR 603.7d)");
  const r = table();
  runEffects(r, [{effect: "immediateTrigger", effects: [{effect: "draw", count: 1}]}], {controller: 0, source: null, lastKnown: {cardId: 99, name: "Fodder"}});
  same(onStack(r), ["Fodder"], "a reflexive one whose source was sacrificed for its own cost (CR 603.12)");
}
{
  /* A face-down permanent's death shows its card, but its trigger is never given a name the permanent did not have (CR 708.2a). */
  const t = table();
  put(t, {card: null, types: ["Creature"], power: 2, toughness: 2, faceDown: true, abilities: [{id: "x", kind: "triggered", text: "x",
    trigger: {on: "GameEventCardChangeZone", from: "Battlefield", to: "Graveyard", who: "any"}, effects: [{effect: "draw", count: 1}]}]});
  act(t, WIPE);
  same(onStack(t).filter((n) => n !== null), [], "a face-down one stays unnamed");
}
console.log(`engine-source-memory: ${7 + named} checks passed -- self filters, printed remembered figures, stack LKI capture and use, and a trigger named for a source that has gone.`);
