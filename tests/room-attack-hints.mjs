/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT THE ROOM TELLS THE BOARD ABOUT A BLOCK (ROB-736, playtest finding B10; game/room/combat-hints.mjs): on each option of
 * declare attackers and declare blockers, who may block and what one blocker against one attacker would do, by the engine's
 * own rules: first strike, double strike, deathtouch, indestructible, trample, damage by toughness, flying and reach. Where a
 * trigger on attacking or blocking changes a creature's size, or menace makes one blocker no block, it says `unknown`. And a
 * seat's view says what a creature assigns where that is not its power. */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, basicCards} from "../game/room/room.mjs";
import {combatHints} from "../game/room/combat-hints.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {table, DANITHA, BEAR, SPIRIT, OGRE, CACTUAR, TORTOISE, BIRD, HULK} from "./uat/combat-scenes.mjs";

let checks = 0;
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

/* Rob's one creature at AI 2's one: {kills: the blocker kills it, dies: the blocker dies}. */
const attack = (mine, theirs) => {
  const t = table([mine], [theirs]);
  const [o] = combatHints(t.s, t.choice).options;
  return o.hints.couldBlock.map(({kills, dies, unknown}) => (unknown ? "unknown" : {kills, dies}));
};
eq(attack(BEAR, BEAR), [{kills: true, dies: true}], "2/2 against 2/2 trades");
eq(attack(DANITHA, BEAR), [{kills: false, dies: true}], "first strike: the 2/2 dies before it deals damage (CR 702.7b)");
eq(attack(BEAR, DANITHA), [{kills: true, dies: false}], "and a first-striking blocker kills the 2/2 and lives");
eq(attack(SPIRIT, OGRE), [{kills: true, dies: true}], "double strike deals 4 across both steps (CR 702.4b): the 3/3 dies, and kills it");
eq(attack(TORTOISE, BEAR), [{kills: false, dies: true}], "Bedrock Tortoise assigns its toughness (CR 510.1a): the 2/2 dies, and cannot kill the 0/6");
eq(attack(CACTUAR, OGRE), ["unknown"], "Jumbo Cactuar's attack trigger changes its power: no claim");
eq(attack(BEAR, ["Snake", 1, 1, ["Deathtouch"]]), [{kills: true, dies: true}], "a deathtouch blocker trades (CR 702.2b)");
eq(attack(["God", 2, 2, ["Indestructible"]], OGRE), [{kills: false, dies: false}], "indestructible dies to none");
eq(attack(BIRD, BEAR), [], "a flyer: a ground creature is not listed (CR 702.9b)");
eq(attack(BIRD, ["Spider", 1, 3, ["Reach"]]), [{kills: true, dies: false}], "reach blocks a flyer, and its 1 damage is lethal to the 1/1 (CR 702.17b)");
eq(attack(["Lancer", 3, 3, ["Menace"]], BEAR), [], "menace with one possible blocker: nothing can block it (CR 702.111b)");

/* The blocker's side, with trample's excess (CR 702.19b). */
const block = (mine, theirs) => {const t = table([mine], [theirs], {blocking: true}); return combatHints(t.s, t.choice).options[0].hints;};
eq(block(BEAR, HULK), {kills: false, dies: true, through: 4}, "a 2/2 in front of a 6/6 trampler dies, and 4 tramples over");
eq(block(BEAR, TORTOISE), {kills: false, dies: true, through: 0}, "a 2/2 in front of the Tortoise dies");
eq(block(DANITHA, BEAR), {kills: true, dies: false, through: 0}, "a first striker blocks and lives");
const damaged = table([BEAR], [HULK], {blocking: true});
damaged.s.objects[damaged.mine[0]].damage = 1;
eq(combatHints(damaged.s, damaged.choice).options[0].hints.through, 5, "damage already marked counts toward lethal (CR 510.1c)");

/* The view says what a creature assigns where that is not its power. */
const t = table([TORTOISE, BEAR], []);
const seen = projectFor(t.s, 0, {combat: true}).players[0].zones.Battlefield.cards;
eq(seen.map((c) => [c.name, c.assigns]), [["Bedrock Tortoise", 6], ["Bear", undefined]], "assigns, only where it differs");
const other = {id: "priority:1", options: [{index: 0, label: "Pass"}]};
eq(combatHints(t.s, other) === other, true, "any other decision is untouched");

/* At the room: a person's own declare attackers carries the hints, and their view the combat fields. */
const CARD = {types: ["Creature"], power: 2, toughness: 2, manaCost: "{1}{G}", colors: ["G"]};
const GENERAL = {types: ["Creature"], power: 9, toughness: 9, manaCost: "{7}{G}{G}", colors: ["G"]};
const cards = (name) => (name === "Brute" || name === "Bear" ? CARD : name.startsWith("General") ? GENERAL : basicCards(name));
const deck = (seat, kind) => ({commander: [`General ${seat}`], cards: Array.from({length: 99}, (_, i) => (i % 2 ? "Forest" : kind))});
const pod = {seats: [{seatId: "rob", name: "Rob", pilot: "human", ...deck(0, "Brute")}, {seatId: "maya", name: "Maya", pilot: "human", ...deck(1, "Bear")}],
  passEmpty: true, endWhenNoPerson: true, passAfterCast: true, pooledTaps: true};
const room = await startRoom({storage: memoryStorage(), matchId: "attack-hints", cards, pod, seed: "attack-hints-1"});
let asked = null;
for (let i = 0; i < 3000 && !asked; i += 1) {
  const seatId = room.waitingOn;
  if (!seatId) break;
  const v = room.view(seatId), d = v.decision;
  const theirs = (s) => v.state.players[s].zones.Battlefield.cards.filter((c) => c.name === "Bear").length;
  if (d.id.startsWith("declare-attackers") && seatId === "rob" && theirs(1)) {asked = v; break;}
  let indices;
  if (d.kind === "priority") {
    const own = v.state.turnPlayerId === v.seat && /^MAIN/.test(v.state.phase) && !v.state.stack.length;
    const untapped = v.state.players[v.seat].zones.Battlefield.cards.filter((c) => c.name === "Forest" && !c.tapped).length;
    const cast = own && untapped >= 2 && d.options.find((o) => o.act === "cast" && /^(Brute|Bear)/.test(o.label));
    indices = [(d.options.find((o) => o.act === "play-land") || cast || d.options.find((o) => o.act === "pass")).index];
  } else indices = d.mode === "many" ? d.options.slice(0, d.min).map((o) => o.index) : [0];
  await room.act(seatId, {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: d.id, indices});
}
eq(Boolean(asked), true, "the room reaches Rob's attack with a Bear across the table");
eq(asked.decision.options.every((o) => o.hints.couldBlock.length && o.hints.couldBlock.every((h) => h.kills && h.dies)), true, "each attack option says the 2/2s would trade");

console.log(`room-attack-hints: ${checks} checks passed -- who may block and what one block would do, by the engine's rules; unknown where a trigger or menace makes it so; assigns in the seat's view`);
