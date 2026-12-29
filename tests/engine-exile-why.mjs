/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* WHAT A CARD IN EXILE SAYS ON ITS BUTTON, AND WHY ONE HAS NONE (ROB-780; game/engine/rules/from-graveyard.mjs). Real cards, exiled by
 * real cards, as a new match plays them: a cast its own words allow (Squee), a land and a spell another card lets be played (Light Up the
 * Stage), another player's card (Hostage Taker, "mana of any type"), another cost in place of the mana cost (airbend), a plotted card (CR
 * 702.170d), a suspended one (702.62a) and one exiled face down (406.3), which says nothing to a player who may not look at it. */
import assert from "node:assert/strict";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {legalActions, applyAction} from "../game/engine/rules/actions.mjs";
import {graveyardUse, whyNotFromExile, explainExile} from "../game/engine/rules/from-graveyard.mjs";
import {projectFor} from "../game/engine/projection.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const index = loadCardIndex();
const TAPS = {pooledTaps: true, xTaps: true, abilityTaps: true, abilityManaTaps: true, permittedTaps: true, flashbackTaps: true, escapeTaps: true, pricedTaps: true, hybridTaps: true, phyrexianTaps: true, alternativeTaps: true, convokeTaps: true};
const M = "Mountain", P = "Plains", I = "Island", B = "Swamp", SQUEE = "Squee, the Immortal", SPIRIT = "Selfless Spirit";
const table = ({field = [], hand = [], exile = [], hers = [], hersOut = [], steps = [], library}) => runScenario({name: "exile-why", ...TAPS, ...(library ? {library} : {}), setup: [
  {seat: 0, zone: "battlefield", cards: field}, {seat: 0, zone: "hand", cards: hand}, {seat: 0, zone: "exile", cards: exile},
  {seat: 1, zone: "battlefield", cards: hers}, {seat: 1, zone: "exile", cards: hersOut}], steps}, index.definition, {}).state;
const idOf = (s, name) => s.zones.exile.find((id) => (s.objects[id].card ?? s.objects[id].faceDownCard?.card) === name || s.objects[id].faceDownCard?.card === name);
const why = (s, name, seat = 0) => whyNotFromExile(s, seat, idOf(s, name), legalActions(s, seat));
const uses = (s, name) => [...new Set(legalActions(s, 0).filter((a) => a.objectId === idOf(s, name)).map((a) => JSON.stringify(graveyardUse(s, 0, a))))].map((x) => JSON.parse(x));
const tap = (...names) => names.map((name) => ({tap: name}));

{ /* its own words */
  const s = table({field: [M, M, M], exile: [SQUEE, SPIRIT], hersOut: [SQUEE]});
  eq([uses(s, SQUEE), why(s, SQUEE)], [[{way: "", cost: "{1}{R}{R}"}], null], "Squee, from exile, for its mana cost");
  eq([uses(s, SPIRIT), why(s, SPIRIT)], [[], null], "nothing lets this one be cast from there: no button, no reason");
  eq(whyNotFromExile(s, 0, s.zones.exile.filter((id) => s.objects[id].owner === 1)[0], legalActions(s, 0)), null, "and Maya's Squee is hers to cast, not ours to explain");
  const view = explainExile(table({field: [M, M], exile: [SQUEE, SPIRIT]}), projectFor(table({field: [M, M], exile: [SQUEE, SPIRIT]}), 0), 0);
  eq(view.players.map((p) => p.zones.Exile.cards.map((c) => c.why ?? null)), [["It costs {1}{R}{R}, and you can make 2 mana now.", null], []], "why, in the view");
  eq(why(table({field: [P, P, P], exile: [SQUEE]}), SQUEE), "It needs {R}, and nothing you have untapped makes it.", "no red at all");
}
{ /* the time */
  const s = table({field: [M, M, M], exile: [SQUEE]});
  s.phase = "UPKEEP"; eq(why(s, SQUEE), "Cast it in your main phase, with nothing on the stack.", "in your upkeep");
  s.activePlayer = 1; eq(why(s, SQUEE), "Cast it on your own turn.", "on another's turn");
}
{ /* a land and a spell another card lets be played */
  const s = table({field: [M, M, M, P, P], hand: ["Light Up the Stage"], library: ["Forest", SPIRIT], steps: [...tap(M, M, M), {cast: "Light Up the Stage"}, {resolve: true}]});
  eq([uses(s, "Forest"), uses(s, SPIRIT)], [[{way: "", cost: ""}], [{way: "", cost: "{1}{W}"}]], "the land is played, the Spirit cast");
  s.players[0].landsPlayed = 1; eq(why(s, "Forest"), "You've played your land for this turn.", "the land drop is used");
  for (const id of s.zones.battlefield) s.objects[id].tapped = true;
  eq(why(s, SPIRIT), "It costs {1}{W}, and you can make 0 mana now.", "nothing untapped");
}
{ /* another player's card, in that player's pile */
  const steps = [...tap(I, B, M, M), {cast: "Hostage Taker"}, {resolve: true}, {choose: [SPIRIT]}, {resolve: true}];
  const s = table({field: [I, B, M, M, M, M], hand: ["Hostage Taker"], hers: [SPIRIT], steps});
  eq(s.objects[idOf(s, SPIRIT)].owner, 1, "it is Maya's");
  eq(why(s, SPIRIT), "It costs {1}{W}: tap your lands for the mana first, then cast it.", "no color is missing: mana of any type pays, once it is made");
  for (let n = 0; n < 2; n += 1) applyAction(s, 0, legalActions(s, 0).find((a) => a.kind === "activate-mana"));
  eq([uses(s, SPIRIT), why(s, SPIRIT)], [[{way: "", cost: "{1}{W}"}], null], "and with two red in the pool it is offered");
  const short = table({field: [I, B, M, M, M], hand: ["Hostage Taker"], hers: [SPIRIT], steps});
  eq(why(short, SPIRIT), "It costs {1}{W}, and you can make 1 mana now.", "one land short");
  const view = explainExile(short, projectFor(short, 0), 0);
  eq(view.players.map((p) => p.zones.Exile.cards.map((c) => c.why ?? null)), [[], ["It costs {1}{W}, and you can make 1 mana now."]], "said in Maya's pile, where it lies");
  eq(whyNotFromExile(short, 1, idOf(short, SPIRIT), legalActions(short, 1)), null, "and not to Maya, who may not cast it");
}
{ /* another cost in place of its mana cost (airbend) */
  const s = table({field: [P, P, P, P, SQUEE], hand: ["Avatar's Wrath"], steps: [...tap(P, P, P, P), {cast: "Avatar's Wrath", targets: [[]]}, {resolve: true}]});
  eq(why(s, SQUEE), "It costs {2}, and you can make 0 mana now.", "the {2} that casts it, not its mana cost");
}
{ /* plotted: a later turn, then for nothing */
  const plot = [...tap(I, I, I, I), {plot: "Loan Shark"}];
  const s = table({field: [I, I, I, I], hand: ["Loan Shark"], steps: plot});
  eq([uses(s, "Loan Shark"), why(s, "Loan Shark")], [[], "You can cast it on a later turn."], "plotted this turn");
  const next = table({field: [I, I, I, I], hand: ["Loan Shark"], library: [P, P, P, P], steps: [...plot, {to: {turn: 3, phase: "MAIN1"}}]});
  eq([uses(next, "Loan Shark"), why(next, "Loan Shark")], [[{way: "", cost: "", also: "no mana cost"}], null], "on a later turn, without paying its mana cost");
  next.phase = "UPKEEP"; eq(why(next, "Loan Shark"), "Cast it in your main phase, with nothing on the stack.", "as a sorcery");
}
{ /* suspended */
  const s = table({field: [P], exile: ["Heroes Remembered"]}), id = idOf(s, "Heroes Remembered");
  Object.assign(s.objects[id], {suspended: true, counters: {time: 3}});
  eq(why(s, "Heroes Remembered"), "Suspended: it can be cast when its last time counter is removed, and it has three.", "how many turns it waits");
  eq(whyNotFromExile(s, 1, id, legalActions(s, 1)), null, "its owner's to wait for");
}
{ /* face down: the card it is, to the player who may look at it; to anyone else, nothing (CR 406.3) */
  const GANDALF = "Gandalf, Goblins' Bane // Flameshape", steps = [...tap(M, M), {cast: "Flameshape"}, {resolve: true}];
  const s = table({field: [M, M, "Archivist", M, P], hand: [GANDALF], library: [SPIRIT, SQUEE], steps});
  eq(s.objects[idOf(s, SPIRIT)].faceDown, true, "exiled face down");
  eq(uses(s, SPIRIT), [{way: "", cost: "{1}{W}"}], "with a Wizard, its button names its cost");
  eq(why(s, SQUEE), "It costs {1}{R}{R}, and you can make 2 mana now.", "to the player who may play it, its reason");
  eq([idOf(s, SPIRIT), idOf(s, SQUEE)].map((id) => s.objects[id].faceDown), [true, true], "asking turns nothing face up");
  eq(whyNotFromExile(s, 1, idOf(s, SQUEE), legalActions(s, 1)), null, "to Maya, nothing");
  const view = explainExile(s, projectFor(s, 1), 1);
  eq(view.players[0].zones.Exile.cards.filter((c) => c.faceDown).map((c) => [c.name, c.faceDownName ?? null, c.why ?? null]), [[null, null, null], [null, null, null]], "nor in her view");
  const alone = table({field: [M, M, M, M, M], hand: [GANDALF], library: [SPIRIT, SQUEE], steps});
  eq([uses(alone, SQUEE), why(alone, SQUEE)], [[], null], "with no Wizard, Squee face down has no words of its own to be cast by (CR 406.3a)");
}
console.log(`engine-exile-why: ${checks} checks passed`);
