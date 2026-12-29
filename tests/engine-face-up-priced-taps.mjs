/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A PERMANENT TURNED FACE UP WITH A SOURCE THAT ASKS A PRICE (`pricedTaps`; ROB-746, four seeded games, 2026-12-28).
 *
 * Turning a manifested card face up is offered, and its ways to tap are asked, with every source its player could use: a Treasure,
 * a pain land, a Signet paid for first (CR 116.2b, 601.2g, 605.3a). Such a way says which ability makes its mana, since that is none
 * of the source's plain {T} outputs. The turn-up looked for it among those anyway, and the game stopped: "Cannot read properties of
 * undefined (reading 'abilityId')". Every state here is a player's: a card really manifested, permanents untapped, nothing
 * floating, the flags a table sets for a new match (game/room/table.mjs).
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {legalActions, applyAction} from "../game/engine/rules/actions.mjs";
import {awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {runEffect} from "../game/engine/script/effects/index.mjs";
import {poolSize} from "../game/engine/rules/mana.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const TABLE = Object.fromEntries([...readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8").matchAll(/^\s+([a-z][A-Za-z]*Taps|manaSplits|xReduced): true,/gm)].map((m) => [m[1], true]));
ok(TABLE.pricedTaps && TABLE.abilityTaps && TABLE.pooledTaps, "a table's new match taps for a turn-up, with sources that ask a price");

const index = loadCardIndex();
const hidden = (manaCost) => ({types: ["Creature"], manaCost, colors: [], power: 6, toughness: 6});
const FIX = {"Secret Ox": hidden("{1}{B}"), "Secret Twin": hidden("{B}{B}"), "Secret Giant": hidden("{4}{G}"), Brute: {types: ["Creature"], manaCost: "{4}{G}", colors: ["G"], power: 5, toughness: 5},
  Treasure: {types: ["Artifact"], subtypes: ["Treasure"], abilities: [{id: "a0", kind: "mana", tapSelf: true, sacrificeSelf: true, anyColor: true, text: "{T}, Sacrifice this artifact: Add one mana of any color."}]}};
/* Seat 0 manifests `card`, with `field` untapped beside it. */
function manifested(card, field, flags = {}) {
  const {state: s} = runScenario({name: "face-up", ...TABLE, ...flags, library: [card], setup: [{seat: 0, zone: "battlefield", cards: field}], steps: []}, index.definition, FIX);
  runEffect(s, {effect: "manifest", who: [0]}, {controller: 0, source: null});
  const id = s.zones.battlefield.find((o) => s.objects[o].faceDown === true);
  eq(s.objects[id].faceDownCard.card, card, `${card} is face down`);
  return {s, id};
}
const offer = (s) => legalActions(s, 0).find((a) => a.kind === "turn-face-up");
const named = (s, among) => among.map((o) => s.objects[o].card).sort();
const after = ({s, id}) => ({up: s.objects[id].faceDown === undefined ? s.objects[id].card : null, tapped: named(s, s.zones.battlefield.filter((o) => s.objects[o].tapped)),
  left: named(s, s.zones.battlefield.filter((o) => o !== id)), life: s.players[0].life, pool: poolSize(s.players[0].manaPool), priority: s.priorityPlayer});

/* ---- one way to tap: taken at once ---- */
for (const [why, card, field, want] of [
  ["a Treasure, sacrificed for the {B}", "Secret Ox", ["Forest", "Treasure"], {tapped: ["Forest"], left: ["Forest"], life: 40}],
  ["a Caves of Koilos, its 1 damage dealt", "Secret Ox", ["Forest", "Caves of Koilos"], {tapped: ["Caves of Koilos", "Forest"], left: ["Caves of Koilos", "Forest"], life: 39}],
  ["an Island through a Dimir Signet", "Secret Ox", ["Island", "Dimir Signet"], {tapped: ["Dimir Signet", "Island"], left: ["Dimir Signet", "Island"], life: 40}],
  ["an Island through Sunken Ruins, for {B}{B}", "Secret Twin", ["Island", "Sunken Ruins"], {tapped: ["Island", "Sunken Ruins"], left: ["Island", "Sunken Ruins"], life: 40}],
  ["a Forest through Selvala, her mana split among colors", "Secret Giant", ["Selvala, Heart of the Wilds", "Forest", "Brute"], {tapped: ["Forest", "Selvala, Heart of the Wilds"], left: ["Brute", "Forest", "Selvala, Heart of the Wilds"], life: 40}],
  ["two Swamps, which ask nothing", "Secret Ox", ["Swamp", "Swamp"], {tapped: ["Swamp", "Swamp"], left: ["Swamp", "Swamp"], life: 40}],
]) {
  const m = manifested(card, field), up = offer(m.s);
  ok(up?.autoTap === true, `${why}: offered from untapped sources`);
  applyAction(m.s, 0, up);
  eq(m.s.awaiting ?? null, null, `${why}: one way, so nothing is asked`);
  eq(after(m), {up: card, ...want, pool: 0, priority: 0}, `${why}: turned face up, exactly its cost paid`);
}

/* ---- more than one way: its player says which, and that one is what is tapped ---- */
{
  const ask = () => { const m = manifested("Secret Ox", ["Forest", "Caves of Koilos", "Treasure"]); applyAction(m.s, 0, offer(m.s)); return m; };
  const labels = awaitingChoice(ask().s).options.map((o) => o.label);
  eq([...labels].sort(), ["Caves of Koilos, Forest and 1 damage to you", "Caves of Koilos, Treasure (sacrificed)", "Forest, Treasure (sacrificed)"],
    "1 damage, or the Treasure beside the Forest or the Caves' {C}, which asks nothing: each asked, saying its price");
  const taken = (label) => { const m = ask(); eq([after(m).tapped, after(m).life], [[], 40], "nothing is paid before the answer"); resolveAwaiting(m.s, [labels.indexOf(label)]); return after(m); };
  eq(taken("Forest, Treasure (sacrificed)"), {up: "Secret Ox", tapped: ["Forest"], left: ["Caves of Koilos", "Forest"], life: 40, pool: 0, priority: 0}, "the Treasure chosen: sacrificed, no damage");
  eq(taken("Caves of Koilos, Forest and 1 damage to you"), {up: "Secret Ox", tapped: ["Caves of Koilos", "Forest"], left: ["Caves of Koilos", "Forest", "Treasure"], life: 39, pool: 0, priority: 0}, "the Caves chosen: 1 damage, the Treasure kept");
}

/* ---- a match launched without the key: as it was ---- */
{
  const m = manifested("Secret Ox", ["Forest", "Treasure"], {pricedTaps: false, hurtTaps: false});
  eq(offer(m.s), undefined, "without the key a Treasure is not counted, and the turn-up is not offered");
}

console.log(`engine-face-up-priced-taps: ${checks} checks passed`);
