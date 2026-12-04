/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF TREY'S MASTER TABLE HANDOFF, WAVE 2 (ROB-558, 2026-11-28): the 257 cards of Tiers 3 and 4 that main
 * fa7091a2 did not play (T3, every other collection, series and group: 176 of 523; T4, Crown Jewels and stand-alone lists:
 * 81 of 148), in ten groups integrated in two batches: 2a (W2-S01 to S05) and 2b (W2-S06 to S10).
 *
 * - The lane files `docs/engine/card-load-2026-11-28/lane-W2-SNN.json` hold each group's cards with their tier. LANES names
 *   the groups integrated so far; batch 2b adds its five and its stopped cards, and nothing else here changes.
 * - Each card loaded is a definition every table plays (`tableDefinition`), with its scenarios run here under its own name.
 * - Each card stopped on is held in STOPPED with the rule it needs and its Linear issue, as known-not-final: the suite passes
 *   while it is missing and fails the day it is loaded without being moved out of STOPPED.
 * - Each group's own suite holds its rules' guards; this one holds the wave whole, on the merged tree.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* ---- the groups integrated, each with its size (cards and review together) ---- */
const LANES = Object.freeze({"W2-S01": 24, "W2-S02": 24, "W2-S03": 25, "W2-S04": 25, "W2-S05": 26,
  "W2-S06": 27, "W2-S07": 26, "W2-S08": 28, "W2-S09": 26, "W2-S10": 26});

/* ---- the cards stopped on, each with its tier and the rule it needs (known-not-final) ---- */
const STOPPED = Object.freeze({
  "Deeproot Wayfinder": {tier: "T3", rule: "a combat damage trigger on dealing damage \"to a player or battle\" (CR 510.1c)"},
  "Liliana of the Veil": {tier: "T3", rule: "a player's permanents separated into two piles (CR 700.3)"},
  "Tamiyo, Collector of Tales": {tier: "T3", rule: "naming a card (CR 201.3), and a static stopping opponents making you discard or sacrifice"},
  "Fighter Class": {tier: "T3", rule: "a target creature that must block this turn (CR 509.1c)"},
  "Lady Octopus, Inspired Inventor": {tier: "T3", rule: "nthThisTurn over a set (\"your first or second card\")"},
  "Karn Liberated": {tier: "T3", rule: "restarting the game (CR 726)"},
  "Neoform": {tier: "T3", rule: "a search for mana value exactly an amount, the card found entering with an extra +1/+1 counter (CR 122.6)"},
  "We Say Thee Nay!": {tier: "T3", rule: "teamwork: tapping creatures with total power N as a cost, and \"cast using teamwork\""},
  "Protean Hulk": {tier: "T4", rule: "chooseCard within a total mana value budget"},
  "Ajani, Mentor of Heroes": {tier: "T4", rule: "counters divided among targets as an ability is activated (CR 601.2d, 602.2b)"},
  "Nissa, Resurgent Animist": {tier: "T4", rule: "\"the second time this ability has resolved this turn\", and digUntil's rest to the bottom at random"},
  "Necromancy": {tier: "T4", rule: "an instant-speed cast remembered, a sacrifice at the next cleanup (CR 514.3a), an enchantment becoming an Aura"},
  /* Batch 2b (W2-S06 to S10). */
  "Akiri, Fearless Voyager": {tier: "T3", rule: "\"whenever you attack a player with one or more equipped creatures\", once for each player (CR 508.3e)"},
  "Klauth, Unrivaled Ancient": {tier: "T3", rule: "mana in any combination of colors that lasts until end of turn, added as a trigger resolves (CR 106.4)"},
  "Dragonlord Atarka": {tier: "T3", rule: "a trigger's damage divided among its targets as it goes on the stack (CR 603.3d, 601.2d)"},
  "Forge Anew": {tier: "T3", rule: "equip at instant speed in your turn, and {0} for the first equip each turn (CR 702.6a, 118.9)"},
  "Underrealm Lich": {tier: "T3", rule: "a draw replacement asking the drawing player mid-draw (CR 614.11, 121.6)"},
  "Comeuppance": {tier: "T3", rule: "damage from sources you don't control prevented and reflected by the source's type (CR 615)"},
  "Rocket Launcher": {tier: "T3", rule: "\"controlled continuously since the beginning of your most recent turn\" (CR 302.6)"},
  "Urza's Ruinous Blast": {tier: "T3", rule: "the legendary sorcery's casting restriction (CR 205.4e)"},
  "Magma Opus": {tier: "T3", rule: "damage divided among any targets, players included (CR 601.2d)"},
  "Bruenor Battlehammer": {tier: "T3", rule: "{0} for the first equip each turn (CR 118.9, 702.6a)"},
  "Kaldra Compleat": {tier: "T3", rule: "a granted \"deals combat damage to a creature\" trigger with a source check (CR 510.2, 603.2)"},
  "Skirge Familiar": {tier: "T3", rule: "a mana ability with a discard cost (CR 605.1a, 605.3a)"},
  "Coat of Arms": {tier: "T4", rule: "a layer-7 amount counted for each affected creature (CR 613.4c)"},
  "Oswald Fiddlebender": {tier: "T4", rule: "\"1 plus the sacrificed artifact's mana value\" in a search (manaValue.exactly with a cost's last-known value)"},
  "Birthing Pod": {tier: "T4", rule: "\"1 plus the sacrificed creature's mana value\" in a search (manaValue.exactly with a cost's last-known value)"},
  "Urza's Bauble": {tier: "T4", rule: "a card at random in a target player's hand, looked at by the looker alone"},
  "Kodama of the East Tree": {tier: "T4", rule: "\"wasn't put onto the battlefield with this ability\": a permanent's entry provenance (CR 603.6a)"},
  "Runic Armasaur": {tier: "T4", rule: "an \"ability activated\" trigger filtered by the ability's source"},
});

/* ---- the list: every group's cards, each name once, every one in the oracle data ---- */
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const lanes = Object.keys(LANES).map((id) => read(`../docs/engine/card-load-2026-11-28/lane-${id}.json`));
for (const lane of lanes) {
  eq(lane.schema, "library-load-lane@1", `${lane.lane}: the lane file's schema`);
  eq(lane.source.engine, "CrankHub/crankmagic main fa7091a2", `${lane.lane}: measured on main fa7091a2`);
  eq(lane.cards.length + lane.review.length, LANES[lane.lane], `${lane.lane}: ${LANES[lane.lane]} cards`);
}
const cards = lanes.flatMap((lane) => [...lane.cards, ...lane.review].map((c) => ({...c, group: lane.lane})));
const total = Object.values(LANES).reduce((a, b) => a + b, 0);
eq(cards.length, total, `${total} cards in the groups integrated`);
eq(new Set(cards.map((c) => c.name)).size, total, "each name once, in one group");
ok(cards.every((c) => c.tier === "T3" || c.tier === "T4"), "every card is Tier 3 or Tier 4");
/* With all ten groups integrated, the wave is ROB-558's whole list: 257 cards, 176 of Tier 3 and 81 of Tier 4. */
if (Object.keys(LANES).length === 10) {
  eq(total, 257, "Wave 2 is 257 cards");
  eq(["T3", "T4"].map((t) => cards.filter((c) => c.tier === t).length), [176, 81], "176 of Tier 3, 81 of Tier 4");
}

const require = createRequire(import.meta.url);
const resolver = require("../card-resolve.js").createResolver(Object.values(read("../data/engine/oracle.json").cards),
  {aliases: read("../data/flavor-names.json").cards});
const resolved = Object.fromEntries(cards.map((c) => [c.name, resolver.resolve(c.name).resolved]));
eq(cards.filter((c) => !resolved[c.name]).map((c) => c.name), [], "every name is a card of the oracle data");

/* ---- the stopped list is exact: each in the wave, at its tier, and not yet played ---- */
for (const [name, {tier}] of Object.entries(STOPPED)) {
  const card = cards.find((c) => c.name === name);
  ok(card, `${name}: a card of the groups integrated`);
  eq(card.tier, tier, `${name}: at ${tier}`);
  ok(!tableDefinition(resolved[name]), `${name}: still not played -- if it is loaded now, move it out of STOPPED`);
}

/* ---- the rest loaded: each a definition every table plays ---- */
const loaded = cards.filter((c) => !STOPPED[c.name]);
eq(loaded.length, total - Object.keys(STOPPED).length, `${total - Object.keys(STOPPED).length} of ${total} loaded`);
eq(loaded.filter((c) => !tableDefinition(resolved[c.name])).map((c) => c.name), [], "every loaded card is a definition the table plays");

/* ---- each loaded card's scenarios, run ---- */
const index = loadCardIndex();
const names = loaded.map((c) => resolved[c.name]);
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => names.includes(f.card));
eq(files.map((f) => f.card).sort(), [...names].sort(), "each loaded card has its scenarios");
for (const file of files) {
  /* The brief asks for every ability and its edges (docs/engine/card-load-2026-10-23/BRIEF.md): two scenarios at least. */
  ok(file.scenarios.length >= 2, `${file.card}: its way and an edge, two scenarios or more`);
  for (const scenario of file.scenarios) { runScenario(scenario, index.definition, file.fixtures ?? {}); checks += 1; }
}

console.log(`engine-handoff-load-1128-w2: ${checks} checks passed (${loaded.length} of ${total} loaded, ${Object.keys(STOPPED).length} known-not-final; groups ${Object.keys(LANES).join(", ")})`);
