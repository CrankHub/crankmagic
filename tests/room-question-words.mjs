/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A QUESTION SAYS WHAT IT IS FOR (ROB-734, the playtest of December 28, 2026, B2 and B8; game/room/instruction.mjs, decision.mjs,
 * decision-path.mjs). The words only: a question's title, options and indices stay the engine's, so a tape replays and a run's
 * answers are known by what they always were.
 *
 *   1. The real cards of the finding, each with its own words for what it asks: Brainstorm, Brainsurge, Chulane, Augusta,
 *      Ashling's price and what paying it does.
 *   2. No words are made up: a modal card, a card face down, a question no text asks, keep the title.
 *   3. In a room, Brainstorm cast: the view carries the words; the title and the answer are as they were.
 *   4. Goblin Trashmaster's ability and Caves of Koilos's two are named by what they do, not by their card.
 *   5. A kicked cast and an unkicked one say which they are.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {memoryStorage} from "../game/engine/storage.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {startRoom, basicCards} from "../game/room/room.mjs";
import {abilityWords, instructionFor} from "../game/room/instruction.mjs";
import {decisionPath} from "../game/room/decision-path.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const index = loadCardIndex();
const cards = (name) => index.definition(name) ?? basicCards(name);

/* ---- 1 and 2. each card's words, as it resolves ---- */
const asks = (name, abilityId, awaiting, over = {}) => {
  const d = index.definition(name);
  ok(d, `${name} is a card the table plays`);
  const object = {card: name.split(" // ")[0], zone: abilityId ? "graveyard" : "stack", abilities: d.abilities, spell: d.spell, ...over};
  return instructionFor({objects: {7: object}, resolving: {context: {source: 7, ...(abilityId ? {ability: {cardId: 7, abilityId}} : {})}}},
    {kind: "effect-choice", player: 0, ...awaiting});
};
const hand = {effect: "chooseCard", zone: "hand"};
const put = "Put two cards from your hand on top of your library in any order";
eq(asks("Brainstorm", null, hand), put, "1. Brainstorm asks for the two cards to put back");
eq(asks("Brainsurge", null, hand), put, "so does Brainsurge");
eq(asks("Chulane, Teller of Tales", "a1", hand), "You may put a land card from your hand onto the battlefield", "Chulane asks for a land");
eq(asks("Augusta, Order Returned", "a2", {effect: "chooseCard", zone: "graveyard"}), "Each player exiles a card from their graveyard", "Augusta asks for a card to exile");
eq(asks("Ashling, Rekindled // Ashling, Rimebound", "a2", {effect: "unlessPays"}), "You may pay {U}. If you do, transform Ashling", "Ashling's {U} says what it buys");
eq(asks("Brainstorm", null, hand, {faceDown: true}), "", "2. a face-down card says nothing");
eq(asks("Brainstorm", null, {effect: "modal"}), "", "a question its text does not ask by zone or price keeps its title");
eq(instructionFor({objects: {}, resolving: null}, {kind: "choose-targets"}), "", "as does one nothing is resolving for");

/* ---- 3. in a room ---- */
{
  const storage = memoryStorage(), deck = (list, commander) => ({commander: [commander], cards: Array.from({length: 99}, (_, i) => list[i % list.length])});
  const room = await startRoom({storage, matchId: "words", cards, seed: "words", pod: {passEmpty: true, passAfterCast: true, passStack: true, oneAnswer: true, abilityTaps: true, pooledTaps: true, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", ...deck(["Brainstorm", "Island"], "Inalla, Archmage Ritualist")}, {seatId: "maya", name: "Maya", pilot: "house", ...deck(["Forest"], "Goblin Trashmaster")}]}});
  let v;
  for (let n = 0; n < 200; n += 1) {
    v = room.view(room.waitingOn);
    if (String(v.decision.id).startsWith("chooseCard:")) break;
    const o = v.decision.options, i = (o.find((x) => x.act === "play-land") ?? o.find((x) => x.act === "cast" && x.label === "Brainstorm") ?? o.find((x) => x.act === "pass") ?? o[0]).index;
    await room.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id, indices: [i]});
  }
  eq([v.decision.ask, v.decision.title], [put, "Search your hand"], "3. Brainstorm cast at a table: the view says what to do, and the title a run and a tape know it by is as it was");
  await room.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id, indices: [0, 1]});
  ok(!String(room.view("rob").decision?.id).startsWith("chooseCard:"), "and it is answered as it was");
}
/* ---- 4 and 5. abilities and kicker ---- */
{
  const at = (name) => {const d = index.definition(name); return {objects: {7: {card: name, zone: "hand", controller: 0, abilities: d.abilities, spell: d.spell}}, players: [{name: "Rob"}]};};
  eq(abilityWords(at("Goblin Trashmaster"), {objectId: 7, abilityId: "a1"}), "Sacrifice a Goblin: Destroy target artifact.", "4. Goblin Trashmaster's ability is what it does");
  const caves = at("Caves of Koilos"), named = (abilityId, mana) => decisionPath(caves, {}, {index: 0, label: "Caves of Koilos"}, {kind: "activate-mana", objectId: 7, abilityId, label: "Caves of Koilos", mana, produce: 0}, null).find((n) => n.key === "ability").label;
  eq([named("a0", {C: 1}), named("a1", {B: 1})], ["{T}: Add {C}.", "{T}: Add {W} or {B}. This land deals 1 damage to you."], "Caves of Koilos's two are told apart by what they make and cost");
  const kicked = {objects: {7: {card: "Kicked Spell", zone: "hand", spell: {additionalCost: [{atom: "kicker", cost: "{1}"}]}, abilities: []}}, players: []};
  const cast = (more) => decisionPath(kicked, {}, {index: 0, label: "Kicked Spell"}, {kind: "cast", objectId: 7, ...more}, null).filter((n) => /kicked|extra/.test(n.key)).map((n) => n.label);
  eq([cast({}), cast({kicked: 1, extraMana: "{1}"})[0]], [["Not kicked"], "Kicked: pay {1} more"], "5. kicked and not kicked both say so, not \"1\"");
}
console.log(`room-question-words: ${checks} checks passed -- a question carries the card's own clause, an ability is named by what it does, a kicked cast says so; titles, options and answers unchanged.`);
