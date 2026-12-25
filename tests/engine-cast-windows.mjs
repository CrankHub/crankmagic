/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* AN INSTANT IS CAST WHEN IT DOES SOMETHING (game/engine/pilots/windows.mjs; Linear ROB-693, B1): Rob's seven games, 28 of 40 instants cast
 * in the seat's own upkeep or draw step. Each example he gave (F1) is a board here, and beside it the moment the same card is for.
 */
import assert from "node:assert/strict";
import {table, moment, spell, cast, on, mana, does, at, often, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";
import {useOf, windowFor} from "../game/engine/pilots/windows.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, openRoom} from "../game/room/room.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const NONE = ["pass", "pass", "pass"], all = (name) => [name, name, name];
const cls = (name) => cards(name)?.use?.cls ?? null;

/* ---- What a card is, read off the card ---- */
{
  eq(["Counterspell", "Settle the Wreckage", "Aetherize", "Holy Day", "Heroic Intervention", "Rootborn Defenses", "Battle Hymn", "Swords to Plowshares", "Comet Storm", "Wrath of God", "Pull from Tomorrow"].map(cls),
    ["counter", "reaction", "reaction", "reaction", "protection", "protection", "ritual", "removal", "removal", "wipe", "value"], "each card's class is what its own effects do");
  eq([cls("Doubling Season"), useOf(null)], [null, null], "and a card with no spell to cast has none");
  const renamed = {...tableDefinition("Counterspell"), name: "Somebody Else"};
  eq(useOf(renamed).cls, "counter", "whatever its name is");
}

/* ---- F1: nothing in its own upkeep or draw step, nor as the turn begins ---- */
{
  const t = table(); t.creature(0, 3, 3); t.creature(1, 6, 6);
  const settle = cast("Settle the Wreckage", [{kind: "player", id: 1}]);
  for (const phase of ["UPKEEP", "DRAW"]) {
    eq(at(moment(t, {phase}), [settle]), NONE, `Settle the Wreckage in its own ${phase}, nothing attacking, is not cast`);
    for (const name of ["Rootborn Defenses", "Heroic Intervention", "Tamiyo's Safekeeping", "Battle Hymn", "Pull from Tomorrow", "Aetherize"])
      eq(at(moment(t, {phase}), [cast(name, name === "Tamiyo's Safekeeping" ? on(1) : [], name === "Pull from Tomorrow" ? {x: 3} : {})]), NONE, `nor is ${name}`);
  }
  eq(at(moment(t), [cast("Aetherize"), ...mana(4)]), NONE, "Aetherize in its own main phase is not cast, and no land is tapped for it");
  eq([windowFor(moment(t), 0, settle, cards).ok, windowFor(moment(t), 0, cast("Heroic Intervention"), cards).ok], [false, false], "the window alone says so, for the count of casts in and out of it");
  eq(at(moment(t), [cast("Flawless Maneuver"), ...mana(3)]), NONE, "nor Flawless Maneuver with nothing to protect from");
  const old = does("normal", moment(t, {phase: "UPKEEP"}), [cast("Heroic Intervention")], {ladder: false});
  eq(old.label, "Heroic Intervention", "a match launched before the ladder plays as it did");
}

/* ---- A reaction: when it is attacked, and by enough ---- */
{
  const run = (defender, n, life = 40) => {
    const t = table({lives: [life, 40, 40, 40]}), ids = Array.from({length: n}, () => t.creature(1, 5, 5, [], {tapped: true}));
    return moment(t, {phase: "COMBAT_DECLARE_ATTACKERS", turn: 1, combat: {attackingPlayerId: 1, attacks: ids.map((attacker) => ({attacker, defender, blocked: false, blockers: []}))}});
  };
  const settle = cast("Settle the Wreckage", [{kind: "player", id: 1}]);
  eq(at(run(0, 4), [settle]), all("Settle the Wreckage"), "four attackers coming at it are exiled");
  eq(at(run(2, 4), [settle]), NONE, "coming at somebody else, they are not");
  eq(at(run(0, 4), [cast("Settle the Wreckage", [{kind: "player", id: 2}])]), NONE, "and never aimed at a player with no attackers");
  eq(at(run(0, 1, 5), [cast("Holy Day")]), all("Holy Day"), "a fog stops the damage that would kill it");
  eq(at(run(0, 1), [cast("Holy Day")]), NONE, "and is kept when the damage hardly matters");
}

/* ---- Protection: in response to what it stops ---- */
{
  const t = table(), mine = t.creature(0, 6, 6), small = t.creature(0, 1, 1);
  const facing = (name, id, targets) => moment(t, {turn: 1, stack: [spell(1, name, targets ?? on(id))]});
  eq(at(facing("Murder", mine), [cast("Heroic Intervention")]), all("Heroic Intervention"), "removal at its best creature is answered");
  eq(at(facing("Murder", small), [cast("Heroic Intervention")]), NONE, "at a 1/1 it is not worth the card");
  eq(at(facing("Wrath of God", null, []), [cast("Rootborn Defenses")]), all("Rootborn Defenses"), "a wipe is answered");
  eq(at(facing("Swords to Plowshares", mine), [cast("Rootborn Defenses")]), NONE, "but indestructible stops no exile, and is not spent on it");
  eq(at(facing("Pull from Tomorrow", null, []), [cast("Heroic Intervention")]), NONE, "somebody drawing cards is not");
  eq(at(facing("Murder", mine), [cast("Tamiyo's Safekeeping", on(small)), cast("Tamiyo's Safekeeping", on(mine))]).length, 3, "aimed protection is offered at each");
  eq(LEVELS.map((l) => does(l, facing("Murder", mine), [cast("Tamiyo's Safekeeping", on(small)), cast("Tamiyo's Safekeeping", on(mine))]).targets?.[0].id), [mine, mine, mine], "and goes on the creature in danger");
  const b = table(), big = b.creature(0, 5, 5), foe = b.creature(1, 7, 7);
  const fightView = moment(b, {phase: "COMBAT_DECLARE_BLOCKERS", turn: 1, combat: {attackingPlayerId: 1, attacks: [{attacker: foe, defender: 0, blocked: true, blockers: [big]}]}});
  eq(at(fightView, [cast("Heroic Intervention")]), all("Heroic Intervention"), "lethal combat damage is answered too");
}

/* ---- A ritual: in its main phase, for the spell it pays for ---- */
{
  const t = table(); for (let i = 0; i < 5; i += 1) t.creature(0, 1, 1); t.lands(2, "Mountain"); t.hand("Battle Hymn");
  eq(at(moment(t), [cast("Battle Hymn"), ...mana(2)]), NONE, "with nothing it pays for, the mana would only empty");
  t.hand("Siege-Gang Commander");
  eq(at(moment(t), [cast("Battle Hymn"), ...mana(2)]), all("Battle Hymn"), "and with a spell in hand only that mana reaches, it is cast");
}

/* ---- Removal: at the end of the turn before its own, as the threat attacks, in response, or to clear the way ---- */
{
  const t = table(), threat = t.creature(1, 7, 7, ["Flying"]), kill = cast("Murder", on(threat));
  eq(at(moment(t, {phase: "END_OF_TURN", turn: 3}), [kill]), all("Murder"), "at the end of the turn before its own");
  eq(at(moment(t, {phase: "END_OF_TURN", turn: 1}), [kill]), NONE, "an earlier end step can wait");
  eq(at(moment(t, {phase: "UPKEEP"}), [kill]), NONE, "its own upkeep is no moment for it");
  eq(at(moment(t, {phase: "COMBAT_DECLARE_ATTACKERS", turn: 1, combat: {attackingPlayerId: 1, attacks: [{attacker: threat, defender: 0, blocked: false, blockers: []}]}}), [kill]), all("Murder"), "as it attacks");
  eq(at(moment(t, {turn: 1, stack: [spell(1, "Heroic Intervention"), spell(1, "Rancor", on(threat), 710)]}), [kill]), all("Murder"), "in response to more being put on it");
  const main = (level) => often(level, moment(t), [kill, ...mana(3)], (a) => a.label === "Murder");
  eq([main("hard"), main("easy")], [0, 1], "in its own main phase with no attack to make, Hard waits and Easy does not");
  const n = main("normal"); ok(n > 0.1 && n < 0.45, `and Normal waits most of the time (${n})`);
  t.creature(0, 4, 4);
  eq(does("hard", moment(t), [kill, ...mana(3)]).label, "Murder", "with an attacker to send, Hard clears the blocker first");
}

/* ---- Cards at instant speed ---- */
{
  const t = table(), draw = cast("Pull from Tomorrow", [], {x: 4});
  eq(does("hard", moment(t, {phase: "END_OF_TURN", turn: 3}), [draw]).label, "Pull from Tomorrow", "Hard draws at the end of the turn before its own");
  eq(at(moment(t, {phase: "END_OF_TURN", turn: 3}), [cast("Pull from Tomorrow", [], {x: 0})]), NONE, "and nobody draws nothing, X being 0");
  const land = {kind: "play-land", objectId: 77, label: "Island"};
  eq(LEVELS.map((l) => does(l, moment(t), [draw, land, ...mana(5)]).kind), all("play-land"), "in its main phase the land drop comes before any X");
}

/* ---- The match keeps the policy ---- */
{
  const deck = {commander: ["Ezuri, Renegade Leader"], cards: [...Array(38).fill("Forest"), ...Array(61).fill("Steel Leaf Champion")]};
  const pod = (extra) => ({...extra, passEmpty: true, seats: [{seatId: "s0", name: "A", pilot: "human", ...deck}, {seatId: "s1", name: "B", pilot: "house", level: "normal", ...deck}]});
  for (const [extra, want] of [[{pilotLadder: true}, true], [{}, false]]) {
    const storage = memoryStorage(), seen = [];
    const pilot = (real) => (o) => {seen.push(o.ladder); return real(o);};
    const {seatPilot} = await import("../game/room/room.mjs");
    await startRoom({storage, cards: tableDefinition, matchId: "kept", seed: "kept", pod: pod(extra), pilot: pilot(seatPilot)});
    eq(seen.every((x) => x === want) && seen.length > 0, true, `a match launched ${want ? "with" : "before"} the ladder tells its pilots so`);
    const saved = [...await savedOf(storage)].filter((v) => /"pilotLadder":true/.test(v)).length > 0;
    eq(saved, want, "and the saved room says so, for when it is opened again");
    ok(await openRoom({storage, cards: tableDefinition, matchId: "kept"}), "and it opens again");
  }
}
async function savedOf(storage) {const v = await storage.get("room/kept"); return v ? [v] : [];}

console.log(`engine-cast-windows: ${t0.checks} checks passed`);
