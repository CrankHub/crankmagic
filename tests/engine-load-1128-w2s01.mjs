/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S01 (graveyard & recursion; tokens, counters, sacrifice): the path's cards played, and
 * what their scenarios cannot reach.
 *
 * - Every scenario of the path's cards (docs/engine/card-load-2026-11-28/lane-W2-S01.json) that are defined, run here on its
 *   own, so a change to a rule this path built shows at once without the whole catalog's; and each card stopped on, listed with
 *   the rule it needs, so this suite fails the day one is loaded without being moved.
 * - Intimidate (CR 702.13b; Mikaeus, the Unhallowed, Nim Deathmantle): who may block, and the blockers record's words.
 * - Retrace (CR 702.81a; Worm Harvest): the keyword's compiled permission and its guard; a cast through another permission
 *   (Six's) asks its own discard alone; a card's own permission is tapped for only at a table that asks (`permittedTaps`).
 * - "Exile that card instead of putting it into your graveyard as it resolves" (Feather, the Redeemed): the schema's guard, and
 *   the effect used up as the spell leaves the stack.
 * - A dig of "any number" (Genesis Wave): the schema's guard.
 * - A filter on what has left the battlefield reads its owner (Nim Deathmantle's "put into your graveyard").
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {matchesLastKnown} from "../game/engine/script/filter.mjs";
import {STATIC_RULES} from "../game/engine/rules/statics.mjs";
import {canBlockAttacker, KEYWORD_FAMILIES} from "../game/engine/keywords/combat.mjs";
import {legalActions} from "../game/engine/rules/actions.mjs";
import {advance, awaitingChoice} from "../game/engine/rules/turn.mjs";
import {passPriority} from "../game/engine/rules/priority.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };

/* ---- the path's cards, every scenario; and the ones stopped on ---- */
/* Each card stopped on, with the rule it needs. Load one, and move it out of this list. */
const STOPPED = {
  "Deeproot Wayfinder": "a combat damage trigger \"to a player or battle\" (CR 310.6, 510.1c): rules/trigger.mjs watches damage to a player, "
    + "or to a planeswalker (`planeswalkers`), never to a battle -- a combat rule, not this path's",
};
const lane = JSON.parse(readFileSync(new URL("../docs/engine/card-load-2026-11-28/lane-W2-S01.json", import.meta.url), "utf8"));
const cards = loadCardIndex();
const names = lane.cards.map((c) => c.name);
const defined = new Set(names.filter((n) => cards.resolve(n)?.playable === true));
for (const name of Object.keys(STOPPED)) ok(names.includes(name) && !defined.has(name), `${name} is the path's and still stopped on: ${STOPPED[name]}`);
ok(names.every((n) => defined.has(n) || STOPPED[n]), `every card of the path is loaded or stopped on (${defined.size} of ${names.length} loaded)`);
const files = loadCardScenarios().map((f) => f.scenarios).filter((f) => defined.has(f.card));
ok(files.length === defined.size && defined.size >= 23, `every defined card of the path has its scenarios (${files.length} of ${defined.size})`);
for (const file of files) for (const scenario of file.scenarios) {
  runScenario(scenario, cards.definition, file.fixtures ?? {});
  checks += 1;
}

/* ---- intimidate ---- */
const TABLE = {pooledTaps: true, xTaps: true, phyrexianTaps: true, preparedTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true};
const creature = (colors, subtypes, more = {}) => ({types: ["Creature"], subtypes, manaCost: "{2}", colors, power: 2, toughness: 2, ...more});
const FIX = {
  Goblin: creature(["R"], ["Goblin"]), Ghoul: creature(["B"], ["Zombie"]), Rakdos: creature(["B", "R"], ["Devil"]),
  Golem: creature([], ["Golem"], {types: ["Artifact", "Creature"]}), Wisp: creature([], ["Spirit"]),
  Ghost: creature([], ["Spirit"], {keywords: ["Intimidate"]}),
};
const at = (seat, zone, ...list) => ({seat, zone, cards: list});
const board = (mine, theirs) => runScenario({name: "intimidate", setup: [at(0, "battlefield", ...mine), at(1, "battlefield", ...theirs)], steps: [], expect: []},
  cards.definition, FIX).state;
const idOf = (state, name) => state.zones.battlefield.find((id) => state.objects[id].card === name);
const s1 = board(["Mikaeus, the Unhallowed"], ["Goblin", "Ghoul", "Rakdos", "Golem", "Wisp"]);
const mik = idOf(s1, "Mikaeus, the Unhallowed");
ok(KEYWORD_FAMILIES.evasion.includes("Intimidate"), "intimidate is an evasion keyword of keywords/combat.mjs's");
ok(!canBlockAttacker(s1, idOf(s1, "Goblin"), mik), "a red creature cannot block black Mikaeus with intimidate (CR 702.13b)");
ok(canBlockAttacker(s1, idOf(s1, "Ghoul"), mik), "a black one can: it shares a color");
ok(canBlockAttacker(s1, idOf(s1, "Rakdos"), mik), "a black and red one can: it shares one of its colors");
ok(canBlockAttacker(s1, idOf(s1, "Golem"), mik), "a colorless artifact creature can");
ok(!canBlockAttacker(s1, idOf(s1, "Wisp"), mik), "a colorless creature that is no artifact cannot");
const s2 = board(["Ghost"], ["Wisp", "Golem"]);
ok(!canBlockAttacker(s2, idOf(s2, "Wisp"), idOf(s2, "Ghost")), "a colorless attacker with intimidate shares a color with nothing: a colorless creature cannot block it");
ok(canBlockAttacker(s2, idOf(s2, "Golem"), idOf(s2, "Ghost")), "an artifact creature still can");
/* The blockers record says why (rules/combat.mjs, blockReasons). */
const s3 = runScenario({name: "intimidate reasons", setup: [at(0, "battlefield", "Mikaeus, the Unhallowed"), at(1, "battlefield", "Ghoul")],
  steps: [{attack: ["Mikaeus, the Unhallowed"]}], expect: []}, cards.definition, FIX).state;
for (let n = 0; n < 50 && s3.awaiting?.kind !== "declare-blockers"; n += 1) {
  if (s3.priorityPlayer === null) advance(s3);
  else if (passPriority(s3, null).outcome === "step-ends") advance(s3);
}
const reasons = awaitingChoice(s3)?.blockReasons?.find((r) => r.attackerId === idOf(s3, "Mikaeus, the Unhallowed"))?.reasons ?? [];
ok(reasons.some((r) => /^Intimidate: /.test(r)), `the blockers record names intimidate (${reasons.join("; ")})`);

/* ---- retrace ---- */
const worm = cards.definition("Worm Harvest");
const retrace = (worm.abilities ?? []).find((a) => a.kind === "static" && a.rule === "cast-self-from");
ok(retrace && retrace.zones.join() === "graveyard" && retrace.additionalCost?.[0]?.atom === "discard" && retrace.additionalCost[0].selector?.types?.join() === "Land",
  "retrace compiles to the card's own cast from its graveyard, a land card discarded besides");
ok((worm.keywords ?? []).includes("Retrace"), "and the card says it has retrace");
const sorcery = (abilities) => ({schema: "CrankCardScript@1", identity: {name: "Odd Harvest", oracleId: "x", types: ["Sorcery"], subtypes: [], manaCost: "{B}", colors: ["B"],
  colorIdentity: ["B"], power: null, toughness: null}, oracleText: abilities.map((a) => a.text).join("\n"), source: "hand", abilities});
const SPELL = {kind: "spell", text: "You gain 1 life.", targets: [], effects: [{effect: "gainLife", amount: 1}]};
ok(compileScript(sorcery([SPELL, {kind: "keyword", text: "Retrace", keyword: "retrace", cost: [{atom: "mana", cost: "{1}"}]}])).problems.some((p) => /retrace has no cost of its own/.test(p)),
  "retrace with a cost of its own is refused: its cost is a land card discarded");
/* Six's "nonland permanent cards in your graveyard have retrace" beside a card's own: the discard asked once, its permission's. */
const SIX_FIX = {Relic: {types: ["Artifact"], subtypes: [], manaCost: "{2}", colors: []}};
const sixState = runScenario({name: "retrace twice", setup: [at(0, "battlefield", "Six", "Wastes", "Wastes"), at(0, "hand", "Forest"),
  at(0, "graveyard", "Relic")], steps: [{tap: "Wastes"}, {tap: "Wastes"}], expect: []}, cards.definition, SIX_FIX).state;
const relicCasts = legalActions(sixState, 0).filter((a) => a.kind === "cast" && a.label === "Relic");
ok(relicCasts.length === 1 && (relicCasts[0].costNames ?? []).join() === "Forest", "Six's retrace asks its own land card discarded, the one in the hand");
/* Worm Harvest cast through another permission (Kess, Dissident Mage's "you may cast an instant or sorcery spell from your
   graveyard"): that permission's terms, and no land card discarded -- retrace is the card's own way, not a cost of every way. */
const kessState = runScenario({name: "retrace beside Kess", setup: [at(0, "battlefield", "Kess, Dissident Mage", "Swamp", "Forest", "Swamp", "Wastes", "Wastes"),
  at(0, "graveyard", "Worm Harvest")], steps: [{tap: "Swamp"}, {tap: "Forest"}, {tap: "Swamp"}, {tap: "Wastes"}, {tap: "Wastes"}], expect: []}, cards.definition, {}).state;
const kessCasts = legalActions(kessState, 0).filter((a) => a.kind === "cast" && a.label === "Worm Harvest");
ok(kessCasts.length === 1 && !(kessCasts[0].costNames ?? []).length, "through Kess's permission: offered with no land card to discard (none in the hand)");
/* Worm Harvest in a graveyard with its lands untapped: offered at a table that asks (`permittedTaps`), and not at one that does not
   -- a game launched before replays what it did. */
const wormBoard = (flags) => runScenario({name: "retrace untapped", setup: [at(0, "battlefield", "Swamp", "Forest", "Swamp", "Wastes", "Wastes"), at(0, "hand", "Island"),
  at(0, "graveyard", "Worm Harvest")], steps: [], expect: [], ...flags}, cards.definition, {}).state;
const wormCasts = (state) => legalActions(state, 0).filter((a) => a.kind === "cast" && a.label === "Worm Harvest").length;
ok(wormCasts(wormBoard(TABLE)) === 1, "retrace from untapped lands at a table: offered, its mana tapped for as it is cast");
ok(wormCasts(wormBoard({})) === 0, "and not at a table that does not tap for a card cast from elsewhere");

/* ---- Feather, the Redeemed: the rule's guard, and the effect used up ---- */
const creatureScript = (abilities) => ({schema: "CrankCardScript@1", identity: {name: "Odd Angel", oracleId: "x", types: ["Creature"], subtypes: ["Angel"], manaCost: "{W}",
  colors: ["W"], colorIdentity: ["W"], power: 1, toughness: 1}, oracleText: abilities.map((a) => a.text).join("\n"), source: "hand", abilities});
const FEATHER_TEXT = "Whenever you cast an instant or sorcery spell that targets a creature you control, exile that card instead of putting it into your graveyard as it resolves. If you do, return it to your hand at the beginning of the next end step.";
const feathered = (effect) => creatureScript([{kind: "triggered", text: FEATHER_TEXT, trigger: {on: "spell cast", caster: "you"}, effects: [effect]}]);
ok(STATIC_RULES["exile-as-it-resolves"] === "rules/stack.mjs", "exile-as-it-resolves is a declared rule, read in rules/stack.mjs");
ok(validateScript(feathered({effect: "effectUntil", rule: "exile-as-it-resolves", targets: "that card", until: "ever"})).valid, "exile-as-it-resolves about that spell, until \"ever\"");
ok(!validateScript(feathered({effect: "effectUntil", rule: "exile-as-it-resolves", until: "ever"})).valid, "it names the spell it is about");
ok(!validateScript(feathered({effect: "effectUntil", rule: "exile-as-it-resolves", targets: "that card"})).valid, "and lasts until the spell leaves the stack, not until end of turn");
const GROWTH = {Growth: {types: ["Instant"], manaCost: "{G}", colors: ["G"], spell: {id: "s", text: "Target creature gets +3/+3 until end of turn.",
  targets: [{what: "permanent", types: ["Creature"]}], effects: [{effect: "pump", targets: {target: 0}, power: 3, toughness: 3}]}}, Bear: creature(["G"], ["Bear"])};
const fState = runScenario({name: "feather used up", setup: [at(0, "battlefield", "Feather, the Redeemed", "Bear", "Forest"), at(0, "hand", "Growth")],
  steps: [{tap: "Forest"}, {cast: "Growth", targets: [{card: "Bear"}]}, {resolve: true}, {resolve: true}], expect: []}, cards.definition, GROWTH).state;
ok(!(fState.effects ?? []).some((e) => e.rule === "exile-as-it-resolves"), "the effect is used up as the spell leaves the stack");
ok((fState.delayedTriggers ?? []).some((d) => /Return Growth/.test(d.text ?? "")), "and the return waits for the next end step");

/* ---- a dig of any number (Genesis Wave): the schema's guard ---- */
const digging = (dig) => sorcery([{kind: "spell", text: "Reveal the top X cards of your library. You may put any number of them onto the battlefield.", targets: [],
  effects: [{effect: "dig", count: 3, to: "battlefield", rest: "graveyard", ...dig}]}]);
const wave = runScenario({name: "genesis any number", library: ["Island", "Forest", "Swamp", "Mountain"], setup: [at(0, "battlefield", "Forest", "Forest", "Forest", "Wastes", "Wastes", "Wastes"),
  at(0, "hand", "Genesis Wave")], steps: [...["Forest", "Forest", "Forest", "Wastes", "Wastes", "Wastes"].map((tap) => ({tap})), {cast: "Genesis Wave", x: 3}, {resolve: true}], expect: []},
  cards.definition, {}).state;
const waveAsk = awaitingChoice(wave);
ok(waveAsk?.min === 0 && waveAsk.max === 3 && waveAsk.options.length === 3, `any number of the three lands revealed, none to all (${waveAsk?.min} to ${waveAsk?.max})`);
ok(validateScript(digging({take: "any", upTo: true})).valid, "a dig of any number is take \"any\" with upTo");
ok(!validateScript(digging({take: "any"})).valid, "\"any number\" may be none: take \"any\" needs upTo");
ok(!validateScript(digging({take: "some", upTo: true})).valid, "a dig takes a number, or \"any\"");

/* ---- a filter on what has left the battlefield: its owner ---- */
ok(matchesLastKnown({owner: "you"}, {owner: 0, controller: 1}, {controller: 0}), "a card Rob owns, though Maya controlled it, went to Rob's graveyard (CR 400.3)");
ok(!matchesLastKnown({owner: "you"}, {owner: 1, controller: 0}, {controller: 0}), "a card Maya owns did not, though Rob controlled it");
ok(matchesLastKnown({owner: "opponent"}, {owner: 1}, {controller: 0}) && !matchesLastKnown({owner: "opponent"}, {owner: 0}, {controller: 0}), "an opponent's, the same way");

console.log(`engine-load-1128-w2s01: ${checks} checks passed -- the path's cards and their scenarios, intimidate, retrace, Feather's exile as it resolves, a dig of any number, and a gone card's owner.`);
