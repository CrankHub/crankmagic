/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* Rob, 2026-12-16: "make it possible for a player to go back a step when in their turn, when they have not taken the first
 * action in the next step. Also, after using the drop-down on a card for Activate, and then receiving the mana pop-up to
 * select mana, we need to ensure we can cancel out of that screen and exit the Activate process."
 *
 * Through the room as the board sees it (CrankRoomView@1; game/room/step-back.mjs):
 *   - Next step from Main 1 with a creature stops at Declare attackers, which offers `decision.stepBack` to Main 1; going back
 *     puts the game exactly as it was (the fingerprint's hash), Rob holding priority there, said in the history;
 *   - with nothing to attack with, Next step stops at the End step, and goes back to Main 1 the same way;
 *   - the draw question goes back to the Upkeep; once the card is drawn, there is no going back;
 *   - the first action in the new step ends the window (no `stepBack`, the room refuses with why);
 *   - the window is kept across a reopened room (saved under its own key), and every table replays from its tape;
 *   - a match launched without the rule offers nothing and refuses;
 *   - Activate stopped on its mana question, canceled: Rob holds priority in the same step (`backOutHolds`), where a match
 *     launched before passed for him and moved the game on.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {memoryStorage} from "../game/engine/storage.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {startRoom, openRoom, basicCards, RoomError} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {observeStep} from "../game/room/step-back.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const ok = (c, m) => { assert.ok(c, m); checks += 1; };

const index = loadCardIndex();
const cards = (n) => n === "Commander" ? {types: ["Creature"], power: 1, toughness: 1, manaCost: "{9}"} : index.definition(n) ?? basicCards(n);
const ELVES = "Llanowar Elves", BARRENS = "Ash Barrens";
for (const name of [ELVES, BARRENS]) ok(index.definition(name), `${name} is a card the table plays`);
/* The beats a new table launches with (game/room/table.mjs), the step-back and back-out rules among them. */
const TABLE = {passEmpty: true, endWhenNoPerson: true, resolveAll: true, passAfterCast: true, endAsks: true, untapMana: true, pooledTaps: true,
  xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true, drawBeat: true, blocksNone: true,
  landAnyStep: true, takeBackLand: true, askAimed: true, houseRules: {undoLastPlay: true}, keepStepMana: true, stepBack: true, backOutHolds: true};
const BEFORE = Object.fromEntries(Object.entries(TABLE).filter(([k]) => k !== "stepBack" && k !== "backOutHolds"));

async function table(matchId, deck, pod = TABLE) {
  const storage = memoryStorage();
  const room = await startRoom({storage, matchId, cards, seed: matchId, pod: {...pod, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", commander: ["Commander"], cards: Array.from({length: 99}, (_, i) => deck(i))},
    {seatId: "maya", name: "Maya", pilot: "house", commander: ["Commander"], cards: Array.from({length: 99}, () => "Forest")}]}});
  return {room, storage, matchId};
}
const view = (room) => room.view(room.waitingOn);
const act = (room, v, option) => room.act(v.seatId, {kind: "answer", actionId: randomUUID(), revision: v.revision, choiceId: v.decision.id, indices: [option.index]});
const pass = (v) => v.decision.options.find((o) => o.act === "pass");
/* Rob plays a land when he can and passes otherwise, until `stop` says so; any question is answered with its first option. */
async function until(room, stop, {cast = null} = {}) {
  for (let n = 0; n < 400; n += 1) {
    const v = view(room);
    if (stop(v)) return v;
    const o = v.decision.options;
    await act(room, v, (o.find((x) => x.act === "play-land")) || (cast && o.find((x) => x.act === "cast" && x.label === cast)) || pass(v) || o[0]);
  }
  throw new Error("never reached: " + JSON.stringify({turn: view(room).state.turn, phase: view(room).state.phase}));
}
const robIn = (phase, extra = () => true) => (v) => v.seatId === "rob" && v.state.turnPlayerId === 0 && v.state.phase === phase && v.decision.kind === "priority" && extra(v);
async function refusedWith(promise, status) {
  try {await promise;} catch (error) {ok(error instanceof RoomError, "refused as the room's own error"); eq(error.status, status, `refused ${status}`); return error.message;}
  throw new Error("expected a refusal");
}
const replays = async ({storage, matchId}) => (await replayMatch({storage, matchId, cards})).same;
const creatures = (v) => v.state.players[0].zones.Battlefield.cards.filter((c) => c.types.includes("Creature") && !c.commander);

{
  /* MAIN 1 -> DECLARE ATTACKERS, AND BACK: an Elf that can attack, Next step pressed. */
  const t = await table("step-back-attackers", (i) => (i % 3 === 0 ? ELVES : "Forest"));
  let v = await until(t.room, robIn("MAIN1", (x) => creatures(x).some((c) => !c.summoningSick && !c.tapped)), {cast: ELVES});
  ok(!v.decision.stepBack, "Main 1, nothing pressed yet: nothing to go back to");
  const before = {hash: t.room.fingerprint().hash, turn: v.state.turn, history: v.history.length};
  await act(t.room, v, pass(v));
  v = view(t.room);
  ok(v.seatId === "rob" && String(v.decision.id).startsWith("declare-attackers:"), "Next step goes on to Declare attackers, asked of Rob");
  eq(v.decision.stepBack, {phase: "MAIN1", to: "Main 1"}, "which offers to go back to Main 1");
  ok(!view(t.room).decision.options.some((o) => o.act === "undo-step"), "as its own field, not one of the question's options");
  await refusedWith(t.room.stepBack("maya", {choiceId: v.decision.id}), 409);
  await refusedWith(t.room.stepBack("rob", {choiceId: "declare-attackers:stale"}), 409);
  await t.room.stepBack("rob", {choiceId: v.decision.id});
  v = view(t.room);
  eq(t.room.fingerprint().hash, before.hash, "gone back: the game exactly as it was when Next step was pressed");
  eq([v.seatId, v.state.turn, v.state.phase, v.decision.kind], ["rob", before.turn, "MAIN1", "priority"], "Rob holds priority in Main 1 again, the same turn");
  ok(!v.decision.stepBack, "and there is nothing further back to go to");
  ok(v.history.some((l) => l.text === "Rob went back to Main 1"), "the table reads it in the history");
  /* Gone back once, and on again: the same Declare attackers, and the first action there ends the window. */
  await act(t.room, v, pass(v));
  v = view(t.room);
  eq(v.decision.stepBack, {phase: "MAIN1", to: "Main 1"}, "Next step again: the way back is offered again");
  ok(await replays(t), "the match replays identically, the step back on its tape");
  const reopened = await openRoom({storage: t.storage, matchId: t.matchId, cards});
  eq(reopened.view("rob").decision.stepBack, {phase: "MAIN1", to: "Main 1"}, "a reopened room still offers it: the copy was saved under its own key");
  await act(reopened, v, v.decision.options.find((o) => o.cardId !== undefined) ?? v.decision.options[0]);
  v = view(reopened);
  ok(v.seatId !== "rob" || !v.decision.stepBack, "attackers declared: the first action in the step ends the window");
  if (v.seatId === "rob") eq(await refusedWith(reopened.stepBack("rob", {choiceId: v.decision.id}), 422),
    "You can't go back a step now: something has happened since you moved on, or it is not your turn.", "and going back is refused, saying why");
}
{
  /* MAIN 1 -> A LATER STEP, AND BACK: nothing to attack with, so Next step stops where Rob is asked next (Main 2, a land to
     play there; or his End step), past the steps with nothing in them. */
  const t = await table("step-back-end", () => "Forest");
  let v = await until(t.room, robIn("MAIN1", (x) => x.state.turn >= 3));
  /* His land played first: with the drop spent there is nothing left to do in Main 1, so only being held keeps him there. */
  await act(t.room, v, v.decision.options.find((o) => o.act === "play-land"));
  v = view(t.room);
  const before = t.room.fingerprint().hash;
  await act(t.room, v, pass(v));
  v = view(t.room);
  eq([v.seatId, v.state.phase, v.decision.stepBack], ["rob", "END_OF_TURN", {phase: "MAIN1", to: "Main 1"}], "the End step offers to go back to Main 1");
  /* A copy tampered with in storage is refused, not restored. */
  const key = `room/${t.matchId}/step-back`, kept = await t.storage.get(key);
  ok(kept, "the copy is kept under its own key");
  const forged = JSON.parse(kept); forged.before.turn += 1;
  await t.storage.put(key, JSON.stringify(forged));
  const tampered = await openRoom({storage: t.storage, matchId: t.matchId, cards});
  await refusedWith(tampered.stepBack("rob", {choiceId: v.decision.id}), 422);
  await t.storage.put(key, kept);
  t.room = await openRoom({storage: t.storage, matchId: t.matchId, cards});
  await t.room.stepBack("rob", {choiceId: v.decision.id});
  v = view(t.room);
  eq([t.room.fingerprint().hash, v.state.phase, v.decision.kind], [before, "MAIN1", "priority"], "back in Main 1, the game as it was, held there though nothing is left to do");
  /* End turn moves to Maya's turn: nothing is kept across it. */
  v = await until(t.room, robIn("END_OF_TURN"));
  await act(t.room, v, pass(v));
  v = view(t.room);
  ok(v.state.turnPlayerId !== 0 || v.state.turn > 3, "End turn pressed, the turn moved on");
  if (v.seatId === "rob") ok(!v.decision.stepBack, "and nothing goes back into a turn that ended");
  ok(await replays(t), "the match replays identically");
}
{
  /* UPKEEP -> DRAW: the draw not yet made goes back; the card drawn does not (it was seen). */
  const t = await table("step-back-draw", () => "Forest", {...TABLE, prefer: undefined});
  await t.room.prefer("rob", {stepByStep: true});
  let v = await until(t.room, robIn("UPKEEP", (x) => x.state.turn >= 3));
  await act(t.room, v, pass(v));
  v = view(t.room);
  eq([v.decision.kind, v.decision.stepBack], ["draw", {phase: "UPKEEP", to: "Upkeep"}], "the draw question offers to go back to the Upkeep");
  await act(t.room, v, v.decision.options[0]);
  v = view(t.room);
  ok(v.seatId === "rob" && !v.decision.stepBack, "the card drawn: no going back");
  ok(await replays(t), "the match replays identically");
}
{
  /* WITHOUT THE RULE: a match launched before it offers nothing, and refuses. */
  const t = await table("step-back-before", () => "Forest", BEFORE);
  let v = await until(t.room, robIn("MAIN1", (x) => x.state.turn >= 3));
  await act(t.room, v, pass(v));
  v = view(t.room);
  ok(v.seatId === "rob" && !v.decision.stepBack, "no way back offered");
  await refusedWith(t.room.stepBack("rob", {choiceId: v.decision.id}), 422);
}
{
  /* ACTIVATE, ITS MANA QUESTION CANCELED: Ash Barrens' landcycling from the hand, two lands that could pay for it. */
  const deck = (i) => [BARRENS, "Forest", "Island"][i % 3];
  const stopAt = (x) => x.seatId === "rob" && x.decision.kind === "priority" && x.state.turnPlayerId === 0
    && x.decision.options.some((o) => o.act === "activate" && o.label === BARRENS)
    && x.state.players[0].zones.Battlefield.cards.filter((c) => c.types.includes("Land") && !c.tapped).length >= 2;
  for (const [pod, holds] of [[TABLE, true], [BEFORE, false]]) {
    const t = await table(`activate-cancel-${holds}`, deck, pod);
    let v = await until(t.room, stopAt);
    const at = {phase: v.state.phase, turn: v.state.turn, hash: t.room.fingerprint().hash};
    await act(t.room, v, v.decision.options.find((o) => o.act === "activate" && o.label === BARRENS));
    v = view(t.room);
    eq([v.seatId, v.decision.title, v.decision.cancel], ["rob", `${BARRENS}: what to tap for it`, {way: "back-out"}], "the activation stops on its mana question, which backs out");
    await t.room.cancel("rob", {choiceId: v.decision.id});
    v = view(t.room);
    if (holds) {
      eq([v.seatId, v.decision.kind, v.state.turn, v.state.phase], ["rob", "priority", at.turn, at.phase], "canceled: Rob holds priority in the same step, the Activate exited");
      eq(t.room.fingerprint().hash, at.hash, "and the game is exactly as before it");
      ok(v.decision.options.some((o) => o.act === "activate" && o.label === BARRENS), "and may activate it again");
    } else ok(v.state.phase !== at.phase || v.seatId !== "rob", "a match launched before passed for him and moved on, as it replays");
    ok(await replays(t), "the match replays identically");
  }
}
{
  /* THE WINDOW'S OWN RULE: a step changing and a pool emptying keep it; anything else closes it. */
  const saved = {player: 0};
  eq(observeStep(saved, [{kind: "GameEventTurnPhase"}, {kind: "GameEventManaPool"}]), saved, "a step changing keeps the window");
  eq(observeStep(saved, [{kind: "GameEventTurnPhase"}, {kind: "GameEventCardChangeZone"}]), null, "a card moving (a draw) closes it");
  eq(observeStep(saved, [{kind: "GameEventSpellAbilityCast"}]), null, "a spell or ability closes it");
  eq(observeStep(null, [{kind: "GameEventTurnPhase"}]), null, "and none stays none");
}
console.log(`room-step-back: ${checks} checks passed`);
