/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF ROB'S NINE DECKS, 2026-12-28, LANE B (ROB-728): the four of his eight missing cards expected to need something
 * new -- Herd Heirloom, On Wings of Gold, My Precious // Allure of Power, Deification. Each is a definition every table plays,
 * written by hand, with its scenarios run here under its own name; then the edges of the one rule built for them, Deification's
 * "all but one of those counters", and of the planeswalker type chosen as it enters.
 * The lane's note: docs/engine/card-load-rob-decks-2026-12-28/cards-b.md.
 */
import assert from "node:assert/strict";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {createState, addObject} from "../game/engine/state/index.mjs";
import {planeswalkerTypesFor} from "../game/engine/script/effects/asking.mjs";
import {damagePermanent} from "../game/engine/script/effects/resources.mjs";
import {PLANESWALKER_TYPES} from "../game/engine/keywords/planeswalker-types.mjs";
import {nameFor} from "../game/engine/pilots/naming.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const NAMES = ["Deification", "Herd Heirloom", "My Precious // Allure of Power", "On Wings of Gold"];
const cards = loadCardIndex();
eq(NAMES.filter((name) => cards.resolve(name)?.playable !== true), [], "each is a definition the engine plays");
eq(NAMES.filter((name) => !tableDefinition(name)), [], "and one every table plays (stale until `node game/tools/engine-definitions.mjs --write`)");

/* ---- each card's scenarios ---- */
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => NAMES.includes(f.card));
eq(files.map((f) => f.card).sort(), NAMES, "each has its scenarios");
for (const file of files) for (const scenario of file.scenarios) { runScenario(scenario, cards.definition, file.fixtures ?? {}); checks += 1; }

/* ---- "All but one of those counters" (CR 614.1a, 120.3c, 306.8) ---- */
const table = () => createState({matchId: "m", seed: "b", players: [{name: "Rob"}, {name: "Maya"}]});
const put = (s, {counters, ...o}, seat, zone = "battlefield") => {
  const id = addObject(s, {...o, owner: seat, controller: seat}, zone, zone === "battlefield" ? null : seat);
  if (counters) s.objects[id].counters = {...counters};
  return id;
};
const walker = (type, loyalty) => ({card: type, types: ["Planeswalker"], subtypes: [type], counters: {loyalty}});
const BEAR = {card: "Bear", types: ["Creature"], subtypes: ["Bear"], power: 2, toughness: 2};
const deify = (s, seat, type) => { const id = put(s, {...cards.definition("Deification"), card: "Deification"}, seat); s.objects[id].chosen = type; return id; };
/* The hits, one after another: the loyalty left, and the counter events said. */
const hit = (s, id, ...amounts) => { const events = []; for (const n of amounts) damagePermanent(s, id, n, events); return [s.objects[id].counters.loyalty, events.map((e) => [e.data.fields.oldValue, e.data.fields.newValue])]; };
{
  const s = table(); deify(s, 0, "Jace"); put(s, BEAR, 0);
  eq(hit(s, put(s, walker("Jace", 4), 0), 2, 9, 1), [1, [[4, 2], [2, 1]]], "2 of 4 as it is, then all but one, then a hit that removes none and says none");
  eq(hit(s, put(s, walker("Chandra", 4), 0), 9), [0, [[4, 0]]], "not the chosen type");
  eq(hit(s, put(s, walker("Jace", 4), 1), 9), [0, [[4, 0]]], "not one its controller controls");
}
{
  const s = table(); deify(s, 0, "Jace"); deify(s, 0, "Jace"); put(s, BEAR, 0);
  eq([hit(s, put(s, walker("Jace", 3), 0), 5), s.awaiting ?? null], [[1, [[3, 1]]], null], "two Deifications: one counter left, and nobody asked for an order");
}
{
  const s = table(); deify(s, 0, "Jace"); put(s, BEAR, 1);
  eq(hit(s, put(s, walker("Jace", 3), 0), 3)[0], 0, "Maya's creature is not one Rob controls");
}

/* ---- the planeswalker type chosen (CR 205.3j) ---- */
{
  const s = table();
  put(s, walker("Teferi", 4), 0, "library"); put(s, walker("Jace", 3), 0); put(s, walker("Liliana", 3), 1, "library");
  const types = planeswalkerTypesFor(s, 0);
  eq(types.slice(0, 2), ["Jace", "Teferi"], "Rob's own first, his library's too: he knows his deck");
  eq([...types].sort(), [...PLANESWALKER_TYPES].sort(), "and every type there is, once each");
  eq(types.slice(2), PLANESWALKER_TYPES.filter((t) => !["Jace", "Teferi"].includes(t)), "Maya's Liliana is given away by nothing: the rest stand in the list's own order");
}
{
  /* An AI seat names the type most of its planeswalkers are. */
  const facts = (name) => ({types: ["Planeswalker"], subtypes: [name.split(",")[0].split(" ")[0]]});
  const options = PLANESWALKER_TYPES.map((label, index) => ({index, label}));
  const named = nameFor({players: [{playerId: 0, zones: {}}]}, 0, {id: "entering-choose:5", options}, ["Chandra, A", "Jace, B", "Jace, C"], facts);
  eq(PLANESWALKER_TYPES[named], "Jace", "two Jaces to one Chandra");
}

/* ---- the schema ---- */
{
  const script = (change, watches) => ({...structuredClone(cards.resolve("Deification").script ?? {}), schema: "CrankCardScript@1", identity: {name: "T", oracleId: "t", types: ["Enchantment"]}, abilities: [{kind: "replacement", text: "t", watches, change}]});
  const filter = {what: "permanent", types: ["Planeswalker"], controller: "you"};
  ok(validateScript(script({allButOne: true}, {event: "loyalty-loss", filter})).valid, "all but one, over a loyalty loss");
  for (const [change, watches] of [[{allButOne: 2}, {event: "loyalty-loss", filter}], [{allButOne: true}, {event: "damage"}], [{allButOne: true}, {event: "loyalty-loss"}], [{prevent: true}, {event: "loyalty-loss", filter}]])
    ok(!validateScript(script(change, watches)).valid, `refused: ${JSON.stringify({change, watches})}`);
}

console.log(`engine-rob-decks-load-1228-b: ${checks} checks passed`);
