/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A TOTAL DIVIDED AMONG TARGETS (CR 601.2d; 602.2b for an activated ability, 603.3d for a triggered one): "deals 5 damage divided
 * as you choose among any number of target creatures and/or planeswalkers your opponents control" (Dragonlord Atarka; ROB-598),
 * "deals 4 damage divided as you choose among any number of targets" (Magma Opus, players among them; ROB-598), "distribute three
 * +1/+1 counters among one, two, or three target creatures you control" (Ajani, Mentor of Heroes; ROB-588).
 *
 * One way of dividing, for a spell as it is cast and an activated ability as it is activated (rules/actions.mjs) and a triggered
 * ability as it is put on the stack (rules/trigger.mjs): an ability's `divided`, `{target, total}`. The division is announced with
 * the targets, at least 1 to each (601.2d), so there are no more targets than the total; with one target all of it is that one's
 * and nobody is asked. It is kept with the ability on the stack, by target -- an object by its id, a player by `p<id>` -- and not
 * made again as it resolves: an illegal target's share is dealt or put on nothing (CR 608.2b). The effect that deals or puts it
 * says `divided`, the target it was divided among (script/effects/resources.mjs). */

import {targetName} from "../script/bind.mjs";

/** The targets a total is divided among, as chosen: the objects and the players of that target, in the order chosen. */
export const divisionAmong = (targets, divided) => [].concat((targets ?? [])[divided.target] ?? []).filter((t) => t?.kind === "object" || t?.kind === "player");

/** Where a target's share is kept: an object by its id, a player by `p<id>` -- the two never the same key. */
export const divisionKey = (t) => (t.kind === "player" ? `p${t.id}` : `${t.id}`);

/** The division kept, by target: `{[divided.target]: {[divisionKey]: amount}}`. */
export const divisionKept = (divided, among, amounts) => ({[divided.target]: Object.fromEntries(among.map((t, i) => [divisionKey(t), amounts[i]]))});

/** The specs with the divided one's number of targets held to the total: at least one, unless there is nothing to divide, and
    no more than the total (each gets at least 1) or than its own most. */
export function divisionSpecs(specs, divided, total) {
  return specs.map((spec, index) => (index === divided.target
    ? {...spec, count: {min: Math.min(1, total), max: Math.min(total, spec.count?.max ?? total)}} : spec));
}

/** What is divided, in words: "+1/+1 counters" when the effect dividing it puts counters, "damage" otherwise. */
export function divisionWords(effects, divided) {
  const putting = (effects ?? []).find((effect) => effect?.effect === "putCounter" && effect.divided === divided.target);
  return putting ? `${putting.counter ?? "+1/+1"} counters` : "damage";
}

/** The question (mode "amount"): an amount for each target, at least 1 each, the whole total. */
export function divisionQuestion(state, {id, name, total, among, words}) {
  return {id, title: `${name}: divide ${total} ${words} among its targets, at least 1 to each`, mode: "amount", min: 0, max: 0, total, minEach: 1,
    options: among.map((t, index) => ({index, label: targetName(state, t), ...(t.kind === "player" ? {playerId: t.id} : {cardId: t.id}), max: total - (among.length - 1)}))};
}

/** What is wrong with an announced division, or null: a whole amount, at least 1, for each target, the whole total. */
export function divisionWrong(name, total, among, amounts, words) {
  if (!Array.isArray(amounts) || amounts.length !== among.length || amounts.some((n) => !Number.isInteger(n) || n < 1) || amounts.reduce((a, b) => a + b, 0) !== total)
    return `${name} divides ${total} ${words} among its targets: give each target at least 1, and all ${total} in all`;
  return null;
}
