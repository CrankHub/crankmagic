/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A GAME'S RECORD NOW SAYS OF ITS AI SEATS (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, section 7). Six of Rob's games could
 * not say whether a seat was stalled or unlucky, had anything to attack with, or passed over a better target. Here each is read off a board:
 * the hand opened on, the land drop, the attackers able and sent, every answer with its reason and the better one passed over, who led; a
 * land a person takes back is an event, and the reports count one land drop, not two.
 */
import assert from "node:assert/strict";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {emptyTally, tally, closeTurn, standing, recorded} from "../game/engine/pilots/behavior.mjs";
import {leaderRead, leaderAt, standingOf, DEEDS_RULES} from "../game/engine/pilots/deeds.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";
import {startRoom, openRoom, PILOT_RULES} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {readGame} from "../tools/game-log-report.mjs";
import {signatureTable} from "../tools/pressure-calibration.mjs";
import {table, moment, cast, on, cards, counted} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const seen = (t, extra = {}, when = {phase: "END_OF_TURN", turn: 3}) => ({...moment(t, when), pilotRules: DEEDS_RULES, pilotDeeds: {did: {}, gained: {}}, pilotGoing: [], ...extra});
const pilotAt = (level) => scoredPilot({seat: 0, cards, setting: level, seed: "s", ladder: true});
const noted = (view, what, level = "hard") => tally(emptyTally(), pilotAt(level).behaviorOf(view, what));

/* ---- The opening hand ---- */
{
  const t = table(); t.hand("Forest"); t.hand("Murder");
  const ask = (taken, index) => noted(seen(t), {choice: {id: `mulligan:0:${taken}`, options: [{index: 0, label: "Keep"}, {index: 1, label: "Mulligan"}]}, answer: {indices: [index]}}).opening;
  eq(ask(0, 1), null, "a hand sent back is not the one it opened on");
  eq(ask(2, 0), {hand: ["Forest", "Murder"], mulligans: 2}, "the hand kept, and the mulligans before it");
}

/* ---- The land drop ---- */
{
  const t = table(), at = () => standing(seen(t), 0, cards);
  t.lands(3); t.hand("Forest");
  eq(at().lands, {played: 0, held: 1, out: 3}, "a land in hand and none played: a drop missed");
  t.state.players[0].landsPlayed = 1;
  eq(at().lands.played, 1, "one played");
  const twice = closeTurn(closeTurn(emptyTally(), at()), at());
  eq([twice.lands.length, twice.leaders.length], [1, 1], "a turn that ends twice is one turn");
  eq(recorded(closeTurn(emptyTally(), at())).heldOn, at().turn, "what it held says as of which turn");
}

/* ---- Attackers able and sent ---- */
{
  const t = table(), a = t.creature(0, 3, 3), b = t.creature(0, 2, 2), options = [a, b].flatMap((cardId, i) => [1, 2].map((defenderId, k) => ({index: 2 * i + k, cardId, defenderId})));
  const swing = (indices) => noted(seen(t), {choice: {id: "declare-attackers:0:17", options}, answer: {indices}}).swings.map(({able, sent}) => [able, sent]);
  eq([swing([]), swing([1]), swing([0, 2])], [[[2, 0]], [[2, 1]], [[2, 2]]], "two could attack: none, one, or both sent");
}

/* ---- Each answer: at what, why, and what was passed over ---- */
{
  const t = table({lives: [30, 40, 40, 40]});
  const giant = t.creature(3, 33, 37, ["Menace"]), arena = t.real(2, "Phyrexian Arena"), body = t.creature(1, 3, 3), hit = t.creature(1, 2, 2);
  const kill = (id) => cast("Mortify", on(id), {hostile: true, objectId: 900}), all = [giant, arena, body, hit].map(kill), did = {pilotDeeds: {did: {[hit]: {damage: 12, cards: 2}}, gained: {}}};
  const took = (id, extra = did) => {const x = noted(seen(t, extra), {actions: [{kind: "pass"}, ...all], action: kill(id)}).answers; eq(x.length, 1, "one answer, one line"); return x[0];};
  const best = took(giant);
  eq([best.card, best.seat, best.why, best.over], ["Mortify", 3, "it kills this seat next turn", null], "at what kills it: nothing better was there");
  const poor = took(arena);
  eq([poor.target, poor.why, poor.over.seat], ["Phyrexian Arena", "an engine", 3], "at an engine while it dies next turn: the better target is named");
  ok(poor.over.worth > poor.worth, "with its worth over the one taken");
  eq([took(hit).why, took(body, {}).why], ["it has dealt 12, drawn 2", "its size"], "what it has done, or only its size");
  const spell = (id, playerId, name) => ({stackId: id, cardId: id, kind: "spell", playerId, name, targets: []});
  t.creature(0, 6, 6); t.creature(0, 6, 6);
  const stack = [spell(700, 1, "Phyrexian Arena"), spell(701, 2, "Wrath of God")], view = seen(t, {stack}), counters = [700, 701].map((id) => cast("Counterspell", on(id)));
  const at = (i) => noted(view, {actions: [{kind: "pass"}, ...counters], action: counters[i]}).answers[0];
  eq([at(1).target, at(1).why, at(1).over], ["Wrath of God", "it wipes a board this seat has built", null], "a counterspell says the same of a spell");
  eq([at(0).target, at(0).over?.target], ["Phyrexian Arena", "Wrath of God"], "and names the one let through");
}

/* ---- Who led ---- */
{
  const t = table({lives: [40, 40, 80, 40]});
  for (let i = 0; i < 4; i += 1) t.creature(2, 6, 6);
  const arena = t.real(2, "Phyrexian Arena"), v = seen(t, {pilotDeeds: {did: {[arena]: {cards: 8}}, gained: {}}}), read = leaderRead(v, cards);
  eq([read.leader, read.first], [leaderAt(v, cards), 2], "the leader, and who stands first");
  eq(read.of, {board: 39, engines: 3, deeds: 6, life: 10}, "and what carried it: its board, its engine, what that has done, its life");
  eq(Math.round(standingOf(v, v.players[2], cards)), 58, "which add up to its standing");
  eq([leaderRead({...v, turn: 5}, cards).leader, leaderRead({...v, turn: 5}, cards).first], [null, 2], "early, nobody leads, and the record still says who is first");
  eq("leads" in standing({...v, pilotRules: 3}, 0, cards), false, "a match from before says nothing of a leader it did not read");
}

/* ---- By persona ---- */
{
  const seat = (persona, pressure, more) => ({persona, pressure, behavior: {...emptyTally(), ...more}});
  const vera = seat("vera", {engineRemoval: 3}, {answers: [{over: null}, {over: {}}], swings: [{able: 2, sent: 0}], lands: [{played: 0, held: 1}, {played: 1, held: 0}, {played: 0, held: 0}, {played: 1, held: 2}]});
  const {names, rows} = signatureTable([{seats: [vera, seat("dane", {leaderFocus: 4}, {swings: [{able: 4, sent: 1}]})]}, {seats: [seat("vera", {}, {swings: [{able: 2, sent: 2}]})]}, {seats: [seat("rook", {}, {})]}]);
  const of = (key) => rows.find((r) => r.key === key).values;
  eq(names, ["vera", "dane", "rook"], "a column a persona");
  eq([of("engine"), of("leader"), of("best")], [{vera: 1.5, dane: 0, rook: 0}, {vera: 0, dane: 4, rook: 0}, {vera: 50, dane: null, rook: null}], "a mean a game, a share of its own, and nothing where there was nothing");
  eq([of("home"), of("sent"), of("missed"), of("dry")], [{vera: 50, dane: 0, rook: null}, {vera: 50, dane: 25, rook: null}, {vera: 25, dane: null, rook: null}, {vera: 25, dane: null, rook: null}], "who stayed home (not a seat with nothing to send), who missed a land drop, and who had none to play");
}

/* ---- A land taken back, in the reports ---- */
{
  const land = {cardId: 1, name: "Forest", owner: 0}, me = {playerId: 0}, zone = (zoneType) => ({zoneType, player: me});
  const ev = (kind, turn, fields) => ({kind, data: {turn, phase: "MAIN1", fields}}), move = (from, to, turn) => ev("GameEventCardChangeZone", turn, {card: land, from: zone(from), to: zone(to)});
  const down = [move("Hand", "Battlefield", 9), ev("GameEventLandPlayed", 9, {land, player: me})], back = ev("GameEventLandTakenBack", 9, {land, player: me});
  const starts = (round, turn) => ev("GameEventTurnPhase", turn, {round, playerTurn: me});
  const read = (...journal) => readGame({matchId: "m", seats: [{seatId: "s0"}], pod: {seats: [{seatId: "s0", name: "A", pilot: "human", commander: [], cards: ["Forest"]}]}, journal: [starts(1, 1), move("Library", "Hand", 1), starts(3, 9), ...journal]}, new Map());
  const plain = read(...down), undone = read(...down, back, ...down), left = read(...down, back);
  const {plays, turns, ...rest} = undone;
  eq([plays, turns, rest], [plain.plays, plain.turns, (({plays: a, turns: b, ...r}) => (void a, void b, r))(plain)], "played, taken back and played again reads as played once");
  eq([left.plays.length, left.turns.at(-1).handAtEnd, left.turns.at(-1).played], [0, ["Forest"], []], "taken back and left, it is in the hand and was never played");
}

/* ---- A whole game ---- */
{
  ok(PILOT_RULES >= 5, "a new match says a land taken back");
  const deck = (commander, land, spell, body) => ({commander: [commander], cards: [...Array(40).fill(land), ...Array(8).fill(spell), ...Array(51).fill(body)]});
  const FOREST = deck("Ezuri, Renegade Leader", "Forest", "Beast Within", "Steel Leaf Champion");
  const play = async (pilotRules, every = 0) => {
    const storage = memoryStorage(), args = {storage, cards: tableDefinition, matchId: "m"}; let back = 0;
    let room = await startRoom({...args, seed: "record", pod: {passEmpty: true, takeBackLand: true, pilotLadder: true, pilotPressure: true, pilotRules, seats: [
      {seatId: "s0", name: "Person", pilot: "human", ...FOREST}, {seatId: "s1", name: "Rook", pilot: "house", level: "hard", ...FOREST}]}});
    for (let n = 1; room.status !== "finished" && n < 900; n += 1) {
      const v = room.view(room.waitingOn), o = v.decision.options;
      const undo = back < 2 ? o.find((x) => x.act === "undo-land") : null; if (undo) back += 1;
      const option = undo ?? o.find((x) => /keep/i.test(x.label ?? "")) ?? o.find((x) => x.act === "play-land") ?? o.find((x) => x.act === "cast") ?? o.find((x) => x.act === "pass");
      await room.act(v.seatId, {kind: "answer", actionId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, revision: v.revision, choiceId: v.decision.id, indices: option ? [option.index] : Array.from({length: v.decision.min ?? 0}, (_, i) => o[i].index)});
      if (every && n % every === 0) room = await openRoom(args);
    }
    eq([room.status, back], ["finished", 2], "the game ends, two lands taken back in it");
    const events = await createMatchStore(storage, "m").readJournal();
    return {storage, behavior: room.behavior.s1, played: events.filter((e) => e.kind === "GameEventLandPlayed").length, backs: events.filter((e) => e.kind === "GameEventLandTakenBack")};
  };
  const [now, again, old] = await Promise.all([play(PILOT_RULES), play(PILOT_RULES, 20), play(4)]), b = now.behavior;
  eq([now.backs.length, old.backs.length], [2, 0], "each is an event, and none in a match from before");
  eq([now.backs[0].data.fields.land.name, now.backs[0].data.fields.player.playerId], ["Forest", 0], "naming the land and the player");
  eq(old.played, now.played, "and the rest of the game is the same");
  eq(b.opening.hand.length, 7, "the hand it was shown when it kept");
  eq(b.lands.map((x) => x.turn), b.turns.map((x) => x.turn), "a land drop for each of its turns");
  eq(b.leaders.length, b.turns.length, "and who stood first");
  ok(b.swings.length > 0 && b.swings.every((x) => x.sent <= x.able), "no more sent than could go");
  ok(b.atEnd === null || Array.isArray(b.atEnd), "and what it held as the game ended, or nothing for a seat that lost");
  eq(again.behavior, b, "a room closed and opened again records the same");
  for (const g of [now, old]) ok((await replayMatch({storage: g.storage, cards: tableDefinition, matchId: "m"})).same, "and it replays the same");
}

console.log(`ai-seat-record: ${t0.checks} checks passed`);
