/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE RULES WAVE (ROB-614), LANE RW-6: NECROMANCY -- each part of its rule proved directly, one section per part of ROB-597.
 *
 * ROB-597: "You may cast this spell as though it had flash. If you cast it any time a sorcery couldn't have been cast, the
 *          controller of the permanent it becomes sacrifices it at the beginning of the next cleanup step. When this enchantment
 *          enters, if it's on the battlefield, it becomes an Aura with 'enchant creature put onto the battlefield with
 *          Necromancy.' ..." Three rules, each general (a static rule by name, never the card's):
 *   (a) "As though it had flash", the card's own (`this-as-though-flash`; rules/statics.mjs, flashGranted; CR 702.8a).
 *   (b) A cast at a time a sorcery couldn't have been cast remembered (`entry.cast.notSorceryTime`; rules/actions.mjs; CR 307.1),
 *       and the permanent it becomes sacrificed by its controller at the beginning of the next cleanup step
 *       (`cleanup-sacrifice-unless-sorcery-time`; rules/stack.mjs, a delayed trigger at "cleanup", rules/trigger.mjs; CR 514.3a).
 *   (c) An enchantment that becomes an Aura as it resolves its own ability, enchanting only the creature it put onto the
 *       battlefield (a layer-4 Aura subtype, and attach's `enchants`: `enchantOnly` with no printed Enchant; rules/sba.mjs,
 *       effects/permanents.mjs attach; CR 303.4, 704.5m, 701.3b).
 */
import {play, happen, idOf, drive, checks} from "./helpers/x11-keywords.mjs";
import {createState, addObject} from "../game/engine/state/index.mjs";
import {beginGame, advance} from "../game/engine/rules/turn.mjs";
import {legalActions, applyAction, whyNot} from "../game/engine/rules/actions.mjs";
import {passPriority} from "../game/engine/rules/priority.mjs";
import {subtypesOf} from "../game/engine/rules/layers.mjs";
import {flashGranted, STATIC_RULES} from "../game/engine/rules/statics.mjs";
import {afterResolving} from "../game/engine/rules/priority.mjs";
import {validateScript} from "../game/engine/script/schema.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {createRng} from "../game/engine/rng.mjs";

const {eq, ok, done} = checks("engine-rules-rw-6");
const N = "Necromancy";
const FIX = {
  Ogre: {types: ["Creature"], subtypes: ["Ogre"], manaCost: "{2}{R}", colors: ["R"], power: 3, toughness: 3},
  Bear: {types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2},
  "White Knight": {types: ["Creature"], subtypes: ["Knight"], manaCost: "{W}{W}", colors: ["W"], power: 2, toughness: 2,
    keywords: ["Protection"], abilities: [{id: "pro", kind: "static", rule: "protection", text: "Protection from black", affects: {self: true}, from: {colors: ["B"]}}]},
  Charm: {types: ["Enchantment"], manaCost: "{2}{B}", colors: ["B"]},
  /* A second card with the same rules, not named Necromancy: they are the card's by rule, never by name. */
  Thorns: {types: ["Enchantment"], manaCost: "{2}{B}", colors: ["B"], abilities: [
    {id: "f", kind: "static", text: "x", rule: "this-as-though-flash", affects: {what: "card", self: true}},
    {id: "c", kind: "static", text: "y", rule: "cleanup-sacrifice-unless-sorcery-time", affects: {what: "card", self: true}}]},
  /* As though it had flash, and nothing more: no sacrifice. */
  Quick: {types: ["Enchantment"], manaCost: "{2}{B}", colors: ["B"], abilities: [
    {id: "f", kind: "static", text: "x", rule: "this-as-though-flash", affects: {what: "card", self: true}}]},
  Gift: {types: ["Instant"], manaCost: "{C}", colors: [], spell: {id: "s", text: "You gain 1 life.", targets: [], effects: [{effect: "gainLife", amount: 1}]}},
};
const LANDS = ["Swamp", "Wastes", "Wastes"];
const PAY = LANDS.map((tap) => ({tap}));
const PAY0 = LANDS.map((tap) => ({tap, seat: 0}));
const names = (s, zone, seat) => s.zones[zone][seat].map((id) => s.objects[id].card).sort();
const field = (s, seat) => s.zones.battlefield.filter((id) => s.objects[id].controller === seat).map((id) => s.objects[id].card).sort();
const settled = (s) => { afterResolving(s, []); drive(s, (st) => st.stack.length === 0 && !st.awaiting && st.priorityPlayer !== null); };
/* A card wherever it is (idOf finds the battlefield's). */
const anywhere = (s, name) => Object.keys(s.objects).map(Number).find((id) => s.objects[id].card === name);
/* Cast and returned: Necromancy and the creature it brought back, at rest. */
const returned = (steps, setup, more = {}) => play(setup, [...steps, {resolve: true}, {choose: [more.target ?? "Ogre"]}, {resolve: true}], more, FIX);

/* ---- ROB-597 (a): "You may cast this spell as though it had flash" -- the card's own permission ---- */
{
  ok(Object.hasOwn(STATIC_RULES, "this-as-though-flash") && Object.hasOwn(STATIC_RULES, "cleanup-sacrifice-unless-sorcery-time"), "both rules are static rules a script may name");
  const s = play([{seat: 0, zone: "hand", cards: [N, "Charm", "Quick"]}, {seat: 0, zone: "battlefield", cards: [...LANDS, "Swamp", "Wastes", "Wastes", "Swamp", "Wastes", "Wastes"]}],
    [{pass: 1}], {at: {turn: 2, phase: "MAIN1"}, pooledTaps: true}, FIX);
  const casts = legalActions(s, 0).filter((a) => a.kind === "cast").map((a) => s.objects[a.objectId].card).sort();
  eq(casts, [N, "Quick"], "in Maya's turn, Necromancy (and another card with the rule) is offered; a plain enchantment is not");
  ok(flashGranted(s, 0, anywhere(s, N)) && !flashGranted(s, 0, anywhere(s, "Charm")), "flashGranted: the card's own static, and only that card's");
  ok(/main phase|instant/i.test(whyNot(s, 0, anywhere(s, "Charm")) ?? ""), "the plain enchantment is refused, saying when it can be cast");
  /* On the battlefield the rule gives its controller nothing: it is the spell's own, not "spells you cast". */
  const t = play([{seat: 0, zone: "hand", cards: ["Charm"]}, {seat: 0, zone: "battlefield", cards: ["Quick", ...LANDS]}], [{pass: 1}], {at: {turn: 2, phase: "MAIN1"}, pooledTaps: true}, FIX);
  eq(legalActions(t, 0).filter((a) => a.kind === "cast").length, 0, "a Quick on the battlefield gives no other card flash");
}

/* ---- ROB-597 (b): a cast at a time a sorcery couldn't have been cast, remembered; the sacrifice at the next cleanup step ---- */
{
  /* Rob's main phase, the stack empty: a sorcery could have been cast. */
  const s = play([{seat: 0, zone: "hand", cards: [N]}, {seat: 0, zone: "battlefield", cards: LANDS}], [...PAY, {cast: N}], {}, FIX);
  eq(s.stack[0].cast.notSorceryTime, undefined, "cast in Rob's main phase with the stack empty: not marked");
  /* His main phase, but in response to his own spell: the stack not empty (CR 307.1). */
  const r = play([{seat: 0, zone: "hand", cards: [N, "Gift"]}, {seat: 0, zone: "battlefield", cards: [...LANDS, "Wastes"]}],
    [{tap: "Wastes"}, {cast: "Gift"}, ...PAY, {cast: N}], {}, FIX);
  eq(r.stack.map((e) => e.cast?.notSorceryTime ?? false), [false, true], "cast in response to his own spell: marked, and the spell beneath not");
  /* His own end step, the stack empty: no main phase. */
  const e = play([{seat: 0, zone: "hand", cards: [N]}, {seat: 0, zone: "battlefield", cards: LANDS}], [{to: {turn: 1, phase: "END_OF_TURN"}}, ...PAY, {cast: N}], {}, FIX);
  eq(e.stack[0].cast.notSorceryTime, true, "cast in Rob's own end step with the stack empty: marked");
  /* Maya's turn. */
  const m = play([{seat: 0, zone: "hand", cards: [N]}, {seat: 0, zone: "battlefield", cards: LANDS}], [{pass: 1}, ...PAY0, {cast: N, seat: 0}], {at: {turn: 2, phase: "MAIN1"}}, FIX);
  eq(m.stack[0].cast.notSorceryTime, true, "cast in Maya's turn: marked");
  /* As it becomes the permanent: the delayed trigger, at "cleanup", sacrificing that permanent. */
  m.stack.length && drive(m, (st) => st.stack.length === 0 && st.priorityPlayer !== null);
  const nec = idOf(m, N);
  eq((m.delayedTriggers ?? []).map((d) => [d.at, d.effects[0].targets, d.effects[0].sacrifice]), [["cleanup", [nec], true]], "a delayed trigger at the next cleanup step, for that permanent");
  /* CR 514.3a: in the cleanup step the trigger goes on the stack and Maya, the active player, has priority; then another cleanup step. */
  drive(m, (st) => st.phase === "CLEANUP" && st.priorityPlayer !== null);
  eq([m.turn, m.stack.length, m.priorityPlayer, m.cleanupAgain], [2, 1, 1, true], "turn 2's cleanup step: the trigger on the stack, Maya with priority, another cleanup step to come");
  drive(m, (st) => st.phase === "UPKEEP");
  eq([names(m, "graveyard", 0), m.turn, m.delayedTriggers.length], [[N], 3, 0], "sacrificed, and the next turn begins after the second cleanup step");
}
{
  /* Cast at sorcery speed: no delayed trigger at all. */
  const s = play([{seat: 0, zone: "hand", cards: ["Thorns"]}, {seat: 0, zone: "battlefield", cards: LANDS}], [...PAY, {cast: "Thorns"}, {resolve: true}], {}, FIX);
  eq((s.delayedTriggers ?? []).length, 0, "Thorns cast in Rob's main phase: nothing waits for the cleanup step");
  drive(s, (st) => st.turn === 2 && st.phase === "UPKEEP");
  eq(field(s, 0).includes("Thorns"), true, "and it stays");
  /* The flash permission without the sacrifice rule: cast in Maya's turn, nothing is sacrificed. */
  const q = play([{seat: 0, zone: "hand", cards: ["Quick"]}, {seat: 0, zone: "battlefield", cards: LANDS}], [{pass: 1}, ...PAY0, {cast: "Quick", seat: 0}, {resolve: true}],
    {at: {turn: 2, phase: "MAIN1"}}, FIX);
  eq((q.delayedTriggers ?? []).length, 0, "Quick, flash without the sacrifice: nothing waits");
  /* Thorns, the rule not the name: sacrificed the same way. */
  const t = play([{seat: 0, zone: "hand", cards: ["Thorns"]}, {seat: 0, zone: "battlefield", cards: LANDS}], [{pass: 1}, ...PAY0, {cast: "Thorns", seat: 0}, {resolve: true}],
    {at: {turn: 2, phase: "MAIN1"}}, FIX);
  drive(t, (st) => st.turn === 3 && st.phase === "UPKEEP");
  eq(names(t, "graveyard", 0), ["Thorns"], "Thorns, cast in Maya's turn, sacrificed at the cleanup step");
}
{
  /* "The controller of the permanent it becomes": Maya has gained control of it -- she sacrifices it, to Rob's graveyard. */
  const s = play([{seat: 0, zone: "hand", cards: ["Thorns"]}, {seat: 0, zone: "battlefield", cards: LANDS}], [{pass: 1}, ...PAY0, {cast: "Thorns", seat: 0}, {resolve: true}],
    {at: {turn: 2, phase: "MAIN1"}}, FIX);
  happen(s, {effect: "gainControl", targets: [idOf(s, "Thorns")], until: "ever"}, {controller: 1, source: null});
  eq(field(s, 1), ["Thorns"], "Maya controls Thorns");
  const seen = [];
  for (let n = 0; n < 200 && !(s.turn === 3 && s.phase === "UPKEEP"); n += 1) {
    if (s.priorityPlayer === null) { seen.push(...advance(s)); continue; }
    const out = passPriority(s, null, createRng("rw6"));
    seen.push(...out.events);
    if (out.outcome === "step-ends") seen.push(...advance(s));
  }
  const sac = seen.find((e) => e.kind === "GameEventCardChangeZone" && e.data?.fields?.sacrificed === true);
  eq([names(s, "graveyard", 0), sac?.data.fields.sacrificer], [["Thorns"], 1], "Maya, its controller, sacrificed it, and it went to its owner's graveyard");
}
{
  /* "That permanent": one that has left the battlefield and come back is a new object (CR 400.7), and stays. */
  const s = play([{seat: 0, zone: "hand", cards: ["Thorns"]}, {seat: 0, zone: "battlefield", cards: LANDS}], [{pass: 1}, ...PAY0, {cast: "Thorns", seat: 0}, {resolve: true}],
    {at: {turn: 2, phase: "MAIN1"}}, FIX);
  happen(s, {effect: "moveZone", targets: [idOf(s, "Thorns")], to: "exile"}, {controller: 0, source: null});
  happen(s, {effect: "moveZone", targets: [anywhere(s, "Thorns")], to: "battlefield"}, {controller: 0, source: null});
  eq(field(s, 0).includes("Thorns"), true, "Thorns back on the battlefield, a new object");
  drive(s, (st) => st.turn === 3 && st.phase === "UPKEEP");
  eq(field(s, 0).includes("Thorns"), true, "flickered, it is a new object and is not sacrificed");
}

/* ---- ROB-597 (c): an enchantment that becomes an Aura, enchanting the creature it put onto the battlefield ---- */
const setupReturn = [{seat: 0, zone: "hand", cards: [N]}, {seat: 0, zone: "battlefield", cards: [...LANDS, "Bear"]}, {seat: 1, zone: "graveyard", cards: ["Ogre"]}];
{
  const s = play(setupReturn, [...PAY, {cast: N}, {resolve: true}], {}, FIX);
  const nec = idOf(s, N);
  eq([subtypesOf(s, nec), s.objects[nec].attachedTo ?? null, s.objects[nec].enchant], [[], null, undefined], "on the battlefield, before its trigger: an enchantment, no Aura, enchanting nothing");
  const t = returned([...PAY, {cast: N}], setupReturn);
  const n2 = idOf(t, N), ogre = idOf(t, "Ogre");
  eq([subtypesOf(t, n2), t.objects[n2].attachedTo, t.objects[n2].enchantOnly, t.objects[ogre].controller, (t.links ?? {})[n2]], [["Aura"], ogre, ogre, 0, [ogre]],
    "it became an Aura, attached to the Ogre it put onto the battlefield under Rob's control, that creature kept for its leaves trigger");
  settled(t);
  eq(t.objects[n2].attachedTo, ogre, "the state-based actions leave it there: a legal Aura (CR 704.5m)");
  /* CR 701.3b: attached to another creature it may not be. */
  happen(t, {effect: "attach", source: n2, targets: [idOf(t, "Bear")]}, {controller: 0, source: null});
  settled(t);
  eq([t.objects[n2].attachedTo, field(t, 0).includes("Ogre")], [ogre, true], "an effect attaching it to the Bear does not move it");
  /* Found on the Bear all the same, it is attached illegally (CR 704.5m): it goes, and Rob sacrifices the Ogre. */
  const bear = idOf(t, "Bear");
  t.objects[ogre].attachments = []; t.objects[n2].attachedTo = bear; t.objects[bear].attachments = [n2];
  settled(t);
  eq([names(t, "graveyard", 0), names(t, "graveyard", 1), field(t, 0).includes("Bear")], [[N], ["Ogre"], true], "on the Bear it is illegal: to the graveyard, the Ogre sacrificed, the Bear stays");
}
{
  /* The Ogre no longer a creature: Necromancy is attached illegally and goes, and the Ogre is sacrificed. */
  const t = returned([...PAY, {cast: N}], setupReturn);
  happen(t, {effect: "effectUntil", targets: [idOf(t, "Ogre")], layer: 4, apply: {setTypes: ["Artifact"]}, until: "end-of-turn"}, {controller: 1, source: null});
  settled(t);
  eq([names(t, "graveyard", 0), names(t, "graveyard", 1)], [[N], ["Ogre"]], "the Ogre made an artifact: Necromancy to the graveyard, the Ogre sacrificed");
  /* In the graveyard it is the card again (CR 400.7): an enchantment, no Aura, no Enchant. */
  const card = t.zones.graveyard[0].find((id) => t.objects[id].card === N);
  eq([subtypesOf(t, card), t.objects[card].enchant, t.objects[card].enchantOnly], [[], undefined, undefined], "the card in the graveyard is no Aura");
}
{
  /* A creature it can't enchant (protection from black): it becomes an Aura attached to nothing, goes, and the Knight is sacrificed. */
  const t = returned([...PAY, {cast: N}], [{seat: 0, zone: "hand", cards: [N]}, {seat: 0, zone: "battlefield", cards: LANDS}, {seat: 1, zone: "graveyard", cards: ["White Knight"]}],
    {target: "White Knight"});
  settled(t);
  eq([names(t, "graveyard", 0), names(t, "graveyard", 1), field(t, 0)], [[N], ["White Knight"], [...LANDS].sort()], "protection from black: Necromancy goes, and the Knight is sacrificed");
}
{
  /* Never an Aura (no target): attached by some effect all the same, it is no Aura or Equipment and becomes unattached (CR 704.5p). */
  const s = play([{seat: 0, zone: "hand", cards: [N]}, {seat: 0, zone: "battlefield", cards: [...LANDS, "Bear"]}], [...PAY, {cast: N}, {resolve: true}], {}, FIX);
  const nec = idOf(s, N), bear = idOf(s, "Bear");
  eq([s.stack.length, subtypesOf(s, nec)], [0, []], "no creature card in a graveyard: no trigger, and no Aura");
  s.objects[nec].attachedTo = bear; s.objects[bear].attachments = [nec];
  settled(s);
  eq([s.objects[nec].attachedTo, s.objects[nec].zone], [null, "battlefield"], "attached by force, it is unattached and stays (CR 704.5p)");
}

/* ---- the card: a definition every table plays, and a real game at the table's flags ---- */
{
  ok(tableDefinition(N), "Necromancy is a definition every table plays");
  const index = loadCardIndex();
  const odd = (rule) => validateScript({schema: "CrankCardScript@1", identity: {name: "Odd", oracleId: "x", types: ["Enchantment"], manaCost: "{B}", colors: ["B"], colorIdentity: ["B"], power: null, toughness: null},
    oracleText: "x", abilities: [{kind: "static", text: "x", rule, affects: {what: "card", self: true}}]}).errors.filter((e) => e.path.endsWith("rule")).length;
  eq([odd("this-as-though-flash"), odd("cleanup-sacrifice-unless-sorcery-time"), odd("as-though-flash-maybe")], [0, 0, 1], "a script may name the two rules, and no rule it misspells");
  ok(index.resolve(N)?.playable === true, "and the card index plays it");
  /* At a table built as game/room/table.mjs builds a new match: cast from untapped lands in Maya's end step. */
  const s = createState({matchId: "rw6", seed: "rw6", players: [{name: "Rob"}, {name: "Maya"}], pooledTaps: true, xTaps: true, phyrexianTaps: true, preparedTaps: true,
    permittedTaps: true, abilityTaps: true, hybridTaps: true});
  for (let seat = 0; seat < 2; seat += 1) for (let i = 0; i < 12; i += 1) addObject(s, {card: "Wastes", types: ["Land"], abilities: [{id: "a0", kind: "mana", tapSelf: true, produces: {C: 1}}], owner: seat, controller: seat}, "library", seat);
  const def = index.definition(N);
  addObject(s, {...def, card: N, owner: 0, controller: 0}, "hand", 0);
  for (const land of LANDS) addObject(s, {...index.definition(land) ?? (land === "Swamp" ? {types: ["Land"], subtypes: ["Swamp"], supertypes: ["Basic"], abilities: [{id: "b", kind: "mana", tapSelf: true, produces: {B: 1}}]}
    : {types: ["Land"], abilities: [{id: "c", kind: "mana", tapSelf: true, produces: {C: 1}}]}), card: land, owner: 0, controller: 0}, "battlefield", null);
  addObject(s, {...FIX.Ogre, card: "Ogre", owner: 1, controller: 1}, "graveyard", 1);
  beginGame(s);
  drive(s, (st) => st.turn === 2 && st.phase === "END_OF_TURN" && st.priorityPlayer === 0);
  const cast = legalActions(s, 0).filter((a) => a.kind === "cast" && s.objects[a.objectId].card === N);
  eq(cast.length, 1, "in Maya's end step, from three untapped lands: offered once");
  applyAction(s, 0, cast[0]);
  drive(s, (st) => st.awaiting !== null);
  eq([s.awaiting?.kind, s.awaiting?.player], ["trigger-targets", 0], "the trigger asks Rob for its target");
  drive(s, (st) => field(st, 0).includes("Ogre"), {answer: (st, c) => [c.options.find((o) => o.label === "Ogre").index]});
  eq(field(s, 0), [N, "Ogre", ...LANDS].sort(), "the Ogre is Rob's");
  drive(s, (st) => st.turn === 3 && st.phase === "UPKEEP");
  eq([names(s, "graveyard", 0), names(s, "graveyard", 1)], [[N], ["Ogre"]], "and at Maya's cleanup step both are gone, the Ogre to her graveyard");
}

done("ROB-597: Necromancy -- as though it had flash, a cast when a sorcery couldn't have been remembered and sacrificed at the next cleanup step, and an enchantment that becomes an Aura on the creature it returned");
