/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A TABLE OF FOUR FOR THE LADDER'S SUITES (Linear ROB-693): a board in seat 0's eyes, on turn 17, with the step, whose turn it is, the stack
 * and the combat said outright, and what the house pilot at a level does with these offers. Real cards by name, bare bodies by size.
 */
import {createState, addObject} from "../../game/engine/state/index.mjs";
import {projectFor} from "../../game/engine/projection.mjs";
import {tableDefinition} from "../../game/engine/cards/definitions.mjs";
import {factsFrom} from "../../game/room/room.mjs";
import {scoredPilot} from "../../game/engine/pilots/scored-pilot.mjs";

export const cards = factsFrom((name) => tableDefinition(name));
export const LEVELS = ["easy", "normal", "hard"];
export const PASS = {kind: "pass"};

export function table({lives = [40, 40, 40, 40], players = 4} = {}) {
  const state = createState({matchId: "ladder", seed: "ladder", players: ["Me", "One", "Two", "Three"].slice(0, players).map((name) => ({name}))});
  Object.assign(state, {turn: 17, activePlayer: 0, phase: "MAIN1"});
  lives.slice(0, players).forEach((life, i) => {state.players[i].life = life;});
  const put = (owner, spec, extra = {}, zone = "battlefield") => {
    const id = addObject(state, {owner, controller: owner, ...spec}, zone, zone === "battlefield" ? undefined : owner);
    Object.assign(state.objects[id], {controlledSinceTurn: 0, ...extra});
    return id;
  };
  return {state,
    creature: (owner, power, toughness, keywords = [], extra = {}) => put(owner, {card: `Body ${power}/${toughness}`, types: ["Creature"], power, toughness, keywords}, extra),
    real: (owner, name, extra = {}) => put(owner, {...tableDefinition(name), card: name}, extra),
    hand: (name) => put(0, {...tableDefinition(name), card: name}, {}, "hand"),
    lands: (n, name = "Island") => Array.from({length: n}, () => put(0, {...tableDefinition(name), card: name}))};
}

/** The view with the moment said: `own` turn or seat `turn`'s, a step, a stack, a combat. */
export const moment = (t, {phase = "MAIN1", turn = 0, stack = [], combat = null} = {}) => ({...projectFor(t.state, 0), phase, turnPlayerId: turn, stack, stackSize: stack.length, combat});
export const spell = (playerId, name, targets = [], id = 700) => ({stackId: id + 1, cardId: id, name, playerId, kind: "spell", targets});
export const cast = (label, targets = [], extra = {}) => ({kind: "cast", objectId: 900, label, from: "hand", targets, ...extra});
export const on = (id) => [{kind: "object", id}];
export const mana = (n) => Array.from({length: n}, (_, i) => ({kind: "activate-mana", objectId: 800 + i}));

/** What seat 0's pilot does with these offers (a pass is always among them). `seed` draws a level's chance. */
export function does(level, view, offers, {disposition = null, ladder = true, seed = "s"} = {}) {
  const pilot = scoredPilot({seat: 0, cards, setting: level, seed, disposition, ladder});
  return pilot.choose(view, [PASS, ...offers]);
}
/** The same at every level, as the labels it cast ("pass" for none). */
export const at = (view, offers, options) => LEVELS.map((level) => {const a = does(level, view, offers, options); return a.kind === "cast" ? a.label : a.kind;});
/** How often, over many matches' seeds. */
export const often = (level, view, offers, is, n = 200, options = {}) => Array.from({length: n}, (_, i) => does(level, view, offers, {...options, seed: `seed-${i}`})).filter(is).length / n;

/** `eq` and `ok`, counted. */
export function counted(assert) {
  let checks = 0;
  return {eq: (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;}, ok: (a, m) => {assert.ok(a, m); checks += 1;}, get checks() {return checks;}};
}
