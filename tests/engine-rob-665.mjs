/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* ROB-665: what the scenarios of the ten cards Rob listed on 2026-12-21 cannot reach.
 *
 *   - A MANA ABILITY THAT PUTS A COUNTER ON ITS SOURCE FIRST (Empowered Autogenerator, ROB-653; CR 605.3b; `countersFirst`):
 *     compiled only from a fixed number of counters on the source itself, then the mana; counted with "twice that many"
 *     (Doubling Season) in the offer and in the pool alike; shown on the board's Mana Pool as it would add; and never one
 *     of the plain sources an unless-cost taps (rules/mana.mjs), since tapping it does more than add mana.
 *   - "YOU MAY PAY {X}{R}" (Tilonalli's Summoner; `amountX` beside `mana`): colored mana only, never with join forces.
 *   - "AT THE BEGINNING OF THE NEXT END STEP, EXILE THEM UNLESS ..." (`atEndStepCondition`): only beside `atEndStep`, a
 *     condition the engine reads.
 *   - "RETURN ... WITH A +1/+1 COUNTER ... OR A LOYALTY COUNTER" (Semester's End; `returnWithCounter` by permanent type).
 *   - "SHARES A PERMANENT TYPE WITH IT" (Cloudstone Curio; `sharesPermanentTypeWith`): the permanent types alone.
 *   - "A LAND CARD AND/OR AN INSTANT OR SORCERY CARD" (Explore the Vastlands; dig's `takeOneOf`): a kind none of the cards
 *     is, and nobody is asked about it; the shape refused beside a single selector or a count.
 */
import {legalActions, applyAction, manaSources} from "../game/engine/rules/actions.mjs";
import {canPayGeneric} from "../game/engine/rules/mana.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {compileSelector} from "../game/engine/script/filter.mjs";
import {awaitingChoice} from "../game/engine/rules/turn.mjs";
import {concede} from "../game/engine/rules/sba.mjs";
import {createRng} from "../game/engine/rng.mjs";
import {play, at, idOf, compiled, choose, checks} from "./helpers/x11-keywords.mjs";

const {eq, ok, done} = checks("engine-rob-665");
const AUTO = "Empowered Autogenerator";
const script = (effect) => ({schema: "CrankCardScript@1", identity: {name: "Odd", oracleId: "odd", types: ["Sorcery"], subtypes: [], manaCost: "{1}", colors: [], colorIdentity: [], power: null, toughness: null},
  oracleText: "x", source: "hand", abilities: [{kind: "spell", text: "x", targets: [], effects: [effect]}]});
const refused = (effect, what) => !validateScript(script(effect)).valid && validateScript(script(effect)).errors.some((e) => e.message.includes(what));
const valid = (effect) => validateScript(script(effect)).valid;
const manaAbility = (effects) => compiled([{kind: "activated", mana: true, text: "x", cost: [{atom: "{T}"}], effects}], {types: ["Artifact"], power: null, toughness: null}).definition?.abilities?.[0];

/* ---- countersFirst: compiled ---- */
{
  const auto = manaAbility([{effect: "putCounter", targets: "self", counter: "charge", count: 1}, {effect: "addMana", anyColor: true, count: {countersOn: "self", counter: "charge"}}]);
  eq([auto?.kind, auto?.countersFirst], ["mana", {counter: "charge", count: 1}], "a counter on its own source, then the mana: one mana ability, the counter first");
  const other = manaAbility([{effect: "putCounter", targets: {target: 0}, counter: "charge", count: 1}, {effect: "addMana", anyColor: true}]);
  ok(other === undefined || other?.countersFirst === undefined, "a counter on anything but its source is no countersFirst");
  const onAnother = compiled([{kind: "activated", mana: true, text: "x", cost: [{atom: "{T}"}], effects: [{effect: "putCounter", targets: "that card", counter: "charge", count: 1},
    {effect: "addMana", anyColor: true}]}], {types: ["Artifact"], power: null, toughness: null});
  ok(onAnother.definition === null && onAnother.problems.some((p) => p.includes("a mana ability the engine cannot run yet")), "a counter on another object first: refused, not run as countersFirst");
  const counted = manaAbility([{effect: "putCounter", targets: "self", counter: "charge", count: {countersOn: "self", counter: "charge"}}, {effect: "addMana", anyColor: true}]);
  ok(counted === undefined || counted?.countersFirst === undefined, "nor a counted number of counters");
  const after = manaAbility([{effect: "addMana", anyColor: true}, {effect: "putCounter", targets: "self", counter: "charge", count: 1}]);
  eq(after?.countersFirst, undefined, "a counter after the mana is the ability's `then`, not countersFirst");
}

/* ---- countersFirst: twice that many (Doubling Season), the board's Mana Pool, and no unless-cost source ---- */
{
  const s = play([at(0, "battlefield", AUTO, "Doubling Season")]);
  const offers = legalActions(s, 0).filter((a) => a.kind === "activate-mana" && a.label === AUTO);
  eq(offers.map((a) => a.mana), [{W: 2}, {U: 2}, {B: 2}, {R: 2}, {G: 2}], "with Doubling Season the first tap puts two counters: two mana of one color offered");
  eq(manaSources(s, 0).find((m) => m.name === AUTO)?.ways.map((w) => w.mana), [{W: 2}, {U: 2}, {B: 2}, {R: 2}, {G: 2}], "and the board's Mana Pool says so");
  applyAction(s, 0, offers.find((a) => a.mana.R === 2));
  const auto = idOf(s, AUTO);
  eq([s.objects[auto].counters.charge, s.players[0].manaPool.R], [2, 2], "tapped: two charge counters, and the two red it offered");
}
{
  const s = play([at(0, "battlefield", AUTO)]);
  eq(canPayGeneric(s, 0, 1), false, "an unless-cost's plain sources never tap it: tapping it puts a counter on too");
  eq(manaSources(s, 0).find((m) => m.name === AUTO)?.ways.length, 5, "the board still lists it, five ways");
}

/* ---- Tilonalli's Summoner: "you may pay {X}{R}" ---- */
{
  ok(valid({effect: "unlessPays", who: "you", amountX: true, ifPaid: true, mana: "{R}", effects: [{effect: "draw", count: 1}]}), "{X}{R}: amountX beside colored mana");
  ok(refused({effect: "unlessPays", who: "you", amountX: true, ifPaid: true, mana: "{2}{R}", effects: [{effect: "draw", count: 1}]}, "only mana with colors"), "never generic mana beside X");
  ok(refused({effect: "unlessPays", who: "you", amountX: true, ifPaid: true, mana: "{R}", joinForces: true, effects: [{effect: "draw", count: 1}]}, "only mana with colors"), "nor with join forces");
  ok(refused({effect: "unlessPays", who: "you", amountX: true, ifPaid: true, amount: 2, effects: [{effect: "draw", count: 1}]}, "only mana with colors"), "nor an amount");
}

/* ---- atEndStepCondition ---- */
{
  const token = {effect: "createToken", count: 1, token: {name: "Elemental", types: ["Creature"], subtypes: ["Elemental"], colors: ["R"], power: 1, toughness: 1}};
  ok(valid({...token, atEndStep: "exile", atEndStepCondition: {citysBlessing: false}}), "a delayed exile unless the city's blessing");
  ok(refused({...token, atEndStepCondition: {citysBlessing: false}}, "beside atEndStep"), "never without atEndStep");
  ok(!valid({...token, atEndStep: "exile", atEndStepCondition: {noSuchFact: true}}), "nor a condition the engine cannot read");
}

/* ---- Semester's End: returnWithCounter by permanent type ---- */
{
  const exile = (returnWithCounter, more = {andReturn: "end step"}) => compiled([{kind: "spell", text: "x", targets: [{what: "permanent", types: ["Creature"], controller: "you"}],
    effects: [{effect: "moveZone", targets: {target: 0}, to: "exile", ...more, returnWithCounter}]}], {types: ["Instant"], power: null, toughness: null}).problems;
  eq(exile({Creature: "+1/+1", Planeswalker: "loyalty"}), [], "a counter kind for each permanent type");
  eq(exile("+1/+1"), [], "or one counter kind, a creature's");
  ok(exile({Spell: "+1/+1"}).some((p) => p.includes("returnWithCounter")), "not a type no permanent is");
  ok(exile({}).some((p) => p.includes("returnWithCounter")), "nor no type at all");
  ok(exile("+1/+1", {}).some((p) => p.includes("returnWithCounter")), "and only beside andReturn");
}

/* ---- Cloudstone Curio: sharesPermanentTypeWith ---- */
{
  const s = play([at(0, "battlefield", "Bear", "Relic", "Charm Ward")]);
  const [bear, relic, ward] = ["Bear", "Relic", "Charm Ward"].map((n) => idOf(s, n));
  const shares = compileSelector({what: "permanent", sharesPermanentTypeWith: "that card"});
  eq([bear, relic, ward].map((id) => shares(s, id, {controller: 0, about: {card: relic}})), [false, true, false], "an artifact shares a permanent type with an artifact only");
  eq(shares(s, bear, {controller: 0, about: {card: 99999}}), false, "and nothing shares a type with what is gone");
  /* Kindred is a card type, not a permanent type (CR 110.4, 308): two Kindred permanents of other permanent types share none. */
  const KINDRED = {"Kindred Relic": {types: ["Kindred", "Artifact"], subtypes: ["Elf"], manaCost: "{1}", colors: []},
    "Kindred Ward": {types: ["Kindred", "Enchantment"], subtypes: ["Elf"], manaCost: "{1}", colors: []}};
  const k = play([at(0, "battlefield", "Kindred Relic", "Kindred Ward")], [], {}, KINDRED);
  eq(shares(k, idOf(k, "Kindred Ward"), {controller: 0, about: {card: idOf(k, "Kindred Relic")}}), false, "Kindred alone is no shared permanent type");
}

/* ---- Explore the Vastlands: dig's takeOneOf ---- */
{
  const KINDS = [{types: ["Land"]}, {anyOf: [{types: ["Instant"]}, {types: ["Sorcery"]}]}];
  ok(valid({effect: "dig", count: 5, takeOneOf: KINDS, upTo: true, to: "hand"}), "two kinds, up to one of each");
  ok(refused({effect: "dig", count: 5, takeOneOf: [KINDS[0]], upTo: true}, "takeOneOf"), "never one kind");
  ok(refused({effect: "dig", count: 5, takeOneOf: KINDS, upTo: true, selector: {types: ["Land"]}}, "takeOneOf"), "nor beside a selector");
  ok(refused({effect: "dig", count: 5, takeOneOf: KINDS, upTo: true, take: 2}, "takeOneOf"), "nor a count");
  ok(refused({effect: "dig", count: 5, takeOneOf: KINDS}, "takeOneOf"), "and always upTo");

  /* Only lands among them: the instant-or-sorcery question is never asked; neither kind, and nobody is asked anything. */
  const LOOK = {Look: {types: ["Sorcery"], manaCost: "{0}", colors: [], spell: {id: "s", text: "x", targets: [],
    effects: [{effect: "dig", count: 3, takeOneOf: KINDS, upTo: true, to: "hand", rest: "bottom", random: true}]}}};
  const lands = play([at(0, "hand", "Look")], [{cast: "Look"}, {resolve: true}], {library: ["Forest", "Island", "Bear"]}, LOOK);
  eq([lands.awaiting?.groupAt, awaitingChoice(lands).options.map((o) => o.label)], [0, ["Forest", "Island"]], "lands among them: asked about the lands");
  /* A card of both kinds (a fixture: a land that is an instant too) is taken once: chosen as the land, never offered again. */
  const BOTH = {...LOOK, "Odd Land": {types: ["Land", "Instant"], manaCost: "", colors: []}};
  const both = play([at(0, "hand", "Look")], [{cast: "Look"}, {resolve: true}], {library: ["Odd Land", "Bear", "Bear"]}, BOTH);
  eq(awaitingChoice(both).options.map((o) => o.label), ["Odd Land"], "the land question offers it");
  choose(both, "Odd Land");
  eq([both.awaiting ?? null, Object.values(both.objects).filter((o) => o.zone === "hand" && o.owner === 0).map((o) => o.card)], [null, ["Odd Land"]],
    "taken as the land, the instant question has nothing left to offer: not asked, the card in hand once");
  const none = play([at(0, "hand", "Look")], [{cast: "Look"}, {resolve: true}], {library: ["Bear", "Bear", "Bear"]}, LOOK);
  eq([none.awaiting ?? null, Object.values(none.objects).filter((o) => o.zone === "hand" && o.owner === 0).length], [null, 0], "neither kind: nobody asked, nothing taken");

  /* Each player's own dig (`who: "that player"`), three at the table: Maya concedes while asked about her own top cards -- her
     library left with her (CR 800.4a), so nothing is left to choose -- and the spell goes on to Trey's dig and the life gain. */
  const EACH = {Each: {types: ["Sorcery"], manaCost: "{0}", colors: [], spell: {id: "s", text: "x", targets: [], effects: [
    {effect: "repeatFor", each: "player", effects: [{effect: "dig", who: "that player", count: 3, takeOneOf: KINDS, upTo: true, to: "hand", rest: "bottom", random: true}]},
    {effect: "gainLife", who: "each", amount: 3}]}}};
  const each = play([at(0, "hand", "Each")], [{cast: "Each"}, {resolve: true}, {choose: ["Island"]}], {seats: 3, library: ["Forest", "Island", "Bear", "Bear"]}, EACH);
  eq(each.awaiting?.player, 1, "Rob (who drew first, three at the table) took his land; Maya is asked about her own top three");
  concede(each, 1, createRng("rob-665"));
  eq([each.awaiting?.player, [...new Set(awaitingChoice(each).options.map((o) => each.objects[o.cardId]?.owner))]], [2, [2]],
    "Maya leaves while asked: nobody is asked about her cards, and Trey is asked about his own");
  choose(each, "Forest");
  eq([each.awaiting ?? null, each.players[0].life, each.players[2].life], [null, 43, 43], "and the spell goes on: Rob and Trey gain 3");
}

done("countersFirst, {X}{R}, atEndStepCondition, returnWithCounter, sharesPermanentTypeWith, takeOneOf and a looker who leaves");
