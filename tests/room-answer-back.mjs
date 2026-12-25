/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* Rob, 2026-12-17: "provide a cancel option for when the legend rule requires discarding a legendary (typically due to copy
 * trigger) that allows the user to back up to the prior choice that determined whether or not the legend copy occurred, if
 * legal (e.g. with Inalla, back to when I selected to pay 1, I could go back and choose not to pay 1)".
 *
 * Through the room as the board sees it (CrankRoomView@1; game/room/answer-back.mjs), with Inalla in the command zone and
 * Naban, Dean of Iteration (a legendary Wizard) cast from the hand:
 *   - "Pay {1}" makes a token copy, and the legend rule asks Rob which Naban to keep; its Cancel says it goes back to
 *     "Inalla, Archmage Ritualist: pay {1}?" (`cancel.way` "rewind");
 *   - Cancel puts the game back at that question, one Naban, the {1} unpaid, said in the history; "Don't pay" then leaves the
 *     game exactly as "Don't pay" the first time does (the fingerprint's hash);
 *   - paying again asks the legend rule again, which may go back again; keeping one closes the window;
 *   - another seat can't cancel it, a stale question is 409, a tampered copy is refused (422);
 *   - kept across a reopened room (under its own key), and every table replays from its tape;
 *   - a match launched without the rule keeps the legend rule uncancelable (CR 704.5j), saying why.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {memoryStorage} from "../game/engine/storage.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {startRoom, openRoom, basicCards, RoomError} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {beforeAnswer, observeAnswer, mayAnswerBack} from "../game/room/answer-back.mjs";
import {hashState} from "../game/engine/journal.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const ok = (c, m) => { assert.ok(c, m); checks += 1; };

const index = loadCardIndex();
const cards = (n) => index.definition(n) ?? basicCards(n);
const INALLA = "Inalla, Archmage Ritualist", NABAN = "Naban, Dean of Iteration";
for (const name of [INALLA, NABAN]) ok(index.definition(name), `${name} is a card the table plays`);
const PAY = `${INALLA}: pay {1}?`;
/* The beats a new table launches with (game/room/table.mjs), the legend rule's way back among them. */
const TABLE = {passEmpty: true, endWhenNoPerson: true, resolveAll: true, passAfterCast: true, endAsks: true, untapMana: true, pooledTaps: true,
  xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true, drawBeat: true, blocksNone: true,
  landAnyStep: true, takeBackLand: true, askAimed: true, houseRules: {undoLastPlay: true}, keepStepMana: true, stepBack: true, backOutHolds: true,
  answerBack: true};
const BEFORE = Object.fromEntries(Object.entries(TABLE).filter(([k]) => k !== "answerBack"));

async function table(matchId, pod = TABLE) {
  const storage = memoryStorage();
  const room = await startRoom({storage, matchId, cards, seed: "legend", pod: {...pod, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", commander: [INALLA], cards: Array.from({length: 99}, (_, i) => (i % 2 === 0 ? NABAN : "Island"))},
    {seatId: "maya", name: "Maya", pilot: "house", commander: [INALLA], cards: Array.from({length: 99}, () => "Forest")}]}});
  return {room, storage, matchId};
}
const view = (room) => room.view(room.waitingOn);
const act = (room, v, option) => room.act(v.seatId, {kind: "answer", actionId: randomUUID(), revision: v.revision, choiceId: v.decision.id, indices: [option.index]});
const nabans = (v) => v.state.players[0].zones.Battlefield.cards.filter((c) => c.name === NABAN).length;
const tappedLands = (v) => v.state.players[0].zones.Battlefield.cards.filter((c) => c.types.includes("Land") && c.tapped).length;
/* Rob plays a land when he can, casts Naban with three lands out, and passes otherwise, until Inalla asks him to pay. */
async function toPay(room) {
  for (let n = 0; n < 400; n += 1) {
    const v = view(room);
    if (v.decision.title === PAY) return v;
    const o = v.decision.options;
    const lands = v.state.players[0].zones.Battlefield.cards.filter((c) => c.types.includes("Land")).length;
    await act(room, v, (v.seatId === "rob" && (o.find((x) => x.act === "play-land") || (lands >= 3 && o.find((x) => x.act === "cast" && x.label.includes(NABAN)))))
      || o.find((x) => x.act === "pass") || o[0]);
  }
  throw new Error("Inalla never asked");
}
const choose = (room, v, words) => act(room, v, v.decision.options.find((o) => o.label === words));
async function refusedWith(promise, status) {
  try {await promise;} catch (error) {ok(error instanceof RoomError, "refused as the room's own error"); eq(error.status, status, `refused ${status}`); return error.message;}
  throw new Error("expected a refusal");
}
const replays = async ({storage, matchId}) => (await replayMatch({storage, matchId, cards})).same;
const isLegend = (v) => String(v.decision.id).startsWith("legend-rule:");

/* The game "Don't pay" the first time leaves: what going back and declining must match. */
/* The same match id: it is part of the game, so the two games differ in nothing else. */
const declined = await table("legend-back");
let d = await toPay(declined.room);
await choose(declined.room, d, "Don't pay");
const declinedHash = declined.room.fingerprint().hash;
eq(nabans(view(declined.room)), 1, "declined: one Naban, no copy");

{
  const t = await table("legend-back");
  let v = await toPay(t.room);
  const lands = tappedLands(v);
  await choose(t.room, v, "Pay {1}");
  v = view(t.room);
  ok(v.seatId === "rob" && isLegend(v), "Pay {1}: the copy enters and the legend rule asks Rob which Naban to keep");
  eq(nabans(v), 2, "two Nabans on the battlefield");
  eq(tappedLands(v), lands + 1, "the {1} paid, a land tapped");
  eq(v.decision.cancel, {way: "rewind", to: PAY}, "its Cancel goes back to Inalla's question, by its words");
  await refusedWith(t.room.cancel("maya", {choiceId: v.decision.id}), 409);
  await refusedWith(t.room.cancel("rob", {choiceId: "legend-rule:stale"}), 409);

  /* Kept across a reopened room: the copy under its own key. */
  t.room = await openRoom({storage: t.storage, matchId: t.matchId, cards});
  v = view(t.room);
  eq(v.decision.cancel, {way: "rewind", to: PAY}, "reopened, the legend rule still goes back");

  await t.room.cancel("rob", {choiceId: v.decision.id});
  v = view(t.room);
  eq([v.seatId, v.decision.title], ["rob", PAY], "Cancel: Inalla asks Rob again");
  eq(nabans(v), 1, "the copy is gone");
  eq(tappedLands(v), lands, "the {1} is unpaid, the land untapped");
  ok(v.history.some((h) => h.text === `Rob went back to ${PAY} · the legend rule did not apply`), "said in the history");

  /* Paying again asks the legend rule again, which may go back again. */
  await choose(t.room, v, "Pay {1}");
  v = view(t.room);
  ok(isLegend(v) && v.decision.cancel?.way === "rewind", "paid again: the legend rule again, and its way back again");
  await t.room.cancel("rob", {choiceId: v.decision.id});
  v = view(t.room);
  await choose(t.room, v, "Don't pay");
  eq(t.room.fingerprint().hash, declinedHash, "\"Don't pay\" after going back: the game exactly as declining the first time");
  ok(await replays(t), "the match replays identically, both ways back on its tape");
}
{
  /* Keeping one ends it: the legend rule answered, nothing to go back to. */
  const t = await table("legend-keep");
  let v = await toPay(t.room);
  await choose(t.room, v, "Pay {1}");
  v = view(t.room);
  const id = v.decision.id;
  await act(t.room, v, v.decision.options[0]);
  v = view(t.room);
  eq(nabans(v), 1, "kept one, the other put into the graveyard");
  ok(!v.decision.cancel || v.decision.cancel.way !== "rewind", "no way back once the legend rule is answered");
  await refusedWith(t.room.cancel("rob", {choiceId: id}), 409);
  ok(await replays(t), "and it replays identically");
}
{
  /* A copy that no longer matches what was saved is refused, not put back. */
  const t = await table("legend-tamper");
  let v = await toPay(t.room);
  await choose(t.room, v, "Pay {1}");
  const key = `room/${t.matchId}/answer-back`;
  const saved = JSON.parse(await t.storage.get(key));
  ok(saved && saved.title === PAY, "the copy is saved under its own key");
  saved.before.turn += 1;
  await t.storage.put(key, JSON.stringify(saved));
  const room = await openRoom({storage: t.storage, matchId: t.matchId, cards});
  v = view(room);
  eq(await refusedWith(room.cancel("rob", {choiceId: v.decision.id}), 422),
    "You can't go back to that choice now: something else has happened since you made it.", "a tampered copy is refused, saying why");
  ok(isLegend(view(room)), "and the legend rule is still asked");
}
{
  /* A match launched before keeps the legend rule as it was: no way back, refused in the rules' words. */
  const t = await table("legend-before", BEFORE);
  let v = await toPay(t.room);
  await choose(t.room, v, "Pay {1}");
  v = view(t.room);
  eq(v.decision.cancel, {way: null, why: "The legend rule can't be canceled (CR 704.5j): choose the legend to keep."}, "an older match: the legend rule's Cancel says why not");
  eq(await refusedWith(t.room.cancel("rob", {choiceId: v.decision.id}), 422),
    "The legend rule can't be canceled (CR 704.5j): choose the legend to keep.", "and refuses");
  ok(!(await t.storage.get(`room/${t.matchId}/answer-back`)), "and keeps no copy: an older match stores nothing new");
  ok(await replays(t), "and it replays identically");
}
{
  /* What closes the window, unit by unit (answer-back.mjs). */
  const saved = {player: 0, turn: 5, rng: "r", hidden: "h"};
  const zone = (from, to) => ({kind: "GameEventCardChangeZone", data: {fields: {from: {zoneType: from}, to: {zoneType: to}}}});
  ok(observeAnswer(saved, [{kind: "GameEventCardTapped"}, {kind: "GameEventManaPool"}, zone(null, "Battlefield"), {kind: "GameEventSpellResolved"}]) === saved,
    "mana paid, a token created and the ability finished keep it");
  eq(observeAnswer(saved, [zone("Library", "Hand")]), null, "a card drawn closes it");
  eq(observeAnswer(saved, [zone("Battlefield", "Graveyard")]), null, "a card leaving the battlefield closes it");
  eq(observeAnswer(saved, [{kind: "GameEventPlayerHealth"}]), null, "life changing closes it");
  eq(observeAnswer(saved, [zone("Hand", "Battlefield")]), null, "a card put onto the battlefield from a hand closes it: only a token comes from nowhere");
  const rng = {seed: 1}, same = {player: 0, turn: 5, rng: hashState(rng), hidden: hashState({library: null, hand: null})};
  const asked = (player, kind = "legend-rule") => ({turn: 5, awaiting: {kind, player}, zones: {}});
  eq(mayAnswerBack(asked(0), same, 0, rng), true, "the legend rule asking the player who chose: it may go back");
  eq(mayAnswerBack(asked(0, "effect-choice"), same, 0, rng), false, "only the legend rule goes back");
  eq(mayAnswerBack(asked(1), same, 1, rng), false, "only for the player who chose");
  eq(mayAnswerBack(asked(0), same, 0, {seed: 2}), false, "not once randomness is used");
  /* A later answer in the same resolution (how to pay it) keeps the first copy: that is the choice that decided it. */
  const resolving = {turn: 5, awaiting: {kind: "effect-choice", player: 0}, resolving: {context: {controller: 0}}, stack: [{stackId: 7, stage: "resolving"}], zones: {}};
  const first = beforeAnswer(resolving, 0, rng, "first");
  eq([first.title, first.resolvingId], ["first", 7], "the first answer in a resolution keeps a copy");
  ok(beforeAnswer(resolving, 0, rng, "second", first) === first, "a later answer in it keeps the first");
  ok(beforeAnswer({...resolving, stack: [{stackId: 8, stage: "resolving"}]}, 0, rng, "next", first).title === "next", "another resolution starts again");
  eq(beforeAnswer({...resolving, resolving: {context: {controller: 1}}}, 0, rng, "theirs"), null, "an answer inside another player's spell keeps nothing");
}

console.log(`room-answer-back: ${checks} checks passed -- Cancel on the legend rule goes back to the choice in your own spell or ability that made the copy (Inalla's "pay {1}?"), the game exactly as it was asked, while nothing else has happened since; kept across a reopened room, a tampered copy refused, replayed from the tape, offered only to new matches.`);
