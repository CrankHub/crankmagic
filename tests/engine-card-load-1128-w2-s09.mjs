/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S09 (tokens, counters and sacrifice; combat and equipment): every card the path
 * loaded playable, each through its scenarios, and what the scenarios cannot reach.
 *
 * - The cards are the lane file `docs/engine/card-load-2026-11-28/lane-W2-S09.json`. The path stopped on three, each for a
 *   rule it lacks (STOPPED, below). Each loaded one is a definition every table plays (`tableDefinition`), and each has its
 *   scenarios run here on its own, so a change to one shows at once, under the name of the card.
 * - The rules the load added are held directly: outlast (CR 702.107a) and its refusals; miracle (CR 702.94a) -- the reveal
 *   asked of the drawer alone, before its trigger goes on the stack, a card gone from the hand by then not asked about, the
 *   reveal shown to the table, and its refusals; `play`'s `instead`, a cost paid rather than the mana cost, with and without
 *   X; and chooseCard's `attach: "self"` (Breath of Fury), with "if you do" when no creature is left to take the Aura.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios, loadCardScripts} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {openTriggers} from "../game/engine/rules/trigger.mjs";
import {cardsIn, moveObject} from "../game/engine/state/index.mjs";
import {awaitingChoice, resolveAwaiting, cancelWay} from "../game/engine/rules/turn.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* What the path stopped on, each with the rule it needs. */
const STOPPED = [
  /* "Search your library for a creature card with mana value equal to 1 plus the sacrificed creature's mana value": a mana
     value exactly an amount, built on claude/engine-load-1128-w2-s05 (script/filter.mjs), not rebuilt here. */
  "Birthing Pod",
  /* "(You may cast a legendary sorcery only if you control a legendary creature or planeswalker.)": the legendary sorcery's
     casting restriction (CR 205.4e). */
  "Urza's Ruinous Blast",
  /* "Look at a card at random in target player's hand": one card of a hidden hand, picked by the game's random stream, seen
     by its controller alone. */
  "Urza's Bauble",
];

/* ---- the list: 26 cards, 23 loaded, every one a definition the table plays ---- */
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S09.json", import.meta.url), "utf8"));
const names = lane.cards.map((c) => c.name);
eq(names.length, 26, "the lane has 26 cards");
eq(new Set(names).size, 26, "each once");
eq(STOPPED.filter((n) => !names.includes(n)), [], "each stopped card is the lane's");
const loaded = names.filter((n) => !STOPPED.includes(n));
eq(loaded.length, 23, "23 loaded");
eq(loaded.filter((n) => !tableDefinition(n)).sort(), [], "every loaded card is a definition the table plays");
eq(STOPPED.filter((n) => tableDefinition(n)), [], "none of the stopped cards is defined");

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
const problemsOf = (script) => compileScript(script).problems;

/* ---- outlast: the ability it is, and what it refuses ---- */
{
  const falconer = scriptOf("Abzan Falconer");
  const {definition, problems} = compileScript(structuredClone(falconer));
  eq(problems, [], "Abzan Falconer compiles");
  const outlast = definition.abilities.find((a) => a.kind === "activated");
  eq([outlast.timing, outlast.cost.map((c) => c.atom), outlast.effects[0].effect], ["sorcery", ["mana", "{T}"], "putCounter"], "outlast is a sorcery-speed {W}, {T}: put a +1/+1 counter");
  ok(definition.keywords.includes("Outlast"), "and the creature has the keyword, for \"creatures with outlast\"");
  const x = structuredClone(falconer);
  x.abilities[0].cost = [{atom: "mana", cost: "{X}"}];
  ok(problemsOf(x).some((p) => /outlast cost of mana, without X/.test(p)), "an outlast cost with X is refused");
  const none = structuredClone(falconer);
  none.abilities[0].cost = [];
  ok(problemsOf(none).some((p) => /outlast cost of mana/.test(p)), "an outlast with no cost is refused");
  const artifact = structuredClone(falconer);
  artifact.identity.types = ["Artifact"];
  ok(problemsOf(artifact).some((p) => /outlast on a card that is not a creature/.test(p)), "outlast on a noncreature is refused");
}

/* ---- miracle: its refusals ---- */
{
  const entreat = scriptOf("Entreat the Angels");
  eq(problemsOf(structuredClone(entreat)), [], "Entreat the Angels compiles");
  const noCost = structuredClone(entreat);
  noCost.abilities[1].cost = [];
  ok(problemsOf(noCost).some((p) => /a miracle cost of mana/.test(p)), "a miracle with no cost is refused");
  const life = structuredClone(entreat);
  life.abilities[1].cost = [{atom: "payLife", amount: 2}];
  ok(problemsOf(life).some((p) => /a miracle cost of mana/.test(p)), "a miracle cost that is not mana is refused");
  const land = structuredClone(entreat);
  land.identity.types = ["Land"];
  land.identity.manaCost = "";
  ok(problemsOf(land).some((p) => /miracle on a land/.test(p)), "miracle on a land is refused");
  /* `play`'s `instead` is a mana cost, with nothing else that sets what is paid beside it (script/schema.mjs). */
  const playOf = (more) => validateScript({...structuredClone(entreat), abilities: [{kind: "spell", text: "x", targets: [], effects: [{effect: "play", from: "hand", ...more}]}]});
  ok(playOf({instead: "{W}{W}"}).valid, "instead: a mana cost");
  ok(!playOf({instead: "two white"}).valid, "instead: not words");
  ok(!playOf({instead: "{W}", free: true}).valid, "instead: not beside free");
  ok(!playOf({instead: "{W}", payMana: true}).valid, "instead: not beside payMana");
}

const MIRACLE = {name: "Draw Charm", spell: {types: ["Instant"], manaCost: "{0}", colors: [], spell: {id: "s", text: "Draw a card.", targets: [], effects: [{effect: "draw", count: 1}]}}};
/* Entreat the Angels as the compiler makes it now (cards/index.mjs), not as definitions.mjs last wrote it. */
const entreat = compileScript(scriptOf("Entreat the Angels")).definition;
ok(entreat.keywords.includes("Miracle"), "Entreat the Angels has the keyword Miracle");
const fixtures = {[MIRACLE.name]: MIRACLE.spell, "Entreat the Angels": entreat,
  "Double Draw Charm": {types: ["Instant"], manaCost: "{0}", colors: [], spell: {id: "s", text: "Draw two cards.", targets: [], effects: [{effect: "draw", count: 2}]}},
  /* A card with a draw trigger of its own that is not miracle: drawn, it is in a hand, where its trigger does not work. */
  "Draw Watcher": {types: ["Creature"], manaCost: "{1}", colors: [], power: 1, toughness: 1, abilities: [{id: "t", kind: "triggered", text: "Whenever you draw a card, you gain 1 life.",
    trigger: {on: "GameEventCardChangeZone", from: "Library", to: "Hand", drawn: true, drawer: "you"}, effects: [{effect: "gainLife", amount: 1}]}]}};
const drawn = (steps, more = {}) => runScenario({name: "miracle", library: ["Entreat the Angels"],
  setup: [{seat: 0, zone: "hand", cards: ["Draw Charm"]}, {seat: 0, zone: "battlefield", cards: ["Plains", "Plains", "Plains"]}, ...(more.setup ?? [])],
  steps: [{cast: "Draw Charm"}, {resolve: true}, ...steps]}, cards.definition, fixtures);

/* ---- miracle's reveal: asked of the drawer alone, before the trigger is on the stack (CR 702.94a) ---- */
{
  const {state} = drawn([]);
  eq([state.awaiting?.kind, state.awaiting?.player], ["reveal-miracle", 0], "Rob is asked whether to reveal it");
  eq(state.stack.length, 0, "and nothing is on the stack yet: not revealed, it never triggered");
  eq(awaitingChoice(state).options.map((o) => o.label), ["Reveal Entreat the Angels", "Don't reveal"], "reveal or not");
  eq(awaitingChoice(state).title, "Miracle: reveal Entreat the Angels as you draw it?", "the question names the card, to its drawer");
  const cancel = cancelWay(state);
  ok(cancel.way === null && /reveal it for its miracle, or don't reveal it/.test(cancel.why), `nothing to cancel: the card is drawn either way (${cancel.why})`);
  assert.throws(() => resolveAwaiting(state, [2]), /Invalid selection/); checks += 1;
  assert.throws(() => resolveAwaiting(state, [0, 1]), /Invalid selection/); checks += 1;
  const revealed = drawn([{choose: ["Reveal Entreat the Angels"]}]);
  const shown = revealed.events.filter((e) => e.kind === "GameEventCardRevealed" && e.data.fields.miracle === true);
  eq(shown.map((e) => [e.data.fields.card.name, e.data.fields.player.playerId]), [["Entreat the Angels", 0]], "revealed, the table sees it");
  eq(revealed.state.stack.length, 1, "and its trigger is on the stack");
  const hidden = drawn([{choose: ["Don't reveal"]}]);
  eq(hidden.events.filter((e) => e.kind === "GameEventCardRevealed").length, 0, "not revealed, nobody sees it");
  eq([hidden.state.pendingTriggers.length, hidden.state.stack.length], [0, 0], "and it never triggered");
}

/* ---- only the first card drawn this turn, and only a miracle triggers from the hand it is drawn into ---- */
{
  const second = runScenario({name: "second", library: ["Wastes", "Entreat the Angels"], setup: [{seat: 0, zone: "hand", cards: ["Double Draw Charm"]}],
    steps: [{cast: "Double Draw Charm"}, {resolve: true}]}, cards.definition, fixtures);
  eq([second.state.awaiting, second.state.stack.length], [null, 0], "Entreat the Angels drawn second this turn: nothing is asked");
  const first = runScenario({name: "first", library: ["Entreat the Angels", "Wastes"], setup: [{seat: 0, zone: "hand", cards: ["Double Draw Charm"]}],
    steps: [{cast: "Double Draw Charm"}, {resolve: true}]}, cards.definition, fixtures);
  eq(first.state.awaiting?.kind, "reveal-miracle", "drawn first of the two, it is asked about");
  const watcher = runScenario({name: "watcher", library: ["Draw Watcher"], setup: [{seat: 0, zone: "hand", cards: ["Draw Charm"]}],
    steps: [{cast: "Draw Charm"}, {resolve: true}]}, cards.definition, fixtures);
  eq([watcher.state.stack.length, watcher.state.pendingTriggers.length, watcher.state.players[0].life], [0, 0, 40], "a drawn card's own non-miracle draw trigger does not work from the hand");
}

/* ---- a card gone from the hand before the question: nothing is asked, nothing triggers (CR 400.7) ---- */
{
  const {state} = drawn([]);
  const id = cardsIn(state, "hand", 0).find((c) => state.objects[c].card === "Entreat the Angels");
  moveObject(state, id, "graveyard", 0);
  state.awaiting = null;
  eq(openTriggers(state), false, "the card no longer in the hand is not asked about: nothing is waiting");
  eq(state.awaiting, null, "and nobody is asked anything");
  eq(state.pendingTriggers.filter((t) => t.reveal === "miracle").length, 0, "and its trigger is gone");
}

/* ---- `instead` without X: the one cost, paid; with X, each X there is mana for (effects/asking.mjs) ---- */
{
  const fixed = scriptOf("Entreat the Angels");
  fixed.identity.name = "Fixed Angels";
  fixed.abilities[1] = {kind: "keyword", text: "Miracle {W}{W}", keyword: "miracle", cost: [{atom: "mana", cost: "{W}{W}"}]};
  fixed.abilities[0].effects[0].count = 1;
  const {definition, problems} = compileScript(fixed);
  eq(problems, [], "a miracle cost without X compiles");
  const run = (lands) => runScenario({name: "fixed", library: ["Fixed Angels"],
    setup: [{seat: 0, zone: "hand", cards: ["Draw Charm"]}, {seat: 0, zone: "battlefield", cards: lands}],
    steps: [{cast: "Draw Charm"}, {resolve: true}, {choose: ["Reveal Fixed Angels"]}, {resolve: true}]}, cards.definition, {...fixtures, "Fixed Angels": definition});
  const paid = run(["Plains", "Plains"]);
  eq(awaitingChoice(paid.state).options.map((o) => o.label), ["Fixed Angels", "Don't cast"], "its one cost, offered");
  const poor = run(["Plains"]);
  eq(poor.state.awaiting, null, "one Plains short of {W}{W}: nothing is offered");
  const xs = drawn([{choose: ["Reveal Entreat the Angels"]}, {resolve: true}]);
  eq(awaitingChoice(xs.state).options.map((o) => o.label), ["Entreat the Angels (X = 0)", "Entreat the Angels (X = 1)", "Don't cast"], "three Plains: X = 0 or X = 1, and no further");
}

/* ---- Breath of Fury with no creature left to take it: no untap, no additional combat ("if you do") ---- */
{
  const {state} = runScenario({name: "breath alone", setup: [{seat: 0, zone: "battlefield", cards: ["Field Ox", "Mountain", "Mountain", "Wastes", "Wastes"]}, {seat: 0, zone: "hand", cards: ["Breath of Fury"]}],
    steps: [{cast: "Breath of Fury", targets: [{card: "Field Ox"}]}, {resolve: true}, {to: {turn: 3, phase: "MAIN1"}}, {attack: ["Field Ox"]},
      {to: {turn: 3, phase: "COMBAT_DAMAGE"}}, {resolve: true}]},
  cards.definition, {"Field Ox": {types: ["Creature"], subtypes: ["Ox"], manaCost: "{2}{G}", colors: ["G"], power: 2, toughness: 3}});
  eq((state.extraPhases ?? []).length, 0, "the Ox sacrificed, the Aura attached to nothing: no additional combat");
  eq(cardsIn(state, "graveyard", 0).map((id) => state.objects[id].card).sort(), ["Breath of Fury", "Field Ox"], "and the Aura goes to the graveyard (CR 704.5m)");
  /* The Aura destroyed with its trigger on the stack: nothing to attach, nobody asked, and so no "if you do". */
  const gone = runScenario({name: "breath gone", setup: [{seat: 0, zone: "battlefield", cards: ["Field Ox", "Llanowar Elves", "Mountain", "Mountain", "Wastes", "Wastes", "Wastes"]},
    {seat: 0, zone: "hand", cards: ["Breath of Fury", "Aura Bane"]}],
  steps: [{cast: "Breath of Fury", targets: [{card: "Field Ox"}]}, {answer: [0]}, {resolve: true}, {to: {turn: 3, phase: "MAIN1"}}, {attack: ["Field Ox", "Llanowar Elves"]},
    {to: {turn: 3, phase: "COMBAT_DAMAGE"}}, {cast: "Aura Bane", targets: [{card: "Breath of Fury"}]}, {resolve: true}, {resolve: true}]},
  cards.definition, {"Field Ox": {types: ["Creature"], subtypes: ["Ox"], manaCost: "{2}{G}", colors: ["G"], power: 2, toughness: 3},
    "Aura Bane": {types: ["Instant"], manaCost: "{0}", colors: [], spell: {id: "s", text: "Destroy target enchantment.", targets: [{what: "permanent", types: ["Enchantment"]}], effects: [{effect: "destroy", targets: {target: 0}}]}}});
  eq(gone.state.awaiting, null, "the Aura gone: no creature to choose for it");
  eq(cardsIn(gone.state, "graveyard", 0).map((id) => gone.state.objects[id].card).sort(), ["Aura Bane", "Breath of Fury", "Field Ox"], "the Ox still sacrificed");
  const elves = cardsIn(gone.state, "battlefield").find((id) => gone.state.objects[id].card === "Llanowar Elves");
  eq([gone.state.objects[elves].tapped, (gone.state.extraPhases ?? []).length], [true, 0], "and no untap, no additional combat");
  const scheme = scriptOf("Breath of Fury");
  scheme.abilities[1].effects[1].to = "hand";
  ok(problemsOf(scheme).some((p) => p.includes('`attach: "self"`')), "attach: self is chosen where it is, `to: \"stay\"`");
  const other = scriptOf("Breath of Fury");
  other.abilities[1].effects[1].attach = "that card";
  ok(problemsOf(other).some((p) => p.includes('`attach: "self"`')), "and attach is \"remembered\" or \"self\", nothing else");
}

console.log(`engine-card-load-1128-w2-s09: ${checks} checks passed`);
