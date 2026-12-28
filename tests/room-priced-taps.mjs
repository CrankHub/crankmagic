/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* ROB-730 through the room, as the board sees it (CrankRoomView@1): a {1}{B} spell whose only black is Caves of Koilos, or a
 * Mana Confluence beside it, at a match with every key a real table sets (game/room/table.mjs).
 *
 * The spell is among the options with the lands untapped and nothing floating (CR 601.2g, 605.3a); its option says the damage before it
 * is taken, and its path has it as a step; with a Mana Confluence too, what to tap is asked, each way with what it costs. The match
 * replays identically. A match launched without the key offers what it did.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const TABLE = Object.fromEntries([...readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8").matchAll(/^\s+([a-z][A-Za-z]*Taps|manaSplits|xReduced): true,/gm)].map((m) => [m[1], true]));
const index = loadCardIndex(), cards = (n) => index.definition(n);
const SPELL = "Night's Whisper", CAVES = "Caves of Koilos", CONFLUENCE = "Mana Confluence";

async function table(matchId, lands, pod) {
  const storage = memoryStorage();
  const room = await startRoom({storage, matchId, cards, seed: matchId, pod: {...TABLE, ...pod,
    seats: [{seatId: "rob", deck: (i) => (i % 2 === 0 ? SPELL : lands[(i >> 1) % lands.length])}, {seatId: "maya", deck: () => "Forest"}].map(({seatId, deck}) => ({seatId, name: seatId, pilot: "human", commander: ["Colossal Dreadmaw"],
      cards: Array.from({length: 99}, (_, i) => deck(i))}))}});
  return {room, storage};
}
const view = (room) => room.view(room.waitingOn);
const act = (room, v, option) => room.act(v.seatId, {kind: "answer", actionId: randomUUID(), revision: v.revision, choiceId: v.decision.id, indices: [option.index]});
const lands = (v) => v.state.players[0].zones.Battlefield.cards.filter((c) => c.types.includes("Land"));
const has = (v, ...names) => names.every((n) => lands(v).some((c) => c.name === n));
const spell = (v) => v.decision.options.find((o) => o.act === "cast" && o.label === SPELL);
const main = (v) => v.seatId === "rob" && v.decision.kind === "priority" && lands(v).every((c) => !c.tapped) && v.decision.options.some((o) => o.act !== "pass" && o.act !== "play-land");
/* Rob plays the lands `want` names, one a turn, until `stop`. */
async function until(room, want, stop) {
  for (let n = 0; n < 500; n += 1) {
    const v = view(room);
    if (stop(v)) return v;
    const land = v.seatId === "rob" && v.decision.options.find((o) => o.act === "play-land" && want.includes(o.label) && !lands(v).some((c) => c.name === o.label));
    await act(room, v, land || v.decision.options.find((o) => o.act === "pass") || v.decision.options[0]);
  }
  throw new Error("never reached: " + JSON.stringify(lands(view(room)).map((c) => c.name)));
}
/* For a picture of the board: MANA_VIEWS=<file stem> writes the views the browser would be sent. */
const keep = (name, v) => { if (process.env.MANA_VIEWS) writeFileSync(`${process.env.MANA_VIEWS}-${name}.json`, JSON.stringify(v)); };

{
  const {room, storage} = await table("priced-one-way", ["Forest", CAVES], {});
  let v = await until(room, ["Forest", CAVES], (x) => main(x) && has(x, "Forest", CAVES) && spell(x));
  keep("one-way", v);
  const cast = spell(v), life = v.state.players[0].life;
  ok(cast, "a Forest and a Caves of Koilos untapped, nothing floating: the spell is among the options");
  eq(cast.detail, `tapping ${CAVES}, Forest, 1 damage to you`, "and says the damage");
  eq(cast.decisionPath.filter((n) => n.key === "mana-price").map((n) => n.label), ["1 damage to you"], "and so does its path, which the board reads out before Confirm");
  await act(room, v, cast);
  v = view(room);
  eq([v.state.stack.at(-1)?.name, v.state.players[0].life, lands(v).every((c) => c.tapped)], [SPELL, life - 1, true], "taken: on the stack, 1 damage, both lands tapped");
  ok((await replayMatch({storage, matchId: "priced-one-way", cards})).same, "and the match replays identically");
}
{
  const {room} = await table("priced-asked", ["Forest", CAVES, CONFLUENCE], {});
  let v = await until(room, ["Forest", CAVES, CONFLUENCE], (x) => main(x) && has(x, "Forest", CAVES, CONFLUENCE) && spell(x));
  const life = v.state.players[0].life;
  await act(room, v, spell(v));
  v = view(room);
  keep("asked", v);
  eq([v.decision.title, v.state.players[0].life, lands(v).some((c) => c.tapped)], [`${SPELL}: what to tap for it`, life, false], "two sources of black: asked, nothing tapped or paid yet");
  ok(v.decision.options.length > 1 && v.decision.options.every((o) => / and 1 (life|damage to you)$/.test(o.label)), `each way says what it costs: ${v.decision.options.map((o) => o.label).join(" / ")}`);
}
{
  const {room} = await table("priced-old", ["Forest", CAVES], {pricedTaps: false});
  const v = await until(room, ["Forest", CAVES], (x) => x.seatId === "rob" && x.decision.kind === "priority" && has(x, "Forest", CAVES) && lands(x).every((c) => !c.tapped) && x.state.phase === view(room).state.phase && x.decision.options.some((o) => o.act === "activate-mana"));
  keep("before", v);
  eq(spell(v), undefined, "a match launched without the key: not offered (the defect, kept so its answers replay)");
}
console.log(`room-priced-taps: ${checks} checks passed`);
