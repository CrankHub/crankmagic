/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* SPLIT CARDS (CR 709; Expansion // Explosion, Linear ROB-560, the card load of 2026-11-28).
 *
 * A split card is two halves on one card, each with its own name, cost and spell (CR 709.1). Its caster chooses a half and
 * casts that half alone (709.3): only that half is weighed as it is cast (709.3a), and on the stack the spell has only that
 * half's characteristics (709.3b). Everywhere else the card has both halves' combined: both names, the mana costs added together
 * with {X} as 0, both halves' colors and types (709.4). The halves (cards/index.mjs `split`, script/schema.mjs), the object's
 * characteristics (state/index.mjs, showHalf, moveCard), each half its own offer and the whole never one (rules/actions.mjs,
 * withHalf), and an effect's mana value limit weighed against the half (script/effects/asking.mjs). The card's scenarios play
 * the card; this suite runs them and holds the edges: the schema and the compiler's refusals, the combined characteristics,
 * a look that changes nothing, "nothing to do", why neither half is offered, the decision path's half, and the census.
 * Fuse (CR 702.102) is not built.
 */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex, loadCardScenarios, loadCardScripts} from "../game/tools/engine-cards.mjs";
import {legalActions, applyAction, nothingToDo, whyNot} from "../game/engine/rules/actions.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {checkFidelity, smokeTest, identityOf} from "../game/engine/cards/compile.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {hashState} from "../game/engine/journal.mjs";
import {manaValue, parseManaCost} from "../game/engine/rules/mana.mjs";
import {decisionPath} from "../game/room/decision-path.mjs";
import {fundingFindings, extractionFindings, TABLE_FLAGS} from "../game/tools/interaction-census.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const throws = (f, re, m) => { assert.throws(f, re, m); checks += 1; };

const NAME = "Expansion // Explosion";
const index = loadCardIndex();
const script = loadCardScripts().find((s) => s.script.identity.name === NAME).script;
const at = (seat, zone, ...cards) => ({seat, zone, cards});
const play = (setup, steps = [], extra = {}) => runScenario({name: "split", setup, steps, expect: [], ...TABLE_FLAGS, ...extra}, index.definition, {}).state;

/* ---- 1. the card's scenarios: each half cast, its edges, and its characteristics in and off the stack ---- */
{
  const file = loadCardScenarios().find((f) => f.scenarios.card === NAME).scenarios;
  ok(file.scenarios.length >= 10, "Expansion // Explosion: each half, the edges, and the characteristics, in ten scenarios or more");
  for (const scenario of file.scenarios) { runScenario(scenario, index.definition, file.fixtures ?? {}); checks += 1; }
}

/* ---- 2. the definition: two halves, and the whole both halves' (CR 709.4) ---- */
{
  ok(index.resolve(NAME).playable, "Expansion // Explosion is a definition the engine plays");
  const d = index.definition(NAME);
  eq([d.split.left.card, d.split.right.card, d.split.whole.card], ["Expansion", "Explosion", NAME], "its halves by their own names, its whole by both (CR 709.4)");
  eq(d.manaCost, "{U/R}{U/R}{X}{U}{U}{R}{R}", "the whole's mana cost is the halves' added together (CR 709.4)");
  eq(manaValue(parseManaCost(d.manaCost)), 6, "and its mana value 6, X as 0 (CR 709.4b)");
  ok(d.spell === undefined && d.split.left.spell && d.split.right.spell, "the whole has no spell of its own: each half has one");
  eq(d.split.right.manaCost, "{X}{U}{U}{R}{R}", "Explosion's own cost, X in it");
}

/* ---- 3. the schema and the compiler refuse what is not a split card the engine plays ---- */
{
  const bad = structuredClone(script);
  bad.split.left = {identity: bad.split.left.identity};
  ok(!validateScript(bad).valid, "a half with no abilities list is refused by the schema");
  const both = {...structuredClone(script), adventure: structuredClone(script.split.right)};
  ok(validateScript(both).errors.some((e) => e.path === "split"), "a split card is one layout, not an adventurer card too");
  const typeless = structuredClone(script);
  typeless.split.left.identity.types = [];
  ok(validateScript(typeless).errors.some((e) => e.path === "split.left.identity.types"), "a half's identity is checked, and said to be the left half's");
  const broken = structuredClone(script);
  broken.split.right.abilities = [];
  ok(compileScript(broken).problems.some((p) => p.startsWith("right half: ")), "a half's own problem refuses the card, under that half");
  const named = structuredClone(script);
  named.split.right.identity.name = "Implosion";
  ok(compileScript(named).problems.some((p) => /named "Left \/\/ Right"/.test(p)), "its halves are the card's two names, in order");
  const creature = structuredClone(script);
  creature.split.left.identity = {...creature.split.left.identity, types: ["Creature"], power: 1, toughness: 1};
  creature.split.left.abilities = [];
  ok(compileScript(creature).problems.some((p) => /half is an instant or a sorcery/.test(p)), "a half that is no instant or sorcery is not built");
  const own = structuredClone(script);
  own.abilities = [{kind: "spell", text: "Draw a card.", targets: [], effects: [{effect: "draw", count: 1}]}];
  ok(compileScript(own).problems.some((p) => /whole has no spell or ability/.test(p)), "nor a whole with a spell of its own");
  eq(compileScript(script).problems, [], "and the card as written compiles");
  /* Each half held to its own text (compile.mjs checkFidelity): a sentence no half prints is refused. */
  ok(checkFidelity(script).ok, "each half's abilities are sentences of that half");
  const invented = structuredClone(script);
  invented.split.right.abilities[0].text = "Explosion deals X damage to each opponent.";
  ok(!checkFidelity(invented).ok, "an ability no half prints is refused");
  /* And its smoke game casts a half, by its name -- the left, Expansion, at the opponent's spell. */
  const smoke = smokeTest(script, index.definition);
  ok(smoke.ok && smoke.played, `the smoke game casts Expansion (${JSON.stringify(smoke)})`);
}

/* ---- 4. a look changes nothing: the card in hand stays its whole while its halves are offered (CR 709.4) ---- */
{
  /* Six blue and red sources: enough for the whole's {U/R}{U/R}{X}{U}{U}{R}{R}, which is still never cast (CR 709.3). */
  const state = play([at(0, "battlefield", "Island", "Island", "Island", "Mountain", "Mountain", "Mountain"), at(0, "hand", NAME)]);
  const before = hashState(state);
  const offers = legalActions(state, 0).filter((a) => a.kind === "cast");
  eq(hashState(state), before, "asking what may be done leaves the card as it was");
  const card = state.objects[state.zones.hand[0].find((id) => state.objects[id].split)];
  eq([card.card, card.manaCost, card.half], [NAME, "{U/R}{U/R}{X}{U}{U}{R}{R}", undefined], "in hand it is its whole");
  ok(offers.length > 0 && offers.every((a) => a.half === "right" && a.label === "Explosion"), "Explosion is offered, by its name, as the right half; the whole never");
  /* And the decision path names the half chosen (CR 709.3), as it names an Adventure. */
  const path = decisionPath(state, {}, {label: offers[0].label}, offers[0], null);
  eq(path.filter((p) => p.key === "cast:half").map((p) => [p.value, p.label]), [["right", "Explosion"]], "the decision path says which half is cast");
  /* An offer of one half is not an offer of the other (CR 709.3): Explosion's, sent as Expansion with nothing to copy, is refused. */
  const explosion = offers.find((a) => a.x === 0);
  throws(() => applyAction(structuredClone(state), 0, {...explosion, half: "left"}), /not a legal action/, "a half not offered is refused, though the other half is");
}

/* ---- 5. nothing to do: four mana is something to do for Explosion, though the whole costs six -- asked of an engine that
   offers casts from the pool alone (no taps flags), so the question is not answered by an offer already made ---- */
{
  const state = runScenario({name: "split", setup: [at(0, "battlefield", "Island", "Island", "Mountain", "Mountain"), at(0, "hand", NAME)],
    steps: [{to: {turn: 2, phase: "MAIN1"}}, {pass: 1}], expect: []}, index.definition, {}).state;
  eq(legalActions(state, 0).filter((a) => a.kind === "cast"), [], "nothing floated, so no cast is offered");
  ok(state.priorityPlayer === 0, "Rob holds priority in Maya's turn");
  ok(!nothingToDo(state, 0), "with UURR untapped Explosion could be cast: there is something to do");
  const poor = play([at(0, "battlefield", "Island"), at(0, "hand", NAME)], [{to: {turn: 2, phase: "MAIN1"}}, {pass: 1}]);
  ok(nothingToDo(poor, 0), "with one land, nothing: neither half can be paid for");
  /* Why: each half's own reason, under its name -- never the whole's six. */
  const why = whyNot(poor, 0, poor.zones.hand[0].find((id) => poor.objects[id].split));
  eq(why, "Expansion: It costs 2 mana, and you can make 1 now. Explosion: It costs 4 mana, and you can make 1 now.", "each half says why under its name");
}

/* ---- 6. the census asks for each half, by its own cost and name ---- */
{
  eq(extractionFindings(script), [], "each half's text is read against its own definition, and both are whole");
  /* A fused split card (CR 702.102) prints "Fuse" on its halves: read on the half, the way the engine does not build is found. */
  const fused = structuredClone(script);
  fused.split.right.oracleText += "\nFuse (You may cast one or both halves of this card from your hand.)";
  ok(extractionFindings(fused).some((f) => f.code === "WAY_KEYWORD_DROPPED" && /fuse/.test(f.detail)), "a half's \"Fuse\" with no fuse in the definition is a finding");
  const {tally, found} = fundingFindings(script, index);
  eq(tally.subjects, 2, "the census probes two casts, one for each half");
  ok(tally.exercised >= 1, "and Explosion is offered at its probe");
  eq(found, [], "with no finding");
}

/* ---- 7. names with " // " still resolve: split, adventurer and double-faced cards alike ---- */
{
  const require = createRequire(import.meta.url);
  const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
  const resolver = require("../card-resolve.js").createResolver(Object.values(read("../data/engine/oracle.json").cards));
  for (const [line, name] of [["Expansion // Explosion", NAME], ["Expansion/Explosion", NAME], ["Explosion", NAME],
    ["Hypnotic Sprite // Mesmeric Glare", "Hypnotic Sprite // Mesmeric Glare"], ["Mesmeric Glare", "Hypnotic Sprite // Mesmeric Glare"]])
    eq(resolver.resolve(line).resolved, name, `"${line}" resolves to ${name}`);
  for (const name of [NAME, "Hypnotic Sprite // Mesmeric Glare"]) ok(index.resolve(name)?.playable, `${name}: a definition the engine plays`);
  /* The printed facts the loader reads off the oracle data are the whole card's (compile.mjs identityOf; CR 709.4): "Instant //
     Instant" is one type, Instant. */
  const sorted = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  const oracle = Object.values(read("../data/engine/oracle.json").cards).find((c) => c.name === NAME);
  eq(sorted(identityOf(oracle)), sorted(script.identity), "the whole's printed facts, as the oracle data gives them");
}

console.log(`engine-split-cards: ${checks} checks passed`);
