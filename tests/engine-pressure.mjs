/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE PRESSURE A PERSONA APPLIES (game/engine/pilots/pressure.mjs; Linear ROB-687): each behavior taken when its dial is up and not
 * taken at 0, over real attack declarations and real card facts; a planeswalker's ultimate, how far off it is and how much it matters,
 * read from the engine's own record of the card; and a second seat killed when the attackers are there (every pilot at Normal and above).
 */
import assert from "node:assert/strict";
import {createState, addObject} from "../game/engine/state/index.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {attackers} from "../game/engine/rules/combat.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {factsFrom} from "../game/room/room.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";
import {walkerOf, loyaltyHelpOf} from "../game/engine/pilots/roles.mjs";
import {walkerRead, watched} from "../game/engine/pilots/pressure.mjs";
import {ultimateClass} from "../tools/build-pilot-roles.mjs";

let checks = 0;
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const ok = (a, m) => {assert.ok(a, m); checks += 1;};
const cards = factsFrom((name) => tableDefinition(name));

/* A table of four in seat 0's declare attackers step, on turn 17: everyone has had four turns. */
function table({lives = [40, 40, 40, 40]} = {}) {
  const state = createState({matchId: "pressure", seed: "pressure", players: ["Me", "One", "Two", "Three"].map((name) => ({name}))});
  Object.assign(state, {turn: 17, activePlayer: 0, phase: "COMBAT_DECLARE_ATTACKERS"});
  state.players[0].turnBegan = 17;
  lives.forEach((life, i) => {state.players[i].life = life;});
  const put = (owner, spec, extra = {}) => {
    const id = addObject(state, {owner, controller: owner, ...spec}, "battlefield");
    Object.assign(state.objects[id], {controlledSinceTurn: 0, ...extra});
    return id;
  };
  return {state,
    creature: (owner, power, toughness, keywords = [], extra = {}) => put(owner, {card: `Body ${power}/${toughness}`, types: ["Creature"], power, toughness, keywords}, extra),
    real: (owner, name, extra = {}) => put(owner, {...tableDefinition(name), card: name}, extra)};
}
const loyal = (n) => ({counters: {loyalty: n}});
function declare(state, disposition, {setting = "normal", pressured = true, memory = {}} = {}) {
  state.awaiting = null;
  ok(attackers.open(state), "the rules open the declaration");
  const choice = attackers.choice(state, state.awaiting), view = {...projectFor(state, 0), ...memory};
  const pilot = scoredPilot({seat: 0, cards, setting, seed: "s", disposition, pressured});
  const {indices} = pilot.answer(view, choice);
  const picked = indices.map((i) => choice.options.find((o) => o.index === i));
  return {picked, walkers: picked.filter((o) => o.planeswalkerId !== undefined), at: (id) => picked.filter((o) => o.defenderId === id && o.planeswalkerId === undefined), indices, choice, view, pilot};
}

/* ---- What a planeswalker's record says of its ultimate ---- */
{
  eq(walkerOf("Tamiyo, Field Researcher"), {start: 4, plus: 1, ultimate: 7, cls: 2}, "Tamiyo, Field Researcher ends games at 7: an emblem that casts for nothing");
  eq(walkerOf("Elspeth, Sun's Champion"), {start: 4, plus: 1, ultimate: 7, cls: 1}, "Elspeth, Sun's Champion's emblem at 7 is strong, and may be answered");
  eq(walkerOf("Jace, the Mind Sculptor").cls, 2, "taking a library ends games");
  eq(walkerOf("Narset, Parter of Veils"), {start: 5, plus: 0, ultimate: 0, cls: 0}, "Narset, Parter of Veils has no ultimate: what she costs she can pay as she lands");
  eq(walkerOf("Teferi, Time Raveler").cls, 0, "nor has a planeswalker whose only minus is small");
  eq(walkerOf("Sol Ring"), null, "and a card that is no planeswalker has no shape");
  eq([loyaltyHelpOf("Atraxa, Praetors' Voice"), loyaltyHelpOf("Winding Constrictor")], ["P", ""], "Atraxa proliferates; a doubler of creatures' and artifacts' counters does nothing for loyalty");
  eq(ultimateClass({effects: [{effect: "addTurn"}]}), 2, "extra turns end games");
  eq(ultimateClass({targets: [{}], effects: [{effect: "destroy", targets: [0]}]}), 0, "one permanent destroyed is an answer, not an ultimate");
  eq(ultimateClass({effects: [{effect: "createToken", count: 5}]}), 1, "an army is strong");
}

/* ---- How far off it is ---- */
{
  const read = (n, others = []) => {
    const t = table(), id = t.real(1, "Tamiyo, Field Researcher", loyal(n));
    others.forEach((name) => t.real(1, name));
    const view = projectFor(t.state, 0);
    return walkerRead(view, view.players[1].zones.Battlefield.cards.find((c) => c.cardId === id), cards);
  };
  eq([read(7).turns, read(6).turns, read(5).turns, read(4).turns], [1, 2, 3, 4], "at 7 its next turn; each point short is a turn of its plus ability");
  eq(read(5, ["Atraxa, Praetors' Voice"]).turns, 2, "a proliferator beside it takes a turn off");
  eq(read(3, ["Vorinclex, Monstrous Raider"]).turns, 3, "and a doubler of counters halves the climb");
  eq([watched(read(6), 1), watched(read(5), 1), watched(read(6), 0)], [true, false, false], "watched from two turns off, and by nobody whose dial is 0");
  const t = table(), id = t.real(1, "Elspeth, Sun's Champion", loyal(7)), view = projectFor(t.state, 0);
  const strong = walkerRead(view, view.players[1].zones.Battlefield.cards.find((c) => c.cardId === id), cards);
  eq([watched(strong, 0.3), watched(strong, 0.2)], [true, false], "a strong ultimate is watched at 0.3; under a quarter, only one that ends the game is");
}

/* ---- B1: a planeswalker is attacked ---- */
{
  const open = () => {const t = table(); t.creature(0, 4, 4); t.id = t.real(1, "Narset, Parter of Veils", loyal(4)); return t;};
  const a = open(), yes = declare(a.state, {walkerPressure: 0.3});
  eq(yes.walkers.map((o) => o.planeswalkerId), [a.id], "with the dial at 0.3 and nobody to block, the attacker goes at the planeswalker");
  eq(declare(open().state, {walkerPressure: 0}).walkers.length, 0, "at 0 it goes at no planeswalker, as before");
  eq(declare(open().state, {walkerPressure: 1}, {pressured: false}).walkers.length, 0, "nor in a match launched before the dials, whatever they say");
  eq(declare(open().state, {walkerPressure: 0.8}, {setting: "hard"}).walkers.length, 1, "at Hard the same");
  const many = open(); for (let i = 0; i < 4; i += 1) many.creature(0, 4, 4);
  eq(declare(many.state, {walkerPressure: 0.8}).walkers.length, 1, "one attacker is enough for its loyalty, so one is sent: never the whole team");
  const kill = open(); kill.state.players[1].life = 4;
  const killed = declare(kill.state, {walkerPressure: 1, ultimateWatch: 1});
  eq([killed.walkers.length, killed.at(1).length], [0, 1], "a player it can kill comes before any planeswalker");
  const wall = open(); wall.creature(1, 6, 6);
  eq(declare(wall.state, {walkerPressure: 1}).walkers.length, 0, "and an attack that would die to a blocker for nothing is still not made");
}

/* ---- B2: the ultimate watch ---- */
{
  const two = () => {const t = table(); t.creature(0, 4, 4); t.safe = t.real(2, "Narset, Parter of Veils", loyal(4)); t.near = t.real(1, "Tamiyo, Field Researcher", loyal(6)); return t;};
  const t = two();
  eq(declare(t.state, {ultimateWatch: 1}).walkers.map((o) => o.planeswalkerId), [t.near], "the planeswalker a turn or two from its ultimate is attacked first");
  eq(declare(two().state, {ultimateWatch: 0}).walkers.length, 0, "at 0 nobody is watching");
  /* An answer that may hit it. */
  const aim = (disposition) => {
    const s = two(); s.big = s.creature(1, 6, 6);
    const view = projectFor(s.state, 0);
    const at = (id) => ({kind: "cast", objectId: 900, label: "Vindicate", hostile: true, targets: [{kind: "object", id}]});
    const mana = [1, 2, 3].map((i) => ({kind: "activate-mana", objectId: 800 + i}));
    const chosen = scoredPilot({seat: 0, cards, setting: "normal", seed: "s", disposition}).choose({...view, phase: "MAIN1", turnPlayerId: 0, stackSize: 0}, [{kind: "pass"}, at(s.big), at(s.near), at(s.safe), ...mana]);
    return chosen.targets?.[0].id === s.near ? "the ultimate" : chosen.targets?.[0].id === s.big ? "the biggest body" : "neither";
  };
  eq([aim({ultimateWatch: 1}), aim({ultimateWatch: 0})], ["the ultimate", "the biggest body"], "and removal that can hit it does, where without the dial it goes at the biggest body");
}

/* ---- B7: a second seat it can kill dies too ---- */
{
  const both = () => {const t = table({lives: [40, 40, 8, 7]}); for (let i = 0; i < 6; i += 1) t.creature(0, 4, 4); return t;};
  for (const setting of ["normal", "hard"]) {
    const a = declare(both().state, null, {setting});
    const dealt = (id) => a.at(id).length * 4;
    ok(dealt(2) >= 8 && dealt(3) >= 7, `${setting}: seats at 8 and 7 life both die to six attackers`);
  }
  const before = declare(both().state, null, {pressured: false});
  ok(!(before.at(2).length * 4 >= 8 && before.at(3).length * 4 >= 7), "where a match launched before it sent the team at one seat and left the other");
  const blocked = both(); blocked.creature(3, 0, 5); blocked.creature(3, 0, 5);
  const b = declare(blocked.state, null);
  ok(b.at(2).length >= 2 && b.at(3).length >= 4, "blockers counted: two walls in front of the seat at 7 take four attackers to get past");
  const one = table({lives: [40, 40, 8, 7]}); one.creature(0, 4, 4); one.creature(0, 4, 4);
  eq(declare(one.state, null).picked.length, 2, "and with attackers for one kill only, one seat is attacked");
}

console.log(`engine-pressure: ${checks} checks passed`);
