/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A QUESTION WITH ONE ANSWER IS NOT ASKED; ONE WITH TWO STILL IS (ROB-734, the playtest of December 28, 2026, B3 and B4;
 * game/room/one-answer.mjs, room.mjs `oneAnswer`). On a room with every beat a real table launches with:
 *
 *   1. Three triggers of one ability, all alike, go on the stack unordered (CR 603.3b); the same three in a match launched
 *      before are ordered as they were.
 *   2. Triggers that differ are ordered: two sources of the same words, and one source whose trigger reads which creature
 *      entered ("life equal to that creature's toughness").
 *   3. Alike triggers that target are not ordered, and each still asks its own target.
 *   4. "You may put a creature card from your hand onto the battlefield" with none in hand is not asked; with one it is. A
 *      library with nothing to find is still asked: its searcher is looking at it.
 *   5. "You may pay {5}" with one land is not asked; "you may pay {1}" with one untapped is.
 *   6. Combat damage a blocked creature deals two blockers is still its player's to divide (CR 510.1c).
 *   7. Selvala's draw is asked of the creature's controller only when that creature's power is the greatest.
 *   8. Reopened, the key is kept; replayed from its seed and tape, the game is the same game.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {memoryStorage} from "../game/engine/storage.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {startRoom, openRoom, basicCards} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const index = loadCardIndex();

const land = (name, ability) => {
  const {definition, problems} = compileScript({schema: "CrankCardScript@1", source: "hand", oracleText: ability.text, abilities: [ability],
    identity: {name, oracleId: `test-${name}`, types: ["Land"], subtypes: [], manaCost: "", colors: [], colorIdentity: [], power: null, toughness: null}});
  assert.ok(definition, `${name} compiles: ${problems}`);
  return definition;
};
const creature = {what: "permanent", types: ["Creature"]};
const enters = {on: "enters", who: "another", filter: creature};
const tap = (name, text, effects) => land(name, {kind: "activated", text: `{T}: ${text}`, cost: [{atom: "{T}"}], effects});
const goblins = (count, power = 1) => [{effect: "createToken", count, token: {name: "Goblin", types: ["Creature"], subtypes: ["Goblin"], colors: ["R"], power, toughness: 1}}];
const DEFS = new Map([
  ["Alarm Field", land("Alarm Field", {kind: "triggered", text: "Whenever another creature enters, you gain 1 life.", trigger: enters, effects: [{effect: "gainLife", amount: 1}]})],
  ["Echo Field", land("Echo Field", {kind: "triggered", text: "Whenever another creature enters, you gain life equal to that creature's toughness.", trigger: enters,
    effects: [{effect: "gainLife", amount: {toughnessOf: "that card"}}]})],
  ["Dart Field", land("Dart Field", {kind: "triggered", text: "Whenever another creature enters, this land deals 1 damage to target player.", trigger: enters,
    targets: [{what: "player"}], effects: [{effect: "dealDamage", amount: 1, who: {target: 0}}]})],
  ["Goblin Den", tap("Goblin Den", "Create three 1/1 red Goblin creature tokens.", goblins(3))],
  ["Trove", tap("Trove", "You may put a creature card from your hand onto the battlefield.", [{effect: "chooseCard", zone: "hand", selector: {types: ["Creature"]}, to: "battlefield", upTo: true}])],
  ["Atlas", tap("Atlas", "Search your library for a creature card, put it into your hand, then shuffle.", [{effect: "chooseCard", zone: "library", selector: {types: ["Creature"]}, to: "hand", shuffle: true}])],
  ["Dear Toll", tap("Dear Toll", "You may pay {5}. If you do, draw a card.", [{effect: "unlessPays", who: "you", amount: 5, ifPaid: true, effects: [{effect: "draw", count: 1}]}])],
  ["Toll", tap("Toll", "You may pay {1}. If you do, draw a card.", [{effect: "unlessPays", who: "you", amount: 1, ifPaid: true, effects: [{effect: "draw", count: 1}]}])],
  ["Pup", {types: ["Creature"], subtypes: ["Wolf"], power: 1, toughness: 1, manaCost: "{9}"}],
  ["Brute", {types: ["Creature"], power: 9, toughness: 9, manaCost: "{G}", colors: ["G"]}],
  ["Runt", {types: ["Creature"], power: 1, toughness: 1, manaCost: "{G}", colors: ["G"]}],
  ["Rob General", {types: ["Creature"], supertypes: ["Legendary"], power: 2, toughness: 2, manaCost: "{9}{R}"}],
  ["Maya General", {types: ["Creature"], supertypes: ["Legendary"], power: 2, toughness: 2, manaCost: "{9}{G}"}],
]);
const cards = (name) => basicCards(name) ?? (DEFS.has(name) ? structuredClone(DEFS.get(name)) : index.definition(name) ?? null);
/* The beats a new table launches with (game/room/table.mjs), and the same without this one. */
const BEFORE = {passEmpty: true, endWhenNoPerson: true, resolveAll: true, passAfterCast: true, endAsks: true, untapMana: true, pooledTaps: true,
  xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true, drawBeat: true, blocksNone: true, passStack: true, yieldTurn: true,
  landAnyStep: true, takeBackLand: true, askAimed: true, houseRules: {undoLastPlay: true}, keepStepMana: true, stepBack: true, backOutHolds: true, answerBack: true};
const TABLE = {...BEFORE, oneAnswer: true};

/* Rob's deck is `robs` over and over, Maya's `mayas`; both are people. */
const deck = (who, list) => ({commander: [`${who} General`], cards: Array.from({length: 60}, (_, i) => list[i % list.length])});
async function table(matchId, robs, {pod = TABLE, mayas = ["Forest"], seed = matchId} = {}) {
  const storage = memoryStorage();
  const room = await startRoom({storage, matchId, cards, seed, pod: {...pod, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", ...deck("Rob", robs)}, {seatId: "maya", name: "Maya", pilot: "human", ...deck("Maya", mayas)}]}});
  return {storage, room, matchId};
}
const view = (room) => (room.waitingOn ? room.view(room.waitingOn) : null);
const send = (room, v, answer) => room.act(v.seatId, {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id, ...answer});
const field = (v, seat) => v.state.players[seat].zones.Battlefield.cards;
const has = (v, seat, name) => field(v, seat).some((c) => c.name === name);
const kind = (d) => String(d.id).split(":")[0];
/* The least there is to say to a question that is not the one under test. */
const least = (d) => (d.kind === "priority" ? {indices: [d.options.find((o) => o.act === "pass").index]}
  : d.mode === "order" ? {indices: d.options.map((o) => o.index)}
  : d.mode === "damage" ? {amounts: d.options.map((_, i) => (i ? 0 : d.total))}
  : d.mode === "many" ? {indices: d.options.slice(0, d.min).map((o) => o.index)} : {indices: d.options.length ? [d.options[0].index] : []});
/* Play until `stop(v)`: `does(v)` answers when it has an answer, and otherwise the least. What was asked is kept. */
async function play(t, stop, does = () => undefined) {
  const asked = [];
  for (let n = 0; n < 1500; n += 1) {
    const v = view(t.room);
    if (!v) throw new Error("the game ended first");
    if (stop(v)) return {v, asked};
    asked.push(`${v.seatId}:${kind(v.decision)}`);
    await send(t.room, v, does(v) ?? least(v.decision));
  }
  throw new Error("the game did not get there");
}
const pick = (o) => (o ? {indices: [o.index]} : undefined);
/* Rob lays each land he wants, one a turn. */
const lays = (wants, seat = 0, id = "rob") => (v) => (v.seatId === id && v.decision.kind === "priority" && v.state.turnPlayerId === seat
  ? pick(v.decision.options.find((o) => o.act === "play-land" && wants.includes(o.label) && !has(v, seat, o.label))) : undefined);
const ready = (wants) => (v) => v.seatId === "rob" && v.decision.kind === "priority" && v.state.turnPlayerId === 0 && !v.state.stack.length
  && /^MAIN/.test(v.state.phase) && wants.every((w) => has(v, 0, w)) && v.decision.options.some((o) => o.act === "activate" && o.label === wants.at(-1));
/* Tap the last of `wants` and play until its effect is done and Rob or Maya is at a free priority again; everything asked on the way. */
async function tapped(t, wants, before = () => undefined) {
  const {v} = await play(t, ready(wants), (x) => before(x) ?? lays(wants)(x));
  await send(t.room, v, pick(v.decision.options.find((o) => o.act === "activate" && o.label === wants.at(-1))));
  const life = v.state.players.map((p) => p.life);
  const done = await play(t, (x) => x.decision.kind === "priority" && !x.state.stack.length);
  return {...done, life, gained: done.v.state.players.map((p, i) => p.life - life[i])};
}
const count = (asked, what) => asked.filter((a) => a === what).length;

/* ---- 1. alike, and 8. kept and replayed ---- */
{
  const t = await table("alike", ["Alarm Field", "Goblin Den"]);
  await play(t, (v) => has(v, 0, "Alarm Field"), lays(["Alarm Field", "Goblin Den"]));
  t.room = await openRoom({storage: t.storage, matchId: t.matchId, cards});
  const {asked, gained} = await tapped(t, ["Alarm Field", "Goblin Den"]);
  eq([count(asked, "rob:order-triggers"), gained[0]], [0, 3], "1. three triggers all alike are not ordered, and all three resolve");
  ok((await replayMatch({storage: t.storage, matchId: t.matchId, cards})).same, "8. reopened, then replayed from its seed and tape: the same game");
  const old = await table("alike-before", ["Alarm Field", "Goblin Den"], {pod: BEFORE});
  const was = await tapped(old, ["Alarm Field", "Goblin Den"]);
  eq([count(was.asked, "rob:order-triggers"), was.gained[0]], [1, 3], "without the key (a match launched before) they are ordered as they were, to the same end");
}
/* ---- 2. different ---- */
{
  const two = await tapped(await table("two-sources", ["Alarm Field", "Echo Field", "Goblin Den"]), ["Alarm Field", "Echo Field", "Goblin Den"]);
  eq(count(two.asked, "rob:order-triggers"), 1, "2. triggers of two abilities are ordered, asked once");
  const reads = await tapped(await table("reads-cause", ["Echo Field", "Goblin Den"]), ["Echo Field", "Goblin Den"]);
  eq(count(reads.asked, "rob:order-triggers"), 1, "one ability that reads which creature entered is ordered: three Goblins, three triggers that are not the same");
}
/* ---- 3. alike, with targets ---- */
{
  const {asked, gained} = await tapped(await table("darts", ["Dart Field", "Goblin Den"]), ["Dart Field", "Goblin Den"]);
  eq([count(asked, "rob:order-triggers"), count(asked, "rob:trigger-targets")], [0, 3], "3. alike triggers that target are not ordered, and each of the three asks its own target");
  eq(gained[0] + gained[1], -3, "and each deals its damage");
}
/* ---- 4. nothing in hand ---- */
{
  const none = await tapped(await table("trove-none", ["Trove", "Forest"]), ["Trove"]);
  eq(count(none.asked, "rob:chooseCard"), 0, "4. a creature card from a hand with none: not asked");
  const some = await tapped(await table("trove-some", ["Trove", "Pup"]), ["Trove"]);
  eq(count(some.asked, "rob:chooseCard"), 1, "with one in hand: asked, and none is still an answer");
  ok(!none.v.history.some((l) => /no creature|creature card|in hand/i.test(l.text)), "and the history does not tell the table what was not in his hand");
  const library = await tapped(await table("atlas", ["Atlas", "Forest"]), ["Atlas"]);
  eq(count(library.asked, "rob:chooseCard"), 1, "a library with nothing to find is still asked: he is looking at it (CR 701.23a)");
}
/* ---- 5. a cost nobody could pay ---- */
{
  const dear = await tapped(await table("dear-toll", ["Dear Toll", "Forest"]), ["Dear Toll"]);
  eq(count(dear.asked, "rob:unless"), 0, "5. pay {5} with no such mana: not asked, not paid");
  const toll = await tapped(await table("toll", ["Forest", "Toll"]), ["Forest", "Toll"]);
  eq(count(toll.asked, "rob:unless"), 1, "pay {1} with a Forest untapped: asked, his to pay or not");
}
/* ---- 6. damage among blockers ---- */
{
  const t = await table("damage", ["Brute", "Forest"], {mayas: ["Runt", "Forest"]});
  const casts = (id, seat, name, most) => (v) => (v.seatId === id && v.decision.kind === "priority" && v.state.turnPlayerId === seat
    ? pick(v.decision.options.find((o) => o.act === "play-land") ?? (field(v, seat).filter((c) => c.name === name).length < most ? v.decision.options.find((o) => o.act === "cast" && o.label === name) : undefined)) : undefined);
  const {v} = await play(t, (x) => x.decision.mode === "damage", (x) => {
    const d = x.decision;
    if (kind(d) === "declare-attackers" && x.seatId === "rob" && field(x, 1).filter((c) => c.name === "Runt").length >= 2) return {indices: [d.options[0].index]};
    if (kind(d) === "declare-attackers") return {indices: []};
    if (kind(d) === "declare-blockers") return {indices: d.options.map((o) => o.index)};
    return casts("rob", 0, "Brute", 1)(x) ?? casts("maya", 1, "Runt", 2)(x);
  });
  eq([v.seatId, v.decision.total, v.decision.options.map((o) => o.lethal)], ["rob", 9, [1, 1]], "6. nine damage at two 1/1 blockers: still asked, any division his to make (CR 510.1c)");
}
/* ---- 7. Selvala ---- */
{
  /* Rob's Selvala stands; Maya's creature enters under her. */
  const selvala = "Selvala, Heart of the Wilds";
  const draws = async (name) => {
    const t = await table(`selvala-${name}`, [selvala, "Forest", "Forest"], {mayas: [name, "Forest", "Forest"]});
    const {asked} = await play(t, (v) => has(v, 1, name) && v.decision.kind === "priority" && !v.state.stack.length, (v) => {
      const seat = v.seatId === "rob" ? 0 : 1;
      if (v.decision.kind !== "priority" || v.state.turnPlayerId !== seat) return undefined;
      const o = v.decision.options;
      return pick(o.find((x) => x.act === "play-land") ?? o.find((x) => x.act === "cast" && (seat === 0 ? x.label === selvala && !has(v, 0, selvala) : x.label === name && has(v, 0, selvala))));
    });
    return count(asked, "maya:modal");
  };
  eq(await draws("Brute"), 1, "7. a 9/9 beside another player's Selvala: its controller is asked whether to draw");
  eq(await draws("Runt"), 0, "a 1/1, which could draw nothing, is not asked about");
}
console.log(`room-one-answer: ${checks} checks passed -- identical triggers unordered, nothing in hand and a cost nobody could pay not asked; different triggers, a library, a payable cost, damage and a real draw asked as ever; kept on reopening, the same game replayed, and asked as before in a match launched before.`);
