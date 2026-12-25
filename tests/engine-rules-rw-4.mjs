/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* RULES WAVE RW-4 (ROB-614, 2026-12-04): replacements, statics and layers -- each rule the 2026-11-28 load's Wave 2 stopped on,
 * proven directly, one section per Linear key, with the card it loads played through its scenarios.
 *
 * - ROB-605: a layer-7c amount counted for each creature it affects, against that creature (Coat of Arms; script/filter.mjs,
 *   `sharesCreatureTypeWithIt`, read with the layers' `affected`).
 * - ROB-589: a card put onto the battlefield with an additional counter, as it enters (Neoform; effects/asking.mjs, a
 *   chooseCard destination's `withCounters`; effects/zones.mjs, moveOne).
 * - ROB-586: naming a card (CR 201.3): any card's name, the player's choice, from the oracle data (Tamiyo, Collector of Tales;
 *   effects/asking.mjs, chooseCardName; game/engine/cards/card-names.mjs).
 * - ROB-587: "spells and abilities your opponents control can't cause you to discard cards or sacrifice permanents" (Tamiyo;
 *   rules/statics.mjs, opponentCantCause).
 * - ROB-606: a prevention shield over you and your planeswalkers from sources you don't control, each prevented damage dealt
 *   back by its source's type (Comeuppance; rules/replacement.mjs, effects/permanents.mjs effectUntil, effects/index.mjs
 *   runFollowUps' `if`).
 * - ROB-602: a draw replaced by a choice asked of the drawing player, each draw on its own (Underrealm Lich; rules/statics.mjs
 *   drawReplacements, effects/zones.mjs, effects/asking.mjs replacedDraw, rules/turn.mjs "replaced-draw").
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {compileSelector} from "../game/engine/script/filter.mjs";
import {ASKING, cardNamesAllowed} from "../game/engine/script/effects/asking.mjs";
import {isPrimitive} from "../game/engine/vocabulary.mjs";
import {opponentCantCause, drawReplacements, STATIC_RULES} from "../game/engine/rules/statics.mjs";
import {drawReplacedWays} from "../game/engine/script/effects/zones.mjs";
import {awaitingChoice, cancelWay, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {cardsIn} from "../game/engine/state/index.mjs";
import {characteristicsOf} from "../game/engine/rules/layers.mjs";
import {cardNamesFrom, moduleText} from "../game/tools/engine-card-names.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const files = loadCardScenarios().map((f) => f.scenarios);
const at = (seat, zone, ...cards) => ({seat, zone, cards});
const idOf = (state, name, zone = "battlefield") => Object.keys(state.objects).map(Number).find((id) => state.objects[id].card === name && state.objects[id].zone === zone);
/* A card loaded: a definition the table plays, every scenario of its run. */
function loaded(name) {
  ok(index.resolve(name)?.playable === true && Boolean(tableDefinition(name)), `${name} is a definition the table plays`);
  const file = files.find((f) => f.card === name);
  ok(file && file.scenarios.length >= 2, `${name} has its scenarios`);
  for (const scenario of file.scenarios) { runScenario(scenario, index.definition, file.fixtures ?? {}); checks += 1; }
  return file;
}
const play = (scenario, fixtures = {}) => runScenario({name: "rw-4", ...scenario}, index.definition, fixtures).state;

/* ---- ROB-605: a layer-7c amount counted for each affected creature (Coat of Arms) ---- */
{
  loaded("Coat of Arms");
  const kin = (subtype) => ({types: ["Creature"], subtypes: [subtype], manaCost: "{1}", colors: ["G"], power: 1, toughness: 1});
  const s = play({setup: [at(0, "battlefield", "Coat of Arms", "Grizzly Bears", "Grizzly Bears", "Llanowar Elves"), at(1, "battlefield", "Elvish Mystic")]},
    {"Grizzly Bears": {...kin("Bear"), power: 2, toughness: 2}, "Llanowar Elves": kin("Elf"), "Elvish Mystic": kin("Elf")});
  const bears = cardsIn(s, "battlefield").filter((id) => s.objects[id].card === "Grizzly Bears");
  const elves = idOf(s, "Llanowar Elves"), mystic = idOf(s, "Elvish Mystic");
  /* Each Bear counts the other Bear (+1); each Elf the other Elf, whoever controls it (+1). */
  eq(bears.map((id) => characteristicsOf(s, id).power), [3, 3], "each Grizzly Bears 3/3: the other Bear");
  eq([characteristicsOf(s, elves).power, characteristicsOf(s, mystic).toughness], [2, 2], "each Elf +1/+1: the other Elf, either player's");
  const shares = compileSelector({what: "permanent", types: ["Creature"], sharesCreatureTypeWithIt: true});
  eq([shares(s, bears[1], {affected: bears[0]}), shares(s, bears[0], {affected: bears[0]}), shares(s, elves, {affected: bears[0]}), shares(s, bears[1], {})],
    [true, false, false, false], "another sharing a type with the creature counted for; not itself, not an Elf, nor with none counted for");
  assert.throws(() => compileSelector({what: "permanent", sharesCreatureTypeWithIt: "yes"}), /sharesCreatureTypeWithIt/, "only true");
  checks += 1;
}

/* ---- ROB-589: onto the battlefield with an additional +1/+1 counter, as it enters (Neoform) ---- */
{
  const file = loaded("Neoform");
  ok(file.scenarios.some((sc) => /Hardened Scales/.test(sc.name)) && file.scenarios.some((sc) => /Fathom Mage/.test(sc.name)),
    "the counter is placed as it enters: Hardened Scales adds one, and Fathom Mage's counter trigger fires");
}

/* ---- ROB-586: naming a card (CR 201.3) ---- */
{
  loaded("Tamiyo, Collector of Tales");
  ok(isPrimitive("chooseCardName") && typeof ASKING.chooseCardName?.open === "function", "chooseCardName: a primitive, and a decision");
  const nonland = cardNamesAllowed({nonTypes: ["Land"]});
  ok(nonland.includes("Lightning Bolt") && nonland.includes("Grizzly Bears"), "a nonland card name: any card's, in the game or not");
  ok(!nonland.includes("Forest") && !nonland.includes("Island"), "never a land's");
  ok(cardNamesAllowed({}).includes("Forest") && cardNamesAllowed({}).length > nonland.length, "every name, unfiltered");
  const oracle = JSON.parse(readFileSync(new URL("../data/engine/oracle.json", import.meta.url), "utf8"));
  eq(readFileSync(new URL("../game/engine/cards/card-names.mjs", import.meta.url), "utf8"), moduleText(cardNamesFrom(oracle)), "card-names.mjs is what the oracle data says");
  /* The +1 at a table: the player picks a letter, then a name; nothing in code picks it. */
  const s = play({setup: [at(0, "battlefield", "Tamiyo, Collector of Tales")],
    steps: [{activate: "Tamiyo, Collector of Tales", ability: "a1"}, {resolve: true}]});
  const letters = awaitingChoice(s);
  ok(letters.options.some((o) => o.label === "L") && !letters.options.some((o) => /Forest/.test(o.label)), "first its letter");
  resolveAwaiting(s, [letters.options.find((o) => o.label === "L").index]);
  /* Under L, about 980 names: ranges of them until the names fit a step (ROB-635; tests/engine-name-question.mjs). */
  const toBolt = () => {
    for (let n = 0; n < 6; n += 1) {
      const d = awaitingChoice(s), bolt = d.options.find((o) => o.label === "Lightning Bolt");
      if (bolt) return d;
      const range = d.options.find((o) => { const [a, b] = o.label.split("\u2013"); return b && a.localeCompare("Lightning Bolt".slice(0, a.length)) <= 0 && b.localeCompare("Lightning Bolt".slice(0, b.length)) >= 0; });
      resolveAwaiting(s, [range.index]);
    }
    return awaitingChoice(s);
  };
  const names = toBolt();
  ok(names.options.some((o) => o.label === "Lightning Bolt") && names.options.some((o) => o.label === "Back"), "then a name under it, or back");
  while (s.awaiting?.letter !== null) resolveAwaiting(s, [awaitingChoice(s).options.find((o) => o.label === "Back").index]);
  ok(awaitingChoice(s).options.some((o) => o.label === "L") && s.awaiting.letter === null, "back, step by step, to the letters");
  resolveAwaiting(s, [awaitingChoice(s).options.find((o) => o.label === "L").index]);
  resolveAwaiting(s, [toBolt().options.find((o) => o.label === "Lightning Bolt").index]);
  ok(s.awaiting === null || s.awaiting.effect !== "chooseCardName", "a name chosen, and the rest of the ability goes on");
  /* No name the selector allows: nothing to ask. */
  const empty = play({setup: [at(0, "battlefield", "Tamiyo, Collector of Tales")]});
  eq(ASKING.chooseCardName.open(empty, {selector: {types: ["Land"], nonTypes: ["Land"]}}, {controller: 0, source: null}), false, "no name to choose, no question");
  /* The selector's grammar: card types only (script/schema.mjs). */
  const tamiyo = JSON.parse(readFileSync(new URL("../game/engine/cards/t/tamiyo-collector-of-tales.json", import.meta.url), "utf8"));
  ok(compileScript(tamiyo).definition !== null, "Tamiyo compiles, naming a nonland card");
  const bad = structuredClone(tamiyo);
  bad.abilities.find((x) => (x.effects ?? []).some((e) => e.effect === "chooseCardName")).effects[0].selector = {nonTypes: ["Land"], subtypes: ["Creature"]};
  ok(compileScript(bad).definition === null, "a name chosen by anything but card types is refused");
  const worse = structuredClone(tamiyo);
  worse.abilities.find((x) => (x.effects ?? []).some((e) => e.effect === "chooseCardName")).effects[0].selector = {nonTypes: ["Swamp"]};
  ok(compileScript(worse).definition === null, "and by a word no card type is");
}

/* ---- ROB-587: opponents' spells and abilities can't cause you to discard or sacrifice ---- */
{
  const s = play({setup: [at(0, "battlefield", "Tamiyo, Collector of Tales")]});
  eq([opponentCantCause(s, 0, "discard", {controller: 1}), opponentCantCause(s, 0, "sacrifice", {controller: 1})], [true, true], "Maya's spell can't make Rob discard or sacrifice");
  eq([opponentCantCause(s, 0, "discard", {controller: 0}), opponentCantCause(s, 1, "discard", {controller: 0}), opponentCantCause(s, 0, "discard", null)], [false, false, false],
    "his own still can; Maya is not shielded; nothing resolving, nothing to stop");
  ok(STATIC_RULES["opponents-cant-cause"] !== undefined, "a rule a static can change");
}

/* ---- ROB-606: prevented, and dealt back by its source's type (Comeuppance) ---- */
{
  const file = loaded("Comeuppance");
  for (const word of [/creature source/i, /noncreature spell/i, /noncreature permanent/i, /Planeswalkers Rob controls/, /Sources Rob controls are not prevented/, /Only Rob and his planeswalkers/, /This turn only/])
    ok(file.scenarios.some((sc) => word.test(sc.name)), `a scenario: ${word}`);
}

/* ---- ROB-602: a draw replaced by a choice asked of the drawing player (Underrealm Lich) ---- */
{
  loaded("Underrealm Lich");
  const s = play({setup: [at(0, "battlefield", "Underrealm Lich"), at(1, "battlefield", "Underrealm Lich")]});
  eq([drawReplacements(s, 0).length, drawReplacements(s, 1).length], [1, 1], "each Lich replaces its own controller's draws, and no one else's");
  eq(drawReplacedWays(s, 0).map((w) => [w.kind, w.optional, w.instead]), [["instead", false, {look: 3, put: 1, rest: "graveyard"}]], "one way, which must apply");
  /* The draw step: held for the answer, which can't be canceled; answered, the step goes on. */
  const t = play({setup: [at(0, "battlefield", "Underrealm Lich")], steps: [{to: {turn: 3, phase: "DRAW"}}]});
  eq(t.awaiting?.kind, "replaced-draw", "the draw step's draw is held for Rob's answer");
  eq(cancelWay(t).way, null, "and can't be canceled");
  ok(/replaced/.test(cancelWay(t).why), "and says why");
  const library = cardsIn(t, "library", 0).length;
  resolveAwaiting(t, [0]);
  eq([t.awaiting, cardsIn(t, "hand", 0).length, cardsIn(t, "library", 0).length, cardsIn(t, "graveyard", 0).length], [null, 1, library - 3, 2], "one into the hand, two into the graveyard");
  ok(t.priorityPlayer === 0, "and Rob has priority in his draw step");
  assert.throws(() => { const u = play({setup: [at(0, "battlefield", "Underrealm Lich")], steps: [{to: {turn: 3, phase: "DRAW"}}]}); resolveAwaiting(u, [0, 1]); }, /Choose 1/);
  checks += 1;
  /* No draw-replaced static: a dredge alone is dredge's own question (effects/asking.mjs, dredgeDraw), not this one. */
  const loam = play({setup: [at(0, "graveyard", "Life from the Loam")]});
  eq(drawReplacedWays(loam, 0), [], "a dredge alone is no replaced draw's way");
  /* A "you may instead" (`optional`): the plain draw is among the choices; the way taken, its rest where it says. */
  const maybe = {"Maybe Lich": {types: ["Creature"], subtypes: ["Zombie"], manaCost: "{2}", colors: ["B"], power: 1, toughness: 1,
    abilities: [{id: "m", kind: "static", text: "If you would draw a card, you may instead look at the top two cards of your library, then put one into your hand and the other into exile.",
      rule: "draw-replaced", optional: true, affects: {what: "player", who: "you"}, instead: {look: 2, put: 1, rest: "exile"}}]}};
  const m = play({setup: [at(0, "battlefield", "Maybe Lich")], steps: [{to: {turn: 3, phase: "DRAW"}}]}, maybe);
  eq(awaitingChoice(m).options.map((o) => o.label), ["Draw a card", "Maybe Lich: look at the top two cards, put one into your hand and the rest into exile"], "may: the draw, or the way");
  const before = cardsIn(m, "library", 0).length;
  resolveAwaiting(m, [0]);
  eq([m.awaiting, cardsIn(m, "hand", 0).length, cardsIn(m, "library", 0).length], [null, 1, before - 1], "declined: a card drawn");
  const n = play({setup: [at(0, "battlefield", "Maybe Lich")], steps: [{to: {turn: 3, phase: "DRAW"}}]}, maybe);
  resolveAwaiting(n, [1]);
  eq(awaitingChoice(n).options.length, 2, "taken: two cards looked at");
  resolveAwaiting(n, [1]);
  eq([cardsIn(n, "hand", 0).length, cardsIn(n, "exile", 0).length, cardsIn(n, "graveyard", 0).length], [1, 1, 0], "one into the hand, the other into exile");
  /* Two that must apply: the player chooses which (CR 616.1), and there is no plain draw to choose. */
  const two = play({setup: [at(0, "battlefield", "Underrealm Lich", "Underrealm Lich")], steps: [{to: {turn: 3, phase: "DRAW"}}]});
  eq(awaitingChoice(two).options.map((o) => o.index), [1, 2], "which of the two, and no plain draw");
  assert.throws(() => resolveAwaiting(two, [0]), /Invalid selection/);
  checks += 1;
  resolveAwaiting(two, [2]);
  eq(two.awaiting?.step, "instead", "then the one chosen asks");
}

console.log(`engine-rules-rw-4: ${checks} checks passed -- Coat of Arms counted for each creature (ROB-605); Neoform's additional counter as it enters `
  + "(ROB-589); a card name chosen from the oracle data, letter then name (ROB-586); opponents can't cause Tamiyo's controller to discard or sacrifice "
  + "(ROB-587); Comeuppance's shield and its damage dealt back by the source's type (ROB-606); Underrealm Lich's draws replaced, each asked (ROB-602)");
