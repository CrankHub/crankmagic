/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* RULES WAVE RW-5 (ROB-614, 2026-12-04): mana, zones and hidden information -- each rule the 2026-11-28 load's Wave 2 stopped
 * on, proven directly, one section per Linear key, with the card it loads played through its scenarios.
 *
 * - ROB-604: mana in any combination of colors, spendable only on spells and kept until end of turn (Klauth, Unrivaled
 *   Ancient; CR 106.4, 106.6, 500.4, 514.2): effects/resources.mjs addMana's `untilEndOfTurn` beside `spendOnly`, each
 *   restricted entry marked with its turn (rules/restricted-mana.mjs, `untilTurn`, lastingRestricted), kept as every step of
 *   the turn ends but the cleanup step (rules/turn.mjs, emptyManaPools); asked color by color (effects/asking.mjs, manaColors).
 * - ROB-609: "look at a card at random in target player's hand" (Urza's Bauble; CR 701.20e): one card picked by the game's
 *   seeded stream (effects/asking.mjs, handLook's `random`; never Math.random), shown to the looker alone -- not to its owner
 *   as the card looked at, not to another seat, not to a spectator, not in the history or any event -- and the same card in
 *   a replay. At the room too (game/room/room.mjs), with the table's new-match flags.
 * - ROB-612: "if it wasn't put onto the battlefield with this ability" (Kodama of the East Tree; CR 603.4, 603.6a): a
 *   permanent records the ability it entered with (effects/zones.mjs moveOne, `enteredWith`; rules/stack.mjs, the context's
 *   `ability`), read by the condition `enteredWithThisAbility` as the trigger triggers and as it resolves (rules/trigger.mjs,
 *   script/condition.mjs) -- so two Kodamas chain, each triggered by the other's, never by its own.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {addMana} from "../game/engine/script/effects/resources.mjs";
import {lastingRestricted, addRestricted} from "../game/engine/rules/restricted-mana.mjs";
import {advance, awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {beginResolution} from "../game/engine/script/resolution.mjs";
import {conditionHolds, conditionProblems} from "../game/engine/script/condition.mjs";
import {moveOne} from "../game/engine/script/effects/zones.mjs";
import {resolveTop} from "../game/engine/rules/stack.mjs";
import {createRng} from "../game/engine/rng.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, basicCards} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const throws = (f, pattern, m) => { assert.throws(f, pattern, m); checks += 1; };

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
const vanilla = (cost) => ({types: ["Creature"], subtypes: [], manaCost: cost, colors: [], power: 1, toughness: 1});
const FIX = {Ant: vanilla("{1}"), Bat: vanilla("{1}"), Cat: vanilla("{1}"), Dog: vanilla("{1}"), Elk: vanilla("{1}"), Fox: vanilla("{1}"),
  /* A sorcery that puts a permanent card from its caster's hand onto the battlefield: a spell, no ability (ROB-612). */
  Summon: {types: ["Sorcery"], manaCost: "{0}", colors: [], spell: {id: "s", text: "You may put a permanent card from your hand onto the battlefield.", targets: [],
    effects: [{effect: "chooseCard", zone: "hand", selector: {nonTypes: ["Instant", "Sorcery"]}, to: "battlefield", upTo: true}]}}};
const table = (setup, {seats = 2, at: when, steps = []} = {}) => runScenario({name: "rw-5", setup, steps, seats, ...(when ? {at: when} : {})}, index.definition, FIX).state;
const compiled = (abilities, identity = {}) => compileScript({schema: "CrankCardScript@1", identity: {name: "Probe", oracleId: "probe", types: ["Creature"], subtypes: [],
  manaCost: "{1}", colors: [], power: 1, toughness: 1, ...identity}, oracleText: abilities.map((a) => a.text).join("\n"), source: "hand", abilities});
const problems = (abilities, identity) => compiled(abilities, identity).problems.join("; ");

/* ==== ROB-604: mana in any combination of colors, spent only on spells, kept until end of turn (Klauth, Unrivaled Ancient) ==== */
{
  loaded("Klauth, Unrivaled Ancient");
  const s = table([], {at: {turn: 1, phase: "MAIN1"}});
  addMana(s, {mana: {G: 2}, spendOnly: {spell: {}}, untilEndOfTurn: true}, {controller: 0, source: null});
  addMana(s, {mana: {R: 1}, spendOnly: {spell: {}}}, {controller: 0, source: null});
  const rob = s.players[0];
  eq(rob.restrictedMana.map((e) => [e.key, e.untilTurn]), [["G", 1], ["G", 1], ["R", undefined]],
    "the mana kept until end of turn is marked with its turn, beside the pool; mana that is not, unmarked");
  eq([rob.manaPool.G ?? 0, rob.turnMana?.mana?.G ?? 0], [0, 0], "none of it in the pool, nor counted as plain mana kept for the turn (Birgi's)");
  addMana(s, {mana: {U: 1}, untilEndOfTurn: true}, {controller: 0, source: null});
  eq([rob.manaPool.U, rob.turnMana.mana.U], [1, 1], "plain mana kept until end of turn is still the pool's, counted as before");
  /* lastingRestricted: the entries kept, out of the list; at the cleanup (null), none. */
  const p = {restrictedMana: [{key: "G", untilTurn: 5}, {key: "R"}, {key: "B", untilTurn: 4}]};
  eq([lastingRestricted(p, 5).map((e) => e.key), p.restrictedMana.map((e) => e.key)], [["G"], ["R", "B"]], "this turn's are taken out to be kept; the rest left to empty");
  const q = {restrictedMana: [{key: "G", untilTurn: 5}]};
  eq([lastingRestricted(q, null), q.restrictedMana.length], [[], 1], "the cleanup step ending: none is kept");
  eq(lastingRestricted({}, 5), [], "a player with no restricted mana: nothing");
  /* Through the turn: kept as each step ends, gone as the cleanup step ends (CR 514.2); the unmarked R gone with the first. */
  const keys = () => (rob.restrictedMana ?? []).map((e) => e.key).join("");
  advance(s);
  eq([s.phase, keys()], ["COMBAT_BEGIN", "GG"], "the main phase ends: the marked mana stays, the rest empties");
  while (s.phase !== "CLEANUP") advance(s);
  eq([s.turn, keys()], [1, "GG"], "kept through combat, the second main phase and the end step");
  advance(s);
  eq([s.turn, s.phase, keys()], [2, "UNTAP", ""], "and lost as the turn's cleanup step ends");
  /* Marked for an earlier turn, it is not kept in this one. */
  const t = table([], {at: {turn: 1, phase: "MAIN1"}});
  addRestricted(t, 0, {G: 1}, {spell: {}}, null, 0);
  advance(t);
  eq(t.players[0].restrictedMana ?? [], [], "mana marked for another turn empties as any restricted mana does");
  /* As a trigger resolves: asked color by color, and kept. */
  const u = table([], {at: {turn: 1, phase: "MAIN1"}});
  beginResolution(u, [{effect: "addMana", anyCombination: true, count: 2, spendOnly: {spell: {}}, untilEndOfTurn: true}], {controller: 0, source: null});
  eq([u.awaiting?.effect, u.awaiting?.untilEndOfTurn, u.awaiting?.count], ["manaColors", true, 2], "the colors asked, the question carrying that the mana is kept");
  resolveAwaiting(u, [4]);
  resolveAwaiting(u, [0]);
  eq(u.players[0].restrictedMana.map((e) => [e.key, e.untilTurn]), [["G", 1], ["W", 1]], "green and white, each kept for this turn");
  const v = table([], {at: {turn: 1, phase: "MAIN1"}});
  beginResolution(v, [{effect: "addMana", anyCombination: true, count: 1, spendOnly: {spell: {}}}], {controller: 0, source: null});
  ok(v.awaiting.untilEndOfTurn === undefined, "mana not kept: the question says nothing of it");
  resolveAwaiting(v, [2]);
  eq(v.players[0].restrictedMana.map((e) => [e.key, e.untilTurn]), [["B", undefined]], "and the mana is unmarked");
  /* What a script may say. */
  const trigger = (more) => [{kind: "triggered", text: "Whenever this creature attacks, add mana.", trigger: {on: "attacks", who: "self"},
    effects: [{effect: "addMana", anyCombination: true, count: 2, spendOnly: {spell: {}}, ...more}]}];
  eq(problems(trigger({untilEndOfTurn: true})), "", "any combination of colors, spent only on spells, kept until end of turn");
  ok(problems(trigger({untilEndOfTurn: "yes"})) !== "", "untilEndOfTurn is true or unsaid");
  ok(problems(trigger({untilEndOfCombat: true})) !== "", "and beside any combination of colors, nothing else is");
}

/* ==== ROB-609: a card at random in target player's hand, to the looker alone (Urza's Bauble) ==== */
{
  loaded("Urza's Bauble");
  const look = {effect: "peekAndReveal", zone: "hand", who: "opponent", random: true};
  const shown = (s, viewer, owner) => projectFor(s, viewer).players[owner].zones.Hand.cards.map((c) => c.name).sort();
  const lookAt = (seed, hand = ["Ant", "Bat", "Cat", "Dog"]) => {
    const s = table([at(1, "hand", ...hand)]);
    const before = JSON.stringify(projectFor(s, 1));
    const result = beginResolution(s, [look], {controller: 0, source: null}, createRng(seed));
    return {s, before, result};
  };
  const {s, before, result} = lookAt("bauble-1");
  const q = awaitingChoice(s);
  eq([result.status, q.mode, q.min, q.max, q.options.length], ["waiting", "ack", 0, 0, 1], "one card: an acknowledgment, its one option");
  const picked = q.options[0].label;
  ok(["Ant", "Bat", "Cat", "Dog"].includes(picked) && s.objects[s.awaiting.cards[0]].zone === "hand" && s.objects[s.awaiting.cards[0]].owner === 1, `the card a card in Maya's hand (${picked})`);
  ok(/at random in Maya's hand/.test(q.title) && !["Ant", "Bat", "Cat", "Dog"].some((n) => q.title.includes(n)), "the question says it is at random, and names no card");
  eq(shown(s, 0, 1), [picked], "Rob sees that card, and only it");
  eq(JSON.stringify(projectFor(s, 1)), before, "Maya's view is as it was: nothing says which card was looked at");
  eq(projectFor(s, null).players[1].zones.Hand.cards, [], "a spectator sees none");
  ok(!JSON.stringify(result.events ?? []).includes(picked), "no event names it");
  resolveAwaiting(s, [], null, createRng("after"));
  eq([s.awaiting, shown(s, 0, 1)], [null, []], "once seen, shown to nobody");
  /* The game's stream: the same seed, the same card; other seeds, other cards; never Math.random. */
  eq(awaitingChoice(lookAt("bauble-1").s).options[0].label, picked, "a replay -- the same seed -- looks at the same card");
  const seen = new Set(Array.from({length: 24}, (_, i) => awaitingChoice(lookAt(`seed-${i}`).s).options[0].label));
  ok(seen.size >= 3, `the card is picked at random: ${[...seen].sort().join(", ")} over 24 seeds`);
  const real = Math.random;
  Math.random = () => { throw new Error("Math.random was called"); };
  try { ok(lookAt("no-math").s.awaiting.cards.length === 1, "Math.random is never called"); } finally { Math.random = real; }
  throws(() => beginResolution(table([at(1, "hand", "Ant")]), [look], {controller: 0, source: null}), /needs the game's random stream/, "with no stream, refused rather than guessed");
  /* Every hand `who` names, one card each, each picked as its look opens; an empty one and the looker's own never asked. */
  const t = table([at(1, "hand", "Ant", "Bat"), at(2, "hand", "Cat", "Dog", "Elk")], {seats: 3});
  beginResolution(t, [look], {controller: 0, source: null}, createRng("two-hands"));
  eq([t.awaiting.from, t.awaiting.cards.length], [1, 1], "Maya's hand first, one card of it");
  resolveAwaiting(t, [], null, createRng("two-hands-2"));
  eq([t.awaiting.from, t.awaiting.cards.length, t.objects[t.awaiting.cards[0]].owner], [2, 1, 2], "then Trey's: one card of his");
  eq([shown(t, 0, 1), shown(t, 0, 2).length, shown(t, 1, 2), shown(t, null, 2)], [[], 1, [], []], "Rob sees Trey's card alone; Maya and a spectator none");
  const t2 = table([at(1, "hand", "Ant"), at(2, "hand", "Cat")], {seats: 3});
  beginResolution(t2, [look], {controller: 0, source: null}, createRng("two-hands"));
  throws(() => resolveAwaiting(t2, [], null, null), /random stream/, "the next hand's card needs the stream too");
  eq(beginResolution(table([at(1, "hand", "Ant")]), [{...look, who: "you"}], {controller: 0, source: null}, createRng("own")).status === "waiting", false,
    "the looker's own hand: nothing asked");
  const empty = table([]);
  beginResolution(empty, [look], {controller: 0, source: null}, createRng("empty"));
  eq(empty.awaiting, null, "an empty hand: nothing to look at, nobody asked");
  /* Not at random: the whole hand, as Gitaxian Probe's. */
  const whole = table([at(1, "hand", "Ant", "Bat", "Cat")]);
  beginResolution(whole, [{...look, random: undefined}], {controller: 0, source: null}, createRng("whole"));
  eq(shown(whole, 0, 1), ["Ant", "Bat", "Cat"], "a look not at random is at the whole hand");
  /* What a script may say. */
  const bauble = (more) => [{kind: "activated", text: "{T}: Look at a card at random in target player's hand.", cost: [{atom: "{T}"}], targets: [{what: "player"}],
    effects: [{effect: "peekAndReveal", zone: "hand", who: {target: 0}, ...more}]}];
  eq(problems(bauble({random: true}), {types: ["Artifact"], power: null, toughness: null}), "", "random: one card of the hand");
  ok(/random is true/.test(problems(bauble({random: "yes"}), {types: ["Artifact"], power: null, toughness: null})), "random is true or unsaid");
  ok(/random is true/.test(problems(bauble({random: false}), {types: ["Artifact"], power: null, toughness: null})), "random false is unsaid instead");
  ok(/random is true/.test(problems([{kind: "activated", text: "{T}: Look at a card at random in your library.", cost: [{atom: "{T}"}],
    effects: [{effect: "peekAndReveal", zone: "library", count: 1, random: true}]}], {types: ["Artifact"], power: null, toughness: null})), "at random of a hand only");
}

/* ==== ROB-609 at the room: what the server sends (game/room/room.mjs), with the table's new-match flags ==== */
{
  const SECRETS = Array.from({length: 10}, (_, i) => `Secret ${String.fromCharCode(65 + i)}`);
  const cards = (name) => (SECRETS.includes(name) ? vanilla("{9}") : index.definition(name) ?? basicCards(name));
  const storage = memoryStorage(), matchId = "rw-5-bauble";
  const FLAGS = {passEmpty: true, endWhenNoPerson: true, resolveAll: true, passAfterCast: true, endAsks: true, untapMana: true, pooledTaps: true, preparedTaps: true,
    xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true, drawBeat: true};
  const room = await startRoom({storage, matchId, cards, seed: "b1", pod: {...FLAGS, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: [...Array(14).fill("Island"), ...Array(6).fill("Urza's Bauble")]},
    {seatId: "maya", name: "Maya", pilot: "human", commander: [], cards: SECRETS},
    {seatId: "trey", name: "Trey", pilot: "human", commander: [], cards: Array(20).fill("Swamp")}]}});
  const act = async (who, pick) => { const v = room.view(who); await room.act(who, {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id, indices: pick(v.decision)}); };
  const next = (d) => (/Keep this hand/.test(d.title) ? [0] : d.options.find((o) => o.act === "play-land") ? [d.options.find((o) => o.act === "play-land").index]
    : d.options.find((o) => o.act === "pass") ? [d.options.find((o) => o.act === "pass").index] : Array.from({length: d.min ?? 0}, (_, k) => k));
  const until = async (stop) => { for (let i = 0; i < 300; i += 1) { const w = room.waitingOn, d = room.view(w).decision; if (stop(w, d)) return d; await act(w, next); } throw new Error("never"); };
  const bauble = (act_) => (w, d) => w === "rob" && d.options.some((o) => o.act === act_ && o.label === "Urza's Bauble");
  await until(bauble("cast"));
  await act("rob", (d) => [d.options.find((o) => o.act === "cast" && o.label === "Urza's Bauble").index]);
  const d = await until(bauble("activate"));
  eq(d.options.filter((o) => o.act === "activate").map((o) => o.detail), ["→ Rob (you)", "→ Maya", "→ Trey"], "the Bauble offered at each player, its cost {T} and itself");
  await act("rob", (dd) => [dd.options.find((o) => o.act === "activate" && o.detail === "→ Maya").index]);
  const ask = await until((w, dd) => /at random/.test(dd.title));
  const picked = ask.options[0].label;
  const named = (x) => SECRETS.filter((n) => JSON.stringify(x).includes(n));
  eq([room.waitingOn, ask.options.length, SECRETS.includes(picked)], ["rob", 1, true], `Rob is asked, one card of Maya's (${picked})`);
  const {decision, ...robRest} = room.view("rob");
  eq(named(robRest), [picked], "Rob's view names that card alone: her hand shows it, the rest hidden");
  eq(robRest.state.players[1].zones.Hand.hiddenCount, robRest.state.players[1].zones.Hand.count - 1, "the rest of Maya's hand hidden from him");
  eq([named(room.view("trey")), named(room.watch())], [[], []], "Trey's view and a spectator's name no card of her hand");
  ok(!room.view("maya").decision, "Maya is asked nothing");
  ok(!JSON.stringify(room.view("maya").history).includes(picked) && !JSON.stringify(room.view("maya").events).includes(picked) && !JSON.stringify(room.view("maya").state.players[1].zones.Hand).includes("looked"),
    "and nothing she is sent -- the history, the events, her hand -- says which card was looked at");
  eq([named(room.view("rob").history), named(room.view("rob").events), named(room.watch().events)], [[], [], []], "no history line and no event names it");
  await act("rob", () => []);
  eq(named(room.view("rob")), [], "once seen, Rob's view names it no more");
  const replay = await replayMatch({storage, matchId, cards});
  ok(replay.same, "the replay deals the same game: the same card looked at");
}

/* ==== ROB-612: "if it wasn't put onto the battlefield with this ability" (Kodama of the East Tree) ==== */
{
  const kodama = loaded("Kodama of the East Tree");
  /* moveOne: a permanent put onto the battlefield as an ability resolves records the ability -- and only then. */
  const s = table([at(0, "hand", "Ant", "Bat")]);
  beginResolution(s, [{effect: "chooseCard", zone: "hand", selector: {}, to: "battlefield", upTo: true}], {controller: 0, source: null, ability: {cardId: 77, abilityId: "a1"}});
  resolveAwaiting(s, [0]);
  eq(s.objects[idOf(s, "Ant")].enteredWith, {cardId: 77, abilityId: "a1"}, "put onto the battlefield by an ability: it records which -- its source object and id");
  const u = table([at(0, "hand", "Ant")]);
  beginResolution(u, [{effect: "chooseCard", zone: "hand", selector: {}, to: "battlefield", upTo: true}], {controller: 0, source: null});
  resolveAwaiting(u, [0]);
  eq(u.objects[idOf(u, "Ant")].enteredWith, undefined, "by no ability: no record");
  const g = table([at(0, "battlefield", "Ant")]);
  moveOne(g, idOf(g, "Ant"), "graveyard", []);
  eq(g.objects[idOf(g, "Ant", "graveyard")].enteredWith, undefined, "a card put elsewhere records nothing");
  /* A spell is no ability (rules/stack.mjs): what a sorcery puts onto the battlefield records nothing. */
  const w = table([at(0, "hand", "Summon", "Ant")], {steps: [{cast: "Summon"}, {resolve: true}, {choose: ["Ant"]}]});
  eq([w.objects[idOf(w, "Ant")]?.zone, w.objects[idOf(w, "Ant")]?.enteredWith], ["battlefield", undefined], "put there by a spell: no ability recorded");
  /* The condition, as the trigger and its resolution ask it. */
  const c = table([at(0, "battlefield", "Ant")]);
  const ant = idOf(c, "Ant");
  c.objects[ant].enteredWith = {cardId: 9, abilityId: "a1"};
  const holds = (value, ability, about = {card: ant}) => conditionHolds(c, {enteredWithThisAbility: value}, {controller: 0, source: 9, about, ability});
  eq([holds(false, {cardId: 9, abilityId: "a1"}), holds(true, {cardId: 9, abilityId: "a1"})], [false, true], "put there by this ability: \"if it wasn't\" fails");
  eq(holds(false, {cardId: 10, abilityId: "a1"}), true, "by the same ability of another object (a second Kodama): it holds");
  eq(holds(false, {cardId: 9, abilityId: "a2"}), true, "by another ability of the same object: it holds");
  eq(holds(false, undefined), true, "with no ability to compare against: it holds");
  eq([holds(false, {cardId: 9, abilityId: "a1"}, {card: 999, enteredWith: {cardId: 9, abilityId: "a1"}}), holds(false, {cardId: 9, abilityId: "a1"}, {card: 999})], [false, true],
    "the permanent gone: as the trigger saw it");
  c.objects[ant].enteredWith = undefined;
  eq([holds(false, {cardId: 9, abilityId: "a1"}), holds(true, {cardId: 9, abilityId: "a1"})], [true, false], "a permanent that entered by no ability");
  eq([conditionProblems({enteredWithThisAbility: false}), conditionProblems({enteredWithThisAbility: "no"}).length > 0], [[], true], "enteredWithThisAbility is true or false");
  /* Two Kodamas: the trigger of the one, about what the other put, remembers which ability it entered with. */
  const two = kodama.scenarios.find((sc) => /Two Kodamas/.test(sc.name));
  const k = runScenario({name: two.name, setup: two.setup, steps: two.steps.slice(0, two.steps.findIndex((st) => st.choose) + 1)}, index.definition, kodama.fixtures).state;
  const top = k.stack[k.stack.length - 1];
  const other = idOf(k, "Other Two");
  eq([top.kind, top.about.card, top.about.enteredWith, k.objects[other].enteredWith], ["trigger", other, k.objects[other].enteredWith, k.objects[other].enteredWith],
    "the other Kodama's trigger is about the permanent the first put, and keeps the ability it entered with");
  ok(top.cardId !== k.objects[other].enteredWith.cardId && top.abilityId === k.objects[other].enteredWith.abilityId, "the other Kodama's, the same ability of another object");
  /* As it resolves the condition is asked again with this ability (CR 603.4): a trigger about this ability's own result
     -- one put on the stack by hand -- does nothing. */
  top.cardId = k.objects[other].enteredWith.cardId;
  k.objects[other].enteredWith = {...top.about.enteredWith};
  const asked = k.stack.length;
  resolveTop(k, null, createRng("kodama"));
  eq([k.stack.length, k.awaiting], [asked - 1, null], "its own result: the trigger resolves and does nothing, nothing asked");
}

console.log(`engine-rules-rw-5: ${checks} checks passed`);
