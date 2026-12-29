/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A CAST FOR ANOTHER COST, OR CONVOKED, IS OFFERED FROM UNTAPPED LANDS (ROB-762; rules/actions.mjs, `alternativeTaps`, `convokeTaps`).
 *
 * A person is offered casts, not "tap first, then cast". Evoke, impending and a graveyard alternative cost (CR 118.9) were offered only
 * once mana already floating paid them, and so was a convoked cast (CR 702.51a); until then the card said it could not be afforded, at
 * its printed cost. Every state here is what a player has: lands untapped, nothing floating, the flags a real table sets
 * (game/room/table.mjs). Each choice stays its player's: which cost, which cards, which creatures, which sources. A match launched
 * before the two keys offers what it did, so its answers replay.
 *
 * Every row runs, and the suite fails at the end naming each that did not hold.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {legalActions, applyAction, castTapPlans, whyNot} from "../game/engine/rules/actions.mjs";
import {awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {poolSize} from "../game/engine/rules/mana.mjs";
import {resolveTop} from "../game/engine/rules/stack.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {offerDetails, seatPilot, factsFrom} from "../game/room/room.mjs";
import {decisionPath} from "../game/room/decision-path.mjs";
import {projectFor} from "../game/engine/projection.mjs";

let checks = 0;
const failures = [];
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const row = (name, fn) => { try { fn(); console.log(`  ok   ${name}`); } catch (error) { failures.push(name); console.log(`  FAIL ${name}: ${String(error.message).split("\n").filter(Boolean).slice(0, 12).join(" ")}`); } };

/* The keys a table's new match carries, read from the table itself, so a flag it stops setting fails here. */
const TABLE = Object.fromEntries([...readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8").matchAll(/^\s+([a-z][A-Za-z]*Taps|manaSplits|xReduced): true,/gm)].map((m) => [m[1], true]));
const BEFORE = {...TABLE, alternativeTaps: false, convokeTaps: false};
const index = loadCardIndex();
const creature = (colors, more = {}) => ({types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}", colors, power: 2, toughness: 2, ...more});
const FIX = {"White Pal": creature(["W"]), "Red Pal": creature(["R"]), "Gray Pal": creature([]),
  /* Taps for mana, or for convoke: never both. */
  "White Elf": creature(["W"], {abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {W: 1}, text: "{T}: Add {W}."}]}),
  Rock: {types: ["Artifact"], manaCost: "{1}", colors: [], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {C: 1}, text: "{T}: Add {C}."}]},
  "X Convoke": {types: ["Sorcery"], manaCost: "{X}{G}", colors: ["G"], keywords: ["Convoke"], spell: {id: "s", text: "Draw X cards.", targets: [], effects: [{effect: "draw", count: "X"}]}},
  "Tapper": {types: ["Creature"], subtypes: ["Angel"], manaCost: "{4}{W}{W}{W}", colors: ["W"], power: 7, toughness: 7, abilities: [{id: "a0", kind: "static", rule: "alternative-cost", affects: {what: "card", self: true},
    cost: [{atom: "mana", cost: "{W}"}, {atom: "tapCreature", count: 1, selector: {types: ["Creature"]}}], text: "You may pay {W} and tap an untapped creature you control rather than pay this spell's mana cost."}]}};
const times = (n, card) => Array(n).fill(card);
const at = (zone, ...cards) => ({seat: 0, zone, cards});
const play = (setup, {flags = TABLE, steps = []} = {}) => runScenario({name: "alternative taps", ...flags, setup, steps}, index.definition, FIX).state;
const all = (s, card, zone = "battlefield") => s.zones[zone].flat().filter((id) => s.objects[id]?.card === card);
const casts = (s, card) => legalActions(s, 0).filter((a) => a.kind === "cast" && a.label === card);
const tapped = (s, card) => all(s, card).filter((id) => s.objects[id].tapped).length;
const why = (s, card) => whyNot(s, 0, all(s, card, "hand")[0]);
const pick = (s, ...labels) => {
  const q = awaitingChoice(s), taken = [];
  for (const l of labels) { const o = q.options.find((x) => (x.label === l || x.label.startsWith(`${l} (`)) && !taken.includes(x.index)); assert.ok(o, `${l} is among ${q.options.map((x) => x.label).join(", ")}`); taken.push(o.index); }
  resolveAwaiting(s, taken);
};
const top = (s) => s.objects[s.stack.at(-1)?.objectId]?.card;
/* What a table prints for each offer: its alternative (or none), whether it taps for itself, whether it is convoked. */
const shape = (a) => [a.alternative !== undefined ? "alternative" : a.convoke ? "convoke" : "printed", a.autoTap === true];

/* ---- the issue's rows ---- */
row("Mulldrifter, 3 Islands: evoke {2}{U} is offered, tapped for", () => {
  const setup = [at("battlefield", ...times(3, "Island")), at("hand", "Mulldrifter")];
  const old = play(setup, {flags: BEFORE});
  eq([casts(old, "Mulldrifter").length, why(old, "Mulldrifter")], [0, "It costs 5 mana, and you can make 3 now."], "a match without the key: as reported, no offer and its printed cost");
  const s = play(setup), offers = casts(s, "Mulldrifter");
  eq(offers.map(shape), [["alternative", true]], "three Islands untapped, nothing floating: one cast, for its evoke cost");
  eq(why(s, "Mulldrifter"), null, "and the card no longer says it can't be afforded");
  eq(offerDetails(s, 0, offers), ["evoke for {2}{U} · tapping Island, Island, Island"], "the table says it is evoked, and what it taps");
  applyAction(s, 0, offers[0]);
  eq([top(s), s.stack.at(-1).evoked, tapped(s, "Island"), poolSize(s.players[0].manaPool)], ["Mulldrifter", true, 3, 0], "taken: evoked, three Islands tapped, nothing left over");
  eq(casts(play([at("battlefield", ...times(2, "Island")), at("hand", "Mulldrifter")]), "Mulldrifter").length, 0, "the cost still counts: two Islands pay neither");
  eq(casts(play([at("battlefield", ...times(3, "Mountain")), at("hand", "Mulldrifter")]), "Mulldrifter").length, 0, "nor do three Mountains, with no blue");
});
row("Mulldrifter, 5 Islands: the printed cost and evoke, the player's pick", () => {
  const setup = [at("battlefield", ...times(5, "Island")), at("hand", "Mulldrifter")];
  eq(casts(play(setup, {flags: BEFORE}), "Mulldrifter").map(shape), [["printed", true]], "a match without the key: the printed cost alone");
  const s = play(setup), offers = casts(s, "Mulldrifter");
  eq(offers.map(shape), [["printed", true], ["alternative", true]], "both ways, the printed cost first");
  const paths = offers.map((action) => decisionPath(s, {id: "priority:1", kind: "priority"}, {index: 0, label: action.label}, action, null));
  eq(paths.map((p) => p.find((n) => n.key === "printed-cost" || n.key === "cast:alternative").label), ["Mana cost {4}{U}", "Evoke {2}{U}"], "and the board's pick names each by its cost");
  applyAction(s, 0, offers[0]);
  eq([s.stack.at(-1).evoked, tapped(s, "Island")], [undefined, 5], "the printed cost taken: not evoked, five tapped");
  const t = play(setup);
  applyAction(t, 0, casts(t, "Mulldrifter")[1]);
  eq([t.stack.at(-1).evoked, tapped(t, "Island")], [true, 3], "evoke taken: evoked, three tapped");
});
row("Overlord of the Mistmoors, 4 Plains: impending {2}{W}{W} is offered, tapped for", () => {
  const card = "Overlord of the Mistmoors", setup = [at("battlefield", ...times(4, "Plains")), at("hand", card)];
  const old = play(setup, {flags: BEFORE});
  eq([casts(old, card).length, why(old, card)], [0, "It costs 7 mana, and you can make 4 now."], "a match without the key: as reported");
  const s = play(setup), offers = casts(s, card);
  eq([offers.map(shape), why(s, card)], [[["alternative", true]], null], "four Plains untapped: one cast, for its impending cost");
  applyAction(s, 0, offers[0]);
  eq([top(s), tapped(s, "Plains")], [card, 4], "taken: on the stack, four Plains tapped");
  resolveTop(s);
  eq(s.objects[all(s, card)[0]].counters.time ?? s.objects[all(s, card)[0]].counters.TIME, 4, "and it enters with its four time counters (CR 702.176a)");
});
row("Squee, Dubious Monarch in the graveyard with 4 others, 4 Mountains: offered, its cards asked first", () => {
  const card = "Squee, Dubious Monarch", others = ["Plains", "Island", "Swamp", "Forest"];
  const setup = [at("battlefield", ...times(4, "Mountain")), at("graveyard", card, ...others)];
  eq(casts(play(setup, {flags: BEFORE}), card).length, 0, "a match without the key: not offered");
  const s = play(setup), offers = casts(s, card);
  eq(offers.map((a) => [...shape(a), a.from]), [["alternative", true, "graveyard"]], "four Mountains untapped: one cast, from the graveyard");
  applyAction(s, 0, offers[0]);
  const q = awaitingChoice(s);
  eq([q.title, q.min, q.max, q.options.map((o) => o.label), tapped(s, "Mountain")], [`${card}: exile four other cards from your graveyard`, 4, 4, others, 0], "which cards, asked before anything is tapped");
  pick(s, ...others);
  eq([top(s), s.zones.exile.length, tapped(s, "Mountain"), s.awaiting], [card, 4, 4, null], "cast: four cards exiled, four Mountains tapped");
  eq(casts(play([at("battlefield", ...times(4, "Mountain")), at("graveyard", card, ...others.slice(1))]), card).length, 0, "three other cards: not castable");
  eq(casts(play([at("battlefield", ...times(3, "Mountain")), at("graveyard", card, ...others)]), card).length, 0, "three Mountains: its printed {2}{R} is not to be had from there");
});
row("Squee with more cards and more kinds of land: the cards, then what to tap", () => {
  const card = "Squee, Dubious Monarch";
  const s = play([at("battlefield", ...times(3, "Mountain"), "Plains", "Island"), at("graveyard", card, ...times(5, "Forest"))]);
  applyAction(s, 0, casts(s, card)[0]);
  eq(awaitingChoice(s).cost, "exileOthers", "the cards first (as an escape's)");
  resolveAwaiting(s, [0, 1, 2, 3]);
  eq([awaitingChoice(s).title, awaitingChoice(s).id.endsWith(":mana"), tapped(s, "Mountain")], [`${card}: what to tap for it`, true, 0], "then which sources, nothing tapped yet");
  const q = awaitingChoice(s);
  ok(q.options.length > 1, "more than one way");
  resolveAwaiting(s, [q.options.findIndex((o) => o.taps.some((t) => s.objects[t.id].card === "Island") && o.taps.some((t) => s.objects[t.id].card === "Plains"))]);
  eq([top(s), tapped(s, "Mountain"), tapped(s, "Plains"), tapped(s, "Island"), s.zones.exile.length], [card, 2, 1, 1, 4], "paid the way picked");
});
row("Winnowing, 4 Plains and 4 creatures: a convoked cast is offered, its creatures the player's to pick", () => {
  const setup = [at("battlefield", ...times(4, "Plains"), ...times(4, "White Pal")), at("hand", "Winnowing")];
  const old = play(setup, {flags: BEFORE});
  eq([casts(old, "Winnowing").length, why(old, "Winnowing")], [0, "It costs 6 mana, and you can make 4 now."], "a match without the key: as reported");
  const s = play(setup), offers = casts(s, "Winnowing");
  eq([offers.map(shape), why(s, "Winnowing")], [[["convoke", true]], null], "four Plains and four creatures untapped: one cast, convoked");
  eq(offerDetails(s, 0, offers), ["tapping what you choose · convoking, tapping creatures you choose"], "the table says both are the player's to choose");
  applyAction(s, 0, offers[0]);
  const q = awaitingChoice(s);
  eq([q.cost, q.title, q.mode, q.options.length, q.min, q.max, tapped(s, "White Pal"), tapped(s, "Plains")], ["convoke", "Winnowing: tap creatures to convoke it", "many", 4, 1, 4, 0, 0],
    "which creatures, the question a hand-tapped convoke asks, nothing tapped yet");
  const chosen = [q.options[1].cardId, q.options[3].cardId];
  resolveAwaiting(s, [1, 3]);
  eq([top(s), s.stack.at(-1).cast.convoked, all(s, "White Pal").filter((id) => s.objects[id].tapped), tapped(s, "Plains"), poolSize(s.players[0].manaPool)], ["Winnowing", chosen, chosen, 4, 0],
    "the two picked convoke it, and the four Plains pay the rest");
});

/* ---- convoke's edges ---- */
row("convoke: the lands tap only for what the creatures picked leave", () => {
  const setup = [at("battlefield", ...times(4, "Plains"), ...times(4, "White Pal")), at("hand", "Winnowing")];
  const s = play(setup);
  applyAction(s, 0, casts(s, "Winnowing")[0]);
  resolveAwaiting(s, [0, 1, 2, 3]);
  eq([top(s), tapped(s, "White Pal"), tapped(s, "Plains")], ["Winnowing", 4, 2], "four creatures: two Plains");
  const six = play([at("battlefield", ...times(4, "Plains"), ...times(6, "White Pal")), at("hand", "Winnowing")]);
  eq(casts(six, "Winnowing").map(shape), [["convoke", true]], "six creatures could pay it all: one convoked cast still, the lands there for fewer");
  applyAction(six, 0, casts(six, "Winnowing")[0]);
  resolveAwaiting(six, [0, 1, 2, 3, 4, 5]);
  eq([top(six), tapped(six, "White Pal"), tapped(six, "Plains")], ["Winnowing", 6, 0], "all six picked: no land tapped");
  const lands = play([at("battlefield", ...times(6, "Plains"), "White Pal"), at("hand", "Winnowing")]);
  eq(casts(lands, "Winnowing").map(shape), [["printed", true], ["convoke", true]], "six Plains pay it alone: that cast, and the convoked one beside it, as when they are tapped by hand");
});
row("convoke: too few creatures picked is refused, saying what to do, with nothing tapped", () => {
  const s = play([at("battlefield", ...times(4, "Plains"), ...times(4, "White Pal")), at("hand", "Winnowing")]);
  applyAction(s, 0, casts(s, "Winnowing")[0]);
  assert.throws(() => resolveAwaiting(s, [0]), /cannot pay for Winnowing.*Pick (more|other) creatures/s); checks += 1;
  eq([tapped(s, "White Pal"), tapped(s, "Plains"), s.stack.length, s.awaiting, s.priorityPlayer], [0, 0, 0, null, 0], "nothing tapped or cast, and its player holds priority again");
});
row("convoke: a creature of the wrong color pays only generic", () => {
  const s = play([at("battlefield", ...times(4, "Mountain"), ...times(4, "Red Pal")), at("hand", "Winnowing")]);
  eq(casts(s, "Winnowing").length, 0, "no white anywhere: {W}{W} is not paid, so not offered");
  const t = play([at("battlefield", ...times(4, "Mountain"), ...times(2, "White Pal")), at("hand", "Winnowing")]);
  eq(casts(t, "Winnowing").map(shape), [["convoke", true]], "two white creatures for the {W}{W}, four Mountains for the rest");
  applyAction(t, 0, casts(t, "Winnowing")[0]);
  assert.throws(() => resolveAwaiting(t, [0]), /cannot pay for Winnowing/); checks += 1;
  applyAction(t, 0, casts(t, "Winnowing")[0]);
  resolveAwaiting(t, [0, 1]);
  eq([top(t), tapped(t, "Mountain")], ["Winnowing", 4], "both picked: cast");
  const colorless = play([at("battlefield", ...times(2, "Plains"), ...times(4, "Gray Pal")), at("hand", "Winnowing")]);
  eq(casts(colorless, "Winnowing").length, 1, "colorless creatures pay the generic, the Plains the {W}{W}");
  eq(casts(play([at("battlefield", ...times(4, "Mountain"), ...times(4, "Gray Pal")), at("hand", "Winnowing")]), "Winnowing").length, 0, "and never a colored symbol");
});
row("convoke: a creature that taps for mana is one or the other, never counted twice", () => {
  eq(casts(play([at("battlefield", ...times(3, "Plains"), ...times(2, "White Elf")), at("hand", "Winnowing")]), "Winnowing").length, 0, "three Plains and two mana creatures are five, not seven");
  const s = play([at("battlefield", ...times(4, "Plains"), ...times(2, "White Elf")), at("hand", "Winnowing")]);
  eq(casts(s, "Winnowing").map(shape), [["printed", true], ["convoke", true]], "with four Plains they are six: tapped for mana, or convoking");
  applyAction(s, 0, casts(s, "Winnowing")[1]);
  resolveAwaiting(s, [0]);
  eq([top(s), s.stack.at(-1).cast.convoked.length, tapped(s, "White Elf"), tapped(s, "Plains"), poolSize(s.players[0].manaPool)], ["Winnowing", 1, 2, 4, 0], "one picked to convoke; the other taps for its mana");
});
row("convoke: floating mana, what is left to choose, and {X}", () => {
  /* Two kinds of land: once the creatures are picked, which sources pay the rest is asked. */
  const s = play([at("battlefield", ...times(3, "Plains"), ...times(2, "Mountain"), ...times(3, "White Pal")), at("hand", "Winnowing")]);
  applyAction(s, 0, casts(s, "Winnowing")[0]);
  resolveAwaiting(s, [0, 1, 2]);
  const q = awaitingChoice(s);
  eq([q.cost, q.title, tapped(s, "White Pal"), tapped(s, "Plains")], ["mana", "Winnowing: what to tap for it", 0, 0], "then what to tap for the rest, nothing tapped yet");
  eq(new Set(q.options.map((o) => o.label)).size, q.options.length, "each way another");
  const mountains = q.options.findIndex((o) => o.taps.filter((t) => s.objects[t.id].card === "Mountain").length === 2);
  resolveAwaiting(s, [mountains]);
  eq([top(s), tapped(s, "Mountain"), tapped(s, "Plains"), tapped(s, "White Pal")], ["Winnowing", 2, 1, 3], "paid the way picked");
  /* One Plains tapped by hand: its mana counts, and the lands left make up the rest. */
  const f = play([at("battlefield", ...times(4, "Plains"), ...times(4, "White Pal")), at("hand", "Winnowing")], {steps: [{tap: "Plains"}]});
  eq(casts(f, "Winnowing").map(shape), [["convoke", true]], "one tapped by hand, three not: still one convoked cast");
  applyAction(f, 0, casts(f, "Winnowing")[0]);
  resolveAwaiting(f, [0, 1]);
  eq([top(f), tapped(f, "Plains"), poolSize(f.players[0].manaPool)], ["Winnowing", 4, 0], "the floating {W} spent, and the other three tapped");
  /* The floating mana pays what the creatures leave, more than one way: which is asked, as before, and no land is tapped. */
  const w = play([at("battlefield", "Plains", "Island", "Plains", ...times(5, "White Pal")), at("hand", "Winnowing")], {steps: [{tap: "Plains"}, {tap: "Island"}]});
  applyAction(w, 0, casts(w, "Winnowing")[0]);
  resolveAwaiting(w, [0, 1, 2, 3, 4]);
  eq([awaitingChoice(w).title, awaitingChoice(w).options.map((o) => o.label)], ["Winnowing: which mana pays the rest", ["{W}", "{U}"]], "{W} and {U} floating, {1} left: which mana");
  pick(w, "{U}");
  eq([top(w), tapped(w, "Plains"), w.players[0].manaPool.W, w.players[0].manaPool.U], ["Winnowing", 1, 1, 0], "the {U} spent, the {W} kept, the other Plains untapped");
  const x = play([at("battlefield", "Forest", "Forest", ...times(2, "White Pal")), at("hand", "X Convoke")]);
  eq(casts(x, "X Convoke").map((a) => [a.x, ...shape(a)]), [[0, "printed", true], [1, "printed", true], [1, "convoke", true], [2, "convoke", true], [3, "convoke", true]],
    "an {X} spell: each X the lands pay, and each they and the creatures pay together");
  applyAction(x, 0, casts(x, "X Convoke").find((a) => a.x === 3));
  resolveAwaiting(x, [0, 1]);
  eq([top(x), tapped(x, "Forest"), tapped(x, "White Pal")], ["X Convoke", 2, 2], "X = 3: two Forests and two creatures");
});
row("improvise, convoke's way with artifacts: a mana rock is one or the other", () => {
  const card = "Bastion Inventor";
  const s = play([at("battlefield", ...times(3, "Island"), ...times(3, "Rock")), at("hand", card)]);
  eq(casts(s, card).map(shape), [["printed", true], ["convoke", true]], "{5}{U}: three Islands and three rocks pay it, tapped for mana or improvising");
  eq(casts(play([at("battlefield", ...times(3, "Island"), ...times(2, "Rock")), at("hand", card)]), card).length, 0, "with two rocks, five in all: not offered");
});

/* ---- the other alternative costs: the same rule, and what stays as it was ---- */
row("an alternative cost that taps creatures is paid as before", () => {
  const s = play([at("battlefield", "Plains", "White Elf"), at("hand", "Tapper")]);
  eq(casts(s, "Tapper").length, 0, "its creatures are picked once it is taken and could be the very source tapped: offered from floating mana, as before");
  eq(casts(play([at("battlefield", "Plains", "White Elf"), at("hand", "Tapper")], {steps: [{tap: "Plains"}]}), "Tapper").map(shape), [["alternative", false]], "and it still is");
});
row("the offers a match had before are the offers it has, without the keys", () => {
  for (const setup of [[at("battlefield", ...times(5, "Island")), at("hand", "Mulldrifter")], [at("battlefield", ...times(4, "Plains"), ...times(6, "White Pal")), at("hand", "Winnowing")]]) {
    const s = play(setup, {flags: BEFORE});
    ok(!legalActions(s, 0).some((a) => a.autoTap && (a.alternative !== undefined || a.convoke)), "no tapped alternative or convoked cast");
    ok(!("alternativeTaps" in s) && !("convokeTaps" in s), "and the state carries neither key");
  }
  const six = play([at("battlefield", ...times(6, "White Pal")), at("hand", "Winnowing")]);
  eq(casts(six, "Winnowing").map(shape), [["convoke", false]], "with the keys and no land, six creatures pay it all: the cast it was, with nothing to tap for");
});
row("a way offered can always be paid", () => {
  for (const [lands, pals] of [[2, 4], [3, 3], [4, 2], [5, 1], [1, 5]]) {
    const s = play([at("battlefield", ...times(lands, "Plains"), ...times(pals, "White Pal")), at("hand", "Winnowing")]), a = casts(s, "Winnowing").find((o) => o.convoke);
    ok(a, `${lands} Plains and ${pals} creatures: offered`);
    eq(castTapPlans(s, 0, a), [], "with no creatures picked there is no way to say yet");
    applyAction(s, 0, a);
    resolveAwaiting(s, Array.from({length: pals}, (_, i) => i));
    eq([top(s), tapped(s, "Plains")], ["Winnowing", lands], "and paid");
  }
});

/* ---- an AI seat handed them ---- */
row("an AI seat evokes what it cannot cast outright, casts outright what it can, and never convokes", () => {
  const turn = (level, lands, ...hand) => {
    const s = play([at("battlefield", ...lands), at("hand", ...hand)]);
    const pilot = seatPilot({seat: 0, cards: factsFrom(index.definition), deck: [...times(40, "Island"), ...hand], level, seed: "seat", rules: level ? 4 : 0, picks: true});
    const view = () => ({...projectFor(s, 0, {combat: true}), ...(level ? {pilotRules: 4} : {})}), did = [];
    for (let n = 0; n < 12; n += 1) {
      if (s.awaiting) { resolveAwaiting(s, pilot.answer(view(), awaitingChoice(s)).indices); continue; }
      const a = pilot.choose(view(), legalActions(s, 0));
      did.push(a.kind !== "cast" ? a.kind : `${a.label}, ${shape(a)[0]}`);
      if (a.kind === "pass") return did;
      applyAction(s, 0, a);
    }
    return [...did, "never passed"];
  };
  for (const level of [null, "easy", "normal", "hard"]) {
    eq(turn(level, times(3, "Island"), "Mulldrifter"), ["Mulldrifter, alternative", "pass"], `${level ?? "house"}, three Islands: evoked, once`);
    eq(turn(level, times(5, "Island"), "Mulldrifter"), ["Mulldrifter, printed", "pass"], `${level ?? "house"}, five: cast outright`);
    eq(turn(level, times(4, "Plains"), "Overlord of the Mistmoors"), ["Overlord of the Mistmoors, alternative", "pass"], `${level ?? "house"}, four Plains: impending`);
    eq(turn(level, times(7, "Plains"), "Overlord of the Mistmoors"), ["Overlord of the Mistmoors, printed", "pass"], `${level ?? "house"}, seven: cast outright`);
    eq(turn(level, [...times(4, "Plains"), ...times(4, "White Pal")], "Winnowing"), ["pass"], `${level ?? "house"}: a convoked cast alone is left, as before`);
  }
});

if (failures.length) { console.error(`engine-alternative-taps: ${failures.length} rows failed:\n - ${failures.join("\n - ")}`); process.exit(1); }
console.log(`engine-alternative-taps: ${checks} checks passed -- evoke, impending, a graveyard alternative cost and convoke are offered from untapped lands in a table's new matches, beside the printed cost where that is paid too; which cards, creatures and sources stay the player's; a match launched before offers what it did.`);
