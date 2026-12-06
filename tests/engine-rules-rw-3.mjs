/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* RULES WAVE RW-3 (ROB-614, 2026-12-04): choices and division -- each rule the 2026-11-28 load's Wave 2 stopped on, proven
 * directly, one section per Linear key, with the card it loads played through its scenarios.
 *
 * - ROB-584: a player's permanents separated into two piles (CR 700.3): one player separates, the other chooses the pile it
 *   sacrifices (Liliana of the Veil's -6; effects/asking.mjs, twoPiles `permanents`).
 * - ROB-598: damage divided among targets as a spell or a trigger goes on the stack, players included (CR 601.2d, 603.3d;
 *   Dragonlord Atarka, Magma Opus; rules/division.mjs, rules/trigger.mjs askDivision, rules/actions.mjs, effects/resources.mjs).
 * - ROB-588: counters divided among targets as an ability is activated (CR 601.2d, 602.2b; Ajani, Mentor of Heroes): the same
 *   division (rules/division.mjs), a putCounter's `divided`.
 * - ROB-599: a search for "1 plus the sacrificed one's mana value", as it last existed (CR 608.2h; Birthing Pod, Oswald
 *   Fiddlebender): built already (`manaValue.exactly` with `manaValueOf: "sacrificed"`); the cards were what was missing.
 * - ROB-594: a search within a total mana value budget (Protean Hulk; effects/asking.mjs, chooseCard `totalManaValueAtMost`).
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {ASKING} from "../game/engine/script/effects/asking.mjs";
import {awaitingChoice, resolveAwaiting, cancelWay} from "../game/engine/rules/turn.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {leastAnswer} from "../game/room/room.mjs";
import {divisionAmong, divisionKept, divisionSpecs, divisionWords, divisionWrong} from "../game/engine/rules/division.mjs";
import {createRng} from "../game/engine/rng.mjs";
import {applyAction, legalActions} from "../game/engine/rules/actions.mjs";
import {askTriggerTargets} from "../game/engine/rules/trigger.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const throws = (f, re, m) => { assert.throws(f, re, m); checks += 1; };

const index = loadCardIndex();
const files = loadCardScenarios().map((f) => f.scenarios);
const at = (seat, zone, ...cards) => ({seat, zone, cards});
const idOf = (state, name, zone = "battlefield") => Object.keys(state.objects).map(Number).find((id) => state.objects[id].card === name && state.objects[id].zone === zone);
const card = (name) => JSON.parse(readFileSync(new URL(`../game/engine/cards/${name[0]}/${name}.json`, import.meta.url), "utf8"));
/* A card loaded: a definition the table plays, every scenario of its run. */
function loaded(name) {
  ok(index.resolve(name)?.playable === true && Boolean(tableDefinition(name)), `${name} is a definition the table plays`);
  const file = files.find((f) => f.card === name);
  ok(file && file.scenarios.length >= 2, `${name} has its scenarios`);
  for (const scenario of file.scenarios) { runScenario(scenario, index.definition, file.fixtures ?? {}); checks += 1; }
  return file;
}
const play = (scenario, fixtures = {}) => runScenario({name: "rw-3", ...scenario}, index.definition, fixtures).state;
const fixturesOf = (name) => files.find((f) => f.card === name).fixtures ?? {};
const labelIndex = (choice, label) => choice.options.find((o) => o.label === label).index;

/* ---- ROB-584: a player's permanents separated into two piles (CR 700.3) ---- */
{
  loaded("Liliana of the Veil");
  const fx = fixturesOf("Liliana of the Veil");
  const setup = [at(0, "battlefield", "Liliana of the Veil", "Oath Stone", "Bear"), at(1, "battlefield", "Their Bear", "Their Elk", "Forest")];
  const pumped = [{activate: "Oath Stone", targets: [{card: "Liliana of the Veil"}]}, {resolve: true}];
  const s = play({setup, steps: [...pumped, {activate: "Liliana of the Veil", ability: "a2", targets: [{player: 1}]}, {resolve: true}]}, fx);
  /* The separating is Liliana's controller's, and only the target player's permanents are in it -- never Rob's own. */
  const separate = awaitingChoice(s);
  eq([s.awaiting.player, separate.min, separate.max], [0, 0, 3], "Rob separates, any number into the first pile, none or all");
  eq(separate.options.map((o) => o.label).sort(), ["Forest", "Their Bear", "Their Elk"], "Maya's permanents, not Rob's Bear or Liliana");
  ok(/Maya controls/.test(separate.title), "the question says whose permanents they are");
  resolveAwaiting(s, [labelIndex(separate, "Their Elk")]);
  /* The choosing is the target player's, of the two piles; nothing chosen in code. */
  const pick = awaitingChoice(s);
  eq([s.awaiting.player, pick.title], [1, "Choose a pile to sacrifice"], "Maya chooses which pile she sacrifices");
  eq(pick.options.map((o) => o.label), ["Pile 1: Their Elk", "Pile 2: Their Bear, Forest"], "the two piles as Rob separated them");
  throws(() => resolveAwaiting(s, [2]), /Invalid selection/, "a third pile is no answer");
  resolveAwaiting(s, [1]);
  eq(["Their Bear", "Forest", "Their Elk"].map((n) => s.objects[idOf(s, n)]?.zone ?? null), [null, null, "battlefield"], "pile 2 sacrificed, pile 1 stays");
  ok(idOf(s, "Bear") !== undefined, "Rob's Bear untouched");
  /* A permanent in the chosen pile no longer hers as she chooses: not hers to sacrifice, so it stays. */
  const moved = play({setup, steps: [...pumped, {activate: "Liliana of the Veil", ability: "a2", targets: [{player: 1}]}, {resolve: true}]}, fx);
  resolveAwaiting(moved, [labelIndex(awaitingChoice(moved), "Their Elk")]);
  moved.objects[idOf(moved, "Forest")].controller = 0;
  resolveAwaiting(moved, [1]);
  eq(["Their Bear", "Forest"].map((n) => moved.objects[idOf(moved, n)]?.zone ?? null), [null, "battlefield"], "only what she still controls is sacrificed");
  /* No permanents: two empty piles, nobody asked. */
  const empty = play({setup: [at(0, "battlefield", "Liliana of the Veil")]}, fx);
  eq(ASKING.twoPiles.open(empty, {permanents: true, who: [1]}, {controller: 0, source: null}), false, "a player with no permanents: nothing to separate");
  /* The player choosing has left the game, with their permanents (CR 800.4a): nothing more to do. */
  const left = play({setup, steps: [...pumped, {activate: "Liliana of the Veil", ability: "a2", targets: [{player: 1}]}, {resolve: true}, {answer: []}]}, fx);
  eq(ASKING.twoPiles.left(left, left.awaiting), [], "the chooser gone: nothing sacrificed by anyone else");
  /* Fact or Fiction's piles are still the top of a library, separated by an opponent and picked by the controller. */
  const fof = play({setup: [at(0, "battlefield", "Forest")]});
  ok(ASKING.twoPiles.open(fof, {fromTop: 2}, {controller: 0, source: null}) === true && fof.awaiting.player === 1 && !fof.awaiting.permanents, "the library's piles, as before");
  ASKING.twoPiles.apply(fof, fof.awaiting, []);
  ok(fof.awaiting.player === 0 && /into your hand/.test(ASKING.twoPiles.choice(fof, fof.awaiting).title), "and its controller picks one for the hand");
}

/* ---- ROB-598: damage divided among targets as a spell or a trigger goes on the stack, players included ---- */
{
  loaded("Dragonlord Atarka");
  loaded("Magma Opus");
  const fx = fixturesOf("Dragonlord Atarka");
  const lands = ["Forest", "Mountain", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes"];
  const enter = (theirs, mine = []) => play({setup: [at(0, "hand", "Dragonlord Atarka"), at(0, "battlefield", ...lands, ...mine), at(1, "battlefield", ...theirs)],
    steps: [...lands.map((l) => ({tap: l})), {cast: "Dragonlord Atarka"}, {resolve: true}]}, fx);
  /* The trigger's targets: no more of them than its total (5), at least one; its controller's own creatures are not among them. */
  const many = enter(["Their Bear", "Their Bear", "Their Bear", "Their Bear", "Their Bear", "Their Bear"], ["My Bear"]);
  const targets = awaitingChoice(many);
  eq([many.awaiting.kind, targets.min, targets.max, targets.options.length], ["choose-targets", 1, 5, 6], "six of Maya's creatures, at most five chosen");
  /* Two chosen: the division asked of its controller as it goes on the stack, before it can resolve. */
  const s = enter(["Their Bear", "Their Giant", "Their Walker"], ["My Bear"]);
  const offered = awaitingChoice(s);
  resolveAwaiting(s, [labelIndex(offered, "Their Bear (Maya's)"), labelIndex(offered, "Their Walker (Maya's)")]);
  const divide = awaitingChoice(s);
  eq([s.awaiting.kind, divide.mode, divide.total, divide.minEach, divide.options.map((o) => o.label)], ["trigger-targets", "amount", 5, 1, ["Their Bear", "Their Walker"]],
    "the division: an amount for each, at least 1, 5 in all");
  ok(/divide 5 damage/.test(divide.title), "said as damage");
  ok(divide.options.every((o) => o.max === 4), "no target more than leaves 1 for the other");
  const entry = s.stack.at(-1);
  eq([entry.stage, entry.division], ["dividing", undefined], "not yet aimed: nothing to resolve while it is divided");
  s.awaiting = null;
  askTriggerTargets(s);
  eq([s.awaiting?.kind, awaitingChoice(s).total], ["trigger-targets", 5], "its question lost, the dividing trigger is asked again");
  eq(cancelWay(s), {way: "confirm", ends: "trigger"}, "cancelled, it ends the trigger, as its targets' question does");
  throws(() => resolveAwaiting(s, [], [1, 1]), /divides 5 damage among its targets: give each target at least 1, and all 5 in all/, "less than all of it: refused, with what to do");
  throws(() => resolveAwaiting(s, [], [0, 5]), /at least 1/, "none to a target: refused");
  throws(() => resolveAwaiting(s, [], [5]), /at least 1/, "an amount missing: refused");
  throws(() => resolveAwaiting(s, [0]), /divides 5 damage/, "a pick for an answer: refused");
  const aimed = resolveAwaiting(s, [], [2, 3]);
  eq(entry.stage, "waiting", "divided: aimed, and waiting to resolve");
  eq(["GameEventBecomesTarget", "GameEventCrimeCommitted"].map((kind) => aimed.filter((e) => e.kind === kind).length), [2, 1],
    "divided, what it is aimed at becomes its target then, and aiming at Maya's is a crime (CR 700.13)");
  /* A trigger's counted targets with nothing divided: asked as before, no division. */
  const tapper = {Tapper: {types: ["Creature"], subtypes: [], manaCost: "{0}", colors: [], power: 1, toughness: 1, abilities: [{id: "t0", kind: "triggered",
    text: "When Tapper enters, tap up to two target creatures.", trigger: {on: "GameEventCardChangeZone", to: "Battlefield", who: "self"},
    targets: [{what: "permanent", types: ["Creature"], count: {min: 0, max: 2}}], effects: [{effect: "tap", targets: {target: 0}}]}]}};
  const tapping = play({setup: [at(0, "hand", "Tapper"), at(1, "battlefield", "Their Bear", "Their Giant")], steps: [{cast: "Tapper"}, {resolve: true}]}, {...fx, ...tapper});
  resolveAwaiting(tapping, [0, 1]);
  eq([tapping.awaiting, tapping.stack.at(-1).stage, tapping.stack.at(-1).division], [null, "waiting", undefined], "nothing divided: aimed, nobody asked how");
  eq(entry.division, {0: {[idOf(s, "Their Bear")]: 2, [idOf(s, "Their Walker")]: 3}}, "kept by target, as it was announced");
  /* One target: all of it that one's, and nobody is asked. */
  const one = enter(["Their Giant"]);
  resolveAwaiting(one, [0]);
  eq([one.awaiting, one.stack.at(-1).division], [null, {0: {[idOf(one, "Their Giant")]: 5}}], "one target: all 5, no question");
  /* The least answer the room and its pilots give is a legal division. */
  const room = enter(["Their Bear", "Their Giant"]);
  resolveAwaiting(room, [0, 1]);
  const least = leastAnswer(awaitingChoice(room));
  ok(least.amounts.reduce((a, b) => a + b, 0) === 5 && least.amounts.every((n) => n >= 1), "the room's least answer divides it legally");
  resolveAwaiting(room, [], least.amounts);
  ok(room.awaiting === null, "and is taken");

  /* Magma Opus: players among its targets, each given its share -- kept as p<id>, never mistaken for an object of that id. */
  const opus = fixturesOf("Magma Opus");
  const opusLands = ["Island", "Mountain", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes"];
  const m = play({setup: [at(0, "hand", "Magma Opus"), at(0, "battlefield", ...opusLands), at(1, "battlefield", "Their Bear", "Forest")],
    steps: [...opusLands.map((l) => ({tap: l})), {cast: "Magma Opus", targets: [[{player: 1}, {player: 0}, {card: "Their Bear"}], [{card: "Their Bear"}, {card: "Forest"}]]}]}, opus);
  const opusQ = awaitingChoice(m);
  eq([opusQ.options.map((o) => o.label), opusQ.options.map((o) => o.playerId ?? null)], [["Their Bear", "Rob", "Maya"], [null, 0, 1]], "the Bear, Rob and Maya, the players named as players");
  throws(() => resolveAwaiting(m, [], [2, 2, 1]), /divides 4 damage/, "five of four: refused");
  resolveAwaiting(m, [], [1, 2, 1]);
  eq(m.stack.at(-1).division, {0: {[idOf(m, "Their Bear")]: 1, p0: 2, p1: 1}}, "players kept as p<id>");
  /* What a player was given, dealt to that player as it resolves. */
  const dealt = play({setup: [at(0, "hand", "Magma Opus"), at(0, "battlefield", ...opusLands), at(1, "battlefield", "Their Bear", "Forest")],
    steps: [...opusLands.map((l) => ({tap: l})), {cast: "Magma Opus", targets: [[{player: 1}, {player: 0}, {card: "Their Bear"}], [{card: "Their Bear"}, {card: "Forest"}]]},
      {answer: [], amounts: [1, 2, 1]}, {resolve: true}]}, opus);
  eq([dealt.players[1].life, dealt.players[0].life, dealt.objects[idOf(dealt, "Their Bear")].damage ?? null], [39, 38, 1], "Maya 1, Rob 2, the Bear 1");

  /* The definitions' grammar (script/schema.mjs, cards/index.mjs): a triggered or activated ability's `divided`, as a spell's. */
  const atarka = card("dragonlord-atarka");
  ok(compileScript(atarka).definition !== null, "Atarka compiles, its trigger divided");
  ok(compileScript(atarka).definition.abilities.find((a) => a.kind === "triggered").divided?.total === 5, "its `divided` carried onto the definition");
  const noEffect = structuredClone(atarka);
  noEffect.abilities[2].effects = [{effect: "dealDamage", targets: {target: 0}, amount: 5}];
  ok(validateScript(noEffect).errors.some((e) => /divided/.test(e.path)), "a `divided` that nothing deals is refused");
  const otherWho = structuredClone(card("magma-opus"));
  otherWho.abilities[0].effects[0].who = {target: 1};
  ok(validateScript(otherWho).errors.some((e) => /the players among them/.test(e.message)), "players dealt their share are of the divided target");
  const keyword = structuredClone(atarka);
  keyword.abilities[0].divided = {target: 0, total: 5};
  ok(validateScript(keyword).errors.some((e) => /divided/.test(e.path)), "a keyword divides nothing");
}

/* ---- ROB-588: counters divided among targets as an ability is activated ---- */
{
  loaded("Ajani, Mentor of Heroes");
  loaded("The Earth Crystal");
  const fx = fixturesOf("Ajani, Mentor of Heroes");
  const setup = [at(0, "battlefield", "Ajani, Mentor of Heroes", "Bear", "Elk", "Owl", "Bear", "Elk"), at(1, "battlefield", "Their Bear")];
  /* Its targets held to the total (three) and to the creatures he controls. */
  const s = play({setup, steps: [{activate: "Ajani, Mentor of Heroes", ability: "a0", targets: [[{card: "Owl"}]]}]}, fx);
  eq(s.stack.at(-1).division, {0: {[idOf(s, "Owl")]: 3}}, "one target: all three, nobody asked");
  const pick = play({setup}, fx);
  /* Taken, its counted target is asked once (script/bind.mjs); the division after. */
  applyAction(pick, 0, legalActions(pick, 0).find((a) => a.kind === "activate" && a.abilityId === "a0"));
  const targets = awaitingChoice(pick);
  eq([targets.min, targets.max, targets.options.length], [1, 3, 5], "one, two or three of his five creatures -- Maya's Bear not among them");
  resolveAwaiting(pick, [0, 2]);
  const divide = awaitingChoice(pick);
  eq([pick.awaiting.kind, divide.total, divide.minEach], ["choose-cost", 3, 1], "the division asked as it is activated, before its cost is paid");
  ok(/divide 3 \+1\/\+1 counters/.test(divide.title), "said as counters");
  eq(pick.objects[idOf(pick, "Ajani, Mentor of Heroes")].counters.loyalty, 4, "nothing paid yet");
  throws(() => resolveAwaiting(pick, [], [3, 0]), /divides 3 \+1\/\+1 counters among its targets: give each target at least 1/, "none to one: refused, with what to do");
  throws(() => resolveAwaiting(pick, [], [1, 1]), /all 3 in all/, "less than three: refused");
  resolveAwaiting(pick, [], [1, 2]);
  const entry = pick.stack.at(-1);
  eq([pick.objects[idOf(pick, "Ajani, Mentor of Heroes")].counters.loyalty, Object.values(entry.division[0]).sort()], [5, [1, 2]], "paid, and kept by target");
  /* An activated ability's "any number of" targets held to its total (offerSpecs): no more of them than 2. */
  const spread = {"Spread Stone": {types: ["Artifact"], subtypes: [], manaCost: "{0}", colors: [], power: null, toughness: null, abilities: [{id: "x0", kind: "activated",
    text: "Distribute two +1/+1 counters among any number of target creatures you control.", cost: [],
    targets: [{what: "permanent", types: ["Creature"], controller: "you", count: {min: 1}}], divided: {target: 0, total: 2},
    effects: [{effect: "putCounter", targets: {target: 0}, counter: "+1/+1", divided: 0}]}]}};
  const wide = play({setup: [at(0, "battlefield", "Spread Stone", "Bear", "Elk", "Owl")]}, {...fx, ...spread});
  applyAction(wide, 0, legalActions(wide, 0).find((a) => a.kind === "activate" && wide.objects[a.objectId].card === "Spread Stone"));
  eq([awaitingChoice(wide).min, awaitingChoice(wide).max], [1, 2], "two to divide: one or two of his three creatures");
  /* The shared module's pieces. */
  eq(divisionAmong([[{kind: "object", id: 4}, {kind: "player", id: 1}, {kind: "choose"}]], {target: 0}), [{kind: "object", id: 4}, {kind: "player", id: 1}], "objects and players among them");
  eq(divisionKept({target: 1}, [{kind: "object", id: 1}, {kind: "player", id: 1}], [2, 3]), {1: {1: 2, p1: 3}}, "an object and a player of one id kept apart");
  eq(divisionSpecs([{what: "player"}, {what: "permanent", count: {min: 0}}], {target: 1}, 4)[1].count, {min: 1, max: 4}, "any number: one to the total");
  eq(divisionSpecs([{what: "permanent", count: {min: 1, max: 3}}], {target: 0}, 2)[0].count, {min: 1, max: 2}, "and no more than the total");
  eq(divisionSpecs([{what: "permanent", count: {min: 1, max: 3}}], {target: 0}, 5)[0].count, {min: 1, max: 3}, "nor than its own most");
  eq(divisionSpecs([{what: "permanent", count: {min: 0}}], {target: 0}, 0)[0].count, {min: 0, max: 0}, "nothing to divide, no target");
  eq([divisionWords([{effect: "putCounter", divided: 0, counter: "+1/+1"}], {target: 0}), divisionWords([{effect: "dealDamage", divided: 0}], {target: 0})], ["+1/+1 counters", "damage"], "what it is called");
  eq([divisionWrong("X", 3, [1, 2], [1, 2], "damage"), divisionWrong("X", 3, [1, 2], [1, 2, 0], "damage") !== null, divisionWrong("X", 3, [1, 2], [1.5, 1.5], "damage") !== null, divisionWrong("X", 3, [1, 2], null, "damage") !== null],
    [null, true, true, true], "a whole amount for each target, no more amounts than targets");
  /* A putCounter divided carries no count of its own. */
  const counted = structuredClone(card("ajani-mentor-of-heroes"));
  counted.abilities[0].effects[0].count = 1;
  ok(validateScript(counted).errors.some((e) => /no count of its own/.test(e.message)), "a divided putCounter with a count is refused");
  const ajani = compileScript(card("ajani-mentor-of-heroes")).definition;
  ok(ajani.abilities.find((a) => a.id === "a0").divided?.total === 3, "its `divided` carried onto the activated ability");
}

/* ---- ROB-599: "1 plus the sacrificed one's mana value", as it last existed ---- */
{
  loaded("Birthing Pod");
  loaded("Oswald Fiddlebender");
  const fx = fixturesOf("Birthing Pod");
  /* The Bear (2) sacrificed: only a 3 is offered; the 2 and the 4 are not. */
  const s = play({library: ["Other Two", "Three Drop", "Four Drop"], setup: [at(0, "battlefield", "Birthing Pod", "Bear", "Forest", "Wastes")],
    steps: [{tap: "Forest"}, {tap: "Wastes"}, {activate: "Birthing Pod", sacrifice: "Bear"}, {choose: ["{G}{C}"]}, {resolve: true}]}, fx);
  eq(awaitingChoice(s).options.map((o) => o.label), ["Three Drop"], "mana value 3 only, read from the Bear as it last existed (CR 608.2h)");
  /* An artifact creature sacrificed to Oswald counts as an artifact of its mana value (2): a 3 is found. */
  const o = play({library: ["Three Rock", "Two Rock"], setup: [at(0, "battlefield", "Oswald Fiddlebender", "Iron Golem", "Plains")],
    steps: [{tap: "Plains"}, {activate: "Oswald Fiddlebender", sacrifice: "Iron Golem"}, {resolve: true}]}, fixturesOf("Oswald Fiddlebender"));
  eq(awaitingChoice(o).options.map((x) => x.label), ["Three Rock"], "Oswald: 1 plus the artifact's 2");
}

/* ---- ROB-594: a search within a total mana value budget ---- */
{
  loaded("Protean Hulk");
  const fx = fixturesOf("Protean Hulk");
  const die = (library) => play({library, setup: [at(0, "battlefield", "Protean Hulk", "Swamp"), at(0, "hand", "Doom")],
    steps: [{tap: "Swamp"}, {cast: "Doom", targets: [{card: "Protean Hulk"}]}, {resolve: true}, {resolve: true}]}, fx);
  const s = die(["Two Drop", "Four Drop", "Three Drop", "Seven Drop"]);
  const search = awaitingChoice(s);
  eq([search.min, search.max, search.options.map((o) => o.label)], [0, 3, ["Two Drop", "Four Drop", "Three Drop"]], "any number, the 7 not offered: no set could hold it");
  ok(/total mana value 6 or less/.test(search.title), "the budget said in the question");
  throws(() => resolveAwaiting(s, [0, 1, 2], null, createRng("rw-3")), /total mana value is 9: choose cards with total mana value 6 or less/, "over the budget: refused, saying by how much");
  ok(s.awaiting?.effect === "chooseCard" && idOf(s, "Two Drop", "library") !== undefined, "nothing moved, and still asked");
  resolveAwaiting(s, [labelIndex(search, "Two Drop"), labelIndex(search, "Four Drop")], null, createRng("rw-3"));
  eq(["Two Drop", "Four Drop", "Three Drop"].map((n) => idOf(s, n) !== undefined), [true, true, false], "exactly 6: both enter");
  /* Without a budget a search is as it was: a count, the 7 offered. */
  const free = play({library: ["Seven Drop", "Two Drop"], setup: [at(0, "battlefield", "Swamp")]}, fx);
  ASKING.chooseCard.open(free, {zone: "library", selector: {types: ["Creature"]}, count: 99, upTo: true, to: "battlefield"}, {controller: 0, source: null});
  eq(awaitingChoice(free).options.map((o) => o.label).sort(), ["Seven Drop", "Two Drop"], "no budget, no limit");
  ok(!/total mana value/.test(awaitingChoice(free).title), "and none said");
}

console.log(`engine-rules-rw-3: ${checks} checks passed`);
