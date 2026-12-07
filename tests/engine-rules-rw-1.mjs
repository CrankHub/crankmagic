/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* RULES WAVE RW-1 (triggers & combat; Linear ROB-614): what the scenarios of the seven cards it loaded cannot reach, one
 * section for each rule's Linear key.
 *
 *   - ROB-583 "deals combat damage to a player or battle" (Deeproot Wayfinder; CR 510.1c, 310.6): rules/trigger.mjs `battles`.
 *   - ROB-590 "up to one target creature blocks it this combat if able" (Fighter Class; CR 509.1c): the blocker-side
 *     requirement (rules/combat.mjs, blockerRequirements), and an equip discount had at a Class level (rules/statics.mjs).
 *   - ROB-591 "your first or second card each turn" (Lady Octopus, Inspired Inventor): `nthThisTurn` over a set.
 *   - ROB-595 "the second time this ability has resolved this turn" (Nissa, Resurgent Animist): `nthResolution`.
 *   - ROB-596 digUntil's rest to the bottom in a random order, from the game's seeded random source (Nissa).
 *   - ROB-603 "whenever you attack a player with one or more equipped creatures", once for each player (Akiri; CR 508.3e).
 *   - ROB-610 a granted "whenever this creature deals combat damage to a creature" (Kaldra Compleat; CR 510.2, 603.2).
 *   - ROB-613 "whenever an opponent activates an ability of a creature or land that isn't a mana ability" (Runic Armasaur).
 */
import {readFileSync} from "node:fs";
import {awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {conditionHolds, conditionProblems, asksNthResolution, asksFirstResolution} from "../game/engine/script/condition.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {blockers} from "../game/engine/rules/combat.mjs";
import {equipCostReduction} from "../game/engine/rules/statics.mjs";
import {runEffect} from "../game/engine/script/effects/index.mjs";
import {collectTriggers} from "../game/engine/rules/trigger.mjs";
import {createRng} from "../game/engine/rng.mjs";
import {play, drive, asked, happen, at, idOf, compiled, index, checks, creature} from "./helpers/x11-keywords.mjs";

const {eq, ok, done} = checks("engine-rules-rw-1");
const fixturesOf = (path) => JSON.parse(readFileSync(new URL(`../game/engine/cards/${path}.scenarios.json`, import.meta.url), "utf8")).fixtures;
const onStack = (s) => s.stack.filter((e) => e.kind === "trigger").map((e) => e.name);
const triggerOf = (name) => index.definition(name).abilities.find((a) => a.kind === "triggered").trigger;
const throws = (fn) => { try { fn(); return null; } catch (error) { return error.message; } };

/* ---- ROB-583: combat damage "to a player or battle" (Deeproot Wayfinder) ---- */
{
  const DEEP = "Deeproot Wayfinder", fx = fixturesOf("d/deeproot-wayfinder");
  eq(triggerOf(DEEP), {on: "GameEventPlayerDamaged", who: "self", to: "player", combat: true, battles: true}, "compiled: damage to a player, battles too");
  const plain = compiled([{kind: "triggered", text: "x", trigger: {on: "damage dealt", who: "self", to: "player", combat: true}, effects: [{effect: "draw", count: 1}]}]);
  eq(plain.definition.abilities[0].trigger.battles, undefined, "a trigger that does not say battles is not given them");
  const INVADE = [{tap: "Plains"}, {tap: "Wastes"}, {tap: "Wastes"}, {cast: "Invasion of Dominaria"}, {resolve: true}, {resolve: true}];
  const battle = (who) => play([at(0, "battlefield", who, "Plains", "Wastes", "Wastes"), at(0, "hand", "Invasion of Dominaria // Serra Faithkeeper")],
    [...INVADE, {attack: [who], at: "Invasion of Dominaria (Maya)"}, {to: {turn: 1, phase: "COMBAT_DAMAGE"}}], {library: ["Bear", "Island", "Island"]},
    {...fx, Plain: {...plain.definition, power: 2, toughness: 2, name: "Plain"}});
  const s = battle(DEEP);
  eq(onStack(s), [DEEP], "combat damage to the battle Maya protects: it triggers");
  eq(s.stack[0].about?.player, 1, "about the battle's protector, the player it was attacked through (CR 310.9d)");
  eq(onStack(battle("Plain")), [], "the refusal: a trigger on damage to a player alone does not see a battle dealt damage");
  /* Noncombat damage to the battle: not combat damage, nothing. */
  const t = battle(DEEP);
  const deep = idOf(t, DEEP);
  t.stack.length = 0;
  happen(t, {effect: "dealDamage", targets: [idOf(t, "Invasion of Dominaria")], amount: 1}, {controller: 0, source: deep});
  eq((t.pendingTriggers ?? []).filter((p) => p.source.name === DEEP).length, 0, "its own noncombat damage to the battle: no trigger");
  /* Damage to a card gone before its triggers are read (a token, say): no battle, and nothing asked of it. */
  collectTriggers(t, [{kind: "GameEventCardDamaged", data: {fields: {card: {cardId: 99999}, source: {cardId: deep}, combat: true, amount: 2}}}]);
  eq((t.pendingTriggers ?? []).filter((p) => p.source.name === DEEP).length, 0, "a card gone: no trigger, and no error");
  /* Blocked: combat damage to a creature, no battle -- nothing. */
  const u = play([at(0, "battlefield", DEEP), at(1, "battlefield", "Bear")], [{attack: [DEEP], at: "Maya"}, {block: [["Bear", DEEP]]}, {to: {turn: 1, phase: "COMBAT_DAMAGE"}}],
    {library: ["Bear"]}, fx);
  eq(onStack(u), [], "blocked by a Bear: damage to a creature is no battle's");
}

/* ---- ROB-590: a target creature that must block "it" this combat (Fighter Class) ---- */
{
  const FC = "Fighter Class", fx = fixturesOf("f/fighter-class");
  const RHINO = "Charging Rhino", TITHES = "Archangel of Tithes";
  const fix = {...fx, Brute: creature(["Ogre"], 3, 3, {keywords: ["Menace"]}), Spider: creature(["Spider"], 1, 4, {keywords: ["Reach"]}),
    Loner: creature(["Ogre"], 3, 3, {keywords: ["Menace"], abilities: [{id: "l", kind: "static", text: "x", rule: "blocked-by-one-at-most", affects: {what: "permanent", self: true}}]})};
  /* Rob's attackers declared, and then a must-block of `blocker` for each attacker in `blocking`, as the level 3 trigger makes it. */
  const owe = (s, blocker, blocking, more = {}) => runEffect(s, {effect: "effectUntil", rule: "must-block", targets: [idOf(s, blocker, 1)],
    blocking: blocking.map((n) => idOf(s, n, 0)), thisCombat: true, ...more}, {controller: 0, source: idOf(s, FC)}, createRng("rw1"));
  const toBlocks = (mine, theirs, attackers, blocker, blocking, more) => {
    const s = play([at(0, "battlefield", FC, ...mine), at(1, "battlefield", ...theirs)], [{attack: attackers, at: "Maya"}], {}, fix);
    if (blocker) owe(s, blocker, blocking, more);
    return drive(s, asked("declare-blockers"));
  };
  const indexed = (s) => (awaitingChoice(s).requires ?? []).filter((r) => r.by === "index");
  const pick = (s, ...pairs) => pairs.map(([b, a]) => awaitingChoice(s).options.find((o) => o.label === `${b} blocks ${a}`).index);

  /* The compiled trigger: up to one target creature, `blocking` the attacker it is about, this combat alone. */
  const level3 = index.definition(FC).abilities.find((a) => a.kind === "triggered" && a.trigger.on !== "GameEventCardChangeZone");
  eq([level3.targets[0].count, level3.effects[0].rule, level3.effects[0].blocking, level3.effects[0].thisCombat], [{min: 0, max: 1}, "must-block", "that card", true],
    "level 3: up to one target, which must block that attacker, this combat");
  eq(validateScript({schema: "CrankCardScript@1", identity: {name: "X", types: ["Instant"]}, oracleText: "x", abilities: [{kind: "spell", text: "x", effects: [{effect: "effectUntil", rule: "must-block", targets: {target: 0}}]}]}).errors
    .some((e) => /Blocks it if able/.test(e.message)), true, "a must-block that names no attacker is refused (schema)");

  /* The requirement, and its refusal: the Ox must block the Bear -- not nothing, not the Pumper instead. */
  let s = toBlocks(["Bear", "Pumper"], ["Ox"], ["Bear", "Pumper"], "Ox", ["Bear"]);
  eq(indexed(s).map((r) => [r.least, r.values.length]), [[1, 1]], "one requirement: the Ox blocks the Bear");
  ok(/Ox must block Bear if able/.test(indexed(s)[0].why), "said with what to do");
  ok(/Ox must block Bear/.test(throws(() => resolveAwaiting(s, [])) ?? ""), "the refusal: no blocks at all are refused");
  ok(/Ox must block Bear/.test(throws(() => resolveAwaiting(s, pick(s, ["Ox", "Pumper"]))) ?? ""), "the Ox blocking the Pumper instead is refused");
  eq(throws(() => resolveAwaiting(s, pick(s, ["Ox", "Bear"]))), null, "the Ox blocking the Bear is taken");

  /* Said for the attacker to the board (byAttacker): the Bear's block is the one missing. */
  s = toBlocks(["Bear", "Pumper"], ["Ox"], ["Bear", "Pumper"], "Ox", ["Bear"]);
  const bear = idOf(s, "Bear", 0);
  eq(blockers.check(s, s.awaiting, []).byAttacker.filter((b) => b.reasons.some((r) => /must block/.test(r))).map((b) => b.attackerId), [bear], "the missing block named on the Bear it is owed to");

  /* Through the card: level 3's trigger, its target the Ox, "it" the attacking Bear (script/bind.mjs binds `blocking`). */
  const LEVELS = [{tap: "Mountain"}, {tap: "Plains"}, {tap: "Wastes"}, {activate: FC, ability: "a1"}, {resolve: true},
    {tap: "Mountain"}, {tap: "Plains"}, {tap: "Wastes"}, {tap: "Wastes"}, {tap: "Wastes"}, {activate: FC, ability: "a3"}, {resolve: true}];
  s = play([at(0, "battlefield", FC, "Bear", "Pumper", "Mountain", "Mountain", "Plains", "Plains", "Wastes", "Wastes", "Wastes", "Wastes"), at(1, "battlefield", "Ox")],
    [...LEVELS, {attack: ["Bear"], at: "Maya"}, {choose: ["Ox (Maya's)"]}, {resolve: true}], {}, fix);
  s = drive(s, asked("declare-blockers"));
  eq(indexed(s).map((r) => r.values.map((i) => awaitingChoice(s).options[i].label)), [["Ox blocks Bear"]], "the trigger resolved: the Ox must block the Bear");

  /* Level 2's discount, asked of the Class's level (rules/statics.mjs, equipCostReduction): none at level 1, {2} at level 2. */
  s = play([at(0, "battlefield", FC, "Bear", "Mountain", "Plains", "Wastes")], [], {}, fix);
  const before = equipCostReduction(s, 0, [{kind: "object", id: idOf(s, "Bear")}]);
  s = play([at(0, "battlefield", FC, "Bear", "Mountain", "Plains", "Wastes")], LEVELS.slice(0, 5), {}, fix);
  eq([before, equipCostReduction(s, 0, [{kind: "object", id: idOf(s, "Bear")}])], [0, 2], "level 1: no discount; level 2: {2} less");

  /* Nothing owed: no requirement. Owed in an earlier combat (thisCombat): none now. */
  eq(indexed(toBlocks(["Bear"], ["Ox"], ["Bear"])).length, 0, "no effect: nothing required");
  s = play([at(0, "battlefield", FC, "Bear"), at(1, "battlefield", "Ox")], [{attack: ["Bear"], at: "Maya"}], {}, fix);
  owe(s, "Ox", ["Bear"]);
  s.combatsThisTurn = (s.combatsThisTurn ?? 0) + 1;
  eq(indexed(drive(s, asked("declare-blockers"))).length, 0, "this combat alone: in another combat the Ox is not required to block");
  s = play([at(0, "battlefield", FC, "Bear"), at(1, "battlefield", "Ox")], [{attack: ["Bear"], at: "Maya"}], {}, fix);
  owe(s, "Ox", ["Bear"], {thisCombat: false});
  s.combatsThisTurn = (s.combatsThisTurn ?? 0) + 1;
  eq(indexed(drive(s, asked("declare-blockers"))).length, 1, "without thisCombat, it lasts");

  /* A block the creature can't make is not required: tapped, or flying it can't block. */
  s = play([at(0, "battlefield", FC, "Bear"), at(1, "battlefield", "Ox")], [{attack: ["Bear"], at: "Maya"}], {}, fix);
  owe(s, "Ox", ["Bear"]);
  s.objects[idOf(s, "Ox", 1)].tapped = true;
  eq(indexed(drive(s, asked("declare-blockers"))).length, 0, "a tapped Ox: nothing required");
  eq(indexed(toBlocks(["Bird"], ["Ox"], ["Bird"], "Ox", ["Bird"])).length, 0, "a flyer the Ox can't block: nothing required");
  /* One whose block costs mana (CR 509.1c): not required to pay it. */
  s = toBlocks([TITHES], ["Spider"], [TITHES], "Spider", [TITHES]);
  ok(awaitingChoice(s).options.some((o) => o.label === `Spider blocks ${TITHES}`), "the Spider (reach) could block the Archangel, paying for it");
  eq(indexed(s).length, 0, "a block with a tax (Archangel of Tithes): not required");

  /* The most that can be obeyed at once (CR 509.1c): the Ox owed to two attackers blocks one of them, either. */
  s = toBlocks(["Bear", "Pumper"], ["Ox"], ["Bear", "Pumper"], "Ox", ["Bear", "Pumper"]);
  eq(indexed(s).map((r) => [r.least, r.values.length]), [[1, 2]], "owed two blocks, the Ox can make one: one of the two");
  ok(/one of those blocks can be declared at once/.test(indexed(s)[0].why), "and says so");
  eq([throws(() => resolveAwaiting(structuredClone(s), pick(s, ["Ox", "Pumper"]))), throws(() => resolveAwaiting(structuredClone(s), pick(s, ["Ox", "Bear"])))], [null, null], "either is taken");
  ok(throws(() => resolveAwaiting(s, [])) !== null, "neither is refused");

  /* Two creatures owed to one attacker that can't be blocked by more than one (Charging Rhino): one of them blocks it. */
  s = play([at(0, "battlefield", FC, RHINO), at(1, "battlefield", "Ox", "Bear")], [{attack: [RHINO], at: "Maya"}], {}, fix);
  owe(s, "Ox", [RHINO]); owe(s, "Bear", [RHINO]);
  s = drive(s, asked("declare-blockers"));
  eq(indexed(s).map((r) => [r.least, r.values.length]), [[1, 2]], "blocked by one at most: one of the two");

  /* Menace (CR 702.111b): the Ox owed to a menace attacker blocks it only with a second blocker beside -- one there, and the
     two must; none there, and nothing is required. */
  s = play([at(0, "battlefield", FC, "Brute"), at(1, "battlefield", "Ox", "Bear")], [{attack: ["Brute"], at: "Maya"}], {}, fix);
  owe(s, "Ox", ["Brute"]);
  s = drive(s, asked("declare-blockers"));
  eq((awaitingChoice(s).requires ?? []).filter((r) => r.by === "attackerId" && r.per).map((r) => r.least), [1], "menace: a second blocker is required with the Ox");
  ok(throws(() => resolveAwaiting(structuredClone(s), pick(s, ["Ox", "Brute"]))) !== null, "the Ox alone is refused");
  eq(throws(() => resolveAwaiting(s, pick(s, ["Ox", "Brute"], ["Bear", "Brute"]))), null, "the Ox and the Bear are taken");
  s = play([at(0, "battlefield", FC, "Brute"), at(1, "battlefield", "Ox")], [{attack: ["Brute"], at: "Maya"}], {}, fix);
  owe(s, "Ox", ["Brute"]);
  eq(indexed(drive(s, asked("declare-blockers"))).length, 0, "menace and no second creature: the Ox can't block it, nothing required");
  s = play([at(0, "battlefield", FC, "Loner"), at(1, "battlefield", "Ox", "Bear")], [{attack: ["Loner"], at: "Maya"}], {}, fix);
  owe(s, "Ox", ["Loner"]);
  eq(indexed(drive(s, asked("declare-blockers"))).length, 0, "menace and blocked by one at most: no block can be legal, nothing required");
  /* The Ox owed to the menace Brute, the Bear to the Pumper: the Bear can't also stand beside the Ox, so one of the two. */
  s = play([at(0, "battlefield", FC, "Brute", "Pumper"), at(1, "battlefield", "Ox", "Bear")], [{attack: ["Brute", "Pumper"], at: "Maya"}], {}, fix);
  owe(s, "Ox", ["Brute"]); owe(s, "Bear", ["Pumper"]);
  eq(indexed(drive(s, asked("declare-blockers"))).map((r) => [r.least, r.values.length]), [[1, 2]], "a second blocker already blocking elsewhere is none: one of the two");
  /* At most twelve owed blocks are weighed (the search is over every set of them). */
  const bears = Array(13).fill("Bear");
  s = play([at(0, "battlefield", FC, ...bears), at(1, "battlefield", "Ox")], [{attack: bears, at: "Maya"}], {}, fix);
  runEffect(s, {effect: "effectUntil", rule: "must-block", targets: [idOf(s, "Ox", 1)], blocking: s.zones.battlefield.filter((id) => s.objects[id].card === "Bear"),
    thisCombat: true}, {controller: 0, source: idOf(s, FC)}, createRng("rw1"));
  eq(indexed(drive(s, asked("declare-blockers"))).map((r) => [r.least, r.values.length]), [[1, 12]], "thirteen owed: twelve weighed, one required");

  /* Level 2's discount had at level 2 only (CR 716.2a; rules/statics.mjs equipCostReduction asks the condition). */
  const discount = index.definition(FC).abilities.find((a) => a.rule === "equip-costs-less");
  eq(discount.condition, {level: {atLeast: 2}}, "the discount is had from level 2");
}

/* ---- ROB-591: nthThisTurn over a set (Lady Octopus, Inspired Inventor) ---- */
{
  const LADY = "Lady Octopus, Inspired Inventor";
  eq(triggerOf(LADY).nthAmong, [1, 2], "compiled: one of the first and second");
  eq(triggerOf(LADY).nthThisTurn, undefined, "and no single number beside");
  const drawn = (n) => compiled([{kind: "triggered", text: "x", trigger: {on: "drawn", drawer: "you", nthThisTurn: n}, effects: [{effect: "draw", count: 1}]}]);
  eq(drawn([2, 1, 2]).definition.abilities[0].trigger.nthAmong, [1, 2], "a set: each once, in order");
  eq(drawn(2).definition.abilities[0].trigger.nthThisTurn, 2, "one number is still one number (Faerie Mastermind)");
  for (const bad of [[1], [0, 1], [1, 1.5]]) ok(drawn(bad).definition === null, `${JSON.stringify(bad)} is refused`);
  const s = play([at(0, "battlefield", LADY)], [], {library: ["Island", "Island", "Island", "Island", "Island"]});
  happen(s, {effect: "draw", count: 3}, {controller: 0, source: null});
  eq((s.pendingTriggers ?? []).filter((p) => p.source.name === LADY).length, 2, "three cards drawn: the first and second trigger, the third not");
  s.pendingTriggers = [];
  happen(s, {effect: "draw", count: 1}, {controller: 1, source: null});
  eq((s.pendingTriggers ?? []).filter((p) => p.source.name === LADY).length, 0, "Maya's first draw: not Rob's, nothing");
}

/* ---- ROB-595: "the second time this ability has resolved this turn" (Nissa, Resurgent Animist) ---- */
{
  eq([0, 1, 2, undefined].map((resolvedBefore) => conditionHolds({}, {nthResolution: 2}, {resolvedBefore})), [false, true, false, false],
    "true on the second resolution alone: not the first, not the third, not uncounted");
  eq([conditionProblems({nthResolution: 1}).length > 0, conditionProblems({nthResolution: 1.5}).length > 0, conditionProblems({nthResolution: 3}).length], [true, true, 0],
    "a whole number, 2 or more (the first is firstResolution's)");
  const effects = [{effect: "branch", if: {nthResolution: 2}, then: [{effect: "draw", count: 1}], otherwise: []}];
  eq([asksNthResolution(effects), asksNthResolution([{effect: "draw", count: 1}]), asksFirstResolution(effects)], [true, false, false], "asked by its effects alone");
  const scripted = (ability) => validateScript({schema: "CrankCardScript@1", identity: {name: "X", types: ["Creature"]}, oracleText: "x", abilities: [ability]}).errors;
  ok(scripted({kind: "static", text: "x", rule: "x", effects: [{effect: "branch", if: {nthResolution: 2}, then: [], otherwise: []}]}).some((e) => /nthResolution/.test(e.message)),
    "refused on a static ability's effects");
  ok(scripted({kind: "triggered", text: "x", trigger: {on: "enters", who: "self"}, condition: {nthResolution: 2}, effects: []}).some((e) => /nthResolution/.test(e.message)),
    "refused as an ability's own condition (it is about this resolution, read as it resolves)");
  /* Counted per ability per turn (rules/stack.mjs): two lands, the second landfall reveals. */
  const NISSA = "Nissa, Resurgent Animist", fx = fixturesOf("n/nissa-resurgent-animist");
  const s = play([at(0, "battlefield", NISSA, "Forest"), at(0, "hand", "Forest", "Sprout", "Island")],
    [{play: "Forest"}, {resolve: true}, {choose: ["Green"]}], {library: ["Bear", "Elf Scout"]}, fx);
  const nissa = idOf(s, NISSA);
  eq(s.resolutions?.counts?.[`${nissa}:a0`], 1, "the first landfall counted once");
}

/* ---- ROB-596: digUntil's rest to the bottom in a random order, from the seeded source ---- */
{
  const LIB = ["Bear", "Island", "Plains", "Swamp", "Mountain", "Elf Scout"];
  const dig = (seed) => {
    const s = play([], [], {library: LIB}, fixturesOf("n/nissa-resurgent-animist"));
    runEffect(s, {effect: "digUntil", selector: {subtypes: ["Elf"]}, to: "hand", rest: "bottom"}, {controller: 0, source: null}, createRng(seed));
    return s.zones.library[0].slice(-5).map((id) => s.objects[id].card);
  };
  const orders = ["a", "b", "c", "d", "e", "f"].map(dig);
  eq(orders.every((o) => [...o].sort().join() === [...LIB.slice(0, 5)].sort().join()), true, "the five revealed all go to the bottom");
  eq(dig("a"), orders[0], "the same seed, the same order: the game's seeded source, replayable");
  ok(new Set(orders.map((o) => o.join())).size > 1, "different seeds, different orders: random, not the order revealed");
}

/* ---- ROB-603: attacks with one or more equipped creatures, once for each player (Akiri, Fearless Voyager) ---- */
{
  const AKIRI = "Akiri, Fearless Voyager", fx = fixturesOf("a/akiri-fearless-voyager");
  eq(triggerOf(AKIRI).eachDefender, true, "compiled: for each player attacked");
  const EQUIP = (sword, bear) => [{tap: "Wastes"}, {activate: sword, targets: [{card: bear}]}, {resolve: true}];
  const attack = (equip, attackers, whom) => play([at(0, "battlefield", AKIRI, "Bear", "Ox", "Sword", "Axe", "Wastes", "Wastes")],
    [...equip, {attack: attackers, at: whom}], {seats: 3}, fx);
  const fired = (s) => [...onStack(s), ...(s.pendingTriggers ?? []).map((p) => p.source.name)].filter((n) => n === AKIRI).length;
  eq(fired(attack([...EQUIP("Sword", "Bear"), ...EQUIP("Axe", "Ox")], ["Bear", "Ox"], ["Maya", "Trey"])), 2, "equipped attackers at Maya and at Trey: twice");
  eq(fired(attack([...EQUIP("Sword", "Bear"), ...EQUIP("Axe", "Ox")], ["Bear", "Ox"], "Maya")), 1, "two equipped attackers at Maya alone: once");
  eq(fired(attack(EQUIP("Sword", "Bear"), ["Bear", "Ox"], ["Maya", "Trey"])), 1, "the unequipped Ox at Trey: Trey is not counted");
  eq(fired(attack([], ["Bear", "Ox"], ["Maya", "Trey"])), 0, "nothing equipped: nothing");
  /* Unattach each of a list, remembering what they were attached to (script/effects/permanents.mjs). */
  const s = play([at(0, "battlefield", AKIRI, "Bear", "Ox", "Sword", "Axe", "Wastes", "Wastes")], [...EQUIP("Sword", "Bear"), ...EQUIP("Axe", "Ox")], {}, fx);
  const context = {controller: 0, source: idOf(s, AKIRI)};
  runEffect(s, {effect: "unattach", targets: [idOf(s, "Sword"), idOf(s, "Axe")], remember: "from"}, context, createRng("rw1"));
  eq([s.objects[idOf(s, "Sword")].attachedTo ?? null, s.objects[idOf(s, "Axe")].attachedTo ?? null], [null, null], "both unattached");
  eq([...(context.remembered ?? [])].sort(), [idOf(s, "Bear"), idOf(s, "Ox")].sort(), "and the creatures they were on remembered");
  const one = play([at(0, "battlefield", AKIRI, "Bear", "Ox", "Sword", "Axe", "Wastes")], EQUIP("Axe", "Ox"), {}, fx);
  const again = {controller: 0, source: idOf(one, AKIRI)};
  runEffect(one, {effect: "unattach", targets: [idOf(one, "Sword"), idOf(one, "Axe")], remember: "from"}, again, createRng("rw1"));
  eq(again.remembered, [idOf(one, "Ox")], "a Sword attached to nothing: only the Ox remembered");
}

/* ---- ROB-610: a granted "deals combat damage to a creature" with a source check (Kaldra Compleat) ---- */
{
  const own = compiled([{kind: "triggered", text: "x", trigger: {on: "damage dealt", who: "self", to: "creature", combat: true}, effects: [{effect: "draw", count: 1}]}]);
  eq(own.definition.abilities[0].trigger.dealtBy, "self", "\"this creature deals combat damage to a creature\": dealt by its holder");
  const any = compiled([{kind: "triggered", text: "x", trigger: {on: "damage dealt", who: "any", to: "creature", combat: true}, effects: [{effect: "draw", count: 1}]}]);
  eq(any.definition.abilities[0].trigger.dealtBy, undefined, "a creature's damage, any: no source check");
  const KALDRA = "Kaldra Compleat", fx = fixturesOf("k/kaldra-compleat");
  const W7 = ["Wastes", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes", "Wastes"];
  const CAST = [...W7.map(() => ({tap: "Wastes"})), {cast: KALDRA}, {resolve: true}, {resolve: true}];
  const s = play([at(0, "battlefield", ...W7, "Ox"), at(0, "hand", KALDRA), at(1, "battlefield", "Wall", "Bear")],
    [...CAST, {attack: ["Phyrexian Germ", "Ox"], at: "Maya"}, {block: [["Wall", "Ox"], ["Bear", "Phyrexian Germ"]]}, {to: {turn: 1, phase: "COMBAT_DAMAGE"}}], {}, fx);
  eq(onStack(s), [], "the Ox's damage to the Wall is not the Germ's: the grant does not trigger (the Bear died first)");
  const t = play([at(0, "battlefield", ...W7, "Ox"), at(0, "hand", KALDRA), at(1, "battlefield", "Wall")],
    [...CAST, {attack: ["Phyrexian Germ", "Ox"], at: "Maya"}, {block: [["Wall", "Phyrexian Germ"]]}, {to: {turn: 1, phase: "COMBAT_FIRST_STRIKE_DAMAGE"}}], {}, fx);
  eq(onStack(t), ["Phyrexian Germ"], "the Germ's damage to the Wall: its granted trigger, on the Germ");
  eq(t.stack[0].about?.card, idOf(t, "Wall", 1), "about the creature dealt the damage");
}

/* ---- ROB-613: "an ability of a creature or land that isn't a mana ability", an opponent's (Runic Armasaur) ---- */
{
  const RUNIC = "Runic Armasaur", fx = fixturesOf("r/runic-armasaur");
  eq(triggerOf(RUNIC).source, {anyOf: [{types: ["Creature"]}, {types: ["Land"]}]}, "compiled: the ability's source, a card selector");
  const MAYA = (...steps) => [{to: {turn: 2, phase: "MAIN1"}}, ...steps];
  const runic = (theirs, steps, hand = []) => onStack(play([at(0, "battlefield", RUNIC), at(1, "battlefield", ...theirs), ...(hand.length ? [at(1, "hand", ...hand)] : [])], MAYA(...steps), {}, fx));
  eq(runic(["Pumper", "Wastes"], [{tap: "Wastes", seat: 1}, {activate: "Pumper", seat: 1}]), [RUNIC], "Maya's creature: it triggers");
  eq(runic(["Library Ruins", "Wastes", "Wastes"], [{tap: "Wastes", seat: 1}, {tap: "Wastes", seat: 1}, {activate: "Library Ruins", seat: 1, ability: "d"}]), [RUNIC],
    "her land, sacrificed for the cost: read as it last was (CR 113.7a)");
  eq(runic(["Wastes", "Wastes"], [{tap: "Wastes", seat: 1}, {tap: "Wastes", seat: 1}, {activate: "Cycler", seat: 1}], ["Cycler"]), [RUNIC], "a creature card cycled from her hand");
  eq(runic(["Bauble", "Wastes"], [{tap: "Wastes", seat: 1}, {activate: "Bauble", seat: 1}]), [], "the refusal: her artifact's ability");
  /* Maya's artifact made a creature (layer 4), sacrificed for its own cost: a creature's ability as it last existed. */
  const ANIMATE = {types: ["Enchantment"], manaCost: "{1}", colors: [], abilities: [{id: "s", kind: "static", text: "x", layer: 4,
    affects: {what: "permanent", types: ["Artifact"], controller: "you"}, apply: {addTypes: ["Creature"]}}]};
  const SAC = {types: ["Artifact"], manaCost: "{1}", colors: [], power: 1, toughness: 1, abilities: [{id: "d", kind: "activated", text: "Sacrifice this: You gain 1 life.",
    cost: [{atom: "sacrifice", self: true}], targets: [], effects: [{effect: "gainLife", amount: 1}]}]};
  const sac = (...mine) => onStack(play([at(0, "battlefield", RUNIC), at(1, "battlefield", "Sac", ...mine)], MAYA({activate: "Sac", seat: 1}), {}, {...fx, Sac: SAC, Animate: ANIMATE}));
  eq([sac("Animate"), sac()], [[RUNIC], []], "an artifact that was a creature as it was sacrificed: it triggers; never one, not");
  eq(runic(["Elf Druid"], [{tap: "Elf Druid", seat: 1}]), [], "her creature's mana ability (CR 605.3a)");
  const own = play([at(0, "battlefield", RUNIC, "Pumper", "Wastes")], [{tap: "Wastes"}, {activate: "Pumper"}], {}, fx);
  eq(onStack(own), [], "Rob's own creature: not an opponent's");
}

done("each rule of rules wave RW-1 proven beside its card -- damage to a battle, a blocker's requirement and its refusals, a draw's place among a set, the second resolution, a random bottom from the seeded source, one trigger for each player attacked by equipped creatures, a granted trigger's own damage, and an activated ability's source");
