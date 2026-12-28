/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* TRAIN C, P4-REPLACEMENTS: "IF AN OPPONENT WOULD DRAW TWO OR MORE CARDS, INSTEAD YOU AND THAT PLAYER EACH DRAW A CARD"
 * (Alms Collector; CR 614.1a, 616.1).
 *
 * The static `draws-instead` (rules/statics.mjs, drawsInstead), read by the draw effect (script/effects/zones.mjs): for each
 * player drawing two or more, the controllers of the statics whose `affects` names them; one card is no draw it replaces, so
 * the draws made instead are not replaced again. Two of one controller's end the same; two players' do not, and the drawing
 * player chooses whose applies, asked before any card is drawn (effects/asking.mjs, orderDraws). Here: each player drawing,
 * the question and its answers, a departure while it is asked, where nobody can be asked, an empty library, the pilot;
 * and a draw of one another effect makes two (Thought Reflection; ROB-723), in new matches.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {runEffects} from "../game/engine/script/effects/index.mjs";
import {beginResolution} from "../game/engine/script/resolution.mjs";
import {advance, awaitingChoice, cancelWay, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {concede, checkStateBasedActions} from "../game/engine/rules/sba.mjs";
import {drawsInstead} from "../game/engine/rules/statics.mjs";
import {cardsIn, moveObject} from "../game/engine/state/index.mjs";
import {housePilot} from "../game/engine/pilots/house-pilot.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {startRoom, openRoom, basicCards, leastAnswer, PILOT_RULES} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {addToHistory, historyLines} from "../game/room/history.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const AC = "Alms Collector";
const at = (seat, zone, ...cards) => ({seat, zone, cards});
/* At the first upkeep, before any draw step (in three or more the first player draws in theirs, CR 103.8a): a hand counts what was drawn here. */
const table = (setup, seats = 2) => runScenario({name: "draws-replaced", seats, at: {turn: 1, phase: "UPKEEP"}, setup, steps: []}, index.definition, {}).state;
const hands = (s) => s.players.map((p) => cardsIn(s, "hand", p.id).length);
const drawing = (s, who, count, controller = who) => runEffects(s, [{effect: "draw", who, count}], {controller, source: null});

{
  const s = table([at(0, "battlefield", AC, AC)], 3);
  eq([drawsInstead(s, 1, 2), drawsInstead(s, 1, 1), drawsInstead(s, 0, 3)], [[0], [], []], "two of Rob's: one replacement, Rob's; one card is none; Rob is no opponent of his own");
  const t = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  eq([drawsInstead(t, 1, 2), drawsInstead(t, 0, 2)], [[2, 0], [2]], "Rob's and Trey's for Maya, in turn order after her; Trey's alone for Rob");
}
{
  const s = table([at(0, "battlefield", AC)]);
  const events = drawing(s, [1], 3);
  eq(hands(s), [1, 1], "Maya would draw three: Rob and Maya each draw one");
  eq(events.filter((e) => e.data.fields.drawn === true).map((e) => e.data.fields.to.player.playerId), [0, 1], "each a draw, in turn order from the active player");
  drawing(s, [0, 1], 2, 0);
  eq(hands(s), [4, 2], "\"each player draws two cards\": Rob his two, and Maya's two replaced -- one each");
}
{
  /* Maya's library empty: she would draw two, and instead draws one from nothing. */
  const s = table([at(0, "battlefield", AC)]);
  s.zones.library[1].length = 0;
  drawing(s, [1], 2);
  checkStateBasedActions(s);
  eq([hands(s)[0], s.players[1].lost === true], [1, true], "Rob draws his card; Maya drew from an empty library and loses (CR 704.5b)");
}

/* ---- two players' Collectors: the drawing player is asked ---- */
const resolve = (s, effects, controller) => beginResolution(s, effects, {controller, source: null});
{
  const s = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  resolve(s, [{effect: "draw", who: [1], count: 2}], 1);
  const q = awaitingChoice(s);
  eq([s.awaiting.player, q.title, q.options.map((o) => o.label)], [1, "Maya would draw 2 cards: whose replacement applies?",
    ["Trey's Alms Collector: Trey and Maya each draw a card", "Rob's Alms Collector: Rob and Maya each draw a card"]], "Maya is asked whose, before anything is drawn");
  eq(hands(s), [0, 0, 0], "nothing drawn yet");
  assert.throws(() => resolveAwaiting(s, [2]), /Invalid selection/); checks += 1;
  resolveAwaiting(s, [1]);
  eq([hands(s), s.awaiting, s.resolving], [[1, 1, 0], null, null], "Rob's: Rob and Maya draw, Trey nothing");
  const answer = housePilot({seat: 1, cards: index.definition});
  const t = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  resolve(t, [{effect: "draw", who: [1], count: 2}], 1);
  ok(awaitingChoice(t).options[answer.answer(projectFor(t, 1), awaitingChoice(t)).indices[0]] !== undefined, "the house pilot answers it");
}
{
  /* Trey concedes while Maya is asked: his Collector is gone, said so; answered, only Rob's applies. */
  const s = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  resolve(s, [{effect: "draw", who: [1], count: 2}], 1);
  concede(s, 2);
  eq(awaitingChoice(s).options.map((o) => o.label), ["An effect no longer there", "Rob's Alms Collector: Rob and Maya each draw a card"], "Trey's, gone with him");
  resolveAwaiting(s, [0]);
  eq([hands(s)[0], hands(s)[1], s.awaiting], [1, 1, null], "Rob's applies: Rob and Maya each draw one");
}
{
  /* Maya, asked, concedes: there is no draw of hers to replace, and the resolution goes on. */
  const s = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  resolve(s, [{effect: "draw", who: [1], count: 2}, {effect: "gainLife", amount: 2}], 0);
  concede(s, 1);
  eq([hands(s)[0], hands(s)[2], s.players[0].life, s.awaiting], [0, 0, 42, null], "nobody draws, and Rob's gain after it happens");
}
{
  /* "Each player draws two cards", Maya asked and gone: the others' draws go on, each replaced by the other's Collector. */
  const s = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  resolve(s, [{effect: "draw", who: "each", count: 2}], 0);
  eq(s.awaiting?.player, 1, "Maya, with both players' Collectors over her draw, is asked");
  concede(s, 1);
  eq([hands(s)[0], hands(s)[2], s.awaiting], [2, 2, null], "Rob's two replaced by Trey's, Trey's by Rob's: one and one each, twice");
}
{
  /* Two cards milled or discarded are no draw: nothing asked. */
  const s = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  const out = resolve(s, [{effect: "mill", who: [1], count: 2}], 1);
  eq([out.status, s.awaiting], ["done", null], "a mill of two: no question");
}
{
  /* Where nobody can be asked (the effect run directly): the first in turn order after the drawing player. */
  const s = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  drawing(s, [1], 2);
  eq(hands(s), [0, 1, 1], "Trey, after Maya in turn order: Trey and Maya draw");
  const t = table([at(0, "battlefield", AC), at(2, "battlefield", AC)], 3);
  runEffects(t, [{effect: "draw", who: [1], count: 2, drawOrders: {1: 0}}], {controller: 1, source: null});
  eq(hands(t), [1, 1, 0], "and with an answer, that one");
}

/* ---- beside dredge (CR 121.2a, 616.1g; ROB-192) ----
   The Collector replaces the draw of two or more, before any one of its cards is drawn; dredge replaces one card's draw. So
   nobody is asked which comes first: the two become one each, and then each player may dredge the one that is theirs. */
{
  const dredge = (n, name) => `Dredge ${n}: mill ${n === 1 ? "a card" : `${["", "", "two", "three"][n]} cards`} and return ${name} to your hand`;
  const say = (s) => s.awaiting && [s.awaiting.player, awaitingChoice(s).options.map((o) => o.label)];
  const pickLabel = (s, label) => resolveAwaiting(s, [awaitingChoice(s).options.find((o) => o.label === label).index]);
  for (const [name, n] of [["Life from the Loam", 3], ["Darkblast", 3], ["Dakmor Salvage", 2], ["Shenanigans", 1]]) {
    const s = table([at(0, "battlefield", AC), at(1, "graveyard", name)]), library = cardsIn(s, "library", 1).length;
    resolve(s, [{effect: "draw", who: [1], count: 3}], 1);
    eq([say(s)?.[0], say(s)?.[1].length, say(s)?.[1][0], hands(s)], [1, 2, "Draw a card", [1, 0]], `${name}: Maya would draw three: Rob, first in turn order, has drawn his, and she is asked for the one draw she has left`);
    pickLabel(s, say(s)[1][1]);
    eq([hands(s), cardsIn(s, "hand", 1).map((id) => s.objects[id].card), library - cardsIn(s, "library", 1).length, s.awaiting], [[1, 1], [name], n, null],
      "dredged: only its own cards milled, the Collector's player drew, and nothing more is asked");
  }
  {
    /* Declined: each draws one. */
    const s = table([at(0, "battlefield", AC), at(1, "graveyard", "Life from the Loam")]);
    resolve(s, [{effect: "draw", who: [1], count: 2}], 1);
    pickLabel(s, "Draw a card");
    eq([hands(s), cardsIn(s, "graveyard", 1).length, s.awaiting], [[1, 1], 1, null], "Maya draws instead: one each");
  }
  {
    /* The Collector's own player may dredge the card it gives them; both, each their own, the active player first. */
    const s = table([at(0, "battlefield", AC), at(0, "graveyard", "Life from the Loam"), at(1, "graveyard", "Life from the Loam")]);
    resolve(s, [{effect: "draw", who: [1], count: 2}], 1);
    const L = dredge(3, "Life from the Loam"), asked = [];
    while (s.awaiting) { asked.push(say(s)); pickLabel(s, L); }
    eq(asked, [[0, ["Draw a card", L]], [1, ["Draw a card", L]]], "Rob is asked about his, Maya about hers");
    eq([0, 1].map((p) => cardsIn(s, "hand", p).map((id) => s.objects[id].card)), [["Life from the Loam"], ["Life from the Loam"]], "and each dredges");
  }
  {
    /* One card is no draw the Collector replaces: dredge alone. */
    const s = table([at(0, "battlefield", AC), at(1, "graveyard", "Life from the Loam")]);
    resolve(s, [{effect: "draw", who: [1], count: 1}], 1);
    pickLabel(s, dredge(3, "Life from the Loam"));
    eq([hands(s), s.awaiting], [[0, 1], null], "a draw of one dredged: Rob draws nothing");
  }
}

/* ---- a draw made larger, and then replaced (ROB-723; CR 616.1f, 616.2, 614.5; effects/zones.mjs, drawOn) ----
   Maya's Thought Reflection makes her draw of one a draw of two, which Rob's Collector can replace; neither applies again to what
   came of it. Rulings, Alms Collector, 2017-08-25: replaced once by the Collector, a draw is doubled "without Alms Collector's
   replacement effect applying again"; and the third player chooses between two players' Collectors. */
const TR = "Thought Reflection", INSIGHT = "Teferi's Ageless Insight", LOAM = "Life from the Loam", LICH = "Underrealm Lich";
const NOW = {enlargedDraws: true};
const enlarged = (setup, {seats = 2, more = NOW, steps = [], at: where = {turn: 1, phase: "UPKEEP"}} = {}) =>
  runScenario({name: "draws-enlarged", seats, at: where, setup, steps, ...more}, index.definition, {}).state;
const DREDGE = "Dredge 3: mill three cards and return Life from the Loam to your hand";
const REFLECT = "Thought Reflection: draw two cards instead";
const asked = (s) => (s.awaiting ? [s.awaiting.player, ...awaitingChoice(s).options.map((o) => o.label)] : null);
const take = (s, label) => resolveAwaiting(s, [awaitingChoice(s).options.find((o) => o.label.startsWith(label)).index]);
/* `who` told to draw `count`, by an effect as it resolves. */
const told = (setup, who, count, options) => { const s = enlarged(setup, options); resolve(s, [{effect: "draw", who: [who], count}], who); return s; };
const both = (...hers) => [at(0, "battlefield", AC), at(1, "battlefield", TR, ...hers)];
{
  eq(hands(told(both(), 1, 1)), [1, 1], "Maya would draw one, made two, replaced: Rob and Maya each draw one");
  eq(hands(told(both(), 1, 1, {more: {}})), [0, 2], "before: Maya drew two, and Rob none");
  eq(hands(told(both(), 1, 2)), [1, 2], "Maya would draw two: the Collector first, then hers doubled, and the Collector not again (its ruling)");
  eq(hands(told(both(TR), 1, 1)), [1, 2], "two Reflections: one doubled and replaced, then her one doubled by the other");
  eq(hands(told([at(0, "battlefield", AC, AC), at(1, "battlefield", TR)], 1, 2)), [2, 1], "two of Rob's Collectors: the second replaces what the Reflection made of the first's");
  eq(hands(told([at(0, "battlefield", AC, AC), at(1, "battlefield", TR, TR)], 1, 1)), [2, 1], "two and two: each once");
  eq(hands(told([at(0, "battlefield", AC, TR), at(1, "battlefield", TR)], 1, 1)), [2, 1], "Rob's own Reflection doubles the card the Collector gives him");
  eq(hands(told([at(0, "battlefield", AC, TR), at(1, "battlefield", AC, TR)], 1, 1)), [1, 2], "both with both: every effect once, and it ends");
  eq(hands(told([at(0, "battlefield", AC, TR), at(1, "battlefield", AC)], 1, 2)), [1, 2], "Maya's two go one to Rob: his Reflection doubles it, and Maya's own Collector replaces that");
  for (const name of [INSIGHT, "Alhammarret's Archive", "Bard, King of Dale"])
    eq(hands(told([at(0, "battlefield", AC), at(1, "battlefield", name)], 1, 1)), [1, 1], `${name}: the same, out of her draw step`);
}
{
  /* On one side the Collector stays out of it. */
  const side = [at(1, "battlefield", AC, TR)];
  eq([hands(told(side, 1, 1)), hands(told(side, 0, 1)), hands(told(side, 0, 2))], [[0, 2], [1, 0], [1, 2]],
    "Maya with both: her one is two; Rob's one is his; Rob's two are one each, and hers doubled");
  eq(hands(told([at(0, "battlefield", AC, TR)], 0, 1)), [2, 0], "Rob with both: his own two");
}
{
  /* Where nobody can be asked (the effect run directly), each a draw. */
  const s = enlarged(both()), events = drawing(s, [1], 1);
  eq([hands(s), events.filter((e) => e.data.fields.drawn === true).map((e) => e.data.fields.to.player.playerId)], [[1, 1], [0, 1]], "one each, in turn order from the active player");
  const t = enlarged([...both(), at(2, "battlefield", AC)], {seats: 3});
  drawing(t, [1], 1);
  eq(hands(t), [0, 1, 1], "two players' Collectors and nobody to ask: Trey's, after Maya in turn order");
  const u = enlarged(both(), {});
  drawing(u, [0, 1], 1, 0);
  eq(hands(u), [2, 1], "\"each player draws a card\": Rob his one, and one from Maya's");
}
{
  /* Two players' Collectors: Maya is asked whose, before anything is drawn. */
  const three = [...both(), at(2, "battlefield", AC)];
  const s = told(three, 1, 1, {seats: 3});
  eq([awaitingChoice(s).title, asked(s), hands(s)], ["Maya would draw 2 cards: whose replacement applies?",
    [1, "Trey's Alms Collector: Trey and Maya each draw a card", "Rob's Alms Collector: Rob and Maya each draw a card"], [0, 0, 0]], "Maya chooses");
  assert.throws(() => resolveAwaiting(s, [2]), /Invalid selection/); checks += 1;
  assert.throws(() => resolveAwaiting(s, [0, 1]), /Invalid selection/); checks += 1;
  take(s, "Rob's");
  eq([hands(s), s.awaiting, s.resolving], [[1, 1, 0], null, null], "Rob's: Trey draws nothing");
  const p = told(three, 1, 1, {seats: 3}), choice = awaitingChoice(p);
  ok(choice.options[housePilot({seat: 1, cards: index.definition}).answer(projectFor(p, 1), choice).indices[0]] !== undefined, "the house pilot answers it");
  /* Told to draw two, her Reflection's doubled card is the other Collector's to replace. */
  const t = told(three, 1, 2, {seats: 3});
  take(t, "Rob's");
  eq([hands(t), t.awaiting], [[1, 1, 1], null], "asked once: Rob's, then only Trey's is left to replace what the Reflection made");
  /* Departures while asked. */
  const gone = told(three, 1, 1, {seats: 3});
  concede(gone, 2);
  eq(asked(gone).slice(1), ["An effect no longer there", "Rob's Alms Collector: Rob and Maya each draw a card"], "Trey gone, and his Collector");
  resolveAwaiting(gone, [0]);
  eq([hands(gone).slice(0, 2), gone.awaiting], [[1, 1], null], "Rob's applies");
  const self = enlarged(three, {seats: 3});
  resolve(self, [{effect: "draw", who: "each", count: 1}, {effect: "gainLife", amount: 2}], 0);
  eq(asked(self)[0], 1, "each player draws a card: Maya is asked of hers");
  concede(self, 1);
  eq([hands(self)[0], hands(self)[2], self.players[0].life, self.awaiting], [1, 1, 42, null], "Maya gone: Trey still draws, and what follows happens");
}
{
  /* Dredge: her one draw may be dredged, or made two (CR 616.1); made two and replaced, the card left to her may be. */
  const yard = [...both(), at(1, "graveyard", LOAM)];
  const s = told(yard, 1, 1);
  eq(asked(s), [1, REFLECT, DREDGE], "the Reflection or the dredge: Maya chooses");
  const first = awaitingChoice(s).id;
  take(s, "Dredge");
  eq([hands(s), s.awaiting], [[0, 1], null], "dredged: no draw for either effect to change");
  const t = told(yard, 1, 1);
  take(t, REFLECT);
  eq([asked(t), hands(t), awaitingChoice(t).id === first], [[1, "Draw a card", DREDGE], [1, 0], false], "made two, replaced: Rob has drawn, and Maya is asked of her one, a new question");
  take(t, "Dredge");
  eq([hands(t), cardsIn(t, "graveyard", 1).length, t.awaiting], [[1, 1], 3, null], "dredged");
  const u = told(yard, 1, 1);
  take(u, REFLECT); take(u, "Draw a card");
  eq([hands(u), cardsIn(u, "graveyard", 1).length, u.awaiting], [[1, 1], 1, null], "or drawn: one, not doubled again");
  assert.throws(() => resolveAwaiting(told(yard, 1, 1), [3]), /Invalid selection/); checks += 1;
  /* The card the Collector gives Rob is his to dredge. */
  const mine = told([...both(), at(0, "graveyard", LOAM)], 1, 1);
  eq(asked(mine), [0, "Draw a card", DREDGE], "Rob is asked of his");
  take(mine, "Dredge");
  eq([hands(mine), mine.awaiting], [[1, 1], null], "and Maya draws hers");
}
{
  /* Underrealm Lich replaces each single draw, and must, unless the Reflection is put first. */
  const s = told(both(LICH), 1, 1);
  eq(asked(s).slice(0, 2), [1, REFLECT], "the Reflection or the Lich");
  eq(asked(s).length, 3, "no plain draw beside them");
  take(s, "Underrealm Lich");
  resolveAwaiting(s, [0]);
  eq([hands(s), cardsIn(s, "graveyard", 1).length, s.awaiting], [[0, 1], 2, null], "the Lich: three looked at, no draw left to double");
  const t = told(both(LICH), 1, 1);
  take(t, REFLECT);
  eq([hands(t), asked(t).length], [[1, 0], 4], "the Reflection: Rob draws, and Maya's one is the Lich's");
  resolveAwaiting(t, [0]);
  eq([hands(t), cardsIn(t, "graveyard", 1).length, t.awaiting], [[1, 1], 2, null], "each has a card");
}
{
  /* A draw that can't happen is not replaced (CR 614.17c); one that can is, and then may not all be made. */
  const narset = [at(0, "battlefield", AC, "Narset, Parter of Veils"), at(1, "battlefield", TR)];
  const s = told(narset, 1, 1);
  eq(hands(s), [1, 1], "under Rob's Narset, Maya's first card of the turn: made two, replaced");
  resolve(s, [{effect: "draw", who: [1], count: 1}], 1);
  eq(hands(s), [1, 1], "her second can't be drawn: nothing to double, and nothing for Rob");
  const win = enlarged(both("Laboratory Maniac"));
  win.zones.library[1].length = 0;
  drawing(win, [1], 1);
  eq([hands(win), win.players[1].won], [[0, 0], true], "Laboratory Maniac and no library: Maya wins, and Rob draws nothing");
}
{
  /* "Each opponent draws a card, then you draw a card for each opponent who drew a card this way" (Cut a Deal). */
  const deal = [{effect: "draw", who: "opponent", count: 1, remember: true}, {effect: "draw", count: {rememberedCount: true}}];
  const s = enlarged(both());
  resolve(s, deal, 0);
  eq(hands(s), [2, 1], "Maya's one, the Collector's to Rob, and Rob's for the one opponent who drew");
  const t = enlarged([...both(), at(1, "graveyard", LOAM)]);
  resolve(t, deal, 0);
  take(t, REFLECT); take(t, "Draw a card");
  eq([hands(t), t.awaiting], [[2, 1], null], "the same, asked along the way");
  const u = enlarged([...both(), at(1, "graveyard", LOAM)]);
  resolve(u, deal, 0);
  take(u, REFLECT); take(u, "Dredge");
  eq([hands(u), u.awaiting], [[1, 1], null], "Maya dredged: she drew none, so none for Rob after");
}
{
  /* The draw step (CR 504.1): Maya's, turn two. */
  const step = (setup, options = {}) => enlarged(setup, {at: {turn: 2, phase: "UPKEEP"}, steps: [{to: {turn: 2, phase: "DRAW"}}], ...options});
  const s = step(both());
  eq([s.phase, s.activePlayer, hands(s), s.awaiting, s.priorityPlayer], ["DRAW", 1, [1, 1], null, 1], "her draw step's card: one each, and she has priority");
  eq(hands(step(both(), {more: {}})), [0, 2], "before: two for Maya");
  eq(hands(step([at(0, "battlefield", AC), at(1, "battlefield", INSIGHT)])), [0, 1], "Teferi's Ageless Insight leaves the step's first card alone, and so does the Collector");
  eq(hands(step([at(1, "battlefield", AC, TR)])), [0, 2], "Maya with both: her two");
  /* A dredge beside a first card the Insight leaves alone is the draw step's ordinary question. */
  const loam = step([at(0, "battlefield", AC), at(1, "battlefield", INSIGHT), at(1, "graveyard", LOAM)]);
  eq([loam.awaiting.kind, asked(loam)], ["dredge-draw", [1, "Draw a card", DREDGE]], "with a dredge, asked as it was before");
  const d = step([...both(), at(1, "graveyard", LOAM)]);
  eq([d.awaiting.kind, asked(d), cancelWay(d).way], ["replaced-draw", [1, REFLECT, DREDGE], null], "with a dredge: asked once, and it can't be canceled");
  take(d, REFLECT);
  eq([asked(d), hands(d), d.priorityPlayer], [[1, "Draw a card", DREDGE], [0, 0], null], "Maya's card first, in turn order: asked of it, and nobody has priority yet");
  take(d, "Draw a card");
  eq([hands(d), d.awaiting, d.priorityPlayer], [[1, 1], null, 1], "then Rob's, and the step goes on");
  const three = step([...both(), at(2, "battlefield", AC)], {seats: 3});
  eq(asked(three).slice(0, 2), [1, "Trey's Alms Collector: Trey and Maya each draw a card"], "two players' Collectors: whose, in the draw step too");
  /* (With three, Rob has the card of his own first turn, CR 103.8a.) */
  const was = hands(three);
  take(three, "Rob's");
  eq([hands(three).map((n, p) => n - was[p]), three.priorityPlayer], [[1, 1, 0], 1], "Rob's");
  /* Trey, asked of the card his Collector took from Rob's doubled one, leaves: Rob's is still drawn. */
  const left = enlarged([at(0, "battlefield", AC, TR), at(1, "battlefield", TR), at(2, "battlefield", AC), at(2, "hand", LOAM)], {seats: 3, at: {turn: 2, phase: "UPKEEP"}});
  moveObject(left, cardsIn(left, "hand", 2).find((id) => left.objects[id].card === LOAM), "graveyard", 2);
  advance(left);
  const held = hands(left);
  take(left, "Rob's");
  eq([asked(left)?.[0], hands(left).map((n, p) => n - held[p])], [2, [0, 1, 0]], "Maya has drawn; Trey is asked of his, Rob's waiting after it");
  concede(left, 2);
  eq([[0, 1].map((p) => hands(left)[p] - held[p]), left.awaiting, left.priorityPlayer], [[1, 1], null, 1], "Trey gone: Rob draws, and Maya has priority");
}
{
  /* Without a card that makes a draw larger, or without the Collector, the key changes nothing: the same questions, the same game. */
  const plain = (s) => { const {enlargedDraws, ...rest} = s; return rest; };
  for (const setup of [[at(0, "battlefield", AC)], [at(0, "battlefield", AC), at(1, "graveyard", LOAM)], [at(0, "battlefield", AC), at(1, "battlefield", LICH)],
    [at(1, "battlefield", TR)], [at(1, "battlefield", TR), at(1, "graveyard", LOAM)], [at(1, "battlefield", AC, TR)]])
    for (const count of [1, 2, 3]) {
      const run = (more) => { const s = told(setup, 1, count, {more}), seen = []; while (s.awaiting) { seen.push(awaitingChoice(s)); resolveAwaiting(s, [0]); } return [seen, plain(s)]; };
      eq(run(NOW), run({}), `${JSON.stringify(setup.map((x) => x.cards))}, a draw of ${count}: as before`);
    }
}
{
  /* At the table: the key saved with the match, and the game reopened and replayed; a match without it plays on as it did. */
  const cards = (name) => index.definition(name) ?? basicCards(name);
  const deck = (names) => Array.from({length: 60}, (_, i) => names[i % names.length]);
  for (const [name, more] of [["new", NOW], ["older", {}], ["said", {...NOW, insteadSaid: true}]]) {
    const storage = memoryStorage();
    const pod = {...more, passEmpty: true, endAsks: true, pilotRules: PILOT_RULES, seats: [
      {seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: deck(["Plains", "Plains", AC])},
      {seatId: "maya", name: "Maya", pilot: "house", commander: [], cards: deck(["Island", "Island", TR])}]};
    const room = await startRoom({storage, matchId: name, cards, pod, seed: "enlarged-1"});
    const has = (n, card) => room.view("rob").state.players[n].zones.Battlefield.cards.some((c) => c.name === card);
    const drew = [];
    for (let n = 0; n < 900 && drew.length < 2; n += 1) {
      const v = room.view("rob"), d = v.decision;
      if (!d) break;
      let answer = leastAnswer(d);
      if (d.kind === "priority") {
        const find = (test) => d.options.find(test);
        answer = {indices: [(find((o) => o.act === "play-land") ?? (has(0, AC) ? null : find((o) => o.act === "cast" && o.label.startsWith(AC))) ?? find((o) => o.act === "pass")).index]};
      }
      const before = room.view("rob").state, ready = has(0, AC) && has(1, TR);
      await room.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: d.id, ...answer});
      const after = room.view("rob").state;
      /* Into Maya's draw step from before it, both cards out: what her library lost is what she drew. */
      const size = (s, p) => s.players[p].zones.Library.count ?? s.players[p].zones.Library.cards?.length;
      if (ready && has(0, AC) && has(1, TR) && size(before, 1) !== size(after, 1)) drew.push([size(before, 0) - size(after, 0), size(before, 1) - size(after, 1)]);
    }
    ok(drew.length > 0, `${name}: Maya draws at the table with both cards out`);
    eq(drew[0][1], more.enlargedDraws ? 1 : 2, `${name}: ${more.enlargedDraws ? "one card for her, the other Rob's" : "two, as it was"}`);
    eq((await createMatchStore(storage, name).loadMatch()).pod.enlargedDraws, more.enlargedDraws, `${name}: its saved pod says which rule it plays by`);
    eq(room.view("rob").history.some((l) => l.text === `${AC}: Rob and Maya each draw a card instead`), more.insteadSaid === true, `${name}: its history ${more.insteadSaid ? "says why" : "is as it was"}`);
    eq((await openRoom({storage, matchId: name, cards})).fingerprint(), room.fingerprint(), `${name}: opened again, the same game`);
    ok((await replayMatch({storage, matchId: name, cards})).same, `${name}: and it replays to the same game`);
  }
  ok(/^ {6}enlargedDraws: true,$/m.test(readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8")), "a table's new match carries the key");
}

/* ---- the history says it (`insteadSaid`; game/room/history.mjs) ---- */
{
  const NAMES = ["Rob", "Maya", "Trey"], SAID = {insteadSaid: true};
  const set = (more, setup, seats = 2) => runScenario({name: "instead-said", seats, ...more, at: {turn: 1, phase: "UPKEEP"}, setup, steps: []}, index.definition, {}).state;
  const told = (events) => events.reduce((h, e) => addToHistory(h, e, NAMES), []).map((l) => l.text);
  const EACH = `${AC}: Rob and Maya each draw a card instead`, ONE = ["Rob drew a card", "Maya drew a card"];
  const rob = [at(0, "battlefield", AC)];
  const s = set(SAID, rob), events = drawing(s, [1], 2);
  eq(told(events), [EACH, ...ONE], "a draw of two replaced: said once, before the cards");
  const said = historyLines(events[0], NAMES)[0], collector = s.zones.battlefield[0];
  eq([said.actor, said.source, said.cards], [0, {name: AC, ref: collector}, [{name: AC, ref: collector}]], "by whom and with what, the card to be looked at");
  eq(told(drawing(set(SAID, rob), [1], 1)), ["Maya drew a card"], "one card is not replaced: nothing said");
  eq(told(drawing(set(SAID, rob), [0], 2)), ["Rob drew 2 cards"], "nor the Collector's own player's two");
  eq(told(drawing(set({}, rob), [1], 2)), ONE, "a match launched before: the events it had");
  const doubled = [...rob, at(1, "battlefield", TR)];
  eq(told(drawing(set({...SAID, ...NOW}, doubled), [1], 1)), [EACH, ...ONE], "one card made two by Thought Reflection, then replaced: said");
  eq(told(drawing(set(NOW, doubled), [1], 1)), ONE, "and not in a match launched before");
  /* As an effect resolves beside a dredge: its draws made one at a time, and it is said once. */
  const L = "Life from the Loam";
  const loam = set(SAID, [...rob, at(1, "graveyard", L), at(1, "library", "Island", "Island", "Island", "Island", "Island")]);
  const first = beginResolution(loam, [{effect: "draw", who: [1], count: 2}], {controller: 1, source: null});
  eq(told(first.events), [EACH, "Rob drew a card"], "beside a dredge: said before Maya is asked");
  const q = awaitingChoice(loam), rest = resolveAwaiting(loam, [q.options.find((o) => o.label === "Draw a card").index]);
  eq(told(Array.isArray(rest) ? rest : rest?.events ?? []), ["Maya drew a card"], "and not again after");
  /* Two players' Collectors: the one the drawing player chose is the one said. */
  const two = set(SAID, [...rob, at(2, "battlefield", AC)], 3);
  beginResolution(two, [{effect: "draw", who: [1], count: 2}], {controller: 1, source: null});
  const w = awaitingChoice(two), chose = resolveAwaiting(two, [w.options.find((o) => /Rob/.test(o.label)).index]);
  eq(told(Array.isArray(chose) ? chose : chose?.events ?? [])[0], EACH, "Rob's chosen over Trey's: Rob's said");
  for (const [f, re] of [["../game/room/table.mjs", /^ {6}insteadSaid: true,$/m], ["../game/room/room.mjs", /pod\?\.insteadSaid === true \? \{insteadSaid: true\}/]])
    ok(re.test(readFileSync(new URL(f, import.meta.url), "utf8")), `${f}: a new match carries the key`);
}

console.log(`engine-draws-replaced: ${checks} checks passed -- an opponent's two or more draws replaced, one each; whose of two players' asked of the drawing player before anything is drawn; departures; nobody to ask; an empty library; the pilot; beside dredge, the Collector first and then each one's own draw; a draw another effect made two, replaced once by each.`);
