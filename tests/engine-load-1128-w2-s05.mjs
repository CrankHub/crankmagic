/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD LOAD OF 2026-11-28, PATH W2-S05 (STACK, COPIES, COUNTERS, CONTROL; LANDS AND MANA): THE PATH'S CARDS, AND WHAT THEIR
 * SCENARIOS CANNOT REACH.
 *
 * The path's rules are each held by a card's scenarios: a mana ability paid with the untap symbol (Pili-Pala; CR 107.6); transmute's "the same mana value as
 * this card" (Muddle the Mixture; CR 702.53a); a council's dilemma's voters, each one's permanent chosen (Expropriate; CR 701.38);
 * mana that can't be spent on a nonartifact spell (Hydraulic Helper; CR 106.6); opponents who can't cast noncreature spells
 * (Ranger-Captain of Eos; CR 601.3); control for as long as you control the source (Roil Elemental; CR 611.2b); a mana value equal to an amount (Blast
 * Zone); a spell that targets only its source copied for each other creature it could target (Zada, Hedron Grinder; CR 707.10). This
 * suite runs the path's cards' scenarios -- fast, so the path's breaks are caught without the whole card suite -- and holds what
 * a scenario cannot say: what a script may not say.
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {compileSelector} from "../game/engine/script/filter.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
export const PATH = ["Mugato", "Topiary Panther", "Muddle the Mixture", "Confusticate and Bebother", "Kinnan, Bonder Prodigy", "Staff of Compleation",
  "Blighted Woodland", "Pili-Pala", "Ragamuffin Raptor", "Roar of Reclamation", "Saurian Explorer", "Spine of Ish Sah", "Temporal Conqueror",
  "Summer Bloom", "Swarm Intelligence", "Expropriate", "Grand Architect", "Hydraulic Helper", "Ranger-Captain of Eos", "Roil Elemental",
  "Pyromancer's Goggles", "Blast Zone", "Wanderwine Prophets", "Zada, Hedron Grinder"];

/* The path's cards stopped on, each with the rule it needs: none plays yet, so this fails the day one is loaded without being moved. */
export const STOPPED = {
  "We Say Thee Nay!": "Teamwork N: an optional additional cost of tapping any number of untapped creatures you control with total power N or more, and the spell's \"if this spell was cast using teamwork\" (as kicked is read)",
  "Necromancy": "\"You may cast this spell as though it had flash\" remembered as cast when a sorcery couldn't have been, a delayed sacrifice at the beginning of the next cleanup step (CR 514.3a), and an enchantment becoming an Aura with \"enchant creature put onto the battlefield with Necromancy\" (CR 303.4)",
};
for (const name of Object.keys(STOPPED)) ok(index.resolve(name)?.playable !== true, `${name} is stopped on: ${STOPPED[name]}`);

/* ---- every card of the path playable, and each of its scenarios passing ---- */
{
  for (const name of PATH) ok(index.resolve(name)?.playable === true, `${name} is playable`);
  const files = loadCardScenarios().filter((f) => PATH.includes(f.scenarios.card));
  eq(files.length, PATH.length, "each card of the path has its scenarios");
  /* And an older card whose definition the path changed: Drift of Phantasms's transmute, "the same mana value as this card". */
  files.push(...loadCardScenarios().filter((f) => ["Drift of Phantasms"].includes(f.scenarios.card)));
  for (const {scenarios: file} of files) for (const scenario of file.scenarios) {
    runScenario(scenario, index.definition, file.fixtures ?? {});
    checks += 1;
  }
}

/* ---- what a script may say ---- */
const script = (abilities, more = {}) => ({schema: "CrankCardScript@1", identity: {name: "Odd", oracleId: "x", types: ["Artifact"], subtypes: [], manaCost: "{2}", colors: [],
  colorIdentity: [], ...more}, oracleText: "Odd.", abilities});
{
  /* The untap symbol in a mana ability (Pili-Pala; CR 107.6): a mana ability that untaps its source. */
  const q = compileScript(script([{kind: "activated", mana: true, text: "Odd.", cost: [{atom: "mana", cost: "{2}"}, {atom: "{Q}"}], effects: [{effect: "addMana", anyColor: true}]}]));
  eq(q.problems, [], "{2}, {Q}: Add one mana of any color compiles");
  const ability = q.definition?.abilities?.find((a) => a.kind === "mana");
  eq([ability?.untapSelf, ability?.tapSelf], [true, false], "as a mana ability that untaps its source and does not tap it");
}

{
  /* Transmute's "a card with the same mana value as this card" (Muddle the Mixture; CR 702.53a): an amount, counted as the search begins. */
  const transmute = (exactly) => compileScript(script([{kind: "activated", zone: "hand", timing: "sorcery", text: "Odd.", cost: [{atom: "mana", cost: "{1}{U}{U}"}, {atom: "discard", self: true}],
    effects: [{effect: "chooseCard", zone: "library", selector: {manaValue: {exactly}}, to: "hand", reveal: true, shuffle: true}]}]));
  eq(transmute({manaValueOf: "self"}).problems, [], "the same mana value as this card compiles");
}

{
  /* "For each money vote ... the voter" (Expropriate; CR 701.38): a repetition over the voters names the choice they voted for. */
  const voters = (more) => compileScript(script([{kind: "spell", text: "Odd.", targets: [], effects: [{effect: "vote", choices: ["time", "money"]},
    {effect: "repeatFor", each: "voter", ...more, effects: [{effect: "draw", count: 1}]}]}], {types: ["Sorcery"]}));
  eq(voters({voted: "money"}).problems, [], "each voter for money compiles");
  ok(voters({}).problems.some((p) => /each voter names the choice/.test(p)), "each voter with no choice named is refused");
}
{
  /* A repetition over the voters that asks nothing (done directly, effects/index.mjs repeatFor): each money voter draws. */
  const poll = {types: ["Sorcery"], manaCost: "{0}", spell: {id: "s", text: "Odd.", targets: [], effects: [{effect: "vote", choices: ["time", "money"]},
    {effect: "repeatFor", each: "voter", voted: "money", effects: [{effect: "draw", who: "that player", count: 1}]}]}};
  const {state} = runScenario({name: "poll", seats: 3, setup: [{seat: 0, zone: "hand", cards: ["Poll"]}],
    steps: [{cast: "Poll"}, {resolve: true}, {choose: ["money"]}, {choose: ["time"]}, {choose: ["money"]}]}, index.definition, {Poll: poll});
  eq(state.players.map((p) => state.zones.hand[p.id].length), [2, 0, 1], "the two money voters draw (Rob drew his first card too: three players, CR 103.8a), the time voter does not");
}

{
  /* "Your opponents can't cast noncreature spells this turn" (Ranger-Captain of Eos; CR 601.3): the spells a selector fits, and
     nothing else beside it. */
  const forbid = (more) => compileScript(script([{kind: "spell", text: "Odd.", targets: [], effects: [{effect: "effectUntil", rule: "cant-cast", who: "opponent", until: "end-of-turn", ...more}]}],
    {types: ["Sorcery"]}));
  eq(forbid({spells: {nonTypes: ["Creature"]}}).problems, [], "noncreature spells forbidden compiles");
  ok(forbid({spells: {nonTypes: ["Creature"]}, allSpells: true}).problems.some((p) => /a selector fits/.test(p)), "spells beside allSpells is refused");
  /* "This mana can't be spent to cast a nonartifact spell" (Hydraulic Helper; CR 106.6): spells a selector fits. */
  const helper = (cantSpend) => compileScript(script([{kind: "activated", mana: true, text: "Odd.", cost: [{atom: "{T}"}], effects: [{effect: "addMana", mana: {U: 1}, cantSpend}]}]));
  eq(helper({spell: {nonTypes: ["Artifact"]}}).problems, [], "mana that can't be spent on a nonartifact spell compiles");
  ok(helper({spell: {nonTypes: ["Artifact"]}, castFrom: "hand"}).problems.some((p) => /cantSpend/.test(p)), "a spell selector beside castFrom is refused");
}

{
  /* "Each nonland permanent with mana value equal to the number of charge counters on this land" (Blast Zone): an amount. */
  const blast = (exactly) => compileScript(script([{kind: "activated", text: "Odd.", cost: [{atom: "{T}"}], effects: [{effect: "destroyAll", selector: {nonTypes: ["Land"], manaValue: {exactly}}}]}]));
  eq(blast({countersOn: "self", counter: "charge"}).problems, [], "mana value equal to its charge counters compiles");
  assert.throws(() => compileSelector({what: "permanent", manaValue: {exactly: {noSuchAmount: true}}}), /manaValue\.exactly/, "an exactly that is no amount is refused");
  checks += 1;
}

console.log(`engine-load-1128-w2-s05: ${checks} checks passed`);
