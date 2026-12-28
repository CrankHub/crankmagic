/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE HISTORY SAYS WHAT CAUSED WHAT (ROB-736, playtest finding B14; game/room/history.mjs): an ability is not read as its
 * card's spell; damage comes before the life it took; a lifelink gain says whose; an attack on a planeswalker says so; and a
 * run of reveals is one line with its count, every card still in it. */
import assert from "node:assert/strict";
import {addToHistory} from "../game/room/history.mjs";

let checks = 0;
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const NAMES = ["Rob", "Dane", "Vera"];
const ev = (kind, fields) => ({kind, data: {turn: 4, phase: "MAIN1", fields}});
const texts = (events) => events.reduce((h, e) => addToHistory(h, e, NAMES), []).map((l) => l.text);
const card = (name, cardId) => ({name, cardId, owner: 0});

eq(texts([ev("GameEventSpellResolved", {card: card("Alms Collector", 1), kind: "trigger"}), ev("GameEventSpellResolved", {card: card("Alms Collector", 1), kind: "spell"})]),
  ["Alms Collector's ability resolved", "Alms Collector resolved"], "a trigger is its card's ability, a spell the card");

const life = (id, from, to, more = {}) => ev("GameEventPlayerLivesChanged", {player: {playerId: id}, oldLives: from, newLives: to, ...more});
const hit = (source, id, amount) => ev("GameEventPlayerDamaged", {source, target: {playerId: id}, amount});
eq(texts([life(1, 20, 17), hit(card("Bear", 2), 1, 3), life(0, 20, 23, {lifelink: true})]),
  ["Bear dealt 3 to Dane", "Dane: 20 → 17 life", "Rob: 20 → 23 life · Bear's lifelink"], "the damage, then the life it took, then whose lifelink gained");
eq(texts([life(1, 20, 18), hit(card("Bear", 2), 2, 2)]), ["Dane: 20 → 18 life", "Bear dealt 2 to Vera"], "another player's life is not reordered");
eq(texts([life(0, 20, 23)]), ["Rob: 20 → 23 life"], "a gain that is not lifelink names no cause");

eq(texts([ev("GameEventAttackersDeclared", {player: {playerId: 0}, attackers: [
  {card: card("Bear", 2), defender: {playerId: 1, planeswalker: card("Jace Beleren", 9)}},
  {card: card("Wolf", 3), defender: {playerId: 1}}]})]),
  ["Rob attacked Dane's Jace Beleren with Bear; Dane with Wolf"], "the planeswalker attacked is named");

const reveal = (name, id) => ev("GameEventCardRevealed", {card: {name, cardId: id}, player: {playerId: 2}});
const run = [reveal("Goblin Chieftain", 11), reveal("Siege-Gang Commander", 12), reveal("Krenko, Mob Boss", 13)].reduce((h, e) => addToHistory(h, e, NAMES), []);
eq(run.map((l) => [l.text, l.revealed, l.cards.length]),
  [["Vera revealed 3 cards: Goblin Chieftain, Siege-Gang Commander, Krenko, Mob Boss", 3, 3]], "a run of reveals is one line, its count and every card");
eq(texts([reveal("Goblin Chieftain", 11), ev("GameEventSpellResolved", {card: card("Goblin Recruiter", 4), kind: "spell"}), reveal("Goblin King", 14)]).length, 3, "a line between them breaks the run");

console.log(`history-causes: ${checks} checks passed -- abilities named as abilities, damage before the life it took, lifelink named, planeswalker attacks, and reveals grouped`);
