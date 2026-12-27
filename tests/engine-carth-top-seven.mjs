/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* CARTH THE LION SHOWS THE TOP SEVEN (ROB-707). Rob, 2026-12-27: Carth the Lion entered the battlefield, and he was not shown
 * the top seven cards of his library to choose a planeswalker card from.
 *
 * Oracle: "Whenever Carth enters or a planeswalker you control dies, look at the top seven cards of your library. You may reveal
 * a planeswalker card from among them and put it into your hand. Put the rest on the bottom of your library in a random order."
 *
 * The cause was the `dig` effect (game/engine/script/effects/asking.mjs), not Carth's script: with no planeswalker among the
 * seven, nobody was asked and the seven went to the bottom unseen; with one, the question listed only the planeswalkers. Now:
 *   - a dig that can take only some of the cards it looks at says every card looked at (`looked`, in the order looked at, each
 *     marked `offered` or not), and the board draws them above the choices (tests/board-dig-looked.mjs);
 *   - with nothing of the kind among them, the looker is shown the seven as an acknowledgment (`ack`), and the seven go to the
 *     bottom once it is answered.
 * Both of Carth's triggers are played from his real definition: he enters, and a planeswalker his controller controls dies.
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {awaitingChoice} from "../game/engine/rules/turn.mjs";
import {cardsIn} from "../game/engine/state/index.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const filler = (name) => ({types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2, name});
const SEEN = ["Seen Bear 1", "Seen Bear 2", "Seen Bear 3", "Seen Bear 4", "Seen Bear 5", "Seen Bear 6", "Seen Bear 7"];
const fixtures = Object.fromEntries([...SEEN, "Eighth Bear"].map((n) => [n, filler(n)]));
const play = (scenario) => runScenario({name: "ROB-707", ...scenario}, index.definition, fixtures);
const names = (state, ids) => ids.map((id) => state.objects[id].card);
const library = (state) => names(state, cardsIn(state, "library", 0));

/* Carth cast from four lands, and his enters trigger put on the stack and resolving. */
const CAST = {
  setup: [{seat: 0, zone: "battlefield", cards: ["Swamp", "Forest", "Wastes", "Wastes"]}, {seat: 0, zone: "hand", cards: ["Carth the Lion"]}],
  steps: [{tap: "Swamp"}, {tap: "Forest"}, {tap: "Wastes"}, {tap: "Wastes"}, {cast: "Carth the Lion"}, {resolve: true}, {resolve: true}],
};
/* Maya's Lightning Bolt kills Rob's Wandering Emperor while Carth is on Rob's battlefield. */
const DIES = {
  setup: [{seat: 0, zone: "battlefield", cards: ["Carth the Lion", "The Wandering Emperor"]}, {seat: 1, zone: "battlefield", cards: ["Mountain"]},
    {seat: 1, zone: "hand", cards: ["Lightning Bolt"]}],
  steps: [{to: {turn: 2, phase: "MAIN1"}}, {tap: "Mountain", seat: 1},
    {cast: "Lightning Bolt", seat: 1, targets: [{card: "The Wandering Emperor", seat: 0}]}, {resolve: true}, {resolve: true}],
};
const WITH_ONE = ["Seen Bear 1", "Seen Bear 2", "Elspeth, Sun's Champion", "Seen Bear 4", "Seen Bear 5", "Seen Bear 6", "Seen Bear 7", "Eighth Bear"];
const WITH_AJANI = ["Seen Bear 1", "Seen Bear 2", "Seen Bear 3", "Seen Bear 4", "Seen Bear 5", "Seen Bear 6", "Ajani, the Greathearted", "Eighth Bear"];
const WITH_NONE = [...SEEN, "Eighth Bear"];

/* ---- 1. Carth enters, a planeswalker among the seven: all seven shown, the planeswalker the one choice ---- */
{
  const {state} = play({library: WITH_ONE, ...CAST});
  const choice = awaitingChoice(state);
  ok(choice !== null && state.awaiting?.effect === "dig", "Carth enters: Rob is asked about the top seven");
  eq([choice.mode, choice.min, choice.max], ["many", 0, 1], "up to one: \"you may reveal\"");
  eq(choice.options.map((o) => o.label), ["Elspeth, Sun's Champion"], "the one card that may be taken is Elspeth");
  eq((choice.looked ?? []).map((l) => l.label), WITH_ONE.slice(0, 7), "and every one of the seven is shown, in the order looked at");
  eq((choice.looked ?? []).filter((l) => l.offered).map((l) => l.label), ["Elspeth, Sun's Champion"], "only Elspeth marked as one to take");
  ok((choice.looked ?? []).every((l) => typeof l.cardId === "number" && state.objects[l.cardId]?.zone === "library"), "each shown card is the library card itself");
}
{
  const {state} = play({library: WITH_ONE, ...CAST, steps: [...CAST.steps, {answer: [0]}]});
  eq(names(state, cardsIn(state, "hand", 0)), ["Elspeth, Sun's Champion"], "Elspeth taken into Rob's hand");
  const lib = library(state);
  eq([lib.length, lib[0]], [19, "Eighth Bear"], "19 cards left; the eighth card is now on top");
  eq(lib.slice(-6).sort(), WITH_ONE.slice(0, 7).filter((n) => n !== "Elspeth, Sun's Champion").sort(), "the other six went to the bottom");
  eq(state.awaiting, null, "and nothing more is asked");
}
{
  const {state} = play({library: WITH_ONE, ...CAST, steps: [...CAST.steps, {answer: []}]});
  eq(names(state, cardsIn(state, "hand", 0)), [], "Rob declines: nothing taken");
  eq(library(state).slice(-7).sort(), WITH_ONE.slice(0, 7).sort(), "all seven to the bottom, Elspeth too");
}

/* ---- 2. Carth enters, no planeswalker among the seven: the seven still shown, then to the bottom ---- */
{
  const {state} = play({library: WITH_NONE, ...CAST});
  const choice = awaitingChoice(state);
  ok(choice !== null, "Carth enters with no planeswalker on top: Rob is still shown what he looked at");
  eq([choice.mode, choice.min, choice.max], ["ack", 0, 0], "nothing to choose: seen, and OK");
  eq(choice.title, "Top 7 of your library: no planeswalker card to take", "the question says why nothing is taken");
  eq(choice.options.map((o) => o.label), SEEN, "all seven, in the order looked at");
  eq(library(state).slice(0, 7), SEEN, "nothing has moved before Rob has seen them");
}
{
  const {state} = play({library: WITH_NONE, ...CAST, steps: [...CAST.steps, {answer: []}]});
  eq(names(state, cardsIn(state, "hand", 0)), [], "nothing taken");
  const lib = library(state);
  eq([lib.length, lib[0]], [20, "Eighth Bear"], "all 20 still in the library, the eighth card now on top");
  eq(lib.slice(-7).sort(), [...SEEN].sort(), "the seven went to the bottom");
  eq(state.awaiting, null, "and nothing more is asked");
}

/* ---- 3. A planeswalker Rob controls dies: the same look, both ways ---- */
{
  const {state} = play({library: WITH_AJANI, ...DIES});
  const choice = awaitingChoice(state);
  ok(choice !== null && state.awaiting?.player === 0, "the Wandering Emperor dies: Rob, her controller, is asked");
  eq(choice.options.map((o) => o.label), ["Ajani, the Greathearted"], "Ajani the one to take");
  eq((choice.looked ?? []).map((l) => l.label), WITH_AJANI.slice(0, 7), "and all seven shown");
}
{
  const {state} = play({library: WITH_AJANI, ...DIES, steps: [...DIES.steps, {answer: [0]}]});
  eq(names(state, cardsIn(state, "hand", 0)), ["Ajani, the Greathearted"], "Ajani taken into Rob's hand");
  eq(names(state, cardsIn(state, "graveyard", 0)).includes("The Wandering Emperor"), true, "the Wandering Emperor is in his graveyard");
  eq(library(state).slice(-6).sort(), WITH_AJANI.slice(0, 6).sort(), "the six others to the bottom");
}
{
  const {state} = play({library: WITH_NONE, ...DIES});
  const choice = awaitingChoice(state);
  eq([choice?.mode, choice?.options.map((o) => o.label)], ["ack", SEEN], "she dies with no planeswalker on top: the seven shown");
  const after = play({library: WITH_NONE, ...DIES, steps: [...DIES.steps, {answer: []}]}).state;
  eq([library(after)[0], library(after).slice(-7).sort()], ["Eighth Bear", [...SEEN].sort()], "then to the bottom; the eighth on top");
  eq(names(after, cardsIn(after, "hand", 0)), [], "and nothing taken");
}

/* ---- 4. Only Rob's planeswalkers: Maya's dying asks Rob nothing ---- */
{
  const {state} = play({library: WITH_ONE,
    setup: [{seat: 0, zone: "battlefield", cards: ["Carth the Lion", "Mountain"]}, {seat: 0, zone: "hand", cards: ["Lightning Bolt"]},
      {seat: 1, zone: "battlefield", cards: ["The Wandering Emperor"]}],
    steps: [{tap: "Mountain"}, {cast: "Lightning Bolt", targets: [{card: "The Wandering Emperor", seat: 1}]}, {resolve: true}]});
  eq(names(state, cardsIn(state, "graveyard", 1)).includes("The Wandering Emperor"), true, "Maya's Wandering Emperor dies");
  eq([state.awaiting, library(state).slice(0, 7)], [null, WITH_ONE.slice(0, 7)], "not Rob's: no look, and his library is untouched");
}

console.log(`engine-carth-top-seven: ${checks} checks passed -- Carth shows the top seven when he enters and when a planeswalker of his dies, with a planeswalker to take or none.`);
