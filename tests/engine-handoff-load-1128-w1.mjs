/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF TREY'S MASTER TABLE HANDOFF, WAVE 1 (ROB-557, 2026-11-28): the 94 cards of Tiers 1 and 2 that main
 * fa7091a2 did not play (T1, the six S0x decks: 43 of 428; T2, D1-D8, C0, S0, G0, G0x, G9: 51 of 481).
 *
 * - The four lane files `docs/engine/card-load-2026-11-28/lane-W1-S0N.json` hold the list, each card with its tier, band and
 *   group. 85 are definitions every table plays (`tableDefinition`), each with its scenarios run here, under its own name.
 * - Nine were stopped on: each needs a rule the engine does not have yet, named below with its CR. They are held here as
 *   known-not-final, so the test passes while they are missing and fails the day one is loaded without being moved to the
 *   loaded list (or the day a loaded card stops playing).
 * - Each group's own suite (tests/engine-card-load-1128-w1-s01, engine-load-1128-w1-s02, -w1s03, -w1s04) holds its rules'
 *   guards; this one holds the wave whole, on the merged tree.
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

/* ---- the nine stopped on, each with the rule it needs (known-not-final) ---- */
const STOPPED = Object.freeze({
  "Baral, Chief of Compliance": {tier: "T1", rule: "a trigger on \"a spell or ability you control counters a spell\" (CR 701.5a, 603.2)"},
  "Bonus Round": {tier: "T1", rule: "a spell copy controlled, and its targets chosen anew, by the triggering spell's caster (CR 707.10c)"},
  "Expansion // Explosion": {tier: "T1", rule: "split cards, either half or both cast (CR 709), with the copy of a spell Expansion makes"},
  "Turnabout": {tier: "T1", rule: "a tapAll effect primitive over a chosen type, tap or untap (CR 701.26a)"},
  "Combat Celebrant": {tier: "T2", rule: "exert as it attacks, with its \"when you do\" trigger (CR 701.43a)"},
  "Glorybringer": {tier: "T2", rule: "exert as it attacks, with its \"when you do\" trigger (CR 701.43a)"},
  "Rith, Liberated Primeval": {tier: "T2", rule: "a turn-long record of excess damage dealt to an opponent's creature or planeswalker (CR 120.4a)"},
  "Desolation of Smaug": {tier: "T2", rule: "a resolving spell adding mana in any combination of colors, its player choosing (CR 106.1)"},
  "Grafted Exoskeleton": {tier: "T2", rule: "a \"becomes unattached\" trigger that looks back, the Equipment leaving included (CR 603.10a)"},
});

/* ---- the list: 94 names in four groups, every one in the oracle data ---- */
const laneFile = (n) => JSON.parse(readFileSync(new URL(`../docs/engine/card-load-2026-11-28/lane-W1-S0${n}.json`, import.meta.url), "utf8"));
const lanes = [1, 2, 3, 4].map(laneFile);
for (const lane of lanes) {
  eq(lane.schema, "library-load-lane@1", `${lane.lane}: the lane file's schema`);
  eq(lane.source.engine, "CrankHub/crankmagic main fa7091a2", `${lane.lane}: measured on main fa7091a2`);
}
const cards = lanes.flatMap((lane) => [...lane.cards, ...lane.review].map((c) => ({...c, group: lane.lane})));
eq(cards.length, 94, "the wave has 94 cards");
eq(new Set(cards.map((c) => c.name)).size, 94, "each name once, in one group");
eq(lanes.map((l) => l.cards.length + l.review.length), [22, 23, 24, 25], "the four groups' sizes");
eq(["T1", "T2"].map((t) => cards.filter((c) => c.tier === t).length), [43, 51], "Tier 1 holds 43, Tier 2 51");

const require = createRequire(import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const resolver = require("../card-resolve.js").createResolver(Object.values(read("../data/engine/oracle.json").cards),
  {aliases: read("../data/flavor-names.json").cards});
const resolved = Object.fromEntries(cards.map((c) => [c.name, resolver.resolve(c.name).resolved]));
eq(cards.filter((c) => !resolved[c.name]).map((c) => c.name), [], "every name is a card of the oracle data");

/* ---- the stopped list is exact: each is in the wave, at its tier, and not yet played ---- */
for (const [name, {tier}] of Object.entries(STOPPED)) {
  const card = cards.find((c) => c.name === name);
  ok(card, `${name}: a card of the wave`);
  eq(card.tier, tier, `${name}: at ${tier}`);
  ok(!tableDefinition(resolved[name]), `${name}: still not played -- if it is loaded now, move it from STOPPED to the loaded cards`);
}

/* ---- the 85 loaded: each a definition every table plays ---- */
const loaded = cards.filter((c) => !STOPPED[c.name]);
eq(loaded.length, 85, "85 of 94 loaded");
eq(["T1", "T2"].map((t) => loaded.filter((c) => c.tier === t).length), [39, 46], "39 of Tier 1, 46 of Tier 2 (2 promoted)");
eq(loaded.filter((c) => !tableDefinition(resolved[c.name])).map((c) => c.name), [], "every loaded card is a definition the table plays");

/* ---- each loaded card's scenarios, run ---- */
const index = loadCardIndex();
const names = loaded.map((c) => resolved[c.name]);
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => names.includes(f.card));
eq(files.map((f) => f.card).sort(), [...names].sort(), "each loaded card has its scenarios");
for (const file of files) {
  /* The brief asks for every ability and its edges (docs/engine/card-load-2026-10-23/BRIEF.md); the one-ability cards here
     (Merchant Scroll, Sea Gate Oracle, Unleash Fury...) show it in two. */
  ok(file.scenarios.length >= 2, `${file.card}: its way and an edge, two scenarios or more`);
  for (const scenario of file.scenarios) { runScenario(scenario, index.definition, file.fixtures ?? {}); checks += 1; }
}

console.log(`engine-handoff-load-1128-w1: ${checks} checks passed (85 of 94 loaded, 9 known-not-final)`);
