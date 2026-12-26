/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* AN AI SEAT READS THE DAMAGE A CREATURE WILL ASSIGN (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.1, cases 1 and 9). At 20 life
 * with a creature to block with, a Hard seat took a 2/5 and a 14/17 beside Felothar the Steadfast for sixteen, blocked nothing, and died to
 * twenty-two. And a seat playing the walls itself attacked with nothing. What a creature assigns and whether it can attack are the rules
 * engine's to say (projection.mjs `combat`); every pilot reads them from one place (pilots/combat-read.mjs).
 */
import assert from "node:assert/strict";
import {memoryStorage} from "../game/engine/storage.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";
import {housePilot} from "../game/engine/pilots/house-pilot.mjs";
import {threatTable} from "../game/engine/pilots/threat.mjs";
import {tiersOf} from "../game/engine/pilots/urgency.mjs";
import {dealt, staysHome, pumped} from "../game/engine/pilots/combat-read.mjs";
import {startRoom, openRoom, seatPilot, PILOT_RULES} from "../game/room/room.mjs";
import {table, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const seen = (t, extra = {}, combat = true) => ({...projectFor(t.state, 0, {combat}), phase: "MAIN1", turnPlayerId: 0, stack: [], stackSize: 0, combat: null, ...extra});
const card = (view, id) => view.players.flatMap((p) => p.zones.Battlefield.cards).find((c) => c.cardId === id);
const pilotAt = (level) => (level ? scoredPilot({seat: 0, cards, setting: level, seed: "s", ladder: true}) : housePilot({seat: 0, cards}));

/* ---- What the view says, and only where the card does not ---- */
{
  const t = table(), felothar = t.real(1, "Felothar the Steadfast"), body = t.creature(1, 2, 5), wall = t.creature(1, 0, 7, ["Defender"]), mine = t.creature(0, 2, 5), home = t.creature(0, 0, 4, ["Defender"]);
  const view = seen(t), said = (id) => {const {assigns, swings} = card(view, id); return {assigns, swings};};
  eq(said(felothar), {assigns: 5, swings: undefined}, "a 0/5 that assigns its toughness assigns five");
  eq([said(body), said(wall)], [{assigns: 5, swings: undefined}, {assigns: 7, swings: true}], "so do its controller's others, and a wall beside it can attack");
  eq([said(mine), said(home)], [{assigns: undefined, swings: undefined}, {assigns: undefined, swings: undefined}], "another player's creatures are what they show, and say nothing");
  eq([dealt(card(view, wall)), staysHome(card(view, wall)), dealt(card(view, home)), staysHome(card(view, home))], [7, false, 0, true], "and that is how they are read");
  const plain = seen(t, {}, false);
  eq(plain.players.flatMap((p) => p.zones.Battlefield.cards).filter((c) => "assigns" in c || "swings" in c), [], "the board's own view, and an older match's, say none of it");
  eq([dealt(card(plain, wall)), staysHome(card(plain, wall))], [0, true], "and are read as they were");
  eq([dealt(pumped(card(view, wall), {power: 3, toughness: 1})), dealt(pumped(card(view, mine), {power: 3, toughness: 1})), dealt(null)], [8, 5, 0], "a pump grows what a creature assigns by: a wall's toughness, another's power");
}

/* ---- Case 1: twenty-two damage at twenty life, and a creature to block with ---- */
{
  const t = table({lives: [20, 40, 40, 40]});
  t.real(1, "Felothar the Steadfast");
  const small = t.creature(1, 2, 5), big = t.creature(1, 14, 17), guard = t.creature(0, 1, 1);
  const combat = {attackingPlayerId: 1, defenders: [0], attacks: [small, big].map((attacker) => ({attacker, defender: 0, blocked: false, blockers: []}))};
  const choice = {id: "declare-blockers:17:0", min: 0, max: 1, exclusiveBy: "cardId", options: [small, big].map((attackerId, index) => ({index, cardId: guard, attackerId}))};
  const blocks = (combatSaid) => [null, ...LEVELS].map((level) => pilotAt(level).answer(seen(t, {phase: "COMBAT_DECLARE_BLOCKERS", turnPlayerId: 1, combat}, combatSaid), choice).indices);
  eq(blocks(true), [[1], [1], [1], [1]], "the floor and every level put it in front of the 14/17");
  eq(blocks(false), [[], [], [], []], "read by power, sixteen kills nobody, and nothing blocks: the game Rob watched");
}

/* ---- Case 9: a seat playing the walls ---- */
{
  const t = table({players: 2});
  t.real(0, "Felothar the Steadfast", {tapped: true});
  const walls = [t.creature(0, 0, 7, ["Defender"]), t.creature(0, 1, 6, ["Defender"])];
  t.creature(1, 1, 1);
  const choice = {id: "declare-attackers:17:0", min: 0, max: 2, exclusiveBy: "cardId", options: walls.map((cardId, index) => ({index, cardId, defenderId: 1}))};
  const sent = (combatSaid) => [null, ...LEVELS].map((level) => pilotAt(level).answer(seen(t, {phase: "COMBAT_DECLARE_ATTACKERS"}, combatSaid), choice).indices.length);
  eq(sent(true), [2, 2, 2, 2], "the floor and every level attack with both walls");
  ok(sent(false).every((n) => n < 2), "where by power the 0/7 was left out");
}

/* ---- The swing back, and the threat a wall is ---- */
{
  const t = table({lives: [12, 40, 40, 40]});
  t.real(1, "Assault Formation");
  const wall = t.creature(1, 0, 13), stuck = t.creature(2, 6, 6, ["Defender"]);
  const view = seen(t), hitters = (v) => threatTable(v, {seat: 0, cards}).rows.map((r) => r.signals.hitters);
  eq(hitters(view), [1, 0, 0], "a 0/13 that assigns thirteen is a whole life of twelve; a wall that cannot attack is none");
  eq(hitters(seen(t, {}, false)), [0, 0, 0], "read by power it was nothing");
  eq([tiersOf(card(view, wall), {myLife: 12}).immediate, tiersOf(card(view, stuck), {myLife: 12}).immediate], [1, 0], "and removal reads the same");
  const mine = t.creature(0, 3, 3);
  const choice = {id: "declare-attackers:17:0", min: 0, max: 1, exclusiveBy: "cardId", options: [1, 2, 3].map((defenderId, index) => ({index, cardId: mine, defenderId}))};
  eq(pilotAt("hard").answer(seen(t, {phase: "COMBAT_DECLARE_ATTACKERS"}), choice).indices, [], "at twelve life Hard keeps its blocker home from thirteen toughness");
  eq(pilotAt("hard").answer(seen(t, {phase: "COMBAT_DECLARE_ATTACKERS"}, false), choice).indices.length, 1, "where it used to attack and leave itself open");
}

/* ---- The match keeps how much of the rules its seats read ---- */
{
  const deck = {commander: ["Felothar the Steadfast"], cards: [...Array(40).fill("Forest"), ...Array(59).fill("Wall of Omens")]};
  const seats = [{seatId: "s0", name: "A", pilot: "human", ...deck}, {seatId: "s1", name: "B", pilot: "house", level: "normal", ...deck}];
  ok(PILOT_RULES >= 1, "a new match reads what a creature assigns");
  for (const [extra, want] of [[{pilotRules: PILOT_RULES}, PILOT_RULES], [{}, undefined]]) {
    const storage = memoryStorage();
    await startRoom({storage, cards: tableDefinition, matchId: "kept", seed: "kept", pod: {...extra, passEmpty: true, seats}, pilot: seatPilot});
    eq(JSON.parse(await storage.get("room/kept")).pilotRules, want, `a match launched ${want ? "now" : "before"} keeps ${want ? "that" : "none of it"}`);
    ok(await openRoom({storage, cards: tableDefinition, matchId: "kept"}), "and it opens again");
  }
}

console.log(`engine-assigned-damage: ${t0.checks} checks passed`);
