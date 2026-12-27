/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* AN ABILITY TAPPED FOR COUNTS THE MANA IT MAY SPEND, AND A REFUSED ANSWER LEAVES THE GAME AS IT WAS (ROB-706; rules/actions.mjs,
 * `abilityManaTaps`; game/room/room.mjs, answerForPilot).
 *
 * One of 720 seeded games stopped (2026-12-26). A seat had one red mana it could spend only on Wizard creature spells, an empty
 * pool and an untapped Exotic Orchard, and was offered Sage of Fables's "{2}, Remove a +1/+1 counter from a creature you control:
 * Draw a card" -- the ways to tap read the pool as if Sage, a Wizard, were being cast. The counter picked, the Orchard was tapped
 * and the cost refused; the question was closed by then, so the room's fallback answer threw too.
 *
 *   Offered    never on mana the ability cannot spend; with the sources that do pay it, tapped for them and paid;
 *   Counted    mana an ability may spend, though a cast of its source could not: Hydraulic Helper's (it can't cast a nonartifact
 *              spell), an equip ability's, a creature ability's;
 *   Face up    a permanent turned face up counts no mana kept for spells (CR 116.2b), which cannot pay for it;
 *   Casts      still count the mana kept for them;
 *   Before     a match without the key offers, and its tape replays, what it did;
 *   Refused    an AI seat's answer refused after its source was tapped: the source untapped, the question open, the least answer
 *              taken, and the game goes on, reopens and replays.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createState, addObject} from "../game/engine/state/index.mjs";
import {beginGame, advance, awaitingChoice, resolveAwaiting} from "../game/engine/rules/turn.mjs";
import {legalActions, applyAction} from "../game/engine/rules/actions.mjs";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {startRoom, openRoom, basicCards, leastAnswer} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {housePilot} from "../game/engine/pilots/house-pilot.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const card = (name) => ({...index.definition(name), card: name});
const land = (name, key) => ({card: name, types: ["Land"], supertypes: ["Basic"], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {[key]: 1}}]});
const WASTES = land("Wastes", "C"), MOUNTAIN = land("Mountain", "R");
const WIZARD_SPELLS = {spell: {types: ["Creature"], subtypes: ["Wizard"]}};
const BEFORE = {pooledTaps: true, xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true, flashbackTaps: true};
const NOW = {...BEFORE, abilityManaTaps: true};
const paid = (text, cost, more = {}) => ({id: "d", kind: "activated", text, cost: [{atom: "mana", cost}], effects: [{effect: "draw", count: 1}], ...more});

/* Seat 0's main phase with `field` on its battlefield, `hand` in hand, and `mana` floating that says what it is for. */
function play(flags, field, {hand = [], mana = []} = {}) {
  const s = createState({matchId: "m", seed: "ability-mana", players: [{name: "Rob"}, {name: "Maya"}], ...flags});
  for (let seat = 0; seat < 2; seat += 1) for (let i = 0; i < 12; i += 1) addObject(s, {...WASTES, owner: seat, controller: seat}, "library", seat);
  const ids = {};
  for (const o of field) ids[o.card] = addObject(s, {...o, owner: 0, controller: 0}, "battlefield", null);
  for (const o of hand) ids[o.card] = addObject(s, {...o, owner: 0, controller: 0}, "hand", 0);
  addObject(s, {...MOUNTAIN, owner: 1, controller: 1}, "battlefield", null);   // what Exotic Orchard may make
  beginGame(s);
  for (let n = 0; n < 50 && !(s.phase === "MAIN1" && s.priorityPlayer === 0); n += 1) advance(s);
  s.players[0].restrictedMana = mana.map((spend) => ({key: "R", source: ids[field[0].card], ...structuredClone(spend)}));
  return {s, ids};
}
const activation = (s, id) => legalActions(s, 0).find((a) => a.kind === "activate" && a.objectId === id);
const tapped = (s) => s.zones.battlefield.map((id) => s.objects[id]).filter((o) => o.controller === 0 && o.tapped).map((o) => o.card).sort();
const least = (s) => { while (s.awaiting) resolveAwaiting(s, [awaitingChoice(s).options[0].index]); };

/* ---- 1. The state that stopped the game ---- */
{
  const SAGE = {...card("Sage of Fables"), counters: {"+1/+1": 1}}, ORCHARD = card("Exotic Orchard");
  const sage = (flags, more = []) => {
    const made = play(flags, [SAGE, ORCHARD, ...more], {mana: [WIZARD_SPELLS]});
    made.s.objects[made.ids["Sage of Fables"]].counters = {"+1/+1": 1};
    return made;
  };
  const now = sage(NOW);
  ok(legalActions(now.s, 0).some((a) => a.kind === "activate-mana" && a.objectId === now.ids["Exotic Orchard"]), "the Exotic Orchard is untapped and makes red");
  eq(activation(now.s, now.ids["Sage of Fables"]), undefined, "one Exotic Orchard and red for Wizard creature spells do not pay Sage of Fables's {2}: not offered");
  const before = sage(BEFORE), offer = activation(before.s, before.ids["Sage of Fables"]);
  eq(offer?.autoTap, true, "a match launched before still offers it, as its tape has it");
  applyAction(before.s, 0, offer);
  assert.throws(() => least(before.s), /Sage of Fables's ability cannot be paid for now/); checks += 1;
  /* With the mana to pay it, it is offered and paid, and the Wizard mana is still there for a Wizard. */
  const rich = sage(NOW, [WASTES]);
  applyAction(rich.s, 0, activation(rich.s, rich.ids["Sage of Fables"]));
  least(rich.s);
  eq([rich.s.stack.length, tapped(rich.s), rich.s.players[0].restrictedMana.length, rich.s.objects[rich.ids["Sage of Fables"]].counters["+1/+1"] ?? 0],
    [1, ["Exotic Orchard", "Wastes"], 1, 0], "with a Wastes too: offered, both lands tapped, the counter removed, the Wizard mana kept");
}

/* ---- 2. Mana an ability may spend and a cast of its source could not ---- */
{
  const TOTEM = {card: "Totem", types: ["Enchantment"], colors: [], abilities: [paid("{2}: Draw a card.", "{2}")]};
  const HELPER = card("Hydraulic Helper");
  const helped = (flags) => {
    const made = play(flags, [HELPER, TOTEM, WASTES]);
    made.s.objects[made.ids["Hydraulic Helper"]].enteredTurn = -1;
    const tap = legalActions(made.s, 0).find((a) => a.kind === "activate-mana" && a.objectId === made.ids["Hydraulic Helper"]);
    applyAction(made.s, 0, tap);
    eq(made.s.players[0].withheldMana?.length > 0, true, "Hydraulic Helper's mana floats, and can't cast a nonartifact spell");
    return made;
  };
  const was = helped(BEFORE), now = helped(NOW);
  eq([activation(was.s, was.ids.Totem), activation(now.s, now.ids.Totem)?.autoTap], [undefined, true], "an enchantment's {2}: offered with that mana and a Wastes; left out before");
  applyAction(now.s, 0, activation(now.s, now.ids.Totem));
  least(now.s);
  eq([now.s.stack.length, tapped(now.s)], [1, ["Hydraulic Helper", "Wastes"]], "and paid with them");

  /* "Or activate equip abilities" (Ronin, Shadow Stalker), of a permanent that is no Equipment; and an ability's own clause. */
  const mount = {card: "Armored Beast", types: ["Creature"], subtypes: ["Beast"], power: 1, toughness: 1, abilities: [paid("Equip {2}", "{2}", {equip: true}), paid("{2}: Draw a card.", "{2}", {id: "e"})]};
  const kinds = (flags, spend) => { const {s, ids} = play(flags, [mount, WASTES], {mana: [spend]}); return legalActions(s, 0).filter((a) => a.kind === "activate" && a.objectId === ids["Armored Beast"]).map((a) => a.abilityId).sort(); };
  const EQUIP = {spell: {subtypes: ["Equipment"]}, equipAbility: true}, CREATURES = {ability: {types: ["Creature"]}};
  eq([kinds(BEFORE, EQUIP), kinds(NOW, EQUIP)], [[], ["d"]], "mana for equip abilities and a Wastes: the equip ability offered, never the other");
  eq([kinds(BEFORE, CREATURES), kinds(NOW, CREATURES)], [[], ["d", "e"]], "mana for abilities of creatures: both of them offered");
}

/* ---- 3. Turned face up, and cast ---- */
{
  const HIDDEN = {card: "Hidden Wizard", types: ["Creature"], subtypes: ["Wizard"], manaCost: "{2}", colors: [], power: 3, toughness: 3};
  const CREATURE_SPELLS = {spell: {types: ["Creature"]}};
  const faceUp = (flags, lands) => {
    const {s, ids} = play(flags, [HIDDEN, ...lands], {mana: [CREATURE_SPELLS]});
    const id = ids["Hidden Wizard"], real = s.objects[id];
    s.objects[id] = {...real, card: "Face-down creature", subtypes: [], manaCost: "", power: 2, toughness: 2, faceDown: true, faceDownCard: structuredClone(HIDDEN)};
    return {s, offer: legalActions(s, 0).find((a) => a.kind === "turn-face-up")};
  };
  eq([faceUp(BEFORE, [WASTES]).offer?.autoTap, faceUp(NOW, [WASTES]).offer], [true, undefined], "turned face up for {2} with one Wastes and creature-spell mana: not offered, though it was");
  const two = faceUp(NOW, [WASTES, land("Plains", "W")]);
  applyAction(two.s, 0, two.offer);
  least(two.s);
  eq([tapped(two.s), two.s.players[0].restrictedMana.length], [["Plains", "Wastes"], 1], "with two lands: both tapped for it, the creature-spell mana kept");
  const {s} = play(NOW, [WASTES], {hand: [HIDDEN], mana: [CREATURE_SPELLS]});
  applyAction(s, 0, legalActions(s, 0).find((a) => a.kind === "cast"));
  least(s);
  eq([s.stack.length, tapped(s), s.players[0].restrictedMana.length], [1, ["Wastes"], 0], "a creature spell still counts that mana: cast with it and the Wastes");
}

/* ---- 4. An AI seat's refused answer, in a match launched before ----
   The AI's Gem floats red only for creature spells; its Rock makes {W}{W}. Its Adept's {2} is offered two ways, {W}{W} and
   {W}{R}, and it picks the second, which the rules refuse once the Rock is tapped. */
{
  const DEFS = {
    Gem: {types: ["Artifact"], manaCost: "{0}", colors: [], abilities: [{id: "m", kind: "mana", tapSelf: true, produces: {R: 1}, spendOnly: {spell: {types: ["Creature"]}}}]},
    Rock: {types: ["Artifact"], manaCost: "{0}", colors: [], abilities: [{id: "m", kind: "mana", tapSelf: true, produces: {W: 2}}]},
    Adept: {types: ["Creature"], subtypes: ["Wizard"], manaCost: "{0}", colors: [], power: 1, toughness: 1, abilities: [paid("{2}: Draw a card.", "{2}")]},
  };
  const cards = (name) => DEFS[name] ?? basicCards(name);
  const NAMES = ["Gem", "Rock", "Adept"];
  let done = false;
  const wrong = ({seat, cards: facts}) => ({...housePilot({seat, cards: facts}),
    passes: () => false,
    choose(view, actions) {
      const mine = view.players[seat].zones.Battlefield.cards.map((c) => c.name), pass = actions.find((a) => a.kind === "pass");
      const missing = actions.find((a) => a.kind === "cast" && NAMES.includes(a.label) && !mine.includes(a.label));
      if (done || missing || !NAMES.every((n) => mine.includes(n))) return missing ?? pass;
      const gem = actions.find((a) => a.kind === "activate-mana" && a.label === "Gem");
      if (gem) return gem;
      const draw = actions.find((a) => a.kind === "activate" && a.label === "Adept");
      if (draw) done = true;
      return draw ?? pass;
    },
    answer(view, choice) {
      if (/what to tap for it/.test(choice.title)) return {indices: [choice.options.at(-1).index]};
      return leastAnswer(choice);
    }});
  const pod = {...BEFORE, passEmpty: true, seats: [{seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: Array(60).fill("Wastes")},
    {seatId: "ai", name: "House", pilot: "house", commander: [], cards: Array.from({length: 60}, (_, i) => NAMES[i % 3])}]};
  const storage = memoryStorage();
  const room = await startRoom({storage, matchId: "refused", cards, pod, seed: "refused-1", pilot: wrong});
  const refusal = () => room.history.some((h) => /was refused/.test(h.text));
  const step = async () => { const v = room.view("rob"); await room.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id,
    indices: v.decision.kind === "priority" ? [v.decision.options.find((o) => o.act === "pass").index] : leastAnswer(v.decision).indices}); };
  for (let n = 0; n < 60 && !refusal(); n += 1) await step();
  eq([room.refusals.total, room.refusals.first[0]?.question, room.refusals.first[0]?.reason], [1, "Adept: what to tap for it", "Adept's ability cannot be paid for now"], "the AI's answer is refused once, its Rock already tapped by then");
  const events = await createMatchStore(storage, "refused").readJournal();
  eq(events.filter((e) => e.kind === "GameEventSpellAbilityCast" && e.data.fields.sa?.isSpell === false).length, 1, "the least answer is taken instead: the ability activated, once");
  const taps = events.filter((e) => e.kind === "GameEventCardTapped" && e.data.fields.tapped === true && e.data.fields.card?.name === "Rock").length;
  eq(taps, 1, "the Rock tapped once, by the answer that was taken");
  for (let n = 0; n < 3; n += 1) await step();
  eq([room.status, room.waitingOn], ["playing", "rob"], "and the game goes on");
  eq((await openRoom({storage, matchId: "refused", cards, pilot: wrong})).fingerprint(), room.fingerprint(), "reopened from its storage, it is the same game");
  done = false;
  const proof = await replayMatch({storage, matchId: "refused", cards, pilot: wrong});
  ok(proof.same && proof.replayed.refused === 1, "and it replays to the same game, the same answer refused");
  eq(Object.hasOwn((await createMatchStore(storage, "refused").loadMatch()).pod, "abilityManaTaps"), false, "its saved pod says nothing of the key");

  /* A new match keeps the key, and the way that cannot be paid is never asked. */
  done = false;
  const store = memoryStorage(), fresh = await startRoom({storage: store, matchId: "now", cards, pod: {...pod, ...NOW}, seed: "refused-1", pilot: wrong});
  for (let n = 0; n < 60 && !done; n += 1) { const v = fresh.view("rob"); await fresh.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: v.decision.id,
    indices: v.decision.kind === "priority" ? [v.decision.options.find((o) => o.act === "pass").index] : leastAnswer(v.decision).indices}); }
  eq([done, fresh.refusals.total, (await createMatchStore(store, "now").loadMatch()).pod.abilityManaTaps], [true, 0, true], "a match with the key activates it with nothing refused, and its saved pod keeps the key");
}

console.log(`engine-ability-mana: ${checks} checks passed — an ability tapped for counts the mana it may spend; a match launched before offers what it did; an AI seat's refused answer leaves the game as it was.`);
