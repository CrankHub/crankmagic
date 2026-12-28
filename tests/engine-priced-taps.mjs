/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* SOURCES THAT ASK A PRICE, COUNTED AND SHOWN (`pricedTaps`, `xReduced`; ROB-730, the playtest of 2026-12-28: R2, B12, R5 and R8).
 *
 * Every state here is what a player has: permanents untapped, nothing floating, the flags a real table sets (game/room/table.mjs).
 * A spell only a pain land, a Talisman, a Treasure, a Signet, a filter land, Selvala or Interplanar Beacon could pay for was not
 * offered, and the board said it was "its targets, or another of its costs". CR 601.2g and 605.3a: any mana ability its player could
 * activate counts. What it asks is said before it is taken, asked when there is more than one way, and never more than is needed.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {legalActions, applyAction, castTapPlans, planWords, whyNot} from "../game/engine/rules/actions.mjs";
import {awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {addObject} from "../game/engine/state/index.mjs";
import {poolSize} from "../game/engine/rules/mana.mjs";
import {offerDetails} from "../game/room/room.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* The keys a table's new match carries, read from the table itself, so a flag it stops setting fails here. */
const TABLE = Object.fromEntries([...readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8").matchAll(/^\s+([a-z][A-Za-z]*Taps|manaSplits|xReduced): true,/gm)].map((m) => [m[1], true]));
const BEFORE = {...TABLE, pricedTaps: false, hurtTaps: false, xReduced: false};
ok(TABLE.pooledTaps && TABLE.pricedTaps && TABLE.xReduced && TABLE.manaSplits, "a table's new match asks for them");

const index = loadCardIndex();
const TREASURE = {types: ["Artifact"], subtypes: ["Treasure"], abilities: [{id: "a0", kind: "mana", tapSelf: true, sacrificeSelf: true, anyColor: true, text: "{T}, Sacrifice this artifact: Add one mana of any color."}]};
const creature = (manaCost, more = {}) => ({types: ["Creature"], manaCost, colors: ["B"], power: 2, toughness: 2, ...more});
const FIX = {Treasure: TREASURE, Shade: creature("{1}{B}"), Drake: creature("{1}{U}", {subtypes: ["Drake"]}), Golem: {types: ["Artifact"], manaCost: "{1}{U}"},
  Knight: creature("{W}{B}"), Twice: creature("{B}{B}"), Giant: creature("{4}{G}", {power: 5, toughness: 5}),
  Counting: creature("{3}{U}", {abilities: [{id: "a0", kind: "static", rule: "this-costs-less", amount: {count: {what: "permanent", controller: "you", types: ["Artifact"]}}, text: "Affinity for artifacts"}]}),
  Rite: {types: ["Sorcery"], manaCost: "{B}", spell: {id: "s", additionalCost: [{atom: "sacrifice", selector: {what: "permanent", types: ["Artifact"]}}], effects: [{effect: "draw", count: 1, who: "you"}], text: "Draw a card."}}};
const board = (hand, field, more = {}) => {
  const s = runScenario({name: "priced", ...TABLE, ...(more.flags ?? {}), setup: [{seat: 0, zone: "battlefield", cards: field}, {seat: 0, zone: "hand", cards: hand}, ...(more.theirs ? [{seat: 1, zone: "battlefield", cards: more.theirs}] : [])], steps: []}, index.definition, FIX).state;
  more.with?.(s);
  return s;
};
const find = (s, card, zones = [...s.zones.battlefield, ...s.zones.hand[0]]) => zones.find((id) => s.objects[id].card === card);
const casts = (s, card) => legalActions(s, 0).filter((a) => a.kind === "cast" && a.label === card);
const words = (s, a) => { const all = legalActions(s, 0); return offerDetails(s, 0, all)[all.findIndex((b) => JSON.stringify(b) === JSON.stringify(a))]; };
const ways = (s, a) => castTapPlans(s, 0, a, 24).map((p) => planWords(s, p));
const why = (s, card) => whyNot(s, 0, find(s, card, s.zones.hand[0]));
const tapped = (s) => s.zones.battlefield.filter((id) => s.objects[id].tapped).map((id) => s.objects[id].card).sort();
const stack = (s) => s.stack.map((e) => s.objects[e.objectId]?.card);
const cast = (s, card, pick = null) => {
  applyAction(s, 0, casts(s, card)[0]);
  if (s.awaiting && pick !== null) { const q = awaitingChoice(s); resolveAwaiting(s, [q.options.findIndex((o) => o.label === pick)]); }
  return s;
};
const life = (s) => s.players[0].life;
const on = (s, aura, land) => { const id = addObject(s, {...structuredClone(index.definition(aura)), card: aura, owner: 0, controller: 0}, "battlefield", null); s.objects[id].attachedTo = find(s, land); };
const OLD = "There's no way to cast it now: its targets, or another of its costs.";

{
  /* CAVES OF KOILOS, the only {B}: lit, the damage said, and dealt. */
  const s = board(["Shade"], ["Forest", "Caves of Koilos"]);
  eq(casts(s, "Shade").length, 1, "a Forest and a Caves of Koilos cast {1}{B}");
  eq(words(s, casts(s, "Shade")[0]), "tapping Caves of Koilos, Forest, 1 damage to you", "and the offer names the damage before it is taken");
  cast(s, "Shade");
  eq([stack(s), life(s), tapped(s), poolSize(s.players[0].manaPool)], [["Shade"], 39, ["Caves of Koilos", "Forest"], 0], "taken: on the stack, 1 damage, both tapped, nothing left over");
  const before = board(["Shade"], ["Forest", "Caves of Koilos"], {flags: BEFORE});
  eq([casts(before, "Shade").length, why(before, "Shade")], [0, OLD], "a match launched without the key offers what it did (its tape's answers are indexes)");
  const free = board(["Shade"], ["Forest", "Caves of Koilos", "Swamp"]);
  ok(ways(free, casts(free, "Shade")[0]).every((w) => !w.includes("damage")), "with a Swamp too, no way that hurts is asked: nothing is paid that needn't be");
}
{
  /* CITY OF BRASS: its damage is a trigger of its own for becoming tapped, and is said, reckoned and dealt as a pain land's is. */
  ok(TABLE.hurtTaps, "a table's new match reads it");
  const s = board(["Shade"], ["Forest", "City of Brass"]);
  eq(words(s, casts(s, "Shade")[0]), "tapping City of Brass, Forest, 1 damage to you", "City of Brass, the only {B}: the offer names its damage");
  cast(s, "Shade");
  eq([tapped(s), s.stack.length, life(s)], [["City of Brass", "Forest"], 2, 40], "taken: both tapped, and its trigger waits on the stack above the spell");
  const free = board(["Shade"], ["Forest", "City of Brass", "Swamp"]);
  eq(ways(free, casts(free, "Shade")[0]), ["Swamp, Forest"], "with a Swamp too, City of Brass is left alone");
  const both = board(["Shade"], ["Forest", "City of Brass", "Caves of Koilos"]);
  eq(ways(both, casts(both, "Shade")[0]).sort(), ["Caves of Koilos, Forest and 1 damage to you", "City of Brass, Caves of Koilos and 1 damage to you", "City of Brass, Forest and 1 damage to you"], "beside a Caves of Koilos, whose {C} asks nothing, each way at 1 damage");
  const two = board(["Twice"], ["City of Brass", "City of Brass"]);
  eq(words(two, casts(two, "Twice")[0]), "tapping City of Brass, City of Brass, 2 damage to you", "two of them, both counted");
  const last = board(["Shade"], ["Forest", "City of Brass"], {with: (x) => { x.players[0].life = 1; }});
  eq(casts(last, "Shade").length, 0, "never the last life, as for a pain land");
  const before = board(["Shade"], ["Forest", "City of Brass"], {flags: {hurtTaps: false}});
  eq(words(before, casts(before, "Shade")[0]), "tapping City of Brass, Forest", "a match launched without the key offers what it did");
}
{
  /* A TALISMAN, a TREASURE, and which of them is the player's to say. */
  const s = board(["Lightning Bolt"], ["Talisman of Creativity"]);
  ok(casts(s, "Lightning Bolt").length > 0, "Talisman of Creativity casts a red spell");
  const t = board(["Faithless Looting"], ["Island", "Treasure"]);
  eq(words(t, casts(t, "Faithless Looting")[0]), "tapping Treasure (sacrificed)", "a Treasure casts Faithless Looting, its sacrifice named");
  cast(t, "Faithless Looting");
  eq([stack(t), t.zones.battlefield.map((id) => t.objects[id].card)], [["Faithless Looting"], ["Island"]], "and it is sacrificed as it is taken, the Island left");
  const both = board(["Faithless Looting"], ["Talisman of Creativity", "Treasure", "Treasure"]);
  eq(ways(both, casts(both, "Faithless Looting")[0]), ["Talisman of Creativity and 1 damage to you", "Treasure (sacrificed)"], "a life or a Treasure: asked, the cheaper first, two Treasures one way and never both");
  applyAction(both, 0, casts(both, "Faithless Looting")[0]);
  eq([both.awaiting?.kind, life(both), tapped(both)], ["choose-cost", 40, []], "nothing is paid before the answer");
  resolveAwaiting(both, [1]);
  eq([stack(both), life(both), both.zones.battlefield.length], [["Faithless Looting"], 40, 2], "the Treasure chosen: no damage, one Treasure left");
}
{
  /* MANA FIRST: a Signet, a filter land, Selvala. */
  const signet = cast(board(["Shade"], ["Island", "Dimir Signet"]), "Shade");
  eq([stack(signet), tapped(signet)], [["Shade"], ["Dimir Signet", "Island"]], "an Island through a Dimir Signet casts {1}{B}");
  const ruins = cast(board(["Twice"], ["Island", "Sunken Ruins"]), "Twice");
  eq([stack(ruins), tapped(ruins)], [["Twice"], ["Island", "Sunken Ruins"]], "an Island through Sunken Ruins makes {B}{B}");
  const selvala = board(["Colossal Dreadmaw", "Giant"], ["Selvala, Heart of the Wilds", "Forest", "Giant"]);
  eq([casts(selvala, "Giant").length, casts(selvala, "Colossal Dreadmaw").length], [1, 0], "one Forest through Selvala beside a 5-power creature makes five: the five-drop, not the six-drop");
  cast(selvala, "Giant");
  eq([stack(selvala), tapped(selvala), poolSize(selvala.players[0].manaPool)], [["Giant"], ["Forest", "Selvala, Heart of the Wilds"], 0], "taken: the Forest's {G} paid for it, and all five are spent");
}
{
  /* RESTRICTED MANA (CR 106.6): Interplanar Beacon for a planeswalker, Pillar of Origins for a creature of its type; for nothing else. */
  const beacon = board(["Mordenkainen", "Golem"], ["Interplanar Beacon", "Island", "Swamp", "Swamp", "Swamp", "Swamp", "Swamp"]);
  eq(casts(beacon, "Mordenkainen").length, 1, "{4}{U}{U} from one Island and Interplanar Beacon's {U}, through a Swamp's {1}");
  cast(beacon, "Mordenkainen", ways(beacon, casts(beacon, "Mordenkainen")[0])[0]);
  eq([stack(beacon)[0], tapped(beacon).includes("Interplanar Beacon")], ["Mordenkainen", true], "taken: the Beacon is tapped for it (its own trigger is above the spell)");
  const relic = board(["Golem"], ["Interplanar Beacon", "Swamp", "Swamp"]);
  eq([casts(relic, "Golem").length, why(relic, "Golem")], [0, "It needs {U}, and nothing you have untapped makes it."], "its colors are not counted for an artifact, and the reason says {U}");
  const chosen = (type) => ({with: (x) => { x.objects[find(x, "Pillar of Origins")].chosen = type; }});
  const pillar = board(["Drake", "Golem"], ["Pillar of Origins", "Forest"], chosen("Drake"));
  eq([casts(pillar, "Drake").length, casts(pillar, "Golem").length], [1, 0], "Pillar of Origins, Drake chosen: the Drake, not the artifact");
  cast(pillar, "Drake");
  eq([stack(pillar), tapped(pillar)], [["Drake"], ["Forest", "Pillar of Origins"]], "and it pays the {U}");
  eq(casts(board(["Drake"], ["Pillar of Origins", "Forest"], chosen("Bear")), "Drake").length, 0, "another type chosen: not");
  const pool = board(["Shade"], ["Reflecting Pool", "Swamp"]);
  eq(casts(pool, "Shade").length, 1, "Reflecting Pool beside a Swamp, as before");
}
{
  /* NEVER ITS PLAYER'S LAST LIFE, never a permanent the cost itself needs, and the cost locked before anything is sacrificed (CR 601.2f-g). */
  const low = board(["Shade"], ["Forest", "Caves of Koilos"], {with: (x) => { x.players[0].life = 1; }});
  eq(casts(low, "Shade").length, 0, "at 1 life, a pain land is not tapped for its player");
  const rite = board(["Rite"], ["Treasure"]);
  eq(casts(rite, "Rite").length, 0, "the one Treasure can't be both the mana and the artifact sacrificed");
  const affinity = board(["Counting"], ["Treasure", "Island", "Golem"]);
  eq(casts(affinity, "Counting").length, 1, "{3}{U}, two less for two artifacts: two mana");
  const two = board(["Counting"], ["Treasure", "Swamp", "Golem"]);
  cast(two, "Counting");
  eq([stack(two), tapped(two)], [["Counting"], ["Swamp"]], "the Treasure sacrificed for its {U} still counted: the cost was set first");
}
{
  /* ENCHANTED LANDS (R8): Wild Growth's {G} is mana of the tap, so its land makes two, and never pays as one. */
  const grown = (hand, field, ...a) => board(hand, field, {with: (x) => on(x, ...a)});
  const s = grown(["Shade"], ["Swamp"], "Wild Growth", "Swamp");
  eq(casts(s, "Shade").length, 1, "one Swamp with Wild Growth casts {1}{B}");
  cast(s, "Shade");
  eq([stack(s), poolSize(s.players[0].manaPool)], [["Shade"], 0], "both its mana spent");
  const spare = grown(["Lightning Bolt"], ["Mountain", "Forest", "Mountain"], "Wild Growth", "Forest");
  cast(spare, "Lightning Bolt");
  eq(tapped(spare), ["Mountain"], "for one mana the plain land is tapped, and the enchanted one kept");
  const three = grown(["Giant"], ["Forest", "Swamp", "Swamp", "Swamp", "Swamp"], "Wild Growth", "Forest");
  cast(three, "Giant", ways(three, casts(three, "Giant")[0])[0]);
  eq([stack(three), tapped(three).filter((c) => c === "Swamp").length], [["Giant"], 3], "{4}{G}: the enchanted Forest's two and three Swamps, one Swamp kept");
  const wasted = board(["Giant"], ["Forest", "Swamp", "Swamp", "Swamp", "Swamp"], {flags: BEFORE, with: (x) => on(x, "Wild Growth", "Forest")});
  cast(wasted, "Giant");
  eq([tapped(wasted).length, poolSize(wasted.players[0].manaPool)], [5, 1], "without the key: all five lands tapped, and one mana left over (the defect, kept for old matches)");
  const fertile = grown(["Golem"], ["Forest"], "Fertile Ground", "Forest");
  cast(fertile, "Golem");
  eq([stack(fertile), poolSize(fertile.players[0].manaPool)], [["Golem"], 0], "Fertile Ground's color is the one the cost needs");
}
{
  /* THE REASON (B12): mana when it is the mana, targets only when it is not. */
  eq(why(board(["Twice"], ["Swamp", "Forest", "Forest"]), "Twice"), "It needs {B}{B}, and you can make only {B} now.", "{B}{B} with one Swamp");
  eq(why(board(["Knight"], ["Scrubland", "Forest"]), "Knight"), "It costs {W}{B}, and what you have untapped can't make all of that at once.", "{W}{B} with one land that makes either");
  eq(why(board(["Chain Reaction"], ["Mountain", "Island", "Island", "Island"]), "Chain Reaction"), "It needs {R}{R}, and you can make only {R} now.", "Chain Reaction");
  eq(why(board(["Assassin's Trophy"], ["Bayou", "Island"]), "Assassin's Trophy"), "It costs {B}{G}, and what you have untapped can't make all of that at once.", "Assassin's Trophy with one source of both");
  eq(why(board(["Doom Blade"], ["Swamp", "Swamp"]), "Doom Blade"), OLD, "with its mana there and no creature to aim at, its targets");
  const altar = board(["Shade"], ["Phyrexian Altar", "Forest", "Giant"]);
  eq(why(altar, "Shade"), "It needs {B}, and nothing you have untapped makes it on its own. Phyrexian Altar can add mana too: use it first, choosing what to pay.", "a source whose cost is a choice is named, never used for its player");
}
{
  /* THE SCARLET WITCH AND {X} (R5; CR 601.2b, 601.2f, 107.3a): 2 less once the mana value, X counted in, is 4. */
  const mountains = (n) => Array.from({length: n}, () => "Mountain"), islands = (n) => Array.from({length: n}, () => "Island");
  const offered = (s, card, kicked = undefined) => [...new Set(casts(s, card).filter((a) => a.kicked === kicked).map((a) => a.x))];
  const zenith = board(["Blue Sun's Zenith"], ["The Scarlet Witch", ...islands(11)]);
  eq(offered(zenith, "Blue Sun's Zenith"), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "eleven Islands: X up to 10, not 8");
  applyAction(zenith, 0, casts(zenith, "Blue Sun's Zenith").find((a) => a.x === 10));
  eq([stack(zenith), tapped(zenith).length], [["Blue Sun's Zenith"], 11], "X = 10 taps 11, not 13");
  const storm = board(["Comet Storm"], ["The Scarlet Witch", ...mountains(12)], {theirs: ["Giant", "Shade"]});
  const nine = casts(storm, "Comet Storm").find((a) => a.x === 9 && a.kicked === 1);
  ok(nine, "Comet Storm, X = 9, kicked once");
  applyAction(storm, 0, nine);
  while (storm.awaiting) { const q = awaitingChoice(storm); resolveAwaiting(storm, Array.from({length: q.min}, (_, i) => i)); }
  eq([stack(storm), tapped(storm).length], [["Comet Storm"], 10], "X = 9 and one kick taps 10, not 12");
  const few = board(["Blue Sun's Zenith"], ["The Scarlet Witch", ...islands(3)]);
  eq(offered(few, "Blue Sun's Zenith"), [0, 1, 2], "three Islands: X = 1 is four mana value less two, X = 2 five less two");
  const old = board(["Blue Sun's Zenith"], ["The Scarlet Witch", ...islands(11)], {flags: BEFORE});
  eq(offered(old, "Blue Sun's Zenith").at(-1), 8, "a match launched without the key: X as it was");
}

{
  /* A CROWDED BOARD: whatever is offered can be taken, and what a filter pays for nothing asks for no life and no Treasure. */
  const crowded = () => board(["Blue Sun's Zenith"], ["Swamp", "Island", "Forest", "Mountain", "Caves of Koilos", "Sunken Ruins", "Talisman of Creativity", "Dimir Signet", "Treasure", "Treasure"]);
  const s = crowded(), all = casts(s, "Blue Sun's Zenith").filter((a) => a.targets[0].id === 0);
  eq(all.map((a) => a.x), [0, 1, 2, 3, 4, 5, 6, 7], "eight sources of one, and the Signet and Sunken Ruins making two for the one they take: ten mana, so X up to 7");
  for (const a of all) {
    const t = crowded();
    applyAction(t, 0, a);
    if (t.awaiting) resolveAwaiting(t, [0]);
    eq(stack(t), ["Blue Sun's Zenith"], `X = ${a.x}: offered, and taken`);
  }
  /* A source whose mana is counted (Selvala) among them, the ways asked are still there while the question is open. */
  const counted = board(["Colossal Dreadmaw"], ["Selvala, Heart of the Wilds", "Forest", "Giant", "Island", "Swamp"]);
  applyAction(counted, 0, casts(counted, "Colossal Dreadmaw")[0]);
  eq([counted.awaiting?.kind, awaitingChoice(counted).options.length > 1], ["choose-cost", true], "asked which way, with ways to pick");
  resolveAwaiting(counted, [0]);
  eq([stack(counted), tapped(counted).includes("Selvala, Heart of the Wilds")], [["Colossal Dreadmaw"], true], "and the one picked pays");
  const free = board(["Shade"], ["Forest", "Caves of Koilos", "Dimir Signet"]);
  ok(ways(free, casts(free, "Shade")[0]).every((w) => w.includes("Dimir Signet") && !w.includes("damage")), "a Dimir Signet makes the {B} for nothing: no way that hurts is asked");
}

console.log(`Priced sources, enchanted lands, reasons and X reductions PASS (${checks} checks)`);
