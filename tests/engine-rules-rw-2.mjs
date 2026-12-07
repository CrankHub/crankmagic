/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE RULES WAVE (ROB-614), LANE RW-2: COSTS, TIMING AND ACTIVATION -- each rule proved directly, one section per Linear key.
 *
 * ROB-611: a mana ability with a discard cost (CR 605.1a, 605.3a; Skirge Familiar), the card discarded the player's choice.
 * ROB-607: "activate only if you've controlled this ... continuously since the beginning of your most recent turn" (CR 302.6;
 *          Rocket Launcher): summoning sickness's own test, of any permanent.
 * ROB-608: a legendary instant or sorcery is cast only while its caster controls a legendary creature or planeswalker (CR 205.4e;
 *          Urza's Ruinous Blast, Jaya's Immolating Inferno) -- a rule of the type line.
 * ROB-600: {0} rather than the equip cost of the first equip ability activated each turn (CR 118.9, 702.6a; Bruenor Battlehammer).
 * ROB-601: equip as though it had flash during its controller's turn (CR 702.6a; Forge Anew).
 * ROB-593: teamwork N, an optional additional cost of untapped creatures whose power totals N, and "cast using teamwork" (We Say
 *          Thee Nay!), crew's sets reused.
 */
import assert from "node:assert/strict";
import {createState, addObject} from "../game/engine/state/index.mjs";
import {beginGame, advance, awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {legalActions, applyAction, castChoicesNow, whyNot, plainMana} from "../game/engine/rules/actions.mjs";
import {resolveTop} from "../game/engine/rules/stack.mjs";
import {passPriority} from "../game/engine/rules/priority.mjs";
import {characteristicsOf} from "../game/engine/rules/layers.mjs";
import {newToController, summoningSick} from "../game/engine/keywords/timing.mjs";
import {compileScript} from "../game/engine/cards/index.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {offerDetails} from "../game/room/room.mjs";
import {loadCardScripts, loadCardScenarios} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {checkFidelity} from "../game/engine/cards/compile.mjs";
import {oracleFacets, extractionFindings} from "../game/tools/interaction-census.mjs";
import {KEYWORDS} from "../game/engine/vocabulary.mjs";

let checks = 0;
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const ok = (v, m) => { assert.ok(v, m); checks += 1; };
const throwsLike = (fn, re, m) => { assert.throws(fn, re, m); checks += 1; };

const cards = loadCardIndex();
const card = (name) => ({...cards.definition(name), card: name});
const WASTES = {card: "Wastes", types: ["Land"], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {C: 1}}]};
const ISLAND = {card: "Island", types: ["Land"], subtypes: ["Island"], supertypes: ["Basic"], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {U: 1}}]};
const PLAINS = {card: "Plains", types: ["Land"], subtypes: ["Plains"], supertypes: ["Basic"], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {W: 1}}]};
const creature = (name, power, extra = {}) => ({card: name, types: ["Creature"], power, toughness: Math.max(power, 1), ...extra});
const LEGEND = creature("Legend", 2, {supertypes: ["Legendary"]});
const WALKER = {card: "Walker", types: ["Planeswalker"], supertypes: ["Legendary"], loyalty: 3, abilities: []};
const RELIC = {card: "Relic", types: ["Artifact"], supertypes: ["Legendary"]};
const GIFT = {card: "Gift", types: ["Instant"], manaCost: "{C}", spell: {id: "s", text: "You gain 1 life.", targets: [], effects: [{effect: "gainLife", amount: 1}]}};
/* The table's new-match flags (game/room/table.mjs): a cast or an activation offered from untapped lands. */
const TABLE = {pooledTaps: true, xTaps: true, phyrexianTaps: true, preparedTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true};

function table(flags = {}) {
  const s = createState({matchId: "m", seed: "rw-2", players: [{name: "Rob"}, {name: "Maya"}], ...flags});
  for (let seat = 0; seat < 2; seat += 1) for (let i = 0; i < 12; i += 1) addObject(s, {...WASTES, owner: seat, controller: seat}, "library", seat);
  beginGame(s);
  for (let n = 0; n < 50 && !(s.phase === "MAIN1" && s.priorityPlayer === 0); n += 1) advance(s);
  return s;
}
const put = (s, o, seat) => addObject(s, {...o, owner: seat, controller: seat}, "battlefield", null);
/* On the battlefield since before its controller's turn began: not new to them (CR 302.6). */
const settled = (s, o, seat) => { const id = put(s, o, seat); s.objects[id].controlledSinceTurn = 0; return id; };
const inHand = (s, o, seat) => addObject(s, {...o, owner: seat, controller: seat}, "hand", seat);
const offers = (s, seat, kind, id) => legalActions(s, seat).filter((a) => a.kind === kind && a.objectId === id);
const cardsIn = (s, zone, seat) => Object.values(s.objects).filter((o) => o.zone === zone && o.owner === seat && o.card !== "Wastes").map((o) => o.card).sort();
const named = (s, ids) => ids.map((id) => s.objects[id].card);
const targetNames = (s, list) => list.map((a) => (a.targets ?? []).map((t) => (t.kind === "player" ? s.players[t.id].name : s.objects[t.id].card)).join("+")).sort();
const tapAll = (s, seat, name) => { for (const id of [...s.zones.battlefield]) if (s.objects[id].card === name && s.objects[id].controller === seat && !s.objects[id].tapped) applyAction(s, seat, offers(s, seat, "activate-mana", id)[0]); };
/* To a turn and phase, every player passing (nothing asked on the way). */
function to(s, turn, phase) {
  for (let n = 0; n < 400 && !(s.turn === turn && s.phase === phase); n += 1) {
    if (s.awaiting && /^declare-/.test(s.awaiting.kind)) { resolveAwaiting(s, []); continue; }
    if (s.awaiting) throw new Error(`asked on the way: ${s.awaiting.kind}`);
    advance(s);
  }
  eq([s.turn, s.phase], [turn, phase], `at turn ${turn}, ${phase}`);
}
const script = (name, types, oracleText, abilities, extra = {}) => ({schema: "CrankCardScript@1",
  identity: {name, oracleId: "p", supertypes: [], types, subtypes: [], manaCost: "{1}", colors: [], colorIdentity: [], power: types.includes("Creature") ? 1 : null, toughness: types.includes("Creature") ? 1 : null},
  oracleText, source: "hand", abilities, ...extra});
const problemsOf = (sc) => compileScript(sc).problems;

/* ==== ROB-611: a mana ability with a discard cost (Skirge Familiar) ==== */
{
  const s = table();
  const skirge = put(s, card("Skirge Familiar"), 0);
  const island = inHand(s, ISLAND, 0), bear = inHand(s, creature("Bear", 2), 0);
  const ways = offers(s, 0, "activate-mana", skirge);
  eq(ways.map((a) => a.costNames).sort(), [["Bear"], ["Island"]], "one offer per card in the hand, the card discarded the player's choice");
  ok(summoningSick(s, skirge), "Skirge entered this turn -- and its ability, with no {T}, is offered all the same (CR 302.6)");
  const events = applyAction(s, 0, ways.find((a) => a.costChoice.discard === island));
  eq([s.players[0].manaPool.B, s.stack.length, cardsIn(s, "graveyard", 0), cardsIn(s, "hand", 0), s.objects[bear].zone], [1, 0, ["Island"], ["Bear"], "hand"],
    "{B} at once, off the stack (CR 605.3a); the Island discarded, the Bear kept");
  ok(events.some((e) => e.kind === "GameEventCardChangeZone" && e.data?.fields?.discarded === true), "the move is a discard, which \"whenever you discard\" sees (CR 701.9a)");
  eq(s.players[0].discardedThisTurn, 1, "counted as a discard this turn");
  applyAction(s, 0, offers(s, 0, "activate-mana", skirge)[0]);
  eq([s.players[0].manaPool.B, offers(s, 0, "activate-mana", skirge).length], [2, 0], "the hand empty: nothing to discard, so no offer (CR 118.3)");
  eq(plainMana(cards.definition("Skirge Familiar").abilities[0]), false, "never a plain source: a cast tapped for never discards a card for its player");
}
{
  /* With the table's flags, a {B} spell is not offered from Skirge alone: what it discards is the player's to choose. */
  const s = table(TABLE);
  put(s, card("Skirge Familiar"), 0);
  const disfigure = inHand(s, card("Disfigure"), 0);
  inHand(s, ISLAND, 0);
  put(s, creature("Bear", 2), 1);
  eq(offers(s, 0, "cast", disfigure).length, 0, "Disfigure not tapped for through a discard");
}
{
  /* A second card the same way: "Discard a creature card: Add {G}" -- the selector read as the offers are made. */
  const def = compileScript(script("Smoke Familiar", ["Creature"], "Discard a creature card: Add {G}.",
    [{kind: "activated", text: "Discard a creature card: Add {G}.", cost: [{atom: "discard", selector: {types: ["Creature"]}}], effects: [{effect: "addMana", mana: {G: 1}}]}]));
  eq([def.problems, def.definition?.abilities[0]?.kind, def.definition?.abilities[0]?.discardCost], [[], "mana", {types: ["Creature"]}], "compiled as a mana ability, its selector kept");
  const s = table();
  const familiar = put(s, {...def.definition, card: "Smoke Familiar"}, 0);
  inHand(s, ISLAND, 0); inHand(s, creature("Bear", 2), 0);
  eq(offers(s, 0, "activate-mana", familiar).map((a) => a.costNames), [["Bear"]], "only a creature card is offered to discard");
  const two = script("Smoke Twins", ["Creature"], "Discard two cards: Add {G}.",
    [{kind: "activated", text: "Discard two cards: Add {G}.", cost: [{atom: "discard", count: 2}], effects: [{effect: "addMana", mana: {G: 1}}]}]);
  eq(compileScript(two).definition?.abilities.find((a) => a.kind === "mana"), undefined, "discarding two is not this mana ability");
  const self = script("Smoke Self", ["Creature"], "Discard this card: Add {G}.",
    [{kind: "activated", text: "Discard this card: Add {G}.", cost: [{atom: "discard", self: true}], effects: [{effect: "addMana", mana: {G: 1}}]}]);
  eq(compileScript(self).definition?.abilities.find((a) => a.kind === "mana"), undefined, "nor discarding itself");
}

/* ==== ROB-607: controlled continuously since its controller's most recent turn began (Rocket Launcher) ==== */
{
  const s = table(TABLE);
  put(s, WASTES, 0); put(s, WASTES, 0);
  const fresh = put(s, card("Rocket Launcher"), 0);
  eq([newToController(s, fresh), offers(s, 0, "activate", fresh).length], [true, 0], "arrived this turn: not offered, though two lands are untapped");
  const old = settled(s, card("Rocket Launcher"), 0);
  put(s, creature("Bear", 2), 1);
  eq(targetNames(s, offers(s, 0, "activate", old)), ["Bear", "Maya", "Rob"], "his since before the turn began: offered, at any target");
  /* A control change: Maya gains it in Rob's turn -- new to her until her own turn begins. */
  s.objects[old].controller = 1; s.objects[old].controlledSinceTurn = s.turn;
  ok(newToController(s, old), "Maya's since this turn: new to her");
  put(s, WASTES, 1); put(s, WASTES, 1);
  eq(offers(s, 1, "activate", old).length, 0, "and not hers to activate yet");
  to(s, 2, "MAIN1");
  eq([newToController(s, old), offers(s, 1, "activate", old).length > 0], [false, true], "her turn begun with it hers: offered to her");
  eq(newToController(s, fresh), true, "Rob's Launcher that arrived during his turn 1: still new to him in Maya's turn 2 -- his most recent turn began before it came");
}
{
  /* The words and the flag agree, and a mana ability held to its controller's turn is not built. */
  const text = "{1}: Add {C}. Activate only if you've controlled this artifact continuously since the beginning of your most recent turn.";
  ok(problemsOf(script("Smoke Rock", ["Artifact"], text, [{kind: "activated", text, cost: [{atom: "mana", cost: "{1}"}], effects: [{effect: "addMana", mana: {C: 1}}]}]))
    .some((p) => /sinceTurnBegan|continuously/.test(p)), "the words without `sinceTurnBegan`: a problem");
  ok(problemsOf(script("Smoke Rock", ["Artifact"], text, [{kind: "activated", text, sinceTurnBegan: true, cost: [{atom: "mana", cost: "{1}"}], effects: [{effect: "addMana", mana: {C: 1}}]}]))
    .some((p) => /mana ability held to its controller's turn/.test(p)), "a mana ability with it: not built");
  const plain = "{1}: This artifact deals 1 damage to any target.";
  ok(problemsOf(script("Smoke Gun", ["Artifact"], plain, [{kind: "activated", text: plain, sinceTurnBegan: true, cost: [{atom: "mana", cost: "{1}"}], targets: [{what: "player"}], effects: [{effect: "dealDamage", amount: 1, who: {target: 0}}]}]))
    .some((p) => /continuously/.test(p)), "the flag without the words: a problem");
}

/* ==== ROB-608: the legendary sorcery's (and instant's) casting restriction, from the type line ==== */
{
  const s = table();
  for (let i = 0; i < 4; i += 1) put(s, WASTES, 0);
  put(s, PLAINS, 0);
  tapAll(s, 0, "Wastes"); tapAll(s, 0, "Plains");
  const blast = inHand(s, card("Urza's Ruinous Blast"), 0);
  eq(offers(s, 0, "cast", blast).length, 0, "no legendary creature or planeswalker: not offered (CR 205.4e)");
  eq(whyNot(s, 0, blast), "It's a legendary sorcery: cast it while you control a legendary creature or planeswalker.", "and said why");
  eq(castChoicesNow(s, 0, blast).length, 0, "nor cast by an effect");
  put(s, RELIC, 0); put(s, LEGEND, 1);
  eq(offers(s, 0, "cast", blast).length, 0, "a legendary artifact is not one, nor Maya's legendary creature");
  const walker = put(s, WALKER, 0);
  eq(offers(s, 0, "cast", blast).length, 1, "a legendary planeswalker of his: offered");
  s.objects[walker].zone = "exile"; s.zones.battlefield = s.zones.battlefield.filter((id) => id !== walker);
  put(s, LEGEND, 0);
  eq([offers(s, 0, "cast", blast).length, castChoicesNow(s, 0, blast).length > 0], [1, true], "a legendary creature of his: offered, and castable by an effect");
}
{
  /* Every legendary instant or sorcery, by its type line; a nonlegendary sorcery, and a legendary creature spell, untouched. */
  const s = table();
  put(s, WASTES, 0); tapAll(s, 0, "Wastes");
  const legendaryGift = inHand(s, {...GIFT, card: "Legendary Gift", supertypes: ["Legendary"]}, 0);
  const gift = inHand(s, GIFT, 0);
  eq([offers(s, 0, "cast", legendaryGift).length, offers(s, 0, "cast", gift).length], [0, 1], "a legendary instant barred, a plain one offered");
  eq(whyNot(s, 0, legendaryGift), "It's a legendary instant: cast it while you control a legendary creature or planeswalker.", "said as an instant");
  const legendaryBear = inHand(s, {...creature("Legendary Cub", 1), supertypes: ["Legendary"], manaCost: "{C}"}, 0);
  eq(offers(s, 0, "cast", legendaryBear).length, 1, "a legendary creature spell is not held to it");
  const inferno = cards.definition("Jaya's Immolating Inferno");
  eq(inferno.abilities.filter((a) => a.rule === "cant-cast-self").length, 0, "Jaya's Immolating Inferno has it from its type line now, not a static of its own");
}

/* ==== ROB-600: {0} for the first equip each turn (Bruenor Battlehammer) ==== */
{
  const s = table();
  settled(s, card("Bruenor Battlehammer"), 0);
  const bear = settled(s, creature("Bear", 2), 0);
  const splitter = settled(s, card("Bonesplitter"), 0), hammer = settled(s, card("Loxodon Warhammer"), 0);
  const free = (id) => offers(s, 0, "activate", id).filter((a) => a.freeEquip === true);
  eq([free(splitter).length, free(hammer).length], [2, 2], "each Equipment's equip offered for {0}, at Bruenor or the Bear");
  eq(offers(s, 0, "activate", splitter).filter((a) => !a.freeEquip).length, 0, "and not paid: nothing floating, no flags to tap for it");
  const words = offerDetails(s, 0, free(splitter));
  ok(JSON.stringify(words).includes("for {0} instead of its equip cost"), "the offer says so");
  const stale = free(hammer).find((a) => a.targets[0].id === bear);
  applyAction(s, 0, free(splitter).find((a) => a.targets[0].id === bear));
  resolveTop(s);
  eq([characteristicsOf(s, bear).power, s.players[0].equips], [6, {turn: 1, count: 1}], "equipped for {0}: the Bear 2 +2 +2 = 6; one equip this turn");
  eq(free(hammer).length, 0, "the turn's first used: the Warhammer not offered for {0}");
  throwsLike(() => applyAction(s, 0, stale), /not a legal action/, "a {0} offer taken after the first: refused");
  to(s, 3, "MAIN1");
  eq(free(hammer).length, 2, "his next turn: {0} again");
}
{
  /* A first equip paid in full uses it up; a planeswalker's or a creature's other abilities are not equip. */
  const s = table();
  settled(s, card("Bruenor Battlehammer"), 0);
  settled(s, creature("Bear", 2), 0);
  const splitter = settled(s, card("Bonesplitter"), 0), hammer = settled(s, card("Loxodon Warhammer"), 0);
  put(s, WASTES, 0); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "activate", splitter).find((a) => !a.freeEquip));
  eq([s.players[0].manaPool.C, offers(s, 0, "activate", hammer).filter((a) => a.freeEquip).length], [0, 0], "paid {1} for the first: the second not for {0}");
}
{
  /* Only its controller's: Maya's Bruenor gives Rob nothing, and without one there is no {0}. */
  const s = table();
  settled(s, card("Bruenor Battlehammer"), 1);
  settled(s, creature("Bear", 2), 0);
  const splitter = settled(s, card("Bonesplitter"), 0);
  eq(offers(s, 0, "activate", splitter).filter((a) => a.freeEquip).length, 0, "Maya's Bruenor: no {0} for Rob");
}

{
  /* Equip only: Bruenor gives Rocket Launcher's ability no {0}. And a paid offer marked {0} is no offer. */
  const s = table();
  settled(s, card("Bruenor Battlehammer"), 0);
  const launcher = settled(s, card("Rocket Launcher"), 0);
  const splitter = settled(s, card("Bonesplitter"), 0);
  put(s, WASTES, 0); put(s, WASTES, 0); tapAll(s, 0, "Wastes");
  eq(offers(s, 0, "activate", launcher).filter((a) => a.freeEquip).length, 0, "a non-equip ability: never for {0}");
  applyAction(s, 0, offers(s, 0, "activate", splitter).find((a) => a.freeEquip));
  resolveTop(s);
  const paid = offers(s, 0, "activate", splitter)[0];
  ok(paid && !paid.freeEquip, "the Bonesplitter's equip offered again, for {1}");
  throwsLike(() => applyAction(s, 0, {...paid, freeEquip: true}), /not a legal action/, "the turn's first used: a paid equip taken as {0} is refused");
}

/* ==== ROB-601: equip as though it had flash during your turn (Forge Anew) ==== */
{
  const s = table();
  settled(s, card("Forge Anew"), 0);
  const bear = settled(s, creature("Bear", 2), 0);
  const splitter = settled(s, card("Bonesplitter"), 0);
  put(s, WASTES, 0); put(s, WASTES, 0); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "cast", inHand(s, GIFT, 0))[0]);
  eq(s.stack.length, 1, "a spell of his on the stack");
  const now = offers(s, 0, "activate", splitter);
  eq([now.filter((a) => a.freeEquip).length, now.filter((a) => !a.freeEquip).length], [1, 1], "equip offered with it there, for {0} and for {1}");
  applyAction(s, 0, now.find((a) => a.freeEquip));
  resolveTop(s);
  eq(characteristicsOf(s, bear).power, 4, "equipped at instant speed");
  resolveTop(s);
  to(s, 1, "COMBAT_BEGIN");
  put(s, ISLAND, 0); tapAll(s, 0, "Island");
  eq(offers(s, 0, "activate", splitter).filter((a) => !a.freeEquip).length, 1, "in his beginning of combat: offered, {1} -- the turn's {0} used");
  to(s, 2, "MAIN1");
  const gift = inHand(s, GIFT, 1);
  put(s, WASTES, 1); tapAll(s, 1, "Wastes");
  applyAction(s, 1, offers(s, 1, "cast", gift)[0]);
  passPriority(s);
  eq(s.priorityPlayer, 0, "Maya's turn, her spell on the stack, Rob holding priority");
  eq(offers(s, 0, "activate", splitter).length, 0, "not his turn: no equip, not even for {0} (\"during each of your turns\")");
}
{
  /* Equip abilities only: an Equipment's other sorcery-speed ability waits for an empty stack. And an equip that may be activated
     at instant speed anyway is offered in Maya's turn -- for its cost, Forge Anew's {0} being "during each of your turns". */
  const s = table();
  settled(s, card("Forge Anew"), 0);
  settled(s, creature("Bear", 2), 0);
  const charm = settled(s, {card: "Charm", types: ["Artifact"], subtypes: ["Equipment"], abilities: [
    {id: "g", kind: "activated", text: "{0}: You gain 1 life. Activate only as a sorcery.", timing: "sorcery", cost: [], effects: [{effect: "gainLife", amount: 1}]},
    {id: "e", kind: "activated", text: "Equip {1}", equip: true, cost: [{atom: "mana", cost: "{1}"}], targets: [{what: "permanent", types: ["Creature"], controller: "you"}],
      effects: [{effect: "attach", targets: {target: 0}}]}]}, 0);
  put(s, WASTES, 0); put(s, WASTES, 0); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "cast", inHand(s, GIFT, 0))[0]);
  eq(offers(s, 0, "activate", charm).filter((a) => a.abilityId === "g").length, 0, "its non-equip sorcery-speed ability: not with a spell on the stack");
  resolveTop(s);
  to(s, 2, "MAIN1");
  const gift = inHand(s, GIFT, 1);
  put(s, WASTES, 1); tapAll(s, 1, "Wastes");
  applyAction(s, 1, offers(s, 1, "cast", gift)[0]);
  passPriority(s);
  put(s, ISLAND, 0); tapAll(s, 0, "Island");
  const equips = offers(s, 0, "activate", charm).filter((a) => a.abilityId === "e");
  eq([equips.length > 0, equips.filter((a) => a.freeEquip).length], [true, 0], "Maya's turn: the instant-speed equip offered for {1}, never for {0}");
}
{
  /* Without Forge Anew: an equip at sorcery speed, as ever (CR 702.6a). */
  const s = table();
  settled(s, creature("Bear", 2), 0);
  const splitter = settled(s, card("Bonesplitter"), 0);
  put(s, WASTES, 0); put(s, WASTES, 0); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "cast", inHand(s, GIFT, 0))[0]);
  eq(offers(s, 0, "activate", splitter).length, 0, "a spell on the stack: no equip");
}

/* ==== ROB-593: teamwork (We Say Thee Nay!) ==== */
{
  const s = table();
  const nay = inHand(s, card("We Say Thee Nay!"), 0);
  put(s, ISLAND, 0); put(s, WASTES, 0); put(s, WASTES, 0);
  const bear = put(s, creature("Bear", 2), 0);
  put(s, creature("Squire", 1), 0); put(s, creature("Page", 1), 0); put(s, creature("Wall", 0), 0);
  const tapped = put(s, creature("Wolf", 3), 0); s.objects[tapped].tapped = true;
  put(s, creature("Giant", 7), 1);
  tapAll(s, 0, "Island"); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "cast", inHand(s, GIFT, 0))[0]);
  const ways = offers(s, 0, "cast", nay);
  eq(ways.map((a) => named(s, a.teamwork ?? []).sort().join("+")).sort(), ["", "Bear", "Page+Squire"],
    "without teamwork, or with each smallest set of power 2: never the tapped Wolf, Maya's Giant, or the 0-power Wall alone; the Bear sick, and counted");
  ok(JSON.stringify(offerDetails(s, 0, ways.filter((a) => a.teamwork))).includes("teamwork, tapping Bear"), "the offer names the creatures");
  applyAction(s, 0, ways.find((a) => (a.teamwork ?? []).includes(bear)));
  eq([s.objects[bear].tapped, s.stack.at(-1).cast?.additionalPaid], [true, true], "the Bear tapped as the cost; the spell cast using teamwork");
  resolveTop(s);
  const choice = awaitingChoice(s);
  eq([choice.title, choice.options.map((o) => o.label)], ["We Say Thee Nay!: pay {4}?", ["Don't pay"]], "{4} asked of the Gift's controller, who can't pay it");
  resolveAwaiting(s, [0]);
  eq([s.stack.length, cardsIn(s, "graveyard", 0)], [0, ["Gift", "We Say Thee Nay!"]], "the Gift countered");
}
{
  const s = table();
  const nay = inHand(s, card("We Say Thee Nay!"), 0);
  put(s, ISLAND, 0); put(s, WASTES, 0); put(s, WASTES, 0);
  const bear = put(s, creature("Bear", 2), 0);
  tapAll(s, 0, "Island"); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "cast", inHand(s, GIFT, 0))[0]);
  applyAction(s, 0, offers(s, 0, "cast", nay).find((a) => !a.teamwork));
  eq([s.objects[bear].tapped, Boolean(s.stack.at(-1).cast?.additionalPaid)], [false, false], "without teamwork: nothing tapped, not cast using it");
  resolveTop(s);
  eq(awaitingChoice(s).title, "We Say Thee Nay!: pay {2}?", "{2} asked");
}
{
  /* The table's flags: a creature tapped for teamwork is never one tapped for the spell's mana (Llanowar Elves). */
  const s = table(TABLE);
  const nay = inHand(s, card("We Say Thee Nay!"), 0);
  put(s, ISLAND, 0);
  settled(s, card("Llanowar Elves"), 0);
  put(s, creature("Squire", 1), 0);
  put(s, WASTES, 0); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "cast", inHand(s, GIFT, 0))[0]);
  const ways = offers(s, 0, "cast", nay);
  eq(ways.map((a) => named(s, a.teamwork ?? []).sort().join("+")).sort(), [""], "the Elves' mana is needed for {1}{U}: teamwork with the Elves and the Squire is not offered");
}
{
  /* The table's flags, a mana creature in the set: the spell's mana from the other lands, the plan never the Elves -- one plan, no
     question. And a set the offers never made is refused. */
  const s = table(TABLE);
  const nay = inHand(s, card("We Say Thee Nay!"), 0);
  put(s, ISLAND, 0); put(s, WASTES, 0);
  const elves = settled(s, card("Llanowar Elves"), 0);
  const squire = put(s, creature("Squire", 1), 0);
  const giant = put(s, creature("Giant", 7), 1);
  const gift = inHand(s, GIFT, 0);
  put(s, PLAINS, 0); tapAll(s, 0, "Plains");
  s.players[0].manaPool.W = 0; s.players[0].manaPool.C = 1;
  applyAction(s, 0, offers(s, 0, "cast", gift)[0]);
  const ways = offers(s, 0, "cast", nay);
  const team = ways.find((a) => JSON.stringify([...(a.teamwork ?? [])].sort()) === JSON.stringify([elves, squire].sort()));
  ok(team, "the Elves and the Squire: a set, the spell paid by the Island and the Wastes");
  throwsLike(() => applyAction(s, 0, {...ways.find((a) => !a.teamwork), teamwork: [giant]}), /not a legal action/, "Maya's Giant named as teamwork: refused");
  applyAction(s, 0, team);
  eq([s.awaiting ?? null, s.objects[elves].tapped, s.objects[squire].tapped, s.zones.battlefield.filter((id) => s.objects[id].card === "Wastes" || s.objects[id].card === "Island").every((id) => s.objects[id].tapped)],
    [null, true, true, true], "cast at once: the Elves and the Squire tapped for teamwork, the Island and the Wastes for its mana");
}
{
  /* Power alone: a 1/1 that "crews Vehicles as though its power were 2 greater" is no set of power 2. */
  const s = table();
  const nay = inHand(s, card("We Say Thee Nay!"), 0);
  put(s, {...creature("Pilot", 1), abilities: [{id: "p", kind: "static", text: "This creature crews Vehicles as though its power were 2 greater.", rule: "crews-with-more", amount: 2}]}, 0);
  put(s, ISLAND, 0); put(s, WASTES, 0); put(s, WASTES, 0); tapAll(s, 0, "Island"); tapAll(s, 0, "Wastes");
  applyAction(s, 0, offers(s, 0, "cast", inHand(s, GIFT, 0))[0]);
  eq(offers(s, 0, "cast", nay).filter((a) => a.teamwork).length, 0, "the Pilot alone: no teamwork");
}
{
  /* Compiled: Teamwork N on an instant or sorcery, N at least 1, once; never beside another additional cost. */
  const nay = (abilities, types = ["Instant"]) => problemsOf(script("Smoke Nay", types, "Teamwork 2\nCounter target spell.",
    [...abilities, {kind: "spell", text: "Counter target spell.", targets: [{what: "spell"}], effects: [{effect: "counterSpell", spells: {target: 0}}]}]));
  const TW = {kind: "keyword", text: "Teamwork 2", keyword: "teamwork", power: 2};
  eq(nay([TW]), [], "Teamwork 2 on an instant: built");
  eq(cards.definition("We Say Thee Nay!").keywords, ["Teamwork"], "a keyword of the card");
  ok(nay([{...TW, power: 0}]).some((p) => /teamwork's `power` is a whole number/.test(p)), "teamwork 0: a problem");
  ok(problemsOf(script("Smoke Squad", ["Creature"], "Teamwork 2", [TW])).some((p) => /teamwork on a card that is not an instant or sorcery/.test(p)), "on a creature: a problem");
  ok(nay([TW, TW]).some((p) => /a second teamwork/.test(p)), "twice: a problem");
  ok(nay([TW, {kind: "keyword", text: "Kicker {1}", keyword: "kicker", cost: "{1}"}]).some((p) => /teamwork beside another additional cost/.test(p)), "beside kicker: a problem");
}

/* ==== The cards loaded: each played through its scenarios, faithful to its text, and found whole by the census ==== */
{
  const LOADED = ["Skirge Familiar", "Rocket Launcher", "Urza's Ruinous Blast", "Jaya's Immolating Inferno", "Bruenor Battlehammer", "Forge Anew", "We Say Thee Nay!"];
  const scripts = new Map(loadCardScripts().map(({script}) => [script.identity.name, script]));
  for (const {scenarios: file} of loadCardScenarios()) {
    if (!LOADED.includes(file.card)) continue;
    for (const scenario of file.scenarios) { runScenario(scenario, cards.definition, file.fixtures ?? {}); checks += 1; }
  }
  for (const name of LOADED) {
    eq(checkFidelity(scripts.get(name)).unclaimed, [], `${name}: every clause claimed -- a legendary sorcery's reminder by the type line's rule`);
    eq(extractionFindings(scripts.get(name)), [], `${name}: the census finds no way missing`);
    for (const k of cards.definition(name).keywords ?? []) ok(KEYWORDS.includes(k.toLowerCase()), `${name}: ${k} is a keyword of the vocabulary`);
  }
  ok(oracleFacets(scripts.get("We Say Thee Nay!").oracleText).keywords.includes("teamwork"), "the census reads teamwork as a way to cast");
}

console.log(`engine-rules-rw-2: ${checks} checks passed -- a discard paying for mana, an ability held to its controller's turn, the legendary sorcery's restriction from its type line, the turn's first equip for {0}, equip as though it had flash in its controller's turn, and teamwork's sets.`);
