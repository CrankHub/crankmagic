/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* "PUT INTO YOUR GRAVEYARD FROM ANYWHERE" AND "LEAVE YOUR GRAVEYARD" (Rob's Priority Batch 10.3, its thirty-fifth slice:
 * Moonshadow, the 162nd card of Rob's list, Garrison Excavator, the 286th, Quintorius, History Chaser, the 597th, and
 * Quintorius, Field Historian, the 872nd).
 *
 * Two trigger kinds (cards/index.mjs, rules/trigger.mjs). `put into graveyard`: a card arriving in a graveyard from any
 * zone, read as the card it became there -- a token is no card (CR 108.2b) -- `owner` whose graveyard (a card goes to
 * its owner's, CR 400.3), `filter` what the card must be. `left graveyard`: a card leaving a graveyard, to any zone, cast
 * from it included, the graveyard its owner's. "One or more" is `batch`, once for all one action moved (CR 603.2c).
 *
 * The card scenarios play the cards. This suite holds whose graveyard, a token, a filter, the batch, a card cast from a
 * graveyard, and the compiler.
 */
import assert from "node:assert/strict";
import {compileScript, TRIGGER_KINDS} from "../game/engine/cards/index.mjs";
import {isTriggerEvent} from "../game/engine/vocabulary.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const at = (seat, zone, ...cards) => ({seat, zone, cards});
const script = (name, identity, abilities) => compileScript({schema: "CrankCardScript@1", identity: {name, oracleId: "00000000-0000-4000-8000-000000000000", ...identity},
  oracleText: abilities.map((a) => a.text).join("\n"), source: "hand", abilities});
const compiled = (name, identity, abilities) => {
  const {definition, problems} = script(name, identity, abilities);
  assert.deepEqual(problems, [], `${name} compiles`);
  return definition;
};
/* A watcher gains its controller 1 life each time it triggers. */
const watcher = (name, trigger) => compiled(name, {types: ["Enchantment"], manaCost: "{1}", colors: []},
  [{kind: "triggered", text: `${name}: you gain 1 life.`, trigger, effects: [{effect: "gainLife", amount: 1}]}]);
const spell = (name, text, effects, targets = []) => ({types: ["Sorcery"], manaCost: "{B}", colors: ["B"], spell: {id: "s", text, targets, effects}});
const FIX = {
  Bear: {types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2},
  /* "Whenever one or more cards are put into your graveyard", "whenever a land card is", "into an opponent's". */
  Keeper: watcher("Keeper", {on: "put into graveyard", batch: true}),
  "Land Keeper": watcher("Land Keeper", {on: "put into graveyard", filter: {types: ["Land"]}}),
  "Creature Keeper": watcher("Creature Keeper", {on: "put into graveyard", filter: {types: ["Creature"]}}),
  "Rival Keeper": watcher("Rival Keeper", {on: "put into graveyard", owner: "opponent", filter: {types: ["Creature"]}}),
  /* "Whenever one or more cards leave your graveyard", "an opponent's". */
  Digger: watcher("Digger", {on: "left graveyard", batch: true}),
  "Rival Digger": watcher("Rival Digger", {on: "left graveyard", owner: "opponent", batch: true}),
  Snuff: {...spell("Snuff", "Destroy target creature.", [{effect: "destroy", targets: {target: 0}}], [{what: "permanent", types: ["Creature"]}]), types: ["Instant"]},
  Grind: spell("Grind", "Mill two cards.", [{effect: "mill", count: 2}]),
  Spawn: spell("Spawn", "Create a 1/1 black Rat creature token.", [{effect: "createToken", count: 1, token: {name: "Rat", types: ["Creature"], subtypes: ["Rat"], colors: ["B"], power: 1, toughness: 1}}]),
  Raise: spell("Raise", "Return target creature card from your graveyard to your hand.", [{effect: "moveZone", targets: {target: 0}, to: "hand"}],
    [{what: "card", zone: "graveyard", controller: "you", types: ["Creature"]}]),
  Cleanse: spell("Cleanse", "Exile all cards from all graveyards.", [{effect: "moveZoneAll", selector: {what: "card", zone: "graveyard"}, to: "exile"}]),
  /* Back to the battlefield: one card, every creature card at once, and one card and then a second exiled after it. */
  Revive: spell("Revive", "Return target card from your graveyard to the battlefield.", [{effect: "moveZone", targets: {target: 0}, to: "battlefield"}],
    [{what: "card", zone: "graveyard", controller: "you"}]),
  Rally: spell("Rally", "Return all creature cards from your graveyard to the battlefield.", [{effect: "moveZoneAll", selector: {what: "card", zone: "graveyard", types: ["Creature"], controller: "you"}, to: "battlefield"}]),
  /* Two cards chosen as it resolves: the other way several come back at once. */
  Gather: spell("Gather", "Return up to two creature cards from your graveyard to the battlefield.",
    [{effect: "chooseCard", zone: "graveyard", selector: {types: ["Creature"]}, count: 2, upTo: true, to: "battlefield"}]),
  "Revive Then Purge": spell("Revive Then Purge", "Return target creature card from your graveyard to the battlefield. Then exile all cards from your graveyard.",
    [{effect: "moveZone", targets: {target: 0}, to: "battlefield"}, {effect: "moveZoneAll", selector: {what: "card", zone: "graveyard", controller: "you"}, to: "exile"}],
    [{what: "card", zone: "graveyard", controller: "you", types: ["Creature"]}]),
  /* A card cast from a graveyard leaves it (CR 702.34a). */
  Echo: compiled("Echo", {types: ["Sorcery"], manaCost: "{B}", colors: ["B"]}, [{kind: "spell", text: "You gain 2 life.", targets: [], effects: [{effect: "gainLife", amount: 2}]},
    {kind: "keyword", keyword: "flashback", text: "Flashback {B}", cost: [{atom: "mana", cost: "{B}"}]}]),
};
const play = (setup, steps, more = {}) => runScenario({name: "graveyards", setup, steps, ...more}, index.definition, FIX).state;
const life = (s) => s.players.map((p) => p.life);

/* ---- put into a graveyard ---- */
{
  /* Snuff resolves: the Bear and then Snuff itself into Rob's graveyard -- one action, so "one or more" once; a creature
     card each time; no land. */
  const s = play([at(0, "battlefield", "Keeper", "Creature Keeper", "Land Keeper", "Swamp", "Bear"), at(0, "hand", "Snuff")],
    [{tap: "Swamp"}, {cast: "Snuff", targets: [{card: "Bear"}]}, {resolve: true}, {settle: true}]);
  eq(life(s), [42, 40], "the Bear and Snuff, one action: \"one or more\" once, the creature card once, no land card");
}
{
  const s = play([at(0, "battlefield", "Keeper", "Land Keeper", "Swamp"), at(0, "hand", "Grind")], [{tap: "Swamp"}, {cast: "Grind"}, {resolve: true}, {settle: true}],
    {library: ["Forest", "Island", "Plains"]});
  eq(life(s), [43, 40], "two lands milled from the library and Grind after them: \"one or more\" once, \"a land card\" once each");
}
{
  /* A token is no card: the Rat dies, and "a creature card" does not trigger. */
  const s = play([at(0, "battlefield", "Creature Keeper", "Swamp", "Swamp"), at(0, "hand", "Spawn", "Snuff")],
    [{tap: "Swamp"}, {cast: "Spawn"}, {resolve: true}, {tap: "Swamp"}, {cast: "Snuff", targets: [{card: "Rat"}]}, {resolve: true}, {settle: true}]);
  eq([life(s), s.stack.length], [[40, 40], 0], "the Rat token destroyed: no creature card put into the graveyard");
}
{
  /* Whose graveyard: Maya's Bear goes to Maya's. */
  const s = play([at(0, "battlefield", "Creature Keeper", "Rival Keeper", "Swamp"), at(0, "hand", "Snuff"), at(1, "battlefield", "Bear")],
    [{tap: "Swamp"}, {cast: "Snuff", targets: [{card: "Bear", seat: 1}]}, {resolve: true}, {settle: true}]);
  eq(life(s), [41, 40], "Maya's Bear into Maya's graveyard: \"an opponent's\" triggers, \"your\" does not");
}
/* ---- leaving a graveyard ---- */
{
  const s = play([at(0, "battlefield", "Digger", "Rival Digger", "Swamp"), at(0, "hand", "Raise"), at(0, "graveyard", "Bear")],
    [{tap: "Swamp"}, {cast: "Raise", targets: [{card: "Bear"}]}, {resolve: true}, {settle: true}]);
  eq(life(s), [41, 40], "the Bear card returned from Rob's graveyard: \"your graveyard\" triggers, \"an opponent's\" does not");
}
{
  const s = play([at(0, "battlefield", "Digger", "Rival Digger", "Swamp"), at(0, "hand", "Cleanse"), at(0, "graveyard", "Bear", "Forest", "Island"), at(1, "graveyard", "Plains", "Island")],
    [{tap: "Swamp"}, {cast: "Cleanse"}, {resolve: true}, {settle: true}]);
  eq(life(s), [42, 40], "every graveyard exiled at once: Rob's three cards once, Maya's two once");
}
{
  const s = play([at(0, "battlefield", "Digger", "Swamp"), at(0, "graveyard", "Echo")], [{tap: "Swamp"}, {cast: "Echo"}, {settle: true}]);
  eq(life(s)[0], 43, "Echo cast from Rob's graveyard with flashback: it left the graveyard (1), and resolved (2)");
}

/* ---- a permanent does not see its own card leave the graveyard (ROB-731) ---- */
/* CR 603.10a: an ability that triggers when a card leaves a graveyard looks back in time -- "using the existence of those
   abilities ... immediately prior to the event". Immediately before it returned, Spirit of Resilience was a card in a
   graveyard, where its ability does not function (CR 113.6). Playtest round 2, R6: it and Kirol each triggered on their own
   return. */
const SPIRIT = "Spirit of Resilience", KIROL = "Kirol, History Buff // Pack a Punch", CHASER = "Quintorius, History Chaser";
/* On the stack, or waiting on their controller to order them (CR 603.3b). */
const triggersFrom = (s) => [...s.stack.map((e) => e.name), ...(s.pendingTriggers ?? []).map((t) => t.source.name)].sort();
/* Kirol is named by its front face once it is a permanent. */
const faceOf = (card) => card.split(" // ")[0];
const inPlay = (s, card) => s.zones.battlefield.map((id) => s.objects[id]).filter((o) => faceOf(o.card) === faceOf(card));
const revive = (card, others = [], lands = []) => play([at(0, "battlefield", "Swamp", ...lands), at(0, "hand", "Revive"), at(0, "graveyard", card, ...others)],
  [{tap: "Swamp"}, {cast: "Revive", targets: [{card: faceOf(card)}]}, {resolve: true}]);
for (const card of [SPIRIT, KIROL, CHASER]) {
  const s = revive(card);
  eq([inPlay(s, card).length, triggersFrom(s)], [1, []], `${card} returned from the graveyard: its own "leave your graveyard" ability does not trigger`);
}
{
  /* One already there when another card leaves still does: each of the three. */
  for (const card of [SPIRIT, KIROL, CHASER]) {
    const s = revive("Bear", [], [card]);
    eq(triggersFrom(s), [faceOf(card)], `${card} on the battlefield as the Bear card leaves: it triggers`);
  }
  eq(triggersFrom(revive(SPIRIT, [], [CHASER, "Digger"])), ["Digger", CHASER], "what was there before sees the Spirit's card leave; the Spirit does not");
}
{
  /* Returned together, none of them was there before the others left (603.10a): no trigger of theirs, and one "one or more"
     trigger for what was. */
  const s = play([at(0, "battlefield", "Swamp", "Digger"), at(0, "hand", "Rally"), at(0, "graveyard", SPIRIT, KIROL, "Bear")], [{tap: "Swamp"}, {cast: "Rally"}, {resolve: true}]);
  eq([inPlay(s, SPIRIT).length, inPlay(s, KIROL).length, inPlay(s, "Bear").length, triggersFrom(s)], [1, 1, 1, ["Digger"]],
    "Spirit, Kirol and a Bear returned at once: neither sees any of the three leave; the Digger triggers once");
}
{
  const s = play([at(0, "battlefield", "Swamp", "Digger"), at(0, "hand", "Gather"), at(0, "graveyard", SPIRIT, KIROL)],
    [{tap: "Swamp"}, {cast: "Gather"}, {resolve: true}, {choose: [SPIRIT, "Kirol, History Buff"]}]);
  eq([inPlay(s, SPIRIT).length, inPlay(s, KIROL).length, triggersFrom(s)], [1, 1, ["Digger"]], "chosen together as it resolves: the same");
}
{
  /* Returned first, and the rest of the graveyard exiled after it: a second event, and it is there to see that one. */
  const s = play([at(0, "battlefield", "Swamp"), at(0, "hand", "Revive Then Purge"), at(0, "graveyard", SPIRIT, "Forest")],
    [{tap: "Swamp"}, {cast: "Revive Then Purge", targets: [{card: SPIRIT}]}, {resolve: true}]);
  eq(triggersFrom(s), [SPIRIT], "the Forest leaves after the Spirit has returned: that triggers, once");
}

/* ---- the compiler ---- */
const trigger = (t) => script("Odd Watcher", {types: ["Enchantment"], manaCost: "{1}", colors: []}, [{kind: "triggered", text: "Odd: you gain 1 life.", trigger: t, effects: [{effect: "gainLife", amount: 1}]}]).problems.length;
eq([trigger({on: "put into graveyard"}), trigger({on: "put into graveyard", owner: "any", filter: {types: ["Land"]}}), trigger({on: "left graveyard", owner: "opponent"})], [0, 0, 0],
  "read: into your graveyard, into any with a filter, out of an opponent's");
eq([trigger({on: "put into graveyard", owner: "Maya"}), trigger({on: "put into graveyard", notFrom: "hand"}), trigger({on: "put into graveyard", filter: {bogus: 1}})], [1, 1, 1],
  "refused: an owner it cannot read, \"from anywhere other than\" anything but the battlefield, a filter it cannot read");
eq(trigger({on: "left graveyard", owner: "you", filter: {types: ["Creature"]}}), 0, "read: a creature card leaving your graveyard (Syr Konrad, the Grim, wave 4b)");
ok(["put into graveyard", "left graveyard"].every((kind) => TRIGGER_KINDS.includes(kind) && isTriggerEvent(kind)), "both kinds a card may name, and the vocabulary's");

for (const name of ["Moonshadow", "Garrison Excavator", "Quintorius, History Chaser", "Quintorius, Field Historian"]) ok(index.resolve(name)?.playable === true, `${name} is defined and playable`);

console.log(`engine-graveyard-triggers: ${checks} checks passed -- into a graveyard from anywhere, a card and not a token, its owner's; out of one, cast from it included; "one or more" once an action; a permanent never hears its own card leave; the compiler.`);
