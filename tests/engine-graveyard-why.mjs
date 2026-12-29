/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* WHAT A GRAVEYARD CARD'S BUTTON SAYS, AND WHY ONE HAS NONE (ROB-771; game/engine/rules/from-graveyard.mjs). Real cards, as a new match
 * plays them: the name and cost of each way to use one (flashback CR 702.34, escape 702.138, a cast its own words allow, a land and a spell
 * another card lets be played, an activated ability of the graveyard 113.6), and the reason for one that could be used but not now:
 * the time, the cards to exile, the mana, its color. And silence, for a card nothing lets be used, for another's, and for one offered. */
import assert from "node:assert/strict";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {legalActions} from "../game/engine/rules/actions.mjs";
import {graveyardUse, whyNotFromGraveyard, explainGraveyard} from "../game/engine/rules/from-graveyard.mjs";
import {projectFor} from "../game/engine/projection.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const index = loadCardIndex();
const TAPS = {pooledTaps: true, xTaps: true, abilityTaps: true, abilityManaTaps: true, permittedTaps: true, flashbackTaps: true, escapeTaps: true, pricedTaps: true, hybridTaps: true, phyrexianTaps: true, alternativeTaps: true, convokeTaps: true};
const M = "Mountain", P = "Plains", B = "Swamp", SQUEE = "Squee, the Immortal";
const table = (field, grave, more = {}) => runScenario({name: "graveyard-why", ...TAPS, setup: [{seat: 0, zone: "battlefield", cards: field},
  {seat: 0, zone: "graveyard", cards: grave}, {seat: 1, zone: "battlefield", cards: ["Forest"]}, {seat: 1, zone: "graveyard", cards: [SQUEE]}], steps: [], ...more}, index.definition, {}).state;
const idOf = (s, name) => s.zones.graveyard[0].find((id) => s.objects[id].card === name);
const why = (s, name) => whyNotFromGraveyard(s, 0, idOf(s, name), legalActions(s, 0));
/* Each way to use a card, once, however many targets it comes in. */
const uses = (s, name) => [...new Set(legalActions(s, 0).filter((a) => a.objectId === idOf(s, name)).map((a) => JSON.stringify(graveyardUse(s, 0, a))))].map((x) => JSON.parse(x));

{ /* the buttons */
  const s = table([M, M, M, P, P, P], [SQUEE, "Faithless Looting", "Sevinne's Reclamation", "Selfless Spirit"]);
  eq(uses(s, SQUEE), [{way: "", cost: "{1}{R}{R}"}], "Squee, by its own words, for its mana cost");
  eq(uses(s, "Faithless Looting"), [{way: "Flashback", cost: "{2}{R}"}], "flashback, for the flashback cost and not {R}");
  eq(uses(s, "Sevinne's Reclamation"), [{way: "Flashback", cost: "{4}{W}"}], "one way, though it has more than one target");
  eq(why(s, SQUEE), null, "one that is offered needs no reason");
  eq([uses(s, "Selfless Spirit"), why(s, "Selfless Spirit")], [[], null], "nothing lets this one be cast from there: no button, no reason");
  eq(graveyardUse(s, 0, legalActions(s, 0).find((a) => a.kind === "activate-mana")), null, "a land's tap is no use of a graveyard card");
  /* Hers has an ability of the graveyard that would have a reason, were it ours. */
  const hers = table([M], [SQUEE], {setup: [{seat: 0, zone: "battlefield", cards: [M]}, {seat: 1, zone: "graveyard", cards: ["Salvation Colossus"]}]});
  eq(whyNotFromGraveyard(hers, 0, hers.zones.graveyard[1][0], legalActions(hers, 0)), null, "nor is Maya's Colossus ours to explain");
}
{
  const s = table([M, M, M, "Underworld Breach"], [SQUEE, P, P, P]);
  eq(uses(s, SQUEE), [{way: "", cost: "{1}{R}{R}"}, {way: "Escape", cost: "{1}{R}{R}", also: "exile three other cards"}], "its own cast and Breach's escape");
}
{
  const s = table([M, M, P, P, "Serra Paragon"], [P, "Selfless Spirit"]);
  eq([uses(s, P), uses(s, "Selfless Spirit")], [[{way: "", cost: ""}], [{way: "", cost: "{1}{W}"}]], "a land and a spell Serra Paragon lets be played");
}
{ /* a cast paid in life (Nashi, Moon Sage's Scion; CR 118.9): the life, not "no mana cost" */
  const s = table([P], ["Selfless Spirit"]), id = idOf(s, "Selfless Spirit");
  s.effects = [...(s.effects ?? []), {id: "life-instead", rule: "may-play", player: 0, affects: {ids: [id]}, payLife: "manaValue"}];
  eq(uses(s, "Selfless Spirit"), [{way: "", cost: "", also: "pay 2 life"}], "its mana value in life");
}
{ /* the mana */
  eq(why(table([M, M], [SQUEE]), SQUEE), "It costs {1}{R}{R}, and you can make 2 mana now.", "too little mana");
  eq(why(table([M, M], ["Faithless Looting"]), "Faithless Looting"), "It costs {2}{R}, and you can make 2 mana now.", "the flashback cost is the one named");
  eq(why(table([P, P, P], [SQUEE]), SQUEE), "It needs {R}, and nothing you have untapped makes it.", "no red at all");
  eq(why(table([P, P, M], [SQUEE]), SQUEE), "It needs {R}{R}, and you can make only {R} now.", "too little red");
  eq(why(table([M], ["Salvation Colossus"]), "Salvation Colossus"), "It costs 8 energy, and you have 0.", "an unearth paid with energy");
}
{ /* the cards to exile, and the way itself, paid from untapped lands (ROB-762) */
  const MONARCH = "Squee, Dubious Monarch", four = [P, P, P, P], s = table([M, M, M, M], [MONARCH, ...four]);
  eq([uses(s, MONARCH), why(s, MONARCH)], [[{way: "", cost: "{3}{R}", also: "exile four other cards"}], null], "its other cost, for its button");
  eq(why(table([M, M, M], [MONARCH, ...four]), MONARCH), "It costs {3}{R}, and you can make 3 mana now.", "and a Mountain short of it");
  eq(why(table([M, M, M, M], ["Squee, Dubious Monarch", P]), "Squee, Dubious Monarch"), "It needs four other cards in your graveyard to exile, and there is one.", "one other");
  eq(why(table([M, M, M, M], ["Squee, Dubious Monarch", P, P]), "Squee, Dubious Monarch"), "It needs four other cards in your graveyard to exile, and there are two.", "two others");
}
{ /* the time comes before the mana */
  const s = table([M], [SQUEE, "Salvation Colossus"]);
  s.activePlayer = 1;
  eq([why(s, SQUEE), why(s, "Salvation Colossus")], ["Cast it on your own turn.", "Use it on your own turn."], "on another's turn");
  s.activePlayer = 0; s.phase = "UPKEEP";
  eq(why(s, SQUEE), "Cast it in your main phase, with nothing on the stack.", "in your upkeep");
}
{
  const s = table([B, "Serra Paragon"], [P]);
  s.players[0].landsPlayed = 1;
  eq(why(s, P), "You've played your land for this turn.", "the land drop is used");
}
{ /* the view carries it, on the seat's own cards alone */
  const s = table([M, M], [SQUEE, "Selfless Spirit"]), view = explainGraveyard(s, projectFor(s, 0), 0);
  eq(view.players.map((p) => p.zones.Graveyard.cards.map((c) => c.why ?? null)), [["It costs {1}{R}{R}, and you can make 2 mana now.", null], [null]], "why, in the view");
}
console.log(`engine-graveyard-why: ${checks} checks passed`);
