/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* CARD LOAD 2026-11-28, W1-S03 (lands and mana, combat and Equipment): what the cards' scenarios cannot reach.
 *
 * SPLICE ONTO ARCANE (CR 702.47a-b; Desperate Ritual): each set of splice cards in the caster's hand is a cast of its own
 * (rules/actions.mjs), the effects carried on the stack entry and added after the spell's own (rules/stack.mjs), and a copy
 * carries them too (CR 707.10). An action naming a card it may not splice is refused, as any action not offered is. A card
 * whose spell ability targets is refused at compile (cards/index.mjs): its targets would be chosen for the spell it is
 * spliced onto, which nothing asks yet. The offer says what it splices (game/room/room.mjs, decision-path.mjs).
 *
 * BEHOLD AS A LAND ENTERS (CR 701.4a; Theorist's Sanctum): a permanent beheld is chosen, not revealed -- no reveal event.
 *
 * "AFTER THE SECOND MAIN PHASE THIS TURN" (World at War; addPhase `afterSecondMain`): only `true` compiles.
 *
 * And the lane's cards' own scenarios, each run here, so a break in the engine is caught without the whole library's.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {legalActions, applyAction} from "../game/engine/rules/actions.mjs";
import {pushCopy} from "../game/engine/rules/stack.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {offerDetails} from "../game/room/room.mjs";
import {decisionPath} from "../game/room/decision-path.mjs";
import {keywordBuilt} from "../game/tools/engine-constructs.mjs";

let checks = 0;
const ok = (value, message) => { assert.ok(value, message); checks += 1; };
const eq = (a, b, message) => { assert.deepEqual(a, b, message); checks += 1; };

const index = loadCardIndex();
const at = (seat, zone, ...cards) => ({seat, zone, cards});
const table = (setup, steps = [], fixtures = {}) => runScenario({name: "w1-s03", setup, steps}, index.definition, fixtures);
const named = (s, card, zone = "hand") => Object.keys(s.objects).map(Number).filter((id) => s.objects[id].card === card && s.objects[id].zone === zone);

/* ---- the lane's cards' scenarios ---- */
const LANE = ["Desperate Ritual", "Ni'Var Science Academy", "Sokenzan, Crucible of Defiance", "Theorist's Sanctum", "Flamekin Village", "Hexplate Wallbreaker",
  "World at War", "Solve the Equation", "Spellseeker", "Stonybrook Banneret", "Vedalken Aethermage", "Assault Strobe", "Dwynen, Gilt-Leaf Daen",
  "Juniper Order Ranger", "Leaf-Crowned Visionary", "New Generation's Technique", "Pet Avengers", "Savage Ventmaw", "Sword of Fire and Ice",
  "Sword of Truth and Justice", "Tenza, Godo's Maul"];
const slug = (name) => name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
for (const card of LANE) {
  const file = path.join("game", "engine", "cards", slug(card)[0], `${slug(card)}.scenarios.json`);
  const doc = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const scenario of doc.scenarios) { runScenario(scenario, index.definition, doc.fixtures ?? {}); checks += 1; }
}

/* ---- splice ---- */
{
  /* Reach Through Mists with Desperate Ritual in hand and {U}{1}{R} floating: two casts, one splicing it. */
  const {state: s} = table([at(0, "battlefield", "Island", "Mountain", "Wastes"), at(0, "hand", "Reach Through Mists", "Desperate Ritual")],
    [{tap: "Island"}, {tap: "Mountain"}, {tap: "Wastes"}]);
  const reach = named(s, "Reach Through Mists")[0], ritual = named(s, "Desperate Ritual")[0];
  const casts = legalActions(s, 0).filter((a) => a.kind === "cast" && a.objectId === reach);
  eq(casts.map((a) => a.spliced ?? null), [null, [ritual]], "one cast splicing nothing, one splicing the Ritual");
  const details = offerDetails(s, 0, casts);
  ok(/splicing Desperate Ritual/.test(details[1]) && !/splicing/.test(details[0]), `the offer says what it splices: ${details.join(" | ")}`);
  const steps = decisionPath(s, null, {}, casts[1], null);
  ok(steps.some((p) => p.key === "cost:splice:0" && p.value === ritual && p.label === "Desperate Ritual"), "the decision path names the card spliced");
  /* An action splicing a card that is no splice card -- Reach itself -- was never offered, and is refused. */
  assert.throws(() => applyAction(structuredClone(s), 0, {...casts[1], spliced: [reach], splicedNames: ["Reach Through Mists"]}), /not a legal action/, "a splice not offered is refused");
  checks += 1;
}
{
  /* A Desperate Ritual cast alone, with enough floating to pay its splice cost twice over: it is never spliced onto itself
     (it is the spell, not a card in the hand, CR 702.47a), so one cast. */
  const {state: s} = table([at(0, "battlefield", "Mountain", "Mountain", "Wastes", "Wastes"), at(0, "hand", "Desperate Ritual")],
    [{tap: "Mountain"}, {tap: "Mountain"}, {tap: "Wastes"}, {tap: "Wastes"}]);
  eq(legalActions(s, 0).filter((a) => a.kind === "cast" && a.label === "Desperate Ritual").map((a) => a.spliced ?? null), [null], "one cast, splicing nothing");
}
{
  const {state: s} = table([at(0, "battlefield", "Island", "Mountain", "Wastes"), at(0, "hand", "Reach Through Mists", "Desperate Ritual")],
    [{tap: "Island"}, {tap: "Mountain"}, {tap: "Wastes"}]);
  const reach = named(s, "Reach Through Mists")[0], ritual = named(s, "Desperate Ritual")[0];
  const casts = legalActions(s, 0).filter((a) => a.kind === "cast" && a.objectId === reach);
  /* Cast spliced: the entry carries the Ritual's effects, and a copy of it carries them too (CR 707.10). */
  applyAction(s, 0, casts[1]);
  const entry = s.stack.at(-1);
  eq(entry.spliced?.map((x) => x.card), ["Desperate Ritual"], "the stack entry keeps what was spliced onto it");
  const copy = pushCopy(s, entry, {controller: 0});
  eq(copy.spliced?.map((x) => x.card), ["Desperate Ritual"], "a copy of a spliced spell carries the spliced effects");
  eq(s.zones.hand[0].includes(ritual), true, "the spliced card stays in its owner's hand");
}
{
  /* COMPILE: splice onto Arcane only, with its cost; and a spliced card that targets is refused, yet. */
  const base = {schema: "CrankCardScript@1", oracleText: "", source: "hand",
    identity: {name: "Test Splice", oracleId: "00000000-0000-4000-8000-000000000001", types: ["Instant"], subtypes: ["Arcane"], manaCost: "{R}", colors: ["R"], power: null, toughness: null}};
  const problems = (abilities) => compileScript({...base, abilities}).problems;
  const splice = {kind: "keyword", text: "Splice onto Arcane {R}", keyword: "splice", onto: "Arcane", mana: "{R}"};
  eq(problems([{kind: "spell", text: "Add {R}.", effects: [{effect: "addMana", mana: {R: 1}}]}, splice]), [], "an untargeted spell with splice onto Arcane compiles");
  ok(problems([{kind: "spell", text: "Deal 1.", targets: [{what: "player"}], effects: [{effect: "loseLife", amount: 1, who: {target: 0}}]}, splice]).some((p) => /targets nothing/.test(p)),
    "a spell that targets, with splice, is refused");
  ok(problems([{kind: "spell", text: "Add {R}.", effects: [{effect: "addMana", mana: {R: 1}}]}, {...splice, onto: "Instant"}]).some((p) => /splice onto Arcane/.test(p)), "splice onto anything but Arcane is refused");
}

/* Splice is a built keyword (keywords/timing.mjs, the cast family), so the coverage tools count it. */
ok(keywordBuilt("Splice"), "Splice is built");

/* ---- behold as an optional additional cost: two offers, two decision paths ---- */
{
  /* Dispelling Exhale with a Dragon to behold, a spell to counter and {U}{C} floating: one cast beholding and one not, at
     the same mana (CR 701.4a). Their decision paths differ, so the choice flow can tell them apart (the choice-cards suite
     found them sharing one). */
  const entry = JSON.parse(fs.readFileSync(path.resolve("game/engine/cards/d/dispelling-exhale.scenarios.json"), "utf8"));
  const scenario = entry.scenarios[0];
  const {state: s} = runScenario({...scenario, steps: scenario.steps.filter((st) => !st.expect), expect: []}, index.definition, entry.fixtures);
  const casts = legalActions(s, 0).filter((a) => a.kind === "cast" && s.objects[a.objectId].card === "Dispelling Exhale");
  eq(casts.map((a) => a.behold ?? 0), [0, 1], "one cast beholding nothing, one beholding a Dragon");
  const paths = casts.map((a) => decisionPath(s, null, {}, a, null));
  ok(paths[1].some((p) => p.key === "cost:behold" && p.value === 1 && p.kind === "cost") && !paths[0].some((p) => p.key === "cost:behold"),
    "the decision path says which cast beholds");
  ok(JSON.stringify(paths[0]) !== JSON.stringify(paths[1]), "the two casts have distinct decision paths");
}
/* ---- behold as a land enters ---- */
{
  /* Theorist's Sanctum beholding the Jace token Rob controls: the land enters untapped, and nothing is revealed. */
  const {state: s, events} = table([at(0, "battlefield", "Theorist's Sanctum", "Island", "Wastes", "Wastes"), at(0, "hand", "Theorist's Sanctum")],
    [{tap: "Island"}, {tap: "Wastes"}, {tap: "Wastes"}, {activate: "Theorist's Sanctum"}, {resolve: true}, {play: "Theorist's Sanctum"},
      {choose: ["Behold Jace (you control it): Theorist's Sanctum enters untapped"]}]);
  ok(named(s, "Theorist's Sanctum", "battlefield").some((id) => !s.objects[id].tapped), "the second Sanctum entered untapped");
  ok(!events.some((e) => e.kind === "GameEventCardRevealed"), "a permanent beheld is chosen, not revealed (CR 701.4a)");
}

/* ---- after the second main phase ---- */
{
  const base = {schema: "CrankCardScript@1", oracleText: "", source: "hand",
    identity: {name: "Test Phase", oracleId: "00000000-0000-4000-8000-000000000002", types: ["Sorcery"], subtypes: [], manaCost: "{R}", colors: ["R"], power: null, toughness: null}};
  const problems = (effect) => compileScript({...base, abilities: [{kind: "spell", text: "x", effects: [effect]}]}).problems;
  eq(problems({effect: "addPhase", phases: ["combat", "main"], afterSecondMain: true}), [], "afterSecondMain: true compiles");
  ok(problems({effect: "addPhase", phases: ["combat", "main"], afterSecondMain: 2}).some((p) => /afterSecondMain/.test(p)), "afterSecondMain is true or left out");
}

console.log(`engine-load-1128-w1s03: ${checks} checks passed`);
