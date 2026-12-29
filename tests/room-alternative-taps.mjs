/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* ROB-762 through the room, as the board sees it: Mulldrifter with three Islands untapped, and Winnowing with lands and creatures
 * untapped, in a match with every key a real table sets (game/room/table.mjs).
 *
 * Each is among the options, saying how it is cast; the convoked one asks which creatures, then what to tap if there is more than one
 * way; and the match replays identically. A match launched without the keys offers what it did, and replays too.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const TABLE = Object.fromEntries([...readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8").matchAll(/^\s+([a-z][A-Za-z]*Taps|manaSplits|xReduced): true,/gm)].map((m) => [m[1], true]));
const index = loadCardIndex();
const PAL = {name: "White Pal", types: ["Creature"], subtypes: ["Bear"], manaCost: "{W}", colors: ["W"], power: 2, toughness: 2};
const cards = (n) => (n === "White Pal" ? PAL : index.definition(n));

async function table(matchId, deck, pod = {}) {
  const storage = memoryStorage();
  const room = await startRoom({storage, matchId, cards, seed: matchId, pod: {...TABLE, ...pod,
    seats: [{seatId: "rob", cards: Array.from({length: 99}, (_, i) => deck[i % deck.length])}, {seatId: "maya", cards: Array(99).fill("Forest")}].map((s) => ({...s, name: s.seatId, pilot: "human", commander: ["Colossal Dreadmaw"]}))}});
  return {room, storage, same: async () => (await replayMatch({storage, matchId, cards})).same};
}
const view = (room) => room.view(room.waitingOn);
const act = (room, v, ...indices) => room.act(v.seatId, {kind: "answer", actionId: randomUUID(), revision: v.revision, choiceId: v.decision.id, indices});
const field = (v, name) => v.state.players[0].zones.Battlefield.cards.filter((c) => c.name === name);
const casts = (v, card) => v.decision.options.filter((o) => o.act === "cast" && o.label === card);
/* Rob plays a land a turn and his White Pals, never `card`, until his main phase with this much untapped. */
async function until(room, card, lands, pals = 0) {
  for (let n = 0; n < 900; n += 1) {
    const v = view(room), mine = v.seatId === "rob" && v.decision.kind === "priority";
    const count = (name) => field(v, name).filter((c) => !c.tapped).length;
    if (mine && v.state.players[0].zones.Hand.cards.some((c) => c.name === card) && v.decision.options.some((o) => o.act === "activate-mana") && v.state.turnPlayerId === 0 && ["MAIN1", "MAIN2"].includes(v.state.phase)
      && count("Island") + count("Plains") === lands && count("White Pal") >= pals) return v;
    const have = field(v, "Island").length + field(v, "Plains").length;
    const land = mine && have < lands && v.decision.options.find((o) => o.act === "play-land");
    const pal = mine && field(v, "White Pal").length < pals && casts(v, "White Pal")[0];
    const next = land || pal || v.decision.options.find((o) => o.act === "pass");
    await act(room, v, ...(next ? [next.index] : v.decision.options.slice(0, Math.max(1, v.decision.min ?? 1)).map((o) => o.index)));
  }
  throw new Error("never reached");
}
{
  const {room, same} = await table("alt-evoke", ["Mulldrifter", "Island"]);
  let v = await until(room, "Mulldrifter", 3);
  const offers = casts(v, "Mulldrifter");
  ok(offers.length > 0 && offers.every((o) => o.detail === "evoke for {2}{U} · tapping Island, Island, Island"), `three Islands untapped: Mulldrifter is among the options, evoked, saying what it taps: ${offers.map((o) => o.detail)}`);
  await act(room, v, offers[0].index);
  v = view(room);
  eq([v.state.stack.at(-1)?.name, field(v, "Island").every((c) => c.tapped)], ["Mulldrifter", true], "taken: on the stack, the three tapped");
  ok(await same(), "and the match replays identically");
}
{
  const {room, same} = await table("alt-convoke", ["Winnowing", "Plains", "White Pal", "Plains"]);
  let v = await until(room, "Winnowing", 4, 2);
  const offers = casts(v, "Winnowing"), pals = field(v, "White Pal").filter((c) => !c.tapped).length;
  ok(offers.length > 0 && offers.every((o) => /convoking, tapping creatures you choose/.test(o.detail)), "four Plains and two creatures: Winnowing is among the options, convoked");
  ok(offers[0].decisionPath.some((n) => n.key === "cost:convoke-rest"), "and its path says sources are tapped for the rest");
  await act(room, v, offers[0].index);
  v = view(room);
  eq([v.decision.title, v.decision.options.length, field(v, "Plains").some((c) => c.tapped)], ["Winnowing: tap creatures to convoke it", pals, false], "which creatures: asked, nothing tapped yet");
  await assert.rejects(act(room, v, 0), /cannot pay for Winnowing.*Pick more creatures/s); checks += 1;
  v = view(room);
  eq([v.state.stack.length, field(v, "Plains").some((c) => c.tapped), field(v, "White Pal").some((c) => c.tapped)], [0, false, false], "one is too few: refused, saying so, nothing tapped");
  if (v.decision.kind === "priority") { await act(room, v, casts(v, "Winnowing")[0].index); v = view(room); }
  await act(room, v, 0, 1);
  v = view(room);
  eq([v.state.stack.at(-1)?.name, field(v, "Plains").filter((c) => c.tapped).length, field(v, "White Pal").filter((c) => c.tapped).length], ["Winnowing", 4, 2], "two picked: cast, the four Plains tapped for the rest");
  ok(await same(), "and the match replays identically");
}
for (const [card, deck, lands, pals] of [["Mulldrifter", ["Mulldrifter", "Island"], 3, 0], ["Winnowing", ["Winnowing", "Plains", "White Pal", "Plains"], 4, 2]]) {
  const {room, same} = await table(`alt-old-${card}`, deck, {alternativeTaps: false, convokeTaps: false});
  eq(casts(await until(room, card, lands, pals), card), [], `a match launched without the keys: ${card} is not offered (the fault, kept so its answers replay)`);
  ok(await same(), "and it replays identically");
}
console.log(`room-alternative-taps: ${checks} checks passed`);
