/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A CROWDED BOARD'S PAYMENTS COST (Linear ROB-742).
 *
 * Seeded AI games spent minutes on what to tap. Three things each grew with the board, times the offers, times the ways to pay:
 *
 *   - A source whose mana changes (Exotic Orchard, Fellwar Stone) is read as the game will be once the ones before it are tapped
 *     (rules/actions.mjs, tappedView). That view is another game than the one a question was open about, so nothing derived of it
 *     was kept: thirteen thousand derivations on a board of 67 for one land tapped, once for every {X} of every aim.
 *   - A pool a few short of a large {X} was spent in every way it could be, each short (rules/mana.mjs, payments): seconds for one
 *     payment, and the planner asks thousands of times. And an {X} spell with a kicker asked again for each offer of the same cost.
 *   - What triggers as a land is tapped was read by copying every permanent on the battlefield whole, for each way each land taps.
 *
 * The work is counted, not timed, so a slow machine does not fail it, at two sizes, so growth is held and not only one board. And
 * the answers are those of the engine with nothing kept.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {legalActions, castTapPlans, tapUnits} from "../game/engine/rules/actions.mjs";
import {canPay, parseManaCost, paymentOptions, payWork, sourceTapPlans, quickTapPlan, SEARCH_LIMIT} from "../game/engine/rules/mana.mjs";
import {deriveMemo, deriving, powerOf} from "../game/engine/rules/layers.mjs";
import {offerDetails} from "../game/room/room.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
/* The keys a table's new match carries, read from the table itself. */
const TABLE = Object.fromEntries([...readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8").matchAll(/^\s+([a-z][A-Za-z]*Taps|manaSplits|xReduced): true,/gm)].map((m) => [m[1], true]));
ok(TABLE.countedTaps && TABLE.pricedTaps && TABLE.xReduced, "a table's new match asks for them");
const BEFORE = {pricedTaps: false, xReduced: false};
const FIX = {
  Treasure: {types: ["Artifact"], subtypes: ["Treasure"], abilities: [{id: "a0", kind: "mana", tapSelf: true, sacrificeSelf: true, anyColor: true, text: "{T}, Sacrifice this artifact: Add one mana of any color."}]},
  Goblin: {types: ["Creature"], subtypes: ["Goblin"], manaCost: "{R}", colors: ["R"], power: 1, toughness: 1},
};
const board = (field, hand, theirs, flags = {}) => runScenario({name: "a crowded board", ...TABLE, ...flags, steps: [], setup: [
  {seat: 0, zone: "battlefield", cards: field}, {seat: 0, zone: "hand", cards: hand}, {seat: 1, zone: "battlefield", cards: theirs}]}, index.definition, FIX).state;
/* A decision as a room makes it: what may be done, and what is said of each. */
const decide = (s) => { const list = legalActions(s, 0); return [list, deriving(s, () => offerDetails(s, 0, list))]; };
const work = (fn) => { deriveMemo.reset(); payWork.reset(); const made = fn(); return {made, derived: deriveMemo.count(), copied: deriveMemo.copies(), steps: payWork.count()}; };
const without = (fn) => { deriveMemo.off(true); try { return fn(); } finally { deriveMemo.off(false); } };
const plain = (v) => JSON.parse(JSON.stringify(v));

/* SOURCES THAT CHANGE: D8 seed 4's board, smaller. Three that read what others' lands make, under a Lantern, and an {X} spell. */
const orchards = (goblins, flags) => board(["Exotic Orchard", "Fellwar Stone", "Chromatic Lantern", "Exotic Orchard", "Island", "Island"], ["Blue Sun's Zenith"],
  ["Island", "Mountain", "Sting, the Glinting Dagger", ...Array.from({length: goblins}, () => "Goblin")], flags);
for (const [name, flags] of [["as a table is set", {}], ["as before `pricedTaps`", BEFORE]]) for (const goblins of [10, 25]) {
  const s = orchards(goblins, flags), size = s.zones.battlefield.length, {made: [list], derived} = work(() => decide(s));
  ok(list.filter((a) => a.kind === "cast" && a.autoTap).length >= 4, `${name}, ${size} permanents: the Zenith is offered at more than one X, tapping for itself`);
  ok(derived <= 60 * size, `${name}, ${size} permanents: a decision made ${derived} derivations, no more than sixty each`);
}

{
  /* One question about a view of the game, asked inside a question about the game: Sting looks the whole battlefield over. */
  const s = orchards(40), size = s.zones.battlefield.length, view = {...s}, sting = s.zones.battlefield.find((id) => s.objects[id].card === "Sting, the Glinting Dagger");
  const {derived} = work(() => deriving(s, () => powerOf(view, sting)));
  ok(derived <= 4 * size, `Sting read in a view of ${size} permanents: ${derived} derivations, no more than four each`);
  /* And the sources there are, read once in a question. */
  const before = orchards(4, BEFORE);
  ok(deriving(before, () => tapUnits(before, 0, undefined, true) === tapUnits(before, 0, undefined, true)), "the sources are read once in a question");
}

/* TWENTY-ONE SOURCES AND TWO {X} SPELLS: the board PR #1158 was timed on. */
const SOURCES = ["Island", "Mountain", "Caves of Koilos", "Shivan Reef", "Talisman of Creativity", "Izzet Signet", "Treasure", "Sol Ring", "Mana Confluence", "Island", "Mountain",
  "Underground River", "Arcane Signet", "Treasure", "Dimir Signet", "Island", "Mountain", "Talisman of Dominance", "Command Tower", "Mystic Gate", "Mind Stone"];
const listing = (n, flags) => board(SOURCES.slice(0, n), ["Comet Storm", "Blue Sun's Zenith"], ["Goblin"], flags);
for (const [n, flags, most] of [[14, {}, 40000], [21, {}, 80000], [21, BEFORE, 4500]]) {
  const s = listing(n, flags), {made: [list], steps} = work(() => decide(s)), name = `${n} sources${flags === BEFORE ? ", as before `pricedTaps`" : ""}`;
  ok(["Comet Storm", "Blue Sun's Zenith"].every((card) => list.some((a) => a.label === card && a.x >= 4)), `${name}: both {X} spells are offered`);
  ok(steps <= most, `${name}: a decision took ${steps} steps to find what pays, no more than ${most}`);
}

/* A POOL SHORT OF THE COST: no way, and seen at once, however much is in it. */
for (const each of [3, 5]) {
  const pool = {W: each, U: each, B: each, R: each, G: each, C: each}, short = parseManaCost(`{${6 * each}}{R}`);
  const {made, steps} = work(() => canPay(pool, short));
  eq(made, false, `${6 * each} mana do not pay ${6 * each + 1}`);
  ok(steps <= 100, `${steps} steps to see it, no more than a hundred`);
  eq(canPay(pool, parseManaCost(`{${6 * each - 1}}{R}`)), true, "and pay what they are enough for");
}

/* WHAT TRIGGERS AS A LAND IS TAPPED reads what abilities a permanent has, not the whole of it, for every way every land taps. */
for (const goblins of [10, 40]) {
  const s = board(["Chromatic Lantern", "Exotic Orchard", "Island", "Island", "Plains", "Swamp", "Mountain", "Forest", "Island"], [], Array.from({length: goblins}, () => "Goblin"));
  const size = s.zones.battlefield.length, {made, copied} = work(() => tapUnits(s, 0, undefined, true));
  eq(made.length, 9, "the Lantern and each land a source");
  ok(copied <= size + 100, `what could be tapped on a board of ${size}: ${copied} answers about a permanent copied, no more than one each and a hundred`);
}

/* THE SAME ANSWERS. With nothing kept, as every question was read before a memo was: the same offers, the same words on each, the
   same ways to pay in the same order. */
const answers = (s) => { const [list, said] = decide(s); return plain([list, said, list.filter((a) => a.kind === "cast" && a.autoTap).map((a) => castTapPlans(s, 0, a, 24))]); };
const few = (flags) => board(["Exotic Orchard", "Fellwar Stone", "Island", "Island", "Swamp"], ["Blue Sun's Zenith"], ["Island", "Mountain", "Sting, the Glinting Dagger"], flags);
for (const [name, make] of [["sources that change", () => few({})], ["the same, as before `pricedTaps`", () => few(BEFORE)], ["seven sources", () => listing(7)]]) {
  const kept = answers(make());
  ok(kept[2].some((ways) => ways.length > 1), `${name}: a cast with more than one way to pay`);
  eq(kept, without(() => answers(make())), `${name}: the same offers and ways as with nothing kept`);
}
{
  /* And the planners' own, of three thousand made-up costs and sources, held to what the engine before ROB-742 answered: a hash of
     them, taken there. Some reach the search's limit, where one step more or fewer would find other ways. */
  const KEYS = ["W", "U", "B", "R", "G", "C"], hash = createHash("sha256");
  let seed = 742, more = 0, crowds = 0;
  const roll = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); }, pick = (list) => list[roll(list.length)];
  const word = (mana) => { const e = Object.entries(mana); return e.length === 1 && e[0][1] === 1 ? e[0][0] : e.map(([k, n]) => `${k}:${n}`).join("+"); };
  for (let n = 0; n < 3000; n += 1) {
    const crowded = n % 100 === 0;
    const kinds = Array.from({length: crowded ? 7 : 1 + roll(5)}, () => { const outputs = {};
      for (let i = crowded ? 4 : 1 + roll(roll(3) ? 2 : 6); i > 0; i -= 1) { const mana = {[pick(KEYS)]: roll(4) ? 1 : 2}; outputs[word(mana)] ??= mana; }
      return outputs; });
    const units = Array.from({length: crowded ? 18 : roll(roll(4) ? 9 : 19)}, (_, id) => { const outputs = pick(kinds); return {id: id + 1, colors: Object.keys(outputs), outputs}; });
    const pool = Object.fromEntries(KEYS.map((k) => [k, roll(3) ? 0 : roll(4)]));
    let text = crowded ? `{${12 + roll(6)}}` : roll(3) ? `{${roll(roll(3) ? 6 : 18)}}` : "";
    for (let i = roll(4); i > 0; i -= 1) text += roll(4) ? `{${pick(KEYS)}}` : `{${pick(KEYS.slice(0, 5))}/${pick(KEYS.slice(0, 5))}}`;
    const cost = parseManaCost(text), ways = sourceTapPlans(units, pool, cost, pick([1, 2, 6, 24]));
    if (ways.length > 1) more += 1;
    payWork.reset(); sourceTapPlans(units, pool, cost, 24); if (payWork.count() >= SEARCH_LIMIT) crowds += 1;
    hash.update(JSON.stringify([ways, quickTapPlan(units, pool, cost), paymentOptions(pool, cost, {}, 12)]));
  }
  ok(more > 500 && crowds > 10, `${more} of them with more than one way, and ${crowds} at the search's limit`);
  eq(hash.digest("hex").slice(0, 16), "9537b0fc8bc05a85", "the same ways to pay, in the same order, as before");
}

console.log(`engine-funding-speed: ${checks} checks passed`);
