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
import {factsFrom, startRoom, openRoom} from "../game/room/room.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";
import {walkerOf, loyaltyHelpOf, wipeAtOf} from "../game/engine/pilots/roles.mjs";
import {walkerRead, watched, openRead, boardsRead, rememberPayoff, PRESSURE_KINDS} from "../game/engine/pilots/pressure.mjs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {ultimateClass} from "../tools/build-pilot-roles.mjs";

let checks = 0;
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const ok = (a, m) => {assert.ok(a, m); checks += 1;};
const KINDS = Object.values(PRESSURE_KINDS);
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
  eq(walkerOf("Oko, Thief of Crowns").cls, 0, "nor is trading one creature for another");
  eq([wipeAtOf("Martial Coup"), wipeAtOf("Wrath of God")], [5, null], "an X wipe says where it begins to wipe");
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
  const past = table(); for (let i = 0; i < 3; i += 1) past.creature(0, 3, 3); past.creature(1, 6, 6); const aim = past.real(1, "Tamiyo, Field Researcher", loyal(6));
  ok(declare(past.state, {ultimateWatch: 1}).walkers.filter((o) => o.planeswalkerId === aim).length >= 2, "a blocker one attacker cannot get past is met with enough of them, when the ultimate is close");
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

/* One main phase in seat 0, with these things it might cast and the mana for one. */
function choose(t, disposition, casts, {setting = "normal", memory = {}, mana = 4, own = true} = {}) {
  const view = {...projectFor(t.state, 0), phase: "MAIN1", turnPlayerId: own ? 0 : 1, ...memory};
  const actions = [{kind: "pass"}, ...casts, ...Array.from({length: mana}, (_, i) => ({kind: "activate-mana", objectId: 800 + i}))];
  const pilot = scoredPilot({seat: 0, cards, setting, seed: "s", disposition});
  const action = pilot.choose(view, actions);
  return {action, pressed: pilot.pressureOf(view, {action})};
}
const at = (id, label = "Vindicate") => ({kind: "cast", objectId: 900, label, hostile: true, targets: [{kind: "object", id}]});

/* ---- B3: an answer goes at the engine, not the biggest body ---- */
{
  const t = table(), big = t.creature(1, 7, 7), engine = t.real(1, "Doubling Season");
  const hit = (disposition) => choose(t, disposition, [at(big), at(engine)]).action.targets[0].id;
  eq([hit({engineFocus: 0.8}), hit({engineFocus: 0})], [engine, big], "with the dial up the doubler is destroyed, and at 0 the biggest body");
  const c = table(), body = c.creature(1, 7, 7), general = c.real(1, "Chulane, Teller of Tales", {commander: true});
  const after = (n) => choose(c, {engineFocus: 0.8}, [at(body), at(general)], {memory: {pilotPayoffs: {[general]: n}}}).action.targets[0].id;
  eq([after(0), after(3)], [body, general], "a commander is answered once its ability has paid off, not for being one");
  const made = choose(t, {engineFocus: 0.8}, [at(big), at(engine)]).pressed;
  eq(made, [{kind: "engineRemoval", target: 1, cardId: engine, card: "Doubling Season", why: "Vindicate at Doubling Season, an engine"}], "and the record says what was aimed at what, and why");
  const again = (stack) => choose(t, {engineFocus: 0.8}, [at(big), at(engine)], {memory: {stack}}).action.targets[0].id;
  eq(again([{stackId: 71, cardId: 710, name: "Vindicate", playerId: 0, kind: "spell", targets: [{kind: "object", id: engine}]}]), big, "an engine already aimed at is not aimed at twice");
  /* A counterspell, at the engine and at nothing less. */
  const counter = (name, disposition) => {
    const s = table(), stack = [{stackId: 70, cardId: 700, name, playerId: 1, kind: "spell", targets: []}];
    return choose(s, disposition, [at(700, "Counterspell")], {own: false, memory: {stack, stackSize: 1}}).action.kind;
  };
  eq([counter("Doubling Season", {engineFocus: 0.8}), counter("Steel Leaf Champion", {engineFocus: 0.8})], ["cast", "pass"], "an engine on the stack is countered, a plain creature is not");
  eq([1, 2, 5].map((n) => {
    let m = {}; for (let i = 0; i < n; i += 1) m = rememberPayoff(m, {kind: "GameEventSpellResolved", data: {fields: {kind: "trigger", card: {cardId: 9}}}});
    return rememberPayoff(m, {kind: "GameEventSpellResolved", data: {fields: {kind: "spell", card: {cardId: 9}}}})[9];
  }), [1, 2, 5], "payoffs are abilities that resolved: casting the card is not one");
}

/* ---- B4: a wipe is for when it is behind ---- */
{
  const wipe = {kind: "cast", objectId: 901, label: "Wrath of God", targets: []};
  const with_ = (mine, theirs, disposition, setting) => {const t = table(); for (let i = 0; i < mine; i += 1) t.creature(0, 3, 3); for (let i = 0; i < theirs; i += 1) t.creature(1, 3, 3); return choose(t, disposition, [wipe], {setting});};
  const behind = with_(1, 6, {wipeBehind: 0.8});
  eq([behind.action.kind, behind.pressed.map((p) => [p.kind, p.target])], ["cast", [["wipeBehind", 1]]], "six creatures against one: the wipe is cast, and said to be for that board");
  eq([with_(6, 2, {wipeBehind: 0.8}).action.kind, with_(3, 3, {wipeBehind: 0.8}).action.kind], ["pass", "pass"], "ahead, or level, it is kept");
  eq(with_(3, 4, {wipeBehind: 0.8}).action.kind, "pass", "and one creature behind is not well behind");
  eq(with_(6, 2, {wipeBehind: 0}).action.kind, "cast", "where a pilot without the dial spends it as mana to be used");
  const t = table(); for (let i = 0; i < 6; i += 1) t.creature(1, 3, 3);
  const coup = (...xs) => xs.map((x) => ({kind: "cast", objectId: 903, label: "Martial Coup", x, targets: []}));
  eq([choose(t, {wipeBehind: 0.8}, coup(1, 2, 5, 6), {mana: 0}).action.x, choose(t, {wipeBehind: 0.8}, coup(1, 2), {mana: 7}).action.kind, choose(t, {wipeBehind: 0.8}, coup(1, 2), {mana: 4}).action.kind], [6, "activate-mana", "pass"],
    "an X wipe is cast where X wipes, its lands tapped for it once there are enough, and not spent as two Soldiers before");
  eq(choose(t, {wipeBehind: 0.8}, [{kind: "cast", objectId: 902, label: "Steel Leaf Champion", targets: []}, wipe], {mana: 7}).action.label, "Wrath of God", "with mana for both, before the creature it would take");
}

/* ---- B5: the seat clearly ahead ---- */
{
  const run = () => {
    const t = table({lives: [40, 38, 40, 40]}); t.creature(0, 3, 3);
    for (let i = 0; i < 5; i += 1) t.creature(2, 4, 4, [], {tapped: true});
    t.real(2, "Doubling Season"); t.creature(1, 1, 1, [], {tapped: true}); t.state.players[1].life = 24;
    return t;
  };
  const lean = declare(run().state, {leaderFocus: 0.8}), plain = declare(run().state, {leaderFocus: 0});
  eq([lean.picked.map((o) => o.defenderId), plain.picked.map((o) => o.defenderId)], [[2], [1]], "it goes at the seat well ahead of the table; at 0, where the damage counts for most");
  eq(lean.pilot.pressureOf(lean.view, {choice: lean.choice, answer: {indices: lean.indices}}).map((p) => p.kind), ["leaderFocus"], "and the record says the seat was ahead");
}

/* ---- B6: the open board ---- */
{
  const run = () => {const t = table({lives: [40, 40, 24, 40]}); t.creature(0, 3, 3); t.creature(1, 4, 4, [], {tapped: true}); t.creature(2, 1, 1); t.creature(3, 5, 5); return t;};
  const open = declare(run().state, {openBoard: 0.9}), plain = declare(run().state, {openBoard: 0});
  eq([open.picked.map((o) => o.defenderId), plain.picked.map((o) => o.defenderId)], [[1], [2]], "it goes at the seat with nobody back; at 0, at the seat with less life and a 1/1 to block");
  eq(open.pilot.pressureOf(open.view, {choice: open.choice, answer: {indices: open.indices}}).map((p) => [p.kind, p.target]), [["openBoard", 1]], "and the record says why");
  const early = run(); early.state.turn = 5; early.state.players[0].turnBegan = 5;
  eq(openRead(projectFor(early.state, 0), 1, cards), 0, "a board nobody has built yet is not a door left open");
}

/* ---- The dials say nothing of who a seat is ---- */
{
  const t = table(); t.creature(0, 4, 4); t.real(1, "Narset, Parter of Veils", loyal(4)); t.creature(2, 3, 3);
  const a = projectFor(t.state, 0), b = structuredClone(a);
  b.players.forEach((p, i) => {p.name = `Someone ${i}`; p.pilot = i % 2 ? "human" : "house"; p.persona = "vera"; p.level = "hard";});
  const read = (view) => [walkerRead(view, view.players[1].zones.Battlefield.cards[0], cards).worth, openRead(view, 1, cards), openRead(view, 2, cards), boardsRead(view, 0, () => 1)];
  eq(read(a), read(b), "a person's seat and an AI's read the same: nothing here is told which is which");
}

/* ---- The match keeps the policy, and a finished game's record says what was done ---- */
{
  const deck = (name, body) => ({commander: [name], cards: [...Array(38).fill("Forest"), ...Array(61).fill(body)]});
  const pod = (extra = {}) => ({...extra, passEmpty: true, seats: ["rook", "vera", "dane"].map((persona, i) => ({seatId: `s${i}`, name: persona, pilot: "house", level: "normal", persona, ...deck("Ezuri, Renegade Leader", "Steel Leaf Champion")}))});
  const storage = memoryStorage(), room = await startRoom({storage, cards: tableDefinition, matchId: "kept", seed: "kept", pod: pod({pilotPressure: true})});
  const p = room.pressure, count = Object.values(p.totals).reduce((n, t) => n + Object.values(t).reduce((m, x) => m + x, 0), 0);
  ok(room.status === "finished" && p.events.length > 0 && count >= p.events.length, "a played game keeps its pressure, every one counted");
  ok(p.events.every((e) => KINDS.includes(e.kind) && Number.isInteger(e.turn) && /^s[0-2]$/.test(e.seat) && /^s[0-2]$/.test(e.target) && e.why.length < 160), "each with its kind, turn, seats and a short why");
  eq(p.seats.map((s) => [s.seatId, s.persona, s.level, s.overrides.openBoard, s.overrides.walkerPressure]), [["s0", "rook", "normal", 0.9, 0.5], ["s1", "vera", "normal", 0, 0.8], ["s2", "dane", "normal", 0, 0.3]], "and each AI seat's persona, level and overrides as played");
  const back = await openRoom({storage, cards: tableDefinition, matchId: "kept"});
  eq(back.pressure, p, "read back from storage the same");
  ok((await replayMatch({storage, cards: tableDefinition, matchId: "kept"})).same, "and the game replays the same");
  const old = await startRoom({storage: memoryStorage(), cards: tableDefinition, matchId: "old", seed: "kept", pod: pod()});
  eq(old.pressure, null, "a match launched before it has none");
}

console.log(`engine-pressure: ${checks} checks passed`);
