/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, WAVE 2, PATH W2-S03 (planeswalkers and multi-face cards; graveyard and recursion; ROB-558):
 * every card the path loaded playable, each through its scenarios and offered from untapped lands, and what the scenarios
 * cannot reach of the engine changes it made.
 *
 * - The cards are the lane file `docs/engine/card-load-2026-11-28/lane-W2-S03.json` (25, Tiers 3 and 4). Each loaded one is
 *   a definition every table plays (`tableDefinition`), with its scenarios run here on its own. STOPPED names each card the
 *   path stopped on with the rule it needs, so loading one without moving it fails here.
 * - The engine words the path added are held directly: a "return two lands you control" cost (`returnToHand` `count`,
 *   Multani, Yavimaya's Avatar); "gain control of those permanents" (`targets: "those targets"`, Dack Fayden's emblem), the
 *   permanents a cast spell targets; "has all loyalty abilities of all other planeswalkers on the battlefield"
 *   (`apply.loyaltyAbilitiesOf`, Nicol Bolas, Dragon-God; CR 613.1f), and a choice from a hand and the battlefield at once
 *   (`zones: ["hand", "battlefield"]`, his +1), no search, so one is chosen if there is one; "creatures you control that are
 *   enchanted or equipped" and "Aura or Equipment attached to a creature you control" (Halvar, God of Battle: the selector's and
 *   the layers' `enchanted` and `equipped`, `attachedTo` a selector), and an Aura never attached to what it can't enchant (CR 701.3b).
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios, loadCardScripts} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* What the path stopped on, each with the rule it needs. */
const STOPPED = {
  /* Its -14 restarts the game (CR 726): every player's cards return to their libraries, a new game begins with the same
     players and starting player rules, and the cards Karn exiled are put onto the battlefield under its controller's control.
     The engine has no game restart, and a Karn without its ultimate is not the card. */
  "Karn Liberated": "restarting the game (CR 726.1-726.3), keeping the non-Aura permanent cards exiled with Karn",
  /* Not a rule this path owns (tokens, counters, searches): stopped on rather than built twice. */
  "Neoform": "a search whose mana value is exactly an amount (1 plus the sacrificed creature's, manaValueOf \"sacrificed\" plus 1: script/filter.mjs `exactly` takes a number or X only), and a card found by a search put onto the battlefield with an additional +1/+1 counter (chooseCard has no `withCounters`; CR 122.6)",
  /* Its first +1: three counters divided among one, two or three targets is a division its controller chooses as it is activated
     (CR 601.2d, 602.2b) -- built for a spell (\`divided\`, rules/actions.mjs) and for an ability only where the division is no
     choice (\`dividedAmong\`, The Earth Crystal); the compiler refuses it. */
  "Ajani, Mentor of Heroes": "an activated ability's total divided among its targets as it is activated, its controller's choice (CR 601.2d, 602.2b)",
  /* Mana, not this path's rules: */
  "Nissa, Resurgent Animist": "\"if this is the SECOND time this ability has resolved this turn\" (script/condition.mjs has firstResolution only), and digUntil's rest put on the bottom in a random order beside a card put into the hand",
};

/* ---- the list: 25 cards, every one either loaded and played or stopped on with its rule ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S03.json", import.meta.url), "utf8"));
eq(lane.schema, "library-load-lane@1", "the lane file's schema");
const names = lane.cards.map((c) => c.name);
eq(names.length, 25, "the lane has 25 cards");
eq(new Set(names).size, 25, "each once");
eq(Object.keys(STOPPED).filter((n) => !names.includes(n)), [], "each card stopped on is one of the lane's");
const loaded = names.filter((n) => !STOPPED[n]);
eq(loaded.filter((n) => !tableDefinition(n)).sort(), [], "every loaded card is a definition the table plays");
eq(Object.keys(STOPPED).filter((n) => tableDefinition(n)), [], "none of the stopped cards is defined: one loaded is moved off STOPPED");

/* ---- each card's scenarios, run ---- */
const cards = loadCardIndex();
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => loaded.includes(f.card));
eq(files.map((f) => f.card).sort(), [...loaded].sort(), "each has its scenarios");
const fromUntapped = (s) => s.pooledTaps === true && s.abilityTaps === true && s.xTaps === true && s.hybridTaps === true;
for (const file of files) {
  ok(file.scenarios.length >= 2, `${file.card}: at least two scenarios`);
  /* AGENTS.md, "A card's ways are checked from the state a player is in": one offer from untapped lands, the table's flags. */
  ok(file.scenarios.some(fromUntapped), `${file.card}: one scenario offers it from untapped lands, with the table's flags`);
  for (const scenario of file.scenarios) { runScenario(scenario, cards.definition, file.fixtures ?? {}); checks += 1; }
}

const scriptOf = (name) => structuredClone(loadCardScripts().find((f) => f.script.identity.name === name).script);

/* ---- "Return two lands you control to their owner's hand" (Multani; CR 602.2b, 118.3): a set of `count`, one offer each ---- */
{
  const multani = "Multani, Yavimaya's Avatar";
  eq(compileScript(scriptOf(multani)).problems, [], "Multani compiles");
  for (const bad of [0, 1.5, "two"]) {
    const loose = scriptOf(multani);
    loose.abilities[3].cost[1].count = bad;
    ok(compileScript(loose).problems.length > 0, `a returnToHand count of ${JSON.stringify(bad)} is refused`);
  }
  /* Three lands: three sets of two, each returning both lands of its set and no other. */
  const setup = [{seat: 0, zone: "battlefield", cards: ["Forest", "Island", "Mountain"]}, {seat: 0, zone: "graveyard", cards: [multani]}, {seat: 0, zone: "hand", cards: ["Wastes", "Wastes"]}];
  const {state} = runScenario({name: "multani sets", setup, steps: [{tap: "Forest"}, {tap: "Island"},
    {expect: [{offers: {kind: "activate", card: multani}, count: 3, costs: [["Forest", "Island"], ["Forest", "Mountain"], ["Island", "Mountain"]]}]},
    {activate: multani, returnToHand: ["Forest", "Mountain"]}, {resolve: true}]}, cards.definition);
  const where = (name) => Object.values(state.objects).filter((o) => o.card === name).map((o) => o.zone);
  eq([where("Forest"), where("Island"), where("Mountain"), where(multani)], [["hand"], ["battlefield"], ["hand"], ["hand"]], "the two of the set chosen return, and Multani with them");
}

/* ---- Nicol Bolas, Dragon-God (CR 613.1f, 606.3): other planeswalkers' own loyalty abilities, each its own ---- */
{
  const bolas = "Nicol Bolas, Dragon-God";
  eq(compileScript(scriptOf(bolas)).problems, [], "Bolas compiles");
  const loose = scriptOf(bolas);
  loose.abilities[0].affects = {what: "permanent", types: ["Creature"], controller: "you"};
  ok(compileScript(loose).problems.some((p) => /loyaltyAbilitiesOf/.test(p)), "loyaltyAbilitiesOf on anything but its source is refused");
  const layer = scriptOf(bolas);
  layer.abilities[0].layer = 7;
  ok(compileScript(layer).problems.some((p) => /layer 6/.test(p)), "loyaltyAbilitiesOf outside layer 6 is refused");
  /* Two alike planeswalkers, each with a -2 at a player and a non-loyalty ability: Bolas has both -2s, as two abilities, and
     neither tap ability. */
  const walker = {types: ["Planeswalker"], subtypes: ["Smoke"], manaCost: "{3}", colors: [], loyalty: 3, abilities: [
    {id: "a0", kind: "activated", text: "\u22122: Target player loses 3 life.", cost: [{atom: "removeCounters", self: true, counter: "loyalty", count: 2}],
      targets: [{what: "player"}], effects: [{effect: "loseLife", who: {target: 0}, amount: 3}], loyalty: -2, timing: "sorcery"},
    {id: "a1", kind: "activated", text: "{T}: You gain 1 life.", cost: [{atom: "{T}"}], targets: [], effects: [{effect: "gainLife", amount: 1}]}]};
  const {state} = runScenario({name: "bolas twice", setup: [{seat: 0, zone: "battlefield", cards: [bolas]}, {seat: 1, zone: "battlefield", cards: ["Walker", "Walker"]}],
    steps: [{expect: [{offers: {kind: "activate", card: bolas}, count: 8}]}]}, cards.definition, {Walker: walker});
  /* -3 at Bolas or either walker (3), the +1, and each walker's -2 at either player (4): two -2s, not one, and no tap ability
     (10). Each given ability is named by its walker. */
  const {legalActions} = await import("../game/engine/rules/actions.mjs");
  const given = legalActions(state, 0).filter((a) => a.kind === "activate" && a.label === bolas && (a.targets ?? []).some((t) => t?.kind === "player"));
  eq(new Set(given.map((a) => a.abilityId)).size, 2, "the two walkers' alike -2s are two abilities of Bolas's");
  const boost = {types: ["Instant"], manaCost: "{0}", colors: [], spell: {id: "s", text: "Put seven loyalty counters on target planeswalker.",
    targets: [{what: "permanent", types: ["Planeswalker"]}], effects: [{effect: "putCounter", targets: {target: 0}, counter: "loyalty", count: 7}]}};
  const lost = runScenario({name: "bolas -8", seats: 3, setup: [{seat: 0, zone: "battlefield", cards: [bolas]}, {seat: 0, zone: "hand", cards: ["Boost"]},
    {seat: 2, zone: "battlefield", cards: ["Walker"]}],
    steps: [{cast: "Boost", targets: [{card: bolas}]}, {resolve: true}, {activate: bolas, ability: "a3"}, {resolve: true}]}, cards.definition, {Walker: walker, Boost: boost});
  eq([lost.state.players[1].lost === true, lost.state.players[2].lost === true], [true, false], "-8: Maya, with no legendary creature or planeswalker, loses; Trey, with a planeswalker, does not");
}

/* ---- Halvar's selectors: `enchanted` is true, `attachedTo` "it" or a selector, nothing else ---- */
{
  const {compileSelector} = await import("../game/engine/script/filter.mjs");
  for (const bad of [{enchanted: false}, {attachedTo: true}, {attachedTo: ["Creature"]}, {attachedTo: {kinds: ["Creature"]}}]) {
    let refused = false;
    try { compileSelector({what: "permanent", ...bad}); } catch { refused = true; }
    ok(refused, `the selector ${JSON.stringify(bad)} is refused`);
  }
  /* Read on a board: the Brace on the Bear, the Gift on the Ogre. */
  const halvar = "Halvar, God of Battle // Sword of the Realms";
  eq(compileScript(scriptOf(halvar)).problems, [], "Halvar compiles: the layers read enchanted and equipped");
  const file = loadCardScenarios().map((f) => f.scenarios).find((f) => f.card === halvar);
  const {state} = runScenario({...file.scenarios[1], expect: []}, cards.definition, file.fixtures);
  const idOf = (name) => Object.values(state.objects).find((o) => o.card === name && o.zone === "battlefield").id;
  const fits = (selector, name) => compileSelector({what: "permanent", ...selector})(state, idOf(name), {controller: 0});
  eq(["Bear", "Ogre", "Halvar, God of Battle"].map((n) => fits({enchanted: true}, n)), [false, true, false], "enchanted: the Ogre alone");
  eq(["Brace", "Smoke Gift"].map((n) => fits({attachedTo: {types: ["Creature"], subtypes: ["Ogre"]}}, n)), [false, true], "attachedTo an Ogre: the Gift, not the Brace");
}

console.log(`engine-card-load-1128-w2-s03: ${checks} checks passed (${loaded.length} of 25 loaded, ${Object.keys(STOPPED).length} stopped on)`);
