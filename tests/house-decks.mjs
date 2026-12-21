/* THE HOUSE DECKS (ROB-666; Rob, 2026-12-21): six of Rob's own designs, data/ai-players/house-decks.json, that the AI seats
 * choose among beside the precons (crankmagic-table.js, autoDeckAI). Each is held here to what a table needs of it:
 *
 *   Shape    six decks of exactly 100: one commander and 99 others, the quantities adding up so.
 *   Rules    singleton but for basic lands; every card inside its commander's color identity (CR 903.4-903.5).
 *   Table    every name has a definition the table plays (cloud/game-room.mjs, tableCards), so no deck is refused.
 *   Games    an AI seat on each of the six finishes a seeded game, every AI answer accepted by the rules
 *            (tools/fuzz-live.mjs, playGame and verdict).
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {tableCards} from "../cloud/game-room.mjs";
import {playGame, verdict} from "../tools/fuzz-live.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const house = read("data/ai-players/house-decks.json"), roster = read("data/ai-players/roster.json");
const oracle = read("data/engine/oracle.json").cards;
const byName = new Map();
for (const c of oracle) {byName.set(c.name, c); if (c.name.includes(" // ")) for (const face of c.name.split(" // ")) if (!byName.has(face)) byName.set(face, c);}
const BASICS = new Set(["Plains", "Island", "Swamp", "Mountain", "Forest", "Wastes", ...["Plains", "Island", "Swamp", "Mountain", "Forest"].map((b) => `Snow-Covered ${b}`)]);

eq(house.decks.length, 6, "six house decks");
eq(house.decks.map((d) => d.id), ["queza-super-salt", "elas-il-kor-drain", "inalla-wizard-combo", "krenko-goblin-combo", "kenrith-group-hug", "ghalta-stompers"], "the six Rob listed");
const personas = new Set(roster.personas.map((p) => p.id));
for (const d of house.decks) {
  const commander = d.commander.map((c) => c.name), names = [...commander, ...d.cards.map(([n]) => n)];
  eq([d.total, commander.length, d.cards.reduce((n, [, q]) => n + q, 0)], [100, 1, 99], `${d.name}: 100 cards, one commander and 99 others`);
  ok(personas.has(d.persona) && house.personas[d.persona] === d.style, `${d.name}: plays for ${d.persona}, a roster persona, in its ${d.style} style`);
  const repeated = d.cards.filter(([n, q]) => q > 1 && !BASICS.has(n)).map(([n]) => n);
  eq(repeated, [], `${d.name}: singleton but for basic lands`);
  ok(new Set(names).size === names.length, `${d.name}: no card listed twice`);
  const identity = new Set(d.commander.flatMap((c) => c.colorIdentity));
  eq(d.commander.map((c) => [...(byName.get(c.name)?.ci || [])].sort()), d.commander.map((c) => [...c.colorIdentity].sort()), `${d.name}: its commander's color identity is the card's`);
  const outside = d.cards.map(([n]) => n).filter((n) => !BASICS.has(n)).filter((n) => !byName.has(n) || (byName.get(n).ci || []).some((x) => !identity.has(x)));
  eq(outside, [], `${d.name}: every card inside ${[...identity].join("")}`);
  const undefinedNames = names.filter((n) => !tableCards(n));
  eq(undefinedNames, [], `${d.name}: every card is one the table plays, so the deck is never refused`);
}

/* A seeded game with an AI seat on each deck: two pods of three, every seat the house pilot. */
const deck = (d) => ({name: d.name, commander: d.commander.map((c) => c.name), cards: d.cards.flatMap(([n, q]) => Array(q).fill(n))});
for (const [i, pod] of [house.decks.slice(0, 3), house.decks.slice(3)].entries()) {
  const game = await playGame({decks: pod.map(deck), seed: 6660 + i, cards: tableCards, matchId: `house-${i}`});
  const v = verdict(game);
  ok(v.clean, `${pod.map((d) => d.name).join(", ")}: a seeded game finishes clean in ${game.turns} turns (${v.problems.join("; ") || game.result?.reason})`);
}
console.log(`house-decks: ${checks} checks passed; six house decks of 100, legal, every card defined, each seated in a clean seeded game.`);
