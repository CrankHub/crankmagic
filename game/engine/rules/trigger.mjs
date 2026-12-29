/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* TRIGGERED ABILITIES: CR 603.
 *
 * `docs/engine/PLAN.md` §3.3, seventh row: "leaves-the-battlefield look-back (603.10), intervening
 * if".
 *
 * A TRIGGER DOES NOT RESOLVE WHERE IT HAPPENED (CR 603.3). It triggers, waits, and is put on the
 * stack the next time a player would receive priority. Running the effect at the moment of the
 * event is the tempting shortcut and it gets the whole game wrong quietly: the trigger cannot be
 * responded to, it happens before state-based actions rather than after, and two triggers from one
 * event resolve in the order the code noticed them rather than the order their controllers chose.
 *
 * APNAP (CR 603.3b). The ACTIVE player's triggers go on the stack first, then each other player's
 * in turn order. Because the stack is last-on-first-off, the active player's therefore resolve
 * LAST. That inversion is the classic error and it stays invisible until two triggers fight over
 * the same permanent.
 *
 * A PLAYER ORDERS THEIR OWN. Two of your triggers at once is a decision and it is yours, not a
 * timestamp the engine picks (CR 603.3b again).
 *
 * THE LOOK-BACK IS NOT SPECIAL MACHINERY (CR 603.10a, 603.6e). "Whenever this creature dies" has to
 * see the creature, and by the time the trigger is collected the creature is gone — a zone change
 * makes a new object, so it is not even the same object any more. Every rules module here takes its
 * `card` snapshot BEFORE applying a move, so the event already carries the object as it was. The
 * look-back falls out of the event envelope rather than needing a shadow copy of the board.
 *
 * WHAT A TRIGGER WATCHES IS THE ENGINE'S OWN EVENTS. A trigger condition is data over the same
 * `CommanderProbeEvent@1` records the journal writes, so phase 2's card script compiles to this
 * rather than to a private vocabulary that would need translating.
 *
 * A TRIGGER'S TARGETS ARE CHOSEN AS IT GOES ON THE STACK (CR 603.3d), by its controller, before anyone receives
 * priority (engine 2.4c). One with no legal target is removed from the stack, never put there to fizzle later. The
 * question is `trigger-targets`, one per trigger, lowest on the stack first, offering each legal way to aim it --
 * the same enumeration a cast is offered by (script/bind.mjs).
 *
 * "WHENEVER ANOTHER CREATURE ENTERS" (2.4c): `who: "another"` is any arrival but this permanent's own, `who: "any"`
 * any at all, and `filter` the selector the arrival must match ("a creature you control"), "you" being the
 * trigger's controller.
 *
 * DELAYED TRIGGERS (CR 603.7), created by a resolving effect: "at the beginning of the next end step" (M4 phase 3,
 * batch 13), "at the beginning of the next turn's upkeep", "at end of combat" and "at the beginning of the declare attackers
 * step on your next turn" (Train C, p6-combat), and on an event -- "when that creature dies this turn",
 * "whenever a creature dies this turn" (batch 17). Other moments ("when you next cast a creature spell") are not yet.
 *
 * STATE TRIGGERS (CR 603.8; Train C): "when this artifact has twenty or more charge counters on it, you win the game"
 * (Darksteel Reactor) -- a trigger on a state, not an event (`on: "state"`, its `state` a condition), read whenever what
 * triggers is read, and not again while it waits or is on the stack.
 *
 * THE GAME'S OWN TRIGGERS (CR 725.2; Train E): the monarch's two, which no card has -- INHERENT_TRIGGERS, below.
 */

import {conditionHolds, hasMostLife} from "../script/condition.mjs";
import {pushAbility, becameTarget, crimeCommitted, dilemmaFaced} from "./stack.mjs";
import {objectsAfterMove, cardsIn, usesThisTurn, recordUse, xOnStack, eventCard} from "../state/index.mjs";
import {playerStatics} from "./statics.mjs";
import {matchesSelector, matchesLastKnown, saysAnother} from "../script/filter.mjs";
import {abilitiesOf, abilitiesReader, characteristicsOf, controllerOf, deriving} from "./layers.mjs";
import {chosenFor, CHOSEN_COLOR_LETTER} from "../script/chosen.mjs";
import {COLORS} from "./mana.mjs";
import {targetChoices, targetName, isHostile, isChoosing, targetCandidates, countedChoice, modalScript, differentControllersProblem, shareProblem} from "../script/bind.mjs";

/* An ability lives where its card is (CR 113.6). A triggered ability of a permanent watches the
   game only while that permanent is on the battlefield, so an ability on a card in a graveyard is
   not watching anything — which is why a dead creature's "whenever a creature enters" stays quiet.
   Unless the ability says it works there: "at the beginning of your upkeep, you may return this card
   from your graveyard to your hand" (Squee, Goblin Nabob; `zone: "graveyard"`) moves its card out of
   the graveyard, so it functions there and only there (CR 113.6b, 113.6m). */
import {isRingBearer} from "../keywords/ring.mjs";
import {SPEED_MAX} from "../keywords/designations.mjs";
/* A total divided among a trigger's targets as it is put on the stack (Dragonlord Atarka; ROB-598, CR 603.3d, 601.2d). */
import {divisionAmong, divisionKept, divisionSpecs, divisionWords, divisionQuestion, divisionWrong} from "./division.mjs";
import {amountOf} from "../script/amount.mjs";

const WATCHING_ZONES = ["battlefield"];

/* Whether a player is the one a trigger asks about: "you" its controller, "opponent" anyone else, "any" anyone. */
const whoseIs = (rule, player, controller) => (rule === "you" ? player === controller : rule === "opponent" ? player !== controller : true);
/* Whether an object fits a "this" / "another" / "any" rule and a filter, read where it is now. */
function fits(state, id, condition, sourceId, controller) {
  if (id === null || id === undefined) return false;
  if (condition.who === "ring-bearer" && !isRingBearer(state, id, controller)) return false;
  if (condition.who === "self" && id !== sourceId) return false;
  if (condition.who === "another" && id === sourceId) return false;
  if (condition.filter && !(state.objects[id] && matchesSelector(condition.filter, state, id, {controller, source: sourceId}))) return false;
  return true;
}

/* The source of an activated ability (ROB-613), fitting a card selector: as it last existed when the activation's cost
   moved it (rules/actions.mjs keeps it on the stack entry), or as it is where it is. */
function activatedFrom(state, fields, selector, sourceId, controller) {
  const kept = state.stack.find((e) => e.stackId === fields.sa?.stackId)?.lastKnown;
  if (kept) return matchesLastKnown({what: "card", ...selector}, kept, {controller, source: sourceId});
  const id = fields.card?.cardId;
  return state.objects[id] !== undefined && matchesSelector({...selector, what: "card", zone: state.objects[id].zone}, state, id, {controller, source: sourceId});
}

/* A battle's protector (CR 310.9d): the player who blocks for it. */
const battleProtector = (state, id) => state.objects[id]?.protector;

/* "If that spell is a Lesson" (Toph), "if it's a permanent spell" (Nalfeshnee): the spell as it is now, kept with the
   trigger, so a condition about it can still be answered once it has left the stack -- countered in response -- as it
   last existed there (CR 608.2h; script/condition.mjs reads `was`). */
function spellWas(state, spell) {
  const object = state.objects[spell];
  if (!object) return {};
  return {was: {cardId: spell, types: [...(object.types ?? [])], subtypes: [...(object.subtypes ?? [])], supertypes: [...(object.supertypes ?? [])],
    controller: object.controller, token: object.token === true,
    /* The sources of the mana spent to cast it (CR 106.3): "if mana from a Treasure was spent to cast it" (Smaug). */
    ...(object.spentFrom ? {spentFrom: structuredClone(object.spentFrom)} : {})}};
}

/**
 * WHAT ENTERED THE BATTLEFIELD THIS TURN, AND UNDER WHOSE CONTROL: "the number of creatures that entered the battlefield
 * under your control this turn" (Kinbinding), "if another creature entered the battlefield under your control this turn"
 * (Wary Farmer). Each arrival is kept as its events are read for triggers -- once, as "whenever a creature you control
 * enters" reads it, and as it then is: under the control an effect put it under ("onto the battlefield under your
 * control"), an arrival still asking what it copies kept once it is told. Kept for its controller as what it was
 * (`matchesLastKnown` reads it), so one that has since left still counts; cleared as a turn begins (rules/turn.mjs).
 */
function recordArrivals(state, events) {
  for (const event of events ?? []) {
    const fields = event.data?.fields ?? {};
    if (event.kind !== "GameEventCardChangeZone" || fields.to?.zoneType !== "Battlefield" || fields.awaitingCopy === true) continue;
    const id = fields.enteredAs ?? fields.becomes ?? fields.card?.cardId;
    const object = state.objects[id];
    if (object?.zone !== "battlefield") continue;
    const now = characteristicsOf(state, id);
    if (!state.players[now.controller]) continue;
    /* Its colors too, as it entered (CR 105.2): a last known snapshot answers a filter's `colors` (script/filter.mjs). */
    (state.players[now.controller].enteredThisTurn ??= []).push({cardId: id, controller: now.controller, types: [...now.types],
      subtypes: [...(object.subtypes ?? [])], supertypes: [...(object.supertypes ?? [])], everyCreatureType: now.everyCreatureType === true, token: object.token === true,
      colors: [...(now.colors ?? [])]});
  }
}

/* "ONE OR MORE" AT ONCE (`batch`): once for everything one action did. And "whenever you put one or more counters on a creature
   you don't control" (Generous Patron), "... on a creature" (Rikku, Resourceful Guardian; CR 122.6) -- counters of any kind
   (`counter: "any"`, cards/index.mjs) -- once for each permanent for everything one action put on it, however many kinds
   (collectTriggers keys it by the permanent). */
const oneOrMore = (trigger) => trigger.batch === true || (trigger.on === "GameEventCardCounters" && trigger.counterAdded === true && trigger.counter === "any");

/* THE TURN A COUNTER WAS LAST PUT ON A PERMANENT (CR 122.6): "if a counter was put on Wakka this turn" (Wakka, Devoted
   Guardian; script/condition.mjs, counterPutThisTurn) -- any kind, by anyone, as it entered too. Kept on the permanent, so
   one that changes zones is a new object with none (CR 400.7). */
function recordCounters(state, events) {
  for (const event of events ?? []) {
    const fields = event.data?.fields ?? {};
    if (event.kind !== "GameEventCardCounters" || !((fields.newValue ?? 0) > (fields.oldValue ?? 0))) continue;
    const object = state.objects[fields.card?.cardId];
    if (object?.zone === "battlefield") object.counterPutTurn = state.turn;
  }
}

/* HOW MANY TIMES A PERMANENT HAS BECOME TAPPED THIS TURN (CR 701.26a): "if it's the first time that creature has become tapped
   this turn" (Captain America, Living Legend; script/condition.mjs, firstTappedThisTurn) -- by attacking, a {T} cost, a mana
   ability or an effect, each tap event the rules emit. Kept on the permanent, so one that changes zones is a new object with
   none (CR 400.7), and cleared as each turn begins (rules/turn.mjs). */
function recordTaps(state, events) {
  for (const event of events ?? []) {
    const fields = event.data?.fields ?? {};
    if (event.kind !== "GameEventCardTapped" || fields.tapped !== true) continue;
    /* One tapped for a cost that also sacrificed it (a Treasure) is gone already, and a new object (CR 400.7). */
    const object = state.objects[fields.card?.cardId];
    if (!object) continue;
    object.tapsThisTurn = (object.tapsThisTurn ?? 0) + 1;
  }
}

/**
 * WHAT A TRIGGER IS ABOUT, ONE ENTRY PER TRIGGERING (CR 603.2c). "Whenever a creature you control attacks" triggers once
 * for each creature that attacks, so an event can answer more than once; each answer says what it was about -- the spell
 * cast and its caster, the attacking creature and the player it attacks, the creature that dealt damage and the player
 * it was dealt to, the player who drew -- for "that player" and "that card" in what the ability does.
 */
function subjects(state, event, condition, sourceId, controller) {
  /* A merged creature dies once, but puts each physical card into its graveyard (CR 730.3). */
  const arrival = event.data?.fields;
  if (condition.intoGraveyard && event.kind === "GameEventCardChangeZone" && !arrival?.componentArrival && objectsAfterMove(state, arrival?.becomes).length > 1)
    return objectsAfterMove(state, arrival.becomes).flatMap(id => subjects(state,
      {...event, data: {...event.data, fields: {...arrival, becomes: id, componentArrival: true}}}, condition, sourceId, controller));
  /* "Deals combat damage to a player or planeswalker" (Grateful Apparition): damage dealt to a permanent is watched too. */
  /* And "whenever either of those creatures deals combat damage" (Tamiyo, Field Researcher; `to: "anything"`): damage dealt to
     any permanent as well, a creature's too -- about that permanent's controller. */
  const toAnything = condition.to === "anything";
  const toPermanent = (condition.planeswalkers === true || toAnything) && condition.on === "GameEventPlayerDamaged" && event.kind === "GameEventCardDamaged";
  /* "Deals combat damage to a player or battle" (Deeproot Wayfinder; rules wave RW-1, ROB-583; CR 510.1c, 310.6): damage dealt to
     a battle is watched too -- about its protector, the player it was attacked through (CR 310.9d). */
  const toBattle = condition.battles === true && condition.on === "GameEventPlayerDamaged" && event.kind === "GameEventCardDamaged"
    && state.objects[event.data?.fields?.card?.cardId] !== undefined && characteristicsOf(state, event.data.fields.card.cardId).types.includes("Battle");
  /* "Whenever you cast or copy an instant or sorcery spell" (magecraft; `orCopy`): a spell copied is watched too. */
  const copied = condition.orCopy === true && condition.on === "GameEventSpellAbilityCast" && event.kind === "GameEventSpellCopied";
  if (event.kind !== condition.on && !toPermanent && !toBattle && !copied) return [];
  const fields = event.data?.fields ?? {};
  if (condition.on === "GameEventMutates") return fits(state, fields.card?.cardId, condition, sourceId, controller)
    ? [{card: fields.card.cardId}] : [];
  /* A COPY OF A SPELL (CR 707.10): put on the stack by an effect, under that effect's controller's control -- the player who
     copied it, for "whenever you copy" (the magecraft rulings) -- once for each copy, about the copy as it is there and
     its controller ("that spell's mana value", CR 707.2). Never cast (CR 707.10), so nothing else a cast trigger asks
     (how many cast before it, from where) is asked of it. */
  if (copied) {
    const copier = fields.playerId, spell = fields.card?.cardId;
    if (!whoseIs(condition.caster ?? "you", copier, controller)) return [];
    if (condition.filter && !matchesSelector({...condition.filter, what: "spell"}, state, spell, {controller, source: sourceId})) return [];
    return [{card: spell, player: copier, ...spellWas(state, spell)}];
  }
  /* "Whenever you cast a noncreature spell" (CR 601.2i): the spell on the stack, and who cast it. */
  /* "Whenever you scry or surveil" (CR 701.22a, 701.25a): who did it. */
  if (condition.on === "GameEventScried") {
    const scrier = fields.player?.playerId;
    /* "Whenever you scry" (Arwen Undómiel): a scry, never a surveil (`kind`). */
    if (condition.kind !== undefined && fields.kind !== condition.kind) return [];
    return whoseIs(condition.scrier ?? "you", scrier, controller) ? [{player: scrier}] : [];
  }
  /* "Whenever this creature transforms into Ashling, Rimebound" (CR 701.27e): this permanent, the face it has just after. */
  if (condition.on === "GameEventCardTransformed") return fields.card?.cardId === sourceId && fields.to === condition.into ? [{card: sourceId}] : [];
  /* "When this Class becomes level 2" (CR 716.2a; wave 4c): this permanent's level made that level from a lower one (a Class
     with no level is level 1, 716.2d). */
  if (condition.on === "GameEventCardLevel") return fields.card?.cardId === sourceId && fields.newValue === condition.level && (fields.oldValue ?? 1) < condition.level ? [{card: sourceId}] : [];
  /* "Whenever you commit a crime" (CR 700.13): who did. */
  if (condition.on === "GameEventCrimeCommitted") {
    const criminal = fields.player?.playerId;
    return whoseIs(condition.criminal ?? "you", criminal, controller) ? [{player: criminal}] : [];
  }
  /* "Whenever you face a dilemma" (Melkotian Adjudicator; ROB-636, CR 700.2a): who chose the modes (rules/stack.mjs). */
  if (condition.on === "GameEventDilemmaFaced") {
    const chooser = fields.player?.playerId;
    return whoseIs(condition.chooser ?? "you", chooser, controller) ? [{player: chooser}] : [];
  }
  /* "Whenever a spell or ability you control counters a spell" (Baral, Chief of Compliance; CR 701.6a, 603.2): a spell --
     not an ability (CR 701.6b) -- countered by an effect of one `by` controls: only a counter names who countered it
     (effects/zones.mjs, counterSpell). A spell that resolves, one that can't be countered, and one that fails to resolve for
     want of a legal target (CR 608.2b) were not countered. */
  if (condition.on === "GameEventSpellResolved") {
    if (fields.kind !== "spell") return [];
    return whoseIs(condition.by ?? "you", fields.counteredBy, controller) ? [{}] : [];
  }
  /* "Whenever you proliferate" (CR 701.34a): who did. */
  if (condition.on === "GameEventProliferate") {
    const proliferator = fields.player?.playerId;
    return whoseIs(condition.proliferator ?? "you", proliferator, controller) ? [{player: proliferator}] : [];
  }
  /* "Whenever you activate a ninjutsu ability" (Satoru Umezawa; CR 702.49): an ability marked a ninjutsu one, activated by
     this ability's controller -- about the card and the player. */
  if (condition.on === "GameEventSpellAbilityCast" && condition.ninjutsuActivated) {
    if (fields.sa?.ninjutsu !== true || fields.si?.actor?.playerId !== controller) return [];
    return [{card: fields.card?.cardId, player: controller}];
  }
  /* "Whenever you activate a loyalty ability" (CR 606): an ability, not a spell, with a loyalty cost, by `activator`; the
     counters its cost removed at least `removedAtLeast`. */
  if (condition.on === "GameEventSpellAbilityCast" && condition.loyaltyActivated) {
    if (fields.sa?.isSpell !== false || !Number.isInteger(fields.sa?.loyalty)) return [];
    const activator = fields.si?.actor?.playerId;
    if (!whoseIs(condition.activator ?? "you", activator, controller)) return [];
    if (condition.removedAtLeast && -fields.sa.loyalty < condition.removedAtLeast) return [];
    return [{card: fields.card?.cardId, player: activator}];
  }
  /* "Whenever you activate an ability, if it isn't a mana ability" (Rings of Brighthearth), "whenever an ability of equipped
     creature is activated" (Illusionist's Bracers; CR 602.2, 605.3a): an ability, not a spell, put on the stack as it was
     activated -- a mana ability never is, and a copy is put there without being activated (CR 707.10c), so neither is seen.
     `of: "equipped"`: its source the creature this Equipment is attached to once the activation is done (CR 602.2i). About
     the ability by its stack id, for "copy that ability" (script/bind.mjs, `stack: "that"`). */
  if (condition.on === "GameEventSpellAbilityCast" && condition.abilityActivated) {
    if (fields.sa?.isSpell !== false) return [];
    const activator = fields.si?.actor?.playerId;
    if (!whoseIs(condition.activator ?? "you", activator, controller)) return [];
    if (condition.of === "equipped" && state.objects[sourceId]?.attachedTo !== fields.card?.cardId) return [];
    /* "An ability of a creature or land" (Runic Armasaur; rules wave RW-1, ROB-613; CR 602.2, 113.7a): its source as it was
       activated -- as it last existed when its cost moved it (a sacrifice, a cycled card discarded), else where it is now. */
    if (condition.source && !activatedFrom(state, fields, condition.source, sourceId, controller)) return [];
    return [{card: fields.card?.cardId, player: activator, stackId: fields.sa.stackId}];
  }
  if (condition.on === "GameEventSpellAbilityCast") {
    if (!fields.sa?.isSpell) return [];
    /* The spell is the stack entry's object: the card in hand became a new object as it moved to the stack (CR 400.7). */
    const caster = fields.si?.actor?.playerId;
    const spell = state.stack.find((e) => e.stackId === fields.sa?.stackId)?.objectId ?? fields.card?.cardId;
    if (!whoseIs(condition.caster ?? "you", caster, controller)) return [];
    if (condition.castFrom && fields.castFrom !== condition.castFrom) return [];
    /* "Casts a spell from anywhere other than their hand" (Aerial Extortionist): where it was cast from (rules/actions.mjs). */
    if (condition.notCastFrom && fields.castFrom === condition.notCastFrom) return [];
    /* "When you cast this spell" (CR 603.2, Emrakul, the Exigent Doom): this spell's own cast, and no other. */
    if (condition.who === "self" && spell !== sourceId) return [];
    /* "When you cast this spell while you control a creature" (Social Snub): `while` holds as it is cast, and is not asked
       again as it resolves -- a trigger condition, not an intervening "if" (CR 603.4). */
    if (!conditionHolds(state, condition.while, {controller, source: sourceId})) return [];
    /* "An instant or sorcery spell that targets a creature" (Rehearsed Debater): one of what it targets, chosen as it was
       cast (CR 601.2c) and so before it became cast (601.2i), fits `targets`. A player it targets fits a player selector
       alone: "a spell that targets an opponent" (Danitha, Spear of Agony; library load L4), `what: "player"`. */
    const aimed = () => (state.stack.find((e) => e.stackId === fields.sa?.stackId)?.targets ?? []).flat();
    const aimedAt = (t, selector) => (selector.what === "player" ? t?.kind === "player" : t?.kind === "object" && Boolean(state.objects[t.id]))
      && matchesSelector(selector, state, t.id, {controller, source: sourceId});
    const fitsCast = (one) => (!one.filter || (state.objects[spell] && matchesSelector({...one.filter, what: "spell"}, state, spell, {controller, source: sourceId})))
      && (!one.targets || aimed().some((t) => aimedAt(t, one.targets)))
      /* "That targets only Zada" (Zada, Hedron Grinder; card load 1128 W2-S05): one target at least, and every one of them it. */
      && (!one.targetsOnly || (aimed().length > 0 && aimed().every((t) => aimedAt(t, one.targetsOnly))));
    if (!fitsCast(condition)) return [];
    /* "Whenever you cast an Equipment spell or a spell that targets a creature you control" (Danitha, Sword of Hope): one of
       these, each a filter of the spell or of what it targets, or both. */
    if (condition.anyOf && !condition.anyOf.some(fitsCast)) return [];
    /* "Their first noncreature spell each turn": this is the first of the caster's spells this turn the filter fits. And
       "copy it for each other instant and sorcery spell you've cast before it this turn" (Thousand-Year Storm): how many
       of them came before this one, counted now, as it triggers -- a spell cast later, in response, did not. */
    /* "Whenever an opponent casts their second spell each turn" (Monologue Tax): the Nth, `nthThisTurn`. */
    if (condition.firstThisTurn || condition.nthThisTurn || condition.countBefore) {
      const {what: _ignored, ...shape} = condition.filter ?? {};
      const fitted = (state.players[caster]?.castThisTurn ?? []).filter((cast) => matchesLastKnown(shape, {...cast, controller: caster}, {controller}));
      if (condition.firstThisTurn && fitted.length !== 1) return [];
      if (condition.nthThisTurn && fitted.length !== condition.nthThisTurn) return [];
      if (condition.countBefore) return [{card: spell, player: caster, castBefore: Math.max(0, fitted.length - 1), ...spellWas(state, spell)}];
    }
    /* "When you cast this spell, you gain half X life and draw half X cards" (Hydroid Krasis; card load 1128 W2-S06; CR 107.3,
       603.2): its own cast, X the value chosen for it as it was cast (CR 601.2b), carried to the trigger -- a spell cast in
       response, or this one countered first, does not change it. */
    const own = condition.who === "self" ? {x: xOnStack(state, spell)} : {};
    /* "Gain control of THOSE permanents" (Dack Fayden's emblem; card load 1128 W2-S03; CR 601.2c): the objects the spell targets
       as it was cast, for `targets: "those targets"` (script/bind.mjs) -- kept where the trigger asks what it targets; gainControl
       takes only those still on the battlefield (effects/permanents.mjs). */
    const aimedObjects = () => [...new Set(aimed().filter((t) => t?.kind === "object").map((t) => t.id))];
    return [{card: spell, player: caster, ...spellWas(state, spell), ...own, ...(condition.targets ? {aimed: aimedObjects()} : {})}];
  }
  /* "WHENEVER THIS CREATURE BECOMES BLOCKED BY A CREATURE" (CR 509.3d): once for each creature that blocks it, about the
     blocker -- flanking's "by a creature without flanking" (CR 702.25a), the blocker as it is as blockers
     are declared (509.3f). `who` the attacker blocked, `filter` the blocker. */
  if (condition.on === "GameEventBlockersDeclared" && condition.blockedBy) {
    return (fields.blockers ?? []).filter((b) => fits(state, b.blocking?.cardId, {who: condition.who}, sourceId, controller)
      && (!condition.filter || (state.objects[b.card?.cardId] && matchesSelector({what: "permanent", ...condition.filter}, state, b.card.cardId, {controller, source: sourceId}))))
      .map((b) => ({card: b.card.cardId}));
  }
  /* BUSHIDO'S "WHENEVER THIS CREATURE BLOCKS OR BECOMES BLOCKED" (CR 702.45a; Hand of Honor): once as it is declared a
     blocker, however many it blocks (509.3a), or once as it becomes blocked, however many block it (509.3c) -- one
     declaration names it one way or the other, never both. About it. */
  if (condition.on === "GameEventBlockersDeclared" && condition.blocksOrBlocked) {
    const named = new Set((fields.blockers ?? []).flatMap((b) => [b.card?.cardId, b.blocking?.cardId]));
    return [...named].filter((id) => fits(state, id, {who: condition.who}, sourceId, controller)).map((card) => ({card}));
  }
  /* "Whenever a +1/+1 counter is put on this creature" (Fathom Mage): once for EACH counter put on it (`each`), counters it
     enters with too (CR 122.6; rules/entering.mjs, enteredWith) -- not once however many, as "one or more" is. */
  if (condition.on === "GameEventCardCounters" && condition.counterAdded && condition.each === true)
    return matches(state, event, condition, sourceId, controller) ? Array.from({length: Math.max(0, (fields.newValue ?? 0) - (fields.oldValue ?? 0))}, () => ({})) : [];
  /* "Whenever one or more +1/+1 counters are put on a creature you control, put that many growth counters on this
     enchantment" (Simic Ascendancy; CR 122.6): about the permanent they were put on, and how many were put on it this time
     -- "that many" (script/amount.mjs, `countersPut`). Counters put on two creatures at once are two events, and two
     triggerings. */
  if (condition.on === "GameEventCardCounters" && condition.counterAdded && condition.who === "any")
    return matches(state, event, condition, sourceId, controller) ? [{card: fields.card?.cardId, amount: (fields.newValue ?? 0) - (fields.oldValue ?? 0)}] : [];
  /* "Whenever this creature attacks", "whenever a creature you control attacks" (CR 508.1m): each attacker, and the
     player it attacks. */
  /* "Whenever you attack" ("attackers declared"): the attack as a whole, by whom, with how many, at whom. */
  /* An attack on a player, as the event says it: not on a planeswalker of theirs, nor on a battle they protect (CR 506.3,
     310.9) -- the protector is that attack's defending player (310.9d), but it is no attack on them. */
  const atPlayer = (a) => !a.defender?.planeswalker && !a.defender?.battle;
  if (condition.on === "GameEventAttackersDeclared" && condition.declared) {
    const attacker = fields.player?.playerId, attacks = fields.attackers ?? [];
    if (!attacks.length || !whoseIs(condition.attacker ?? "you", attacker, controller)) return [];
    /* "Attacks you with two or more creatures" (Trouble in Pairs; CR 506.3): the creatures attacking this ability's controller
       counted, never one attacking a planeswalker of theirs. */
    if (condition.atLeast && (condition.attacksYou ? attacks.filter((a) => a.defender?.playerId === controller && atPlayer(a)) : attacks).length < condition.atLeast) return [];
    /* "Whenever you attack with one or more non-Gnome creatures" (Anim Pakal): an attacker the filter fits. */
    if (condition.filter && !attacks.some((a) => fits(state, a.card?.cardId, {filter: condition.filter}, sourceId, controller))) return [];
    /* "Each player mills that many cards" (The Ur-Sphinx): the attackers the filter fits, as "those cards". */
    const those = condition.filter ? attacks.filter((a) => fits(state, a.card?.cardId, {filter: condition.filter}, sourceId, controller)).map((a) => a.card?.cardId) : null;
    /* Attacking a planeswalker of a player's is not attacking that player (CR 506.3): not "attacking you", and no player
       attacked for "that player". */
    if (condition.notAttacking === "you" && attacks.some((a) => a.defender?.playerId === controller && atPlayer(a))) return [];
    /* Each player attacked, "that player"; the attacking player is `attacker` ("that attacking player creates ..."). One of
       this ability's controller's opponents only, when it says so (CR 508.3e). */
    /* "Whenever you attack a player with one or more equipped creatures" (Akiri, Fearless Voyager; rules wave RW-1, ROB-603; CR
       508.3e): once for each player attacked by an attacker the filter fits -- not each player attacked, nor each attacker. */
    const fitting = those ? attacks.filter((a) => those.includes(a.card?.cardId)) : attacks;
    if (condition.eachDefender) return [...new Set(fitting.filter(atPlayer).map((a) => a.defender?.playerId))]
      .filter((player) => condition.defender !== "opponent" || player !== controller).map((player) => ({player, attacker}));
    return [{player: attacker, ...(those ? {cards: those} : {})}];
  }
  if (condition.on === "GameEventAttackersDeclared") {
    /* "Whenever a creature you control attacks alone" (Thoughtweft Imbuer; CR 506.5): it is the only creature declared as an
       attacker -- the event names every one declared, and one put onto the battlefield attacking never was (CR 508.4). */
    if (condition.alone && (fields.attackers ?? []).length !== 1) return [];
    /* "Whenever this creature attacks while saddled" (Bounding Felidar; CR 702.171b): asked as it attacks, and not again as
       it resolves -- a trigger condition, not an intervening "if" (CR 603.4). */
    if (condition.while !== undefined && !conditionHolds(state, condition.while, {controller, source: sourceId})) return [];
    const matched = (fields.attackers ?? []).filter((a) => fits(state, a.card?.cardId, condition, sourceId, controller))
      /* "Attacks for the first time each turn": its first attack this turn is this one (rules/combat.mjs counts them). */
      .filter((a) => !condition.firstTime || usesThisTurn(state, a.card?.cardId, "attacked") === 1)
      /* "Attack one of your opponents": the player attacked is not this ability's controller. A planeswalker of theirs only
         when it says "or a planeswalker they control" (`planeswalkers`, Frontier Warmonger; CR 506.3). */
      .filter((a) => condition.defender !== "opponent" || (a.defender?.playerId !== undefined && a.defender.playerId !== controller
        && !a.defender.battle && (!a.defender.planeswalker || condition.planeswalkers === true)))
      /* "Whenever a creature attacks you or a planeswalker you control" (Jace, Reality Sculptor): `defender` "you". */
      .filter((a) => condition.defender !== "you" || (a.defender?.playerId === controller && !a.defender.battle && (!a.defender.planeswalker || condition.planeswalkers === true)))
      /* "Attacks a player alone" (Jiang Yanggu, Alone; Yuriko): a player, not a planeswalker of theirs (CR 506.3). */
      .filter((a) => condition.defender !== "player" || (a.defender?.playerId !== undefined && atPlayer(a)))
      /* Dethrone's "attacks the player with the most life or tied for most life" (CR 702.105a; cards/index.mjs): that player, as
         it attacks -- a planeswalker of theirs is not them (CR 506.3). */
      .filter((a) => condition.defenderMostLife !== true || (a.defender?.playerId !== undefined && atPlayer(a) && hasMostLife(state, a.defender.playerId)));
    /* "Whenever a player attacks with three or more creatures" (Aurelia): the attack as a whole, counted -- one event
       declares every attacker (CR 508.1). */
    if (condition.atLeast && matched.length < condition.atLeast) return [];
    /* And its controller -- the attacking player (CR 508.1a): "it deals 1 damage to its controller" (Vengeful Ancestor), as
       it last was should it leave before the trigger resolves (CR 608.2h). And the planeswalker it attacks, when it attacks
       one (CR 506.3, 508.1b): "the player or planeswalker that creature is attacking" (Raid Bombardment; script/bind.mjs,
       `who: "attacked"`) -- `player` is then that planeswalker's controller, the defending player. */
    return matched.map((a) => ({card: a.card.cardId, player: a.defender?.playerId, controller: fields.player?.playerId,
      ...(a.defender?.planeswalker ? {planeswalker: a.defender.planeswalker.cardId} : {})}));
  }
  /* "Whenever this Vehicle blocks" (CR 509.3a): each creature declared as a blocker that fits, once however many it
     blocks; "blocks a creature" (`eachBlocked`, 509.3b), once for each attacker it blocks -- about the blocker, the attacker
     (`blocked`) and that attacker's controller (the attacking player). */
  if (condition.on === "GameEventBlockersDeclared") {
    const blocks = (fields.blockers ?? []).filter((b) => fits(state, b.card?.cardId, condition, sourceId, controller));
    const attacking = state.combat?.attackingPlayerId ?? state.activePlayer;
    /* "Blocks a creature with flying" (Skystinger; CR 509.3b): each attacker it blocks that `blocked` describes -- any, unsaid
       -- read as blockers are declared, "you" this ability's controller. */
    if (condition.eachBlocked) return blocks.filter((b) => matchesSelector({what: "permanent", ...(condition.blocked ?? {})}, state, b.blocking?.cardId, {controller, source: sourceId}))
      .map((b) => ({card: b.card.cardId, blocked: b.blocking?.cardId, player: attacking}));
    return [...new Set(blocks.map((b) => b.card.cardId))].map((card) => ({card, player: attacking}));
  }
  /* "When this creature becomes monstrous" (CR 701.37b): this permanent given that designation (effects/attributes.mjs). */
  /* "When you exert it" (Glorybringer; CR 701.43a): this permanent, exerted -- about it and the player who exerted it. */
  if (condition.on === "GameEventCardExerted") return fields.card?.cardId === sourceId ? [{card: sourceId, player: fields.player?.playerId}] : [];
  /* "Whenever this creature becomes saddled for the first time each turn" (Stubborn Burrowfiend; CR 702.171b): this Mount made
     saddled -- with `firstTime`, the first time this turn (the event's `time`, effects/permanents.mjs). */
  if (condition.on === "GameEventCardSaddled")
    return fields.card?.cardId === sourceId && (condition.firstTime !== true || fields.time === 1) ? [{card: sourceId}] : [];
  /* "Whenever this Equipment becomes unattached from a permanent" (Grafted Exoskeleton; CR 701.3d): this one moved off what it
     was attached to (`from`), about that permanent -- "sacrifice that permanent". Its own departure is read below, looking back. */
  if (condition.on === "GameEventCardAttachment" && condition.unattached)
    return fields.card?.cardId === sourceId && fields.from?.cardId !== undefined ? [{card: fields.from.cardId}] : [];
  if (condition.on === "GameEventCardAttribute") {
    if (fields.attribute !== condition.attribute || fields.value !== true) return [];
    if (condition.who === "self" && fields.card?.cardId !== sourceId) return [];
    return [{card: fields.card?.cardId}];
  }
  /* "Whenever this deals combat damage to a player", "whenever a creature you control deals combat damage to an
     opponent" (CR 510.2, 120.3): the source, and the player dealt the damage. */
  if (condition.on === "GameEventPlayerDamaged") {
    if (condition.combat && fields.combat !== true) return [];
    /* "Whenever a source you control deals noncombat damage to an opponent" (Niv-Mizzet, Visionary). */
    if (condition.noncombat && fields.combat === true) return [];
    /* "A source you control" -- a permanent or a spell: its controller as the damage was dealt. */
    if (condition.sourceYours && fields.source?.controller !== controller) return [];
    /* A planeswalker dealt it, still there as triggers are collected (before state-based actions): about its controller. */
    const damaged = toPermanent || toBattle ? fields.card?.cardId : undefined;
    if (toPermanent && !toAnything && !(state.objects[damaged] && characteristicsOf(state, damaged).types.includes("Planeswalker"))) return [];
    const to = toBattle ? battleProtector(state, damaged) : toPermanent ? state.objects[damaged]?.controller : fields.target?.playerId, source = fields.source?.cardId;
    if (condition.to === "opponent" && to === controller) return [];
    /* "Whenever a creature deals combat damage to you" (Strixhaven Stadium): this ability's controller, and no one else. */
    if (condition.to === "you" && to !== controller) return [];
    /* "... while you're the monarch" (Tamiyo, Upriser Crowned; CR 725): the monarch as the damage is dealt -- part of what
       triggers it, never an intervening "if" asked again as it resolves (CR 603.4 is an "if"'s). */
    if (condition.monarch === "you" && state.monarch !== controller) return [];
    if (!fits(state, source, condition, sourceId, controller)) return [];
    /* "Create that many Treasure tokens": the damage dealt (CR 120.3), with who dealt it and to whom. */
    return [{card: source, player: to, amount: fields.amount ?? 0}];
  }
  /* "Whenever a source deals damage to this creature" (Phyrexian Obliterator): about the source, its controller -- "that
     source's controller" -- and how much. */
  if (condition.on === "GameEventCardDamaged") {
    if (condition.to === "self" && fields.card?.cardId !== sourceId) return [];
    if (condition.combat && fields.combat !== true) return [];
    /* "Whenever THIS CREATURE deals combat damage to a creature" (Kaldra Compleat's grant; rules wave RW-1, ROB-610; CR 510.2,
       603.2): the damage's source is the ability's holder -- the equipped creature a granted ability is on, never the
       Equipment that gave it -- and the trigger is about the creature dealt it. */
    if (condition.dealtBy === "self" && fields.source?.cardId !== sourceId) return [];
    /* "Whenever a Dragon you control is dealt damage, it deals that much damage" (Wrathful Red Dragon), "this enchantment
       deals that much damage to that creature's controller" (Repercussion): about the creature dealt the damage, read as
       the damage is dealt (triggers are collected before state-based actions, so a creature dealt lethal damage is still
       there). */
    if (condition.to === "creature" || condition.to === "enchanted") {
      const damaged = fields.card?.cardId;
      if (!state.objects[damaged]) return [];
      if (condition.to === "enchanted" && state.objects[sourceId]?.attachedTo !== damaged) return [];
      if (condition.filter && !matchesSelector({what: "permanent", ...condition.filter}, state, damaged, {controller, source: sourceId})) return [];
      return [{card: damaged, player: state.objects[damaged].controller, amount: fields.amount ?? 0}];
    }
    return [{card: fields.source?.cardId, player: fields.source?.controller, amount: fields.amount ?? 0}];
  }
  /* "Whenever you sacrifice a permanent": the card it became, and who sacrificed it. */
  if (condition.on === "GameEventCardChangeZone" && condition.sacrificed) return matches(state, event, condition, sourceId, controller) ? [{card: fields.becomes, player: fields.sacrificer}] : [];
  /* "Whenever you cycle a card" (Escape Protocol) and "when you cycle this card" -- this card discarded to pay a cycling
     cost (CR 702.29c): the card it became in the graveyard, who cycled it, and the X paid for it. A card's own, from the
     zone it went to (collectTriggers). */
  if (condition.on === "GameEventCardChangeZone" && condition.cycled) {
    if (fields.cycled !== true) return [];
    const cycler = fields.from?.player?.playerId;
    if (!whoseIs(condition.cycler ?? "you", cycler, controller)) return [];
    const card = fields.becomes;
    if (condition.who === "self" && card !== sourceId) return [];
    return [{card, player: cycler, ...(fields.cycledX !== undefined ? {x: fields.cycledX} : {})}];
  }
  /* "Whenever you discard a card", "whenever an opponent discards a creature card" (CR 701.9): the card it became in the
     graveyard (a discard as a cost -- cycling, "discard a card:" -- is a discard too), and who discarded it. */
  if (condition.on === "GameEventCardChangeZone" && condition.discarded) {
    if (fields.discarded !== true) return [];
    const discarder = fields.from?.player?.playerId;
    if (!whoseIs(condition.discarder ?? "you", discarder, controller)) return [];
    const card = fields.becomes;
    /* "When you discard this card": this card, and no other. */
    if (condition.who === "self" && card !== sourceId) return [];
    /* Read where the card went: a graveyard, or exile instead (CR 701.9a: still a discard; Dauthi Voidwalker). */
    if (condition.filter && !(card !== undefined && state.objects[card] && matchesSelector({...condition.filter, what: "card", zone: state.objects[card].zone}, state, card, {controller, source: sourceId}))) return [];
    return [{card, player: discarder}];
  }
  /* Ward (CR 702.21a): this permanent became the target of a spell or ability an opponent controls -- about that player
     and the stack entry, which "counter it" counters (script/bind.mjs, `stack: "that"`). */
  /* "Whenever this creature becomes tapped" (CR 701.26a): each permanent tapped, what it is about -- the tap events the rules
     emit as an attacker, a {T} cost, a creature tapped to pay or crew, and an effect turn a permanent sideways. */
  if (condition.on === "GameEventCardTapped") {
    const id = fields.card?.cardId;
    /* "Whenever a permanent becomes untapped" (Mesmeric Orb; CR 701.26b): `untapped`, the untap events -- the untap step, an
       untap effect, a {Q} or untap cost (effects/resources.mjs untapOne, rules/actions.mjs). */
    /* "Whenever this creature saddles a Mount or crews a Vehicle" (Canyon Vaulter; ROB-636, CR 702.122d, 702.171c): tapped to pay
       a crew or saddle cost (rules/actions.mjs, `crewing`) -- about that Mount or Vehicle. */
    if (condition.crews === true) return fields.crewing?.cardId !== undefined && fits(state, id, condition, sourceId, controller) ? [{card: fields.crewing.cardId}] : [];
    return fields.tapped === (condition.untapped !== true) && fits(state, id, condition, sourceId, controller) ? [{card: id}] : [];
  }
  if (condition.on === "GameEventBecomesTarget") {
    /* "Whenever this creature becomes the target", and (batch 76) "whenever a Dragon you control becomes the target"
       (`who` another or any, `filter` what was targeted); "of a spell" (`spell`), not an ability. */
    if (!fits(state, fields.targetId, condition, sourceId, controller)) return [];
    if (condition.spell && fields.kind !== "spell") return [];
    const by = fields.by?.playerId;
    if (condition.by === "opponent" && (by === undefined || by === controller)) return [];
    return [{card: fields.targetId, player: by, stackId: fields.stackId}];
  }
  /* "Whenever you gain life" (CR 119.9): each gain its own event -- lifelink from two creatures at once is two -- about the
     player and how much. A loss, or no change, is not a gain. */
  if (condition.on === "GameEventPlayerLivesChanged") {
    const player = fields.player?.playerId, gained = (fields.newLives ?? 0) - (fields.oldLives ?? 0);
    /* "Whenever an opponent loses life" (batch 78): a loss, about the player and how much. */
    if (condition.loser !== undefined) return gained < 0 && whoseIs(condition.loser, player, controller) ? [{player, amount: -gained}] : [];
    if (!(gained > 0) || !whoseIs(condition.gainer ?? "you", player, controller)) return [];
    /* "Whenever you gain life for the first time each turn" (Vanguard Seraph): only that player's first gain of the turn --
       one before it, while this permanent was not there to see it, still counts (effects/resources.mjs). */
    if (condition.firstThisTurn && fields.firstGainThisTurn !== true) return [];
    return [{player, amount: gained}];
  }
  /* "Whenever a player taps a land for mana" (Manabarbs): what was tapped, and who tapped it. */
  if (condition.on === "GameEventManaPool") return tappedForMana(state, fields, condition, sourceId, controller) ? [{card: fields.source?.cardId, player: fields.player?.playerId}] : [];
  /* "Whenever you draw a card", "whenever an opponent draws a card" (CR 121.1): the drawer. */
  if (condition.on === "GameEventCardChangeZone" && condition.drawn) {
    if (fields.drawn !== true) return [];
    /* Faerie Mastermind: the second draw itself, even if several draws resolve together. */
    if (condition.nthThisTurn !== undefined && fields.drawNumber !== condition.nthThisTurn) return [];
    /* "Your first or second card each turn" (Lady Octopus, Inspired Inventor; rules wave RW-1, ROB-591): one of a set. */
    if (Array.isArray(condition.nthAmong) && !condition.nthAmong.includes(fields.drawNumber)) return [];
    /* "Except the first one they draw in each of their draw steps" (Orcish Bowmasters, wave 4b): not that one (state/index.mjs,
       recordDrawStepDraw) -- the step's own draw, or an effect's when that was skipped -- and every other. */
    if (condition.exceptFirstInDrawStep && fields.drawStepNumber === 1) return [];
    const drawer = fields.to?.player?.playerId;
    return whoseIs(condition.drawer ?? "you", drawer, controller) ? [{player: drawer}] : [];
  }
  if (!matches(state, event, condition, sourceId, controller)) return [];
  /* A step's beginning is about the player whose turn it is: "that player draws an additional card" (Howling Mine). */
  if (event.kind === "GameEventTurnPhase" && fields.playerTurn?.playerId !== undefined) return [{player: fields.playerTurn.playerId}];
  /* A zone change is about what the card became, when it went somewhere public (CR 400.7e): "whenever another creature
     you control dies, return that card to its owner's hand" returns the card in the graveyard. Onto the battlefield, it is
     about the player who controls it too: "whenever a creature an opponent controls enters, you may have that player lose
     1 life" (Suture Priest). */
  if (event.kind === "GameEventCardChangeZone" && fields.becomes !== undefined) {
    /* Into a graveyard, the player whose graveyard it is -- its owner's (CR 400.3): "whenever a card is put into an opponent's
       graveyard from anywhere, ... you may have that player lose 2 life" (Bloodchief Ascension). */
    const player = fields.to?.zoneType === "Battlefield" ? state.objects[fields.becomes]?.controller
      : fields.to?.zoneType === "Graveyard" ? state.objects[fields.becomes]?.owner : undefined;
    /* And where it came from, if from a library (Fblthp, the Lost: "if it entered from your library or was cast from your
       library"), kept with the trigger for when the permanent is gone before it resolves (CR 608.2h; script/condition.mjs). */
    const came = fields.to?.zoneType === "Battlefield" ? state.objects[fields.becomes]?.cameFrom : undefined;
    /* And, from the battlefield, its copiable values as it last existed when they were not its card's (rules/layers.mjs,
       lastKnown): "create a token that's a copy of that creature" (Hofri Ghostforge). */
    const copied = fields.from?.zoneType === "Battlefield" ? fields.leftBehind?.copiable : undefined;
    return [{card: fields.becomes, ...(!fields.componentArrival && fields.from?.zoneType === "Battlefield" && objectsAfterMove(state, fields.becomes).length > 1 ? {cards: objectsAfterMove(state, fields.becomes)} : {}), ...(Number.isInteger(player) ? {player} : {}), ...(came ? {cameFrom: {...came}} : {}), ...(copied ? {copiedAs: structuredClone(copied)} : {}),
      /* And the ability it was put onto the battlefield with, kept for when it is gone before the trigger resolves (Kodama of
         the East Tree; ROB-612; CR 603.4, 608.2h; script/condition.mjs, `enteredWithThisAbility`). */
      ...(fields.to?.zoneType === "Battlefield" && state.objects[fields.becomes]?.enteredWith ? {enteredWith: {...state.objects[fields.becomes].enteredWith}} : {}),
      ...leftAs(fields)}];
  }
  /* Gone from the battlefield to a hidden zone -- returned to its owner's hand, put on top of a library -- the card it became
     is nobody's to name (CR 400.7), but what left is still known as it last existed (CR 603.10a): "whenever a permanent you
     control leaves the battlefield, if it had counters on it, put those counters on target permanent you control"
     (Resourceful Defense) reads them from there. */
  if (event.kind === "GameEventCardChangeZone") return [{...leftAs(fields)}];
  return [{}];
}

/* WHAT LEFT THE BATTLEFIELD, AS IT LAST EXISTED THERE (CR 603.10a, 608.2h): "whenever a nontoken creature you control dies,
   if it had counters on it, create X ... where X is the number of counters it had on it" (Felisa, Fang of Silverquill),
   "return up to one other target creature card with lesser toughness" (Colfenor, the Last Yew). The card it became is a new
   object (CR 400.7) with no counters and none of its changes, so what the trigger is about carries the departure's snapshot
   (`lastKnown`) beside it, to its condition as it triggers and to its stack entry for when it resolves. */
const leftAs = (fields) => (fields.from?.zoneType === "Battlefield" && fields.leftBehind ? {lastKnown: fields.leftBehind} : {});

/** Whether an event matches a trigger condition. */
function matches(state, event, condition, sourceId, controller) {
  if (event.kind !== condition.on) return false;
  const fields = event.data?.fields ?? {};
  /* READ AHEAD'S SKIPPED CHAPTERS (CR 702.155a; The Elder Dragon War): a chapter numbered below the one its controller chose as
     it entered (rules/entering.mjs, `readAhead`) does not trigger. */
  if (Number.isInteger(condition.chapter) && (state.objects[sourceId]?.readAhead ?? 0) > condition.chapter) return false;

  if (condition.on === "GameEventCardChangeZone") {
    /* "When this creature exploits a creature" (CR 702.110; cards/index.mjs, `exploits`): a creature sacrificed for this
       creature's own exploit ability as it resolved (effects/asking.mjs, `exploitedBy`) -- another's, or its own, whose
       departure is read looking back (CR 603.10a; collectFrom). A sacrifice made any other way is not one. */
    /* "Whenever a creature you control exploits a nontoken creature" (Skull Skaab; ROB-636, CR 702.110a): any creature's exploit
       ability -- its sacrifice made by that ability's controller, the creature's, so this ability's controller's -- itself
       included, which looks back (CR 603.10a); the creature sacrificed as it last existed fitting `filter`. */
    if (condition.exploits && condition.by !== undefined) return fields.sacrificed === true && fields.exploitedBy !== undefined && whoseIs(condition.by, fields.sacrificer, controller)
      && (!condition.filter || matchesLastKnown(condition.filter, fields.leftBehind ?? {}, {controller, source: sourceId}));
    if (condition.exploits) return fields.sacrificed === true && fields.exploitedBy !== undefined && fields.exploitedBy === sourceId;
    /* A sacrifice (effects/zones.mjs sacrificeOne): by whom, and not this one if it says "another". Asked here, where a
       permanent's own departure is read too, so a creature destroyed does not trigger "whenever you sacrifice". */
    if (condition.sacrificed) {
      if (fields.sacrificed !== true || !whoseIs(condition.sacrificer ?? "you", fields.sacrificer, controller)) return false;
      if (condition.another && (fields.leftBehind?.cardId ?? fields.card?.cardId) === sourceId) return false;
    }
    /* A discard (CR 701.9a) the same way: "whenever you discard a card" does not see its own permanent die (Bag of Holding). */
    if (condition.discarded && fields.discarded !== true) return false;
    if (condition.from && fields.from?.zoneType !== condition.from) return false;
    if (condition.to && fields.to?.zoneType !== condition.to) return false;
    /* "Leave the battlefield without dying" (Dour Port-Mage; CR 700.4): anywhere but a graveyard -- a creature that would die
       and is exiled instead never died. */
    if (condition.notTo && fields.to?.zoneType === condition.notTo) return false;
    /* "Put into exile from your library and/or your graveyard" (Laelia; cards/index.mjs, exiledFrom): from one of those
       zones, a card of the owner it names -- the library or graveyard was its owner's (CR 400.3). */
    if (condition.fromZones) return condition.fromZones.includes(fields.from?.zoneType) && whoseIs(condition.owner ?? "you", fields.card?.owner, controller);
    /* "Put into your graveyard from anywhere" (Moonshadow): the card it became there, read where it now is -- a token is no
       card (CR 108.2b) -- in the graveyard of its owner (CR 400.3). */
    if (condition.intoGraveyard) {
      const card = fields.becomes !== undefined ? state.objects[fields.becomes] : undefined;
      if (!card || card.token || !whoseIs(condition.owner ?? "you", card.owner, controller)) return false;
      /* "From anywhere other than the battlefield" (Syr Konrad, the Grim): a hand, a library, the stack, exile -- not a death. */
      if (condition.notFrom && fields.from?.zoneType === condition.notFrom) return false;
      return !condition.filter || matchesSelector({...condition.filter, what: "card", zone: "graveyard"}, state, fields.becomes, {controller, source: sourceId});
    }
    /* "Whenever one or more cards leave your graveyard" (Garrison Excavator): the graveyard is its card's owner's. */
    /* "A creature card leaves your graveyard" (Syr Konrad, the Grim, wave 4b): what the card was there, looking back (CR
       603.10a) -- the move's snapshot of it (`wasCard`, effects/zones.mjs and rules/actions.mjs), or the card it became where
       everyone can see it (CR 400.7e: a commander put into the command zone). */
    if (condition.leftGraveyard && !condition.filter) return whoseIs(condition.owner ?? "you", fields.card?.owner, controller);
    if (condition.leftGraveyard) {
      if (!whoseIs(condition.owner ?? "you", fields.card?.owner, controller)) return false;
      const became = fields.becomes !== undefined ? state.objects[fields.becomes] : undefined;
      const was = fields.wasCard ?? (became ? {types: [...(became.types ?? [])], subtypes: [...(became.subtypes ?? [])], supertypes: [...(became.supertypes ?? [])]} : null);
      return Boolean(was) && matchesLastKnown(condition.filter, was, {controller, source: sourceId});
    }
    /* `self` means this permanent, compared against the card AS IT WAS — the event's snapshot, not
       the object, because for a death the object no longer exists. An arrival is the other way round:
       the card that moved was the one on the stack or in hand, and the permanent that arrived is a new
       object (CR 400.7), which the event names as `enteredAs`. */
    const moved = fields.enteredAs ?? fields.card?.cardId;
    if (condition.who === "self" && moved !== sourceId) return false;
    if (condition.who === "another" && moved === sourceId) return false;
    /* "When this land enters untapped": as it entered (the event says so), not as it is now. */
    if (condition.untapped && fields.enteredTapped === true) return false;
    /* "Enters under an opponent's control without being played" (Deep Gnome Terramancer; CR 305.1): the arrival was a land
       play (rules/actions.mjs stamps it), or was not. */
    if (condition.played !== undefined && (fields.played === true) !== condition.played) return false;
    /* What arrived must match (`filter`), read where it now is; "you" is this trigger's controller. What LEFT the
       battlefield ("another creature you control dies") is read as it last existed (CR 603.10a). */
    if (condition.filter) {
      const departed = fields.from?.zoneType === "Battlefield" ? fields.leftBehind : null;
      const fits = departed ? matchesLastKnown(condition.filter, departed, {controller, source: sourceId})
        : state.objects[moved] && matchesSelector(condition.filter, state, moved, {controller, source: sourceId});
      if (!fits) return false;
    }
    return true;
  }

  /* A SAGA'S CHAPTER (CR 714.2c): "when one or more lore counters are put onto this Saga, if the number of lore counters
     on it was less than N and became at least N" -- its own counters of the kind, from below N to N or more. */
  /* "Whenever one or more +1/+1 counters are put on this" (cards/index.mjs, `counter added`): more of them than before. */
  /* "On a creature you control" (Simic Ascendancy; `who: "any"`): the permanent they were put on, as `filter` describes it
     now -- "you" this ability's controller. */
  /* "Whenever YOU put ..." (Exemplar of Light; `putBy`): put by this ability's controller, as the event says who did. */
  /* "One or more counters" of any kind (`counter: "any"`; Generous Patron, Rikku, Resourceful Guardian). */
  if (condition.on === "GameEventCardCounters" && condition.counterAdded)
    return (condition.who === "any" ? fits(state, fields.card?.cardId, condition, sourceId, controller) : fields.card?.cardId === sourceId)
      && (condition.counter === "any" || fields.type === condition.counter) && (fields.newValue ?? 0) > (fields.oldValue ?? 0)
      && (condition.putBy !== "you" || fields.by === controller);
  if (condition.on === "GameEventCardCounters")
    return fields.card?.cardId === sourceId && fields.type === condition.counter && (fields.oldValue ?? 0) < condition.reaches && (fields.newValue ?? 0) >= condition.reaches;

  if (condition.on === "GameEventTurnPhase") {
    if (condition.phase && fields.phase !== condition.phase) return false;
    if (condition.yourTurn && fields.playerTurn?.playerId !== controller) return false;
    return true;
  }

  return true;
}

/* CR 603.4, the intervening "if": checked when the ability WOULD trigger, and again on resolution.
   An ability whose condition is false when the event happens does not trigger at all — it is not
   put on the stack and then removed, it never goes on. */
/* An intervening "if" (CR 603.4) is asked as the event happens -- here -- and again as the ability resolves (stack.mjs).
   The grammar is script/condition.mjs's. */

/**
 * Find every ability that triggers on these events and queue it (CR 603.2).
 *
 * Nothing goes on the stack here. `openTriggers` does that at the next priority, which is the rule.
 *
 * @param {Array} events  what just happened, as the rules modules returned it
 */
/* "THAT ABILITY TRIGGERS AN ADDITIONAL TIME" (Panharmonicon, Teysa Karlov, Annie Joins Up; CR 603.2d): one more for
   each `triggers-again` static of the trigger's controller whose `affects` names the ability's source -- a permanent, or
   one that has just left the battlefield, read as it last was (Teysa's own "when this dies") -- and whose `cause`, when
   it says one, is the event that triggered it. */
function triggersAgain(state, event, controller, sourceId, lastSeen = null, departed = [], later = null) {
  let times = 0;
  /* And one that left the battlefield in this same action, looking back (CR 603.10a): Teysa dying with the others still
     doubles what their deaths trigger (her ruling). Only for a departure; an arrival does not look back. */
  const leaving = event.kind === "GameEventCardChangeZone" && event.data?.fields?.from?.zoneType === "Battlefield";
  const lookBack = leaving ? departed.filter((gone) => gone?.controller === controller)
    .flatMap((gone) => (gone.abilities ?? []).filter((a) => a.kind === "static" && a.rule === "triggers-again").map((ability) => ({ability, source: gone.cardId}))) : [];
  for (const {ability, source: holder} of [...playerStatics(state, "triggers-again", controller), ...lookBack]) {
    /* A static that came after this departure was not there to do it (cameAfter; CR 603.10a). */
    if (later?.has(holder)) continue;
    const context = {controller, source: holder};
    /* "Mardu -- If a creature attacking causes a triggered ability ... to trigger" (Windcrag Siege): its condition. */
    if (!conditionHolds(state, ability.condition, context)) continue;
    let theirs = false;
    /* A key last known information does not keep (filter.mjs) is not a match. */
    try { theirs = lastSeen ? matchesLastKnown(ability.affects, lastSeen, context) : matchesSelector(ability.affects, state, sourceId, context); } catch { theirs = false; }
    if (!theirs) continue;
    if (ability.cause && !causedBy(state, event, ability.cause, context, departed)) continue;
    times += 1;
  }
  return times;
}
/* "Permanents entering don't cause abilities of permanents your opponents control to trigger" (Elesh Norn, Mother of Machines),
   for a permanent that entered and is gone again in the same action: as it last existed (CR 603.10a). */
/* "CREATURES entering don't cause abilities to trigger" (Tocatli Honor Guard; ROB-636, CR 603.2, 603.6d): `entering`, what must
   have entered for the static to stop it -- read where it now is, or, gone again, as it last existed (CR 603.10a). Without it,
   any permanent (Elesh Norn). */
const enteringFits = (state, a, arrived, gone, context) => a.entering === undefined
  || (gone ? matchesLastKnown(a.entering, gone, context) : state.objects[arrived]?.zone === "battlefield" && matchesSelector({what: "permanent", ...a.entering}, state, arrived, context));
const enteringSuppressedGone = (state, gone) => state.zones.battlefield.some((holderId) => abilitiesOf(state, holderId).some((a) => a.kind === "static" && a.rule === "entering-doesnt-trigger"
  && enteringFits(state, a, gone.cardId, gone, {controller: state.objects[holderId].controller, source: holderId})
  && matchesLastKnown(a.affects ?? {}, gone, {controller: state.objects[holderId].controller, source: holderId})));
/* An arrival that a static stops from triggering this permanent's abilities (Elesh Norn: abilities of permanents its `affects`
   names; Tocatli Honor Guard: what entered the creature its `entering` names), while the static's condition holds. */
const enteringSuppressed = (state, id, arrived) => state.zones.battlefield.some((holderId) => abilitiesOf(state, holderId).some((a) => {
  if (a.kind !== "static" || a.rule !== "entering-doesnt-trigger") return false;
  const context = {controller: controllerOf(state, holderId), source: holderId};
  return conditionHolds(state, a.condition, context) && matchesSelector(a.affects ?? {what: "permanent"}, state, id, context) && enteringFits(state, a, arrived, null, context);
}));
/* The event a trigger triggered on, as a `triggers-again` names it: something entering (what arrived, where it is now),
   dying (as it last was), or attacking. */
/* "If a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability ... to trigger"
   (Gandalf the White; CR 603.2d, 603.6a, 603.10a): "enters or leaves", the arrival as it now is, or a departure to anywhere
   as it last existed on the battlefield -- only a move from the battlefield keeps that (effects/zones.mjs, `leftBehind`). */
function causedBy(state, event, cause, context, departed = []) {
  const fields = event.data?.fields ?? {};
  if (cause.event === "enters or leaves") return causedBy(state, event, {...cause, event: "enters"}, context) || matchesLastKnown(cause.filter ?? {}, fields.leftBehind, context);
  if (cause.event === "enters") {
    const arrived = fields.enteredAs ?? fields.card?.cardId;
    if (event.kind !== "GameEventCardChangeZone" || fields.to?.zoneType !== "Battlefield") return false;
    if (state.objects[arrived]?.zone === "battlefield") return matchesSelector({what: "permanent", ...(cause.filter ?? {})}, state, arrived, context);
    /* Entered and gone again in the same action (Lae'zel's Acrobatics): what entered, as it last existed (CR 603.10a). */
    const gone = departed.find((g) => g?.cardId === arrived);
    return Boolean(gone) && matchesLastKnown(cause.filter ?? {}, gone, context);
  }
  if (cause.event === "dies") return event.kind === "GameEventCardChangeZone" && fields.from?.zoneType === "Battlefield" && fields.to?.zoneType === "Graveyard"
    && Boolean(fields.leftBehind) && matchesLastKnown(cause.filter ?? {}, fields.leftBehind, context);
  if (cause.event === "attacks") return event.kind === "GameEventAttackersDeclared" && (fields.attackers ?? []).length > 0;
  /* "If you casting or copying an instant or sorcery spell causes a triggered ability of a permanent you control to trigger"
     (Veyran, Voice of Duality; CR 603.2d, 601.2i, 707.10): a spell this static's controller cast, or a copy of one they put on
     the stack (the copy's controller, the magecraft rulings), the spell as it is there that `filter` describes. An ability
     activated is no spell there, and no spell the selector finds. */
  if (cause.event === "cast or copy") {
    const cast = event.kind === "GameEventSpellAbilityCast";
    if (!cast && event.kind !== "GameEventSpellCopied") return false;
    if ((cast ? fields.si?.actor?.playerId : fields.playerId) !== context.controller) return false;
    const spell = cast ? state.stack.find((e) => e.stackId === fields.sa?.stackId)?.objectId ?? fields.card?.cardId : fields.card?.cardId;
    return Boolean(state.objects[spell]) && matchesSelector({...(cause.filter ?? {}), what: "spell"}, state, spell, context);
  }
  /* "If you gaining life causes a triggered ability of a permanent you control to trigger" (Dr. Beverly Crusher; CR 603.2d,
     119.9): a gain of this static's controller's own -- each gain its own event, a loss or another player's gain none. Her
     own "whenever you gain life" triggers an additional time too. */
  if (cause.event === "gains life") return event.kind === "GameEventPlayerLivesChanged" && fields.player?.playerId === context.controller
    && (fields.newLives ?? 0) - (fields.oldLives ?? 0) > 0;
  return false;
}

/* TAPPED FOR MANA (CR 605.1b): a mana ability whose cost tapped its source -- by whom (`tapper`), what (`filter`, `self`,
   `enchanted`, the permanent this Aura enchants), and what it made (`produced`, "a permanent for {C}"). */
function tappedForMana(state, fields, condition, sourceId, controller) {
  if (fields.tapped !== true) return false;
  if (!whoseIs(condition.tapper ?? "you", fields.player?.playerId, controller)) return false;
  const tapped = fields.source?.cardId;
  if (condition.self && tapped !== sourceId) return false;
  if (condition.enchanted && state.objects[sourceId]?.attachedTo !== tapped) return false;
  if (condition.produced && !((fields.produced ?? {})[condition.produced] > 0)) return false;
  if (condition.filter && !(state.objects[tapped] && matchesSelector({what: "permanent", ...condition.filter}, state, tapped, {controller, source: sourceId}))) return false;
  return true;
}

/**
 * THE TRIGGERED MANA ABILITIES THIS MANA EVENT TRIGGERS (CR 605.1b): not put on the stack -- the caller adds what each
 * makes at once, to the player who tapped (its controller, for "its controller adds"). "One mana of any type that land
 * produced": one of what it made.
 */
export function manaTriggered(state, event, picks = []) {
  /* It only reads: every object it derives, derived once (rules/layers.mjs, deriving) -- asked at each source tapped (ROB-688). */
  return deriving(state, () => manaMade(state, event, picks));
}
function manaMade(state, event, picks) {
  const fields = event?.data?.fields ?? {};
  const made = [], pending = [...picks];
  /* Its triggered mana abilities as they are after layer 6 (CR 613.1f): Ultima made an Elk by Oko adds no {C}. */
  const held = abilitiesReader(state);
  for (const id of state.zones.battlefield) {
    const holder = state.objects[id];
    for (const ability of held(id)) {
      const mana = ability.kind === "triggered" ? ability.trigger?.manaAbility : null;
      if (!mana || !tappedForMana(state, fields, ability.trigger, id, holder.controller)) continue;
      const kinds = Object.keys(fields.produced ?? {}).filter((k) => fields.produced[k] > 0);
      /* "Choose one type that was produced and add one mana of that type" (Heartbeat of Spring's ruling, CR 106.1, 605.1b): with
         more than one type produced the tapping player says which, one pick for each such ability, in the order they are read --
         the pick the activation was offered with (manaPickable); with one type, no pick. */
      let kind = kinds[0];
      if (mana.produced && kinds.length > 1) {
        kind = pending.shift();
        if (!kinds.includes(kind)) throw new Error(`Choose which of the types that land produced (${kinds.join(", ")}) to add one more of`);
      }
      /* "An additional one mana of any color" (Fertile Ground; CR 106.1a, 605.1b): its color the tapping player's pick, made as
         they tap, among the five -- one pick for each such ability, in the order they are read (manaPicks). */
      if (mana.anyColor === true) {
        kind = pending.shift();
        if (!COLORS.includes(kind)) throw new Error(`Choose the color of the one mana ${holder.card} adds (${COLORS.join(", ")})`);
      }
      /* "An additional one mana of the chosen color" (Utopia Sprawl): the color its permanent chose as it entered; none
         chosen, none. */
      const chosen = mana.chosenColor === true ? CHOSEN_COLOR_LETTER[holder.chosen] : undefined;
      const adds = mana.produced || mana.anyColor === true ? (kind ? {[kind]: 1} : null) : mana.chosenColor === true ? (chosen ? {[chosen]: 1} : null) : mana.mana;
      if (adds) made.push({player: fields.player?.playerId, mana: adds, source: id});
    }
  }
  /* And a DELAYED triggered mana ability (CR 603.7, 605.1b): "until end of turn, whenever you tap a Mountain for mana, add an
     additional {R}" (Molten Tide) -- made by a resolving spell, its controller's, while it lasts. A mana ability is
     activated after whatever made it, so nothing it sees came first (CR 603.7a). */
  for (const d of state.delayedTriggers ?? []) {
    const mana = d.on?.manaAbility;
    if (!mana || !tappedForMana(state, fields, d.on, d.source, d.controller)) continue;
    /* Its controller's -- or, "that player adds", the player who tapped: "until end of turn, whenever a player taps an Island
       for mana, that player adds an additional {U}" (High Tide; cards/index.mjs, `toTapper`). */
    made.push({player: mana.toTapper === true ? fields.player?.playerId ?? d.controller : d.controller, mana: {...mana.mana}, source: d.source});
  }
  return made;
}

/**
 * THE PICKS THE TRIGGERED MANA ABILITIES OF A TAP ASK THE TAPPING PLAYER FOR (CR 605.1b), each a list of its options, in the order
 * manaTriggered reads them: one for each that adds one mana "of any type that land produced", when more than one type was
 * produced (those types), and one for each that adds one mana "of any color" (Fertile Ground; the five). `event`: what the tap
 * would say, `{data: {fields: {player, source, produced, tapped}}}`. Empty when the tap asks for none.
 */
export function manaPicks(state, event, watchers = manaWatchers(state)) {
  const fields = event?.data?.fields ?? {};
  const kinds = Object.keys(fields.produced ?? {}).filter((k) => fields.produced[k] > 0);
  const picks = [];
  for (const {id, ability} of watchers) {
    const mana = ability.trigger.manaAbility;
    if (!tappedForMana(state, fields, ability.trigger, id, state.objects[id].controller)) continue;
    if (mana.produced && kinds.length > 1) picks.push(kinds);
    else if (mana.anyColor === true) picks.push([...COLORS]);
  }
  return picks;
}

/* The triggered mana abilities on the battlefield that may ask a tap for a pick (manaPicks): "of any type that land produced"
   and "of any color", each `{id, ability}`. Read once for all of a player's mana offers -- usually there are none, and then no
   tap asks anything. */
export function manaWatchers(state) {
  /* None can be held unless one is a permanent's own -- a copy's own too, its copied abilities (CR 707.2): read what each
     holds only then, since that derives every permanent. No card gives one (`addAbilities` gives mana and activated
     abilities, Ultima's and Thranduil's); a card that gives a triggered mana ability is read here too. */
  const watches = (ability) => ability?.kind === "triggered" && Boolean(ability.trigger?.manaAbility?.produced || ability.trigger?.manaAbility?.anyColor === true);
  if (!state.zones.battlefield.some((id) => (state.objects[id].abilities ?? []).some(watches))) return [];
  const held = abilitiesReader(state);
  const watchers = [];
  for (const id of state.zones.battlefield)
    for (const ability of held(id)) {
      const mana = ability.kind === "triggered" ? ability.trigger?.manaAbility : null;
      if (mana && (mana.produced || mana.anyColor === true)) watchers.push({id, ability});
    }
  return watchers;
}

/**
 * THE GAME'S OWN TRIGGERED ABILITIES (CR 725.2): the two that come with being the monarch. They have no source -- an
 * exception to CR 113.8 -- and are controlled by the player who was the monarch as they triggered. So each is written as a
 * card's trigger is (`trigger`, the condition `subjects` reads; `effects`, the script it carries to the stack), and the
 * game, not a permanent, says whose it is: nobody's until a player becomes the monarch (CR 725.1), then the monarch's. On
 * the stack it waits, is responded to and resolves as any trigger does (putOnStack), named for the designation; one whose
 * controller has left the game never goes there (CR 800.4d; openTriggers).
 *   - "At the beginning of the monarch's end step, that player draws a card": the monarch's own end step.
 *   - "Whenever a creature deals combat damage to the monarch, its controller becomes the monarch": once for each creature
 *     that does -- trample's damage too, combat damage all the same (CR 702.19b) -- about it and its controller as it dealt
 *     the damage: "its controller" is read as it resolves, or as it last was (script/bind.mjs, "that card's controller"; CR
 *     608.2h). Combat damage is only ever a creature's (CR 510.1).
 */
export const INHERENT_TRIGGERS = Object.freeze([
  {abilityId: "monarch-end-step", text: "At the beginning of the monarch's end step, that player draws a card.",
    trigger: {on: "GameEventTurnPhase", phase: "END_OF_TURN", yourTurn: true}, effects: [{effect: "draw", count: 1}]},
  {abilityId: "monarch-combat-damage", text: "Whenever a creature deals combat damage to the monarch, its controller becomes the monarch.",
    trigger: {on: "GameEventPlayerDamaged", who: "any", to: "you", combat: true}, effects: [{effect: "becomeMonarch", who: "that card's controller"}]},
].map((ability) => Object.freeze(ability)));
/** What a trigger with no source is shown as: the designation it comes with. */
export const MONARCH_NAME = "The monarch";

/* The game's own triggers this event triggers, waiting with the rest: the monarch's -- with no monarch, nobody's turn and
   nobody dealt damage is the monarch's, and nothing triggers. */
function inherentTriggers(state, event) {
  const dealer = event.data?.fields?.source?.controller;
  for (const ability of INHERENT_TRIGGERS) for (const about of subjects(state, event, ability.trigger, null, state.monarch)) {
    state.pendingTriggers.push({abilityId: ability.abilityId, text: ability.text, controller: state.monarch, source: {cardId: null, name: MONARCH_NAME},
      cause: null, optional: false, inherent: true, about: {...about, ...(Number.isInteger(dealer) ? {controller: dealer} : {})},
      script: {targets: [], effects: structuredClone(ability.effects)}});
  }
  speedTrigger(state, event);
}

/* SPEED'S RISE (CR 702.179; Perilous Snare, ROB-636): the game's own triggered ability of a player who has speed (keywords/
   designations.mjs) -- "whenever one or more opponents lose life during your turn, if your speed is less than 4, your speed
   increases by 1. This ability triggers only once each turn." No source, as the monarch's (CR 113.8's exception); controlled
   by the player whose turn it is, about the opponent who lost life. The "if" is asked as the life is lost (CR 603.4) and the
   rise stops at 4 as it resolves (script/effects/resources.mjs, increaseSpeed). Once it has triggered this turn
   (`speedTriggered`, the turn's number) it does not again, whether or not it then resolved. */
export const SPEED_TEXT = "Whenever one or more opponents lose life during your turn, if your speed is less than 4, your speed increases by 1. This ability triggers only once each turn.";
function speedTrigger(state, event) {
  if (event.kind !== "GameEventPlayerLivesChanged") return;
  const fields = event.data?.fields ?? {}, racer = state.players[state.activePlayer], loser = fields.player?.playerId;
  if (!racer || racer.lost || !Number.isInteger(racer.speed) || racer.speed >= SPEED_MAX || racer.speedTriggered === state.turn) return;
  if (!((fields.newLives ?? 0) < (fields.oldLives ?? 0)) || !Number.isInteger(loser) || !whoseIs("opponent", loser, racer.id)) return;
  racer.speedTriggered = state.turn;
  state.pendingTriggers.push({abilityId: "speed", text: SPEED_TEXT, controller: racer.id, source: {cardId: null, name: "Speed"},
    cause: null, optional: false, inherent: true, about: {player: loser}, script: {targets: [], effects: [{effect: "increaseSpeed"}]}});
}

export function collectTriggers(state, events) {
  if (!state.pendingTriggers) state.pendingTriggers = [];
  recordArrivals(state, events);
  recordCounters(state, events);
  recordTaps(state, events);
  /* ONE LOOK AT THE BOARD (ROB-574): from here on this only reads the game's objects -- what it writes is the triggers waiting
     (pendingTriggers), the delayed ones used up, what a trigger is about, and a trigger's own once-a-turn and once-ever marks
     (`trigger:` uses, triggeredOnce), none of which a derivation reads -- so every object is derived once for all of it
     (rules/layers.mjs, deriving). Each permanent's abilities, a condition, a trigger's subjects each opened a question of its
     own, and each derived the board again: a tenth of a game's CPU. */
  return deriving(state, () => collectFrom(state, events));
}

/* THE PERMANENTS THAT WERE NOT THERE BEFORE THIS CARD LEFT A GRAVEYARD (ROB-731; playtest round 2, R6: Spirit of Resilience and
   Kirol, History Buff each triggered on their own return). "Abilities that trigger when a card leaves a graveyard" look back
   in time, "using the existence of those abilities ... immediately prior to the event" (CR 603.10, 603.10a), and a permanent's
   ability functions only on the battlefield (CR 113.6). So the one this card became, and each that entered at the same time
   (`enteredWith`, effects/zones.mjs, moveOne -- said of the later arrivals, read both ways), had no such ability then. One that
   entered before it, in an earlier instruction, did. */
function notThereBefore(events, event) {
  const fields = event.data?.fields;
  if (event.kind !== "GameEventCardChangeZone" || fields?.from?.zoneType !== "Graveyard") return null;
  const own = fields.enteredAs;
  if (own === undefined) return null;
  return new Set([own, ...(fields.enteredWith ?? []),
    ...events.filter((e) => e.kind === "GameEventCardChangeZone" && (e.data?.fields?.enteredWith ?? []).includes(own)).map((e) => e.data.fields.enteredAs)]);
}

/* THE PERMANENTS THAT CAME AFTER THIS ONE LEFT THE BATTLEFIELD (ROB-761: Victimize sacrificed a token and then returned Blood
   Artist, which triggered on the token's death). One action's events are read together once it is done, against the board as it
   then is, and an ability that triggers when something leaves the battlefield uses "the existence of those abilities ...
   immediately prior to the event" (CR 603.10a): one whose arrival these events tell after the departure had none then, nor made
   another trigger again (triggersAgain). What left in the same event was there before it (`departed`), and has not arrived since.
   Read by a match launched with `leavesLookBack` (state/index.mjs); null when nothing came after. */
const arrivalOf = (event) => (event.kind === "GameEventCardChangeZone" && event.data?.fields?.to?.zoneType === "Battlefield"
  ? event.data.fields.enteredAs ?? event.data.fields.becomes ?? event.data.fields.card?.cardId : undefined);
function cameAfter(state, events, event) {
  if (state.leavesLookBack !== true || event.kind !== "GameEventCardChangeZone" || event.data?.fields?.from?.zoneType !== "Battlefield") return null;
  const later = events.slice(events.indexOf(event) + 1).map(arrivalOf).filter((id) => id !== undefined);
  return later.length ? new Set(later) : null;
}

function collectFrom(state, events) {
  /* Triggers that trigger again (triggersAgain): copied once this action is read, so a "one or more" trigger is copied
     with everything it came to be about. */
  const again = [];
  /* EVERYTHING THAT LEFT THE BATTLEFIELD IN THIS ONE ACTION, looking back (CR 603.10a): a board wipe kills Blood Artist
     with the rest, and it sees every one of them die, its own death included. One action's events are read as one
     moment -- a wipe, a round of state-based actions; an effect that destroys one thing and then another in a single
     resolution is read the same way. */
  const departed = (events ?? []).filter((e) => e.kind === "GameEventCardChangeZone" && e.data?.fields?.from?.zoneType === "Battlefield" && e.data.fields.leftBehind)
    .map((e) => e.data.fields.leftBehind);
  /* EVOLVE'S ARRIVAL, GONE BEFORE IT RESOLVES (CR 702.100a): the evolve trigger waiting on it, here or on the stack, compares
     it as it last existed on the battlefield (CR 608.2h; script/condition.mjs, `evolves`). */
  for (const gone of departed) for (const waiting of [...state.stack, ...(state.pendingTriggers ?? [])])
    if (waiting.about?.card === gone.cardId && waiting.script?.condition?.evolves === true) waiting.about.lastKnown = {power: gone.power, toughness: gone.toughness};
    /* And any other trigger about a permanent that has left the battlefield before it resolves: "Arni gets +X/+0, where X is
       that creature's power" reads it as it last existed there (CR 608.2h; script/amount.mjs). */
    else if (waiting.about?.card === gone.cardId) waiting.about.lastKnown = gone;
  /* "WHENEVER ONE OR MORE other creatures die" (`batch`): everything this action did is one event for it (CR 603.2c), so it
     triggers once, about all of them (`about.cards`: "for each of them"). One entry per source and ability, per action. */
  const batched = new Map();
  const joined = (key, about) => {
    if (!batched.has(key)) return false;
    const entry = state.pendingTriggers[batched.get(key)];
    if (about.card !== undefined) entry.about.cards.push(about.card);
    /* "That much", "that many": everything this action dealt, together (two blockers' damage is one Enrage of 5). */
    if (about.amount !== undefined) entry.about.amount = (entry.about.amount ?? 0) + about.amount;
    return true;
  };
  const opened = (key, about) => {
    batched.set(key, state.pendingTriggers.length - 1);
    const entry = state.pendingTriggers[state.pendingTriggers.length - 1];
    entry.about = {...(entry.about ?? {}), cards: about.card !== undefined ? [about.card] : []};
  };
  /* The board does not change while this reads it: each permanent's abilities are read once, for every event. */
  const abilitiesNow = abilitiesReader(state);
  /* The cards in graveyards with a triggered ability that works there (WATCHING_ZONES): found once, as the first event is read. */
  let fromGraveyards = null;
  const inGraveyards = () => (fromGraveyards ??= state.zones.graveyard.flat().filter((id) => (state.objects[id]?.abilities ?? []).some((a) => a.kind === "triggered" && a.zone === "graveyard")));
  /* And the emblems in the command zone, whose abilities function there (CR 114.4; "whenever you draw a card, exile target
     permanent an opponent controls", Teferi, Hero of Dominaria's): its controller the player who got it (114.2). */
  const emblems = (state.zones.command ?? []).flat().filter((id) => state.objects[id]?.emblem === true);
  /* And a commander's eminence (Inalla, Archmage Ritualist: "Eminence -- whenever another nontoken Wizard you control enters, if
     Inalla is in the command zone or on the battlefield, ..."): a triggered ability that functions from its owner's command zone
     too (`eminence`, CR 113.6, 903.3), its controller there its owner. Its others do not (CR 113.6). */
  const eminent = (state.zones.command ?? []).flat().filter((id) => state.objects[id]?.emblem !== true
    && (state.objects[id]?.abilities ?? []).some((a) => a.kind === "triggered" && a.eminence === true));
  /* What each delayed trigger that names no recipient has fired for in this action, by source (below). */
  const dealtOnce = new Map();
  for (const event of events ?? []) {
    /* An arrival waiting to be told what it is a copy of triggers once it is (rules/entering.mjs). */
    if (event.data?.fields?.awaitingCopy === true) continue;
    const newcomers = notThereBefore(events, event);
    const later = cameAfter(state, events, event);
    /* And a card just cycled, in the graveyard it went to: its own "when you cycle this card" alone, which works from the
       zone the card went to (CR 702.29c). */
    const cycled = event.kind === "GameEventCardChangeZone" && event.data?.fields?.cycled === true ? event.data.fields.becomes : undefined;
    const wentTo = cycled !== undefined && state.objects[cycled] ? [cycled] : [];
    /* And a card just discarded, where it went: its own "when you discard this card" alone (Titanbones, Towering Heart) -- a
       trigger condition that can't trigger from the battlefield, so it functions from the zone the card went to (CR 113.6k). */
    const discarded = event.kind === "GameEventCardChangeZone" && event.data?.fields?.discarded === true ? event.data.fields.becomes : undefined;
    const discardedTo = discarded !== undefined && state.objects[discarded] ? [discarded] : [];
    /* And a spell just cast, on the stack: its own "when you cast this spell" alone (CR 603.2). */
    const castSpell = event.kind === "GameEventSpellAbilityCast" && event.data?.fields?.sa?.isSpell ? state.stack.find((e) => e.stackId === event.data.fields.sa.stackId)?.objectId : undefined;
    const justCast = castSpell !== undefined && state.objects[castSpell] ? [castSpell] : [];
    /* And a card just drawn, in the hand it went to: its own miracle trigger alone (CR 702.94a; Entreat the Angels, card load
       1128 W2-S09), which works from the hand, the zone the card is drawn into (CR 113.6). */
    const drew = event.kind === "GameEventCardChangeZone" && event.data?.fields?.drawn === true ? event.data.fields.drewAs : undefined;
    const justDrawn = drew !== undefined && state.objects[drew]?.zone === "hand" ? [drew] : [];
    for (const zone of [...WATCHING_ZONES, "graveyard", "cycled", "discarded", "cast", "drawn", "emblem", "eminence"]) {
      for (const id of zone === "cycled" ? wentTo : zone === "discarded" ? discardedTo : zone === "cast" ? justCast : zone === "drawn" ? justDrawn : zone === "graveyard" ? inGraveyards()
        : zone === "emblem" ? emblems : zone === "eminence" ? eminent : state.zones[zone]) {
        /* Not there yet as this left the battlefield (cameAfter). */
        if (zone === "battlefield" && later?.has(id)) continue;
        const object = state.objects[id];
        /* A permanent's abilities now, the ones given it included (layers.mjs); a card's elsewhere. */
        for (const own of abilitiesNow(id)) {
          /* "Whenever you cast a creature spell of the chosen type": read with its permanent's choice. */
          const ability = chosenFor(own, object);
          /* A triggered mana ability happened with the mana ability that triggered it (manaTriggered). */
          if (ability.kind !== "triggered" || !ability.trigger || ability.trigger.manaAbility) continue;
          /* One that works from a graveyard works from there alone; the rest never do (WATCHING_ZONES). */
          if ((zone === "graveyard") !== (ability.zone === "graveyard")) continue;
          /* From the command zone, its eminence alone (above). */
          if (zone === "eminence" && ability.eminence !== true) continue;
          /* An ability of a Class level its permanent has not reached, it does not have (CR 716.2a, 716.2d). */
          if (Number.isInteger(ability.level) && (object.level ?? 1) < ability.level) continue;
          /* An ∞ ability of a permanent not harnessed is not active (The Mind Stone: "Once harnessed, its ∞ ability is active";
             script/effects/attributes.mjs). */
          if (ability.harnessed === true && object.harnessed !== true) continue;
          /* "Permanents entering don't cause abilities of permanents your opponents control to trigger" (Elesh Norn, Mother of
             Machines; CR 603.2, 603.6a): an arrival, and an ability of a permanent the static's `affects` names. */
          if (zone === "battlefield" && event.kind === "GameEventCardChangeZone" && event.data?.fields?.to?.zoneType === "Battlefield"
            && enteringSuppressed(state, id, event.data.fields.enteredAs ?? event.data.fields.card?.cardId)) continue;
          if (zone === "cycled" && !(ability.trigger.cycled && ability.trigger.who === "self")) continue;
          if (zone === "discarded" && !(ability.trigger.discarded && ability.trigger.who === "self")) continue;
          if (zone === "cast" && !(ability.trigger.on === "GameEventSpellAbilityCast" && ability.trigger.who === "self")) continue;
          if (zone === "drawn" && ability.miracle !== true) continue;
          /* "Whenever one or more cards leave your graveyard" is not heard by the card that left (notThereBefore). */
          if (ability.trigger.leftGraveyard && newcomers?.has(id)) continue;
          for (const about of subjects(state, event, ability.trigger, id, object.controller)) {
          /* "If it isn't that player's turn" asks about the player the event is about. */
          if (!conditionHolds(state, ability.condition, {controller: object.controller, source: id, about,
            /* "If it wasn't put onto the battlefield with this ability" (Kodama of the East Tree; ROB-612): this ability, as rules/stack.mjs says it. */
            ability: {cardId: id, abilityId: ability.id}})) continue;
          /* Damage to players, "one or more" at once: once for each player dealt it; damage to "a Dragon you control", once
             for each creature dealt it. "Whenever a player discards one or more cards" (Tinybones, Pocket Nuisance): once for
             each player who discarded (CR 603.2c). */
          const once = `${id}:${ability.id}${ability.trigger.on === "GameEventPlayerDamaged" || ability.trigger.loser !== undefined || ability.trigger.discarded ? `:${about.player}`
            : ability.trigger.on === "GameEventCardDamaged" && ["creature", "enchanted"].includes(ability.trigger.to) ? `:${about.card}`
            /* Counters of any kind put on a permanent (Generous Patron): once for each permanent they were put on. */
            : ability.trigger.on === "GameEventCardCounters" && ability.trigger.counter === "any" ? `:${about.card}` : ""}`;
          if (oneOrMore(ability.trigger) && joined(once, about)) continue;
          /* "This ability triggers only once each turn": once it has, this turn, it does not again. */
          if (ability.limit && usesThisTurn(state, id, `trigger:${ability.id}`) >= ability.limit) continue;
          if (ability.limit) recordUse(state, id, `trigger:${ability.id}`);
          /* "THIS ABILITY TRIGGERS ONLY ONCE" (Acrobatic Cheerleader, library load L5): once it has, never again -- for as long as
             its permanent is the object it is; one that leaves and returns is a new object, its ability new (CR 400.7). */
          if (ability.onlyOnce && (object.triggeredOnce ?? []).includes(ability.id)) continue;
          if (ability.onlyOnce) object.triggeredOnce = [...(object.triggeredOnce ?? []), ability.id];
          state.pendingTriggers.push({
            abilityId: ability.id,
            text: ability.text ?? ability.id,
            controller: object.controller,
            /* The object AS IT WAS. For a death this is the only record of it that still exists. */
            source: {cardId: id, name: object.card},
            /* What caused it, so an effect that refers to "that creature" has it. For a departure
               that is the last known information (CR 113.7a) and not the bare identity reference:
               "each opponent loses life equal to its power" needs the power of a thing that is no
               longer anywhere, and `card` carries only enough to name it. */
            cause: event.data?.fields?.leftBehind ?? event.data?.fields?.card ?? null,
            optional: ability.optional === true,
            /* Miracle's reveal (CR 702.94a): the card is revealed as it is drawn, or the trigger never is -- asked of its owner before
               it goes on the stack (openTriggers), so a card not revealed tells nobody it was drawn. */
            ...(ability.miracle === true ? {reveal: "miracle"} : {}),
            /* "Create an X/X Shark": the X paid for the cycling that triggered it (CR 702.29c). */
            ...(about.x !== undefined ? {x: about.x} : {}),
            /* The mana spent to cast its source (rules/actions.mjs), as it triggers: "if {W}{W} was spent to cast it" is asked
               again as it resolves (CR 603.4), when its source may be gone -- sacrificed for its evoke cost -- and is then read
               as it last was (CR 608.2h). What was spent to cast an object never changes while it exists. */
            ...(object.spent ? {spent: {...object.spent}} : {}),
            /* And the alternative cost it was cast for (rules/stack.mjs, `paidFor`), as it triggers, for the same reason. */
            ...(typeof object.paidFor === "string" ? {paidFor: object.paidFor} : {}),
            /* And whether its offspring cost was paid (CR 702.175a; rules/stack.mjs), as it triggers: "if its offspring cost was
               paid" is asked again as it resolves (CR 603.4), its creature perhaps gone -- a token copy is made all the same
               (Coruscation Mage's ruling). */
            ...(object.offspring === true ? {offspring: true} : {}),
            /* And how many times its squad cost was paid (CR 702.157a; rules/stack.mjs), as it triggers, for the same reason. */
            ...(object.squad > 0 ? {squad: object.squad} : {}),
            /* And how many times it was kicked (CR 702.33d; rules/stack.mjs), as it triggers: "if he was kicked" (Josu Vess, Lich
               Knight) is asked again as it resolves (CR 603.4), its creature perhaps gone. */
            ...(Number.isInteger(object.kicked) && object.kicked > 0 ? {kicked: object.kicked} : {}),
            /* "Choose one that hasn't been chosen" (Gollum, Riddle Master): the modes its permanent had chosen as it triggered,
               for its modes to be chosen by should the permanent be gone by then (CR 113.7a; modesTaken). */
            ...(ability.modal?.unchosen ? {modesChosen: [...(object.modesChosen?.[ability.id] ?? [])]} : {}),
            /* What it is about ("that player", "that card", "that much"), when the event says. */
            /* Or what left the battlefield for a hidden zone, as it last existed there (subjects; Resourceful Defense). */
            ...(about.card !== undefined || about.player !== undefined || about.amount !== undefined || about.lastKnown !== undefined ? {about} : {}),
            /* What it does, from the card script (phase 2.4), carried to the stack with it. */
            ...scriptOf(ability),
          });
          const times = triggersAgain(state, event, object.controller, id, null, departed, later);
          if (times) again.push({at: state.pendingTriggers.length - 1, times});
          if (oneOrMore(ability.trigger)) opened(once, about);
          }
        }
      }
    }
    /* ENTERED, AND GONE AGAIN IN THE SAME ACTION (Lae'zel's Acrobatics, 10-20: "return those cards to the battlefield ...,
       then exile them again"; CR 603.2, 603.6a): its own "when this enters" triggered as it entered, and is put on the stack
       all the same -- read from the permanent as it last existed there (CR 603.10a's look-back, as its departure kept it). */
    const arrivedThen = event.kind === "GameEventCardChangeZone" && event.data?.fields?.to?.zoneType === "Battlefield" ? event.data.fields.enteredAs ?? event.data.fields.card?.cardId : undefined;
    const goneAgain = arrivedThen !== undefined && state.objects[arrivedThen]?.zone !== "battlefield" ? departed.find((g) => g?.cardId === arrivedThen) : undefined;
    if (goneAgain && !enteringSuppressedGone(state, goneAgain)) for (const own of goneAgain.abilities ?? []) {
      const ability = chosenFor(own, goneAgain);
      if (ability.kind !== "triggered" || !ability.trigger || ability.trigger.who !== "self" || ability.trigger.to !== "Battlefield") continue;
      if (!matches(state, event, ability.trigger, goneAgain.cardId, goneAgain.controller)) continue;
      if (!conditionHolds(state, ability.condition, {controller: goneAgain.controller, source: goneAgain.cardId, lastKnown: goneAgain})) continue;
      state.pendingTriggers.push({abilityId: ability.id, text: ability.text ?? ability.id, controller: goneAgain.controller,
        source: {cardId: goneAgain.cardId, name: goneAgain.name}, cause: goneAgain, optional: ability.optional === true, ...scriptOf(ability)});
      const times = triggersAgain(state, event, goneAgain.controller, goneAgain.cardId, goneAgain, departed);
      if (times) again.push({at: state.pendingTriggers.length - 1, times});
    }
    /* And the game's own, the monarch's (CR 725.2). */
    inherentTriggers(state, event);
    /* A DELAYED TRIGGER (CR 603.7) -- "sacrifice it at the beginning of the next end step" -- made by a resolving spell
       or ability, triggers once, at the next end step's beginning, and then it is gone. One made during an end step was
       made after that step began, so the next beginning this sees is the following turn's (CR 603.7c). */
    /* "At the beginning of the next turn's upkeep" (Arcane Denial) the same way: one made during an upkeep waits for the
       next turn's. */
    /* Paradigm's delayed trigger (CR 702.192a), at each of its controller's precombat main phases from then on: the first
       main phase of a turn (CR 505.1a) -- its controller's turns only (`yourTurn`), and again every time (`forever`). */
    /* "At end of combat" (Wall of Junk; CR 511.2): as the end of combat step begins. "At the beginning of the declare attackers
       step on your next turn" (Meandering Towershell): that step's beginning, read once attackers are declared (rules/turn.mjs). */
    /* "At the beginning of your next main phase" (Mana Drain, `at: "your next main"`; CR 505.1): either main phase, the next of
       its controller's turns' -- one made in a precombat main phase waits for that turn's postcombat one. */
    let moment = event.kind === "GameEventTurnPhase" ? {END_OF_TURN: "end step", UPKEEP: "upkeep", MAIN1: "precombat main", MAIN2: "postcombat main", COMBAT_END: "end of combat",
      COMBAT_DECLARE_ATTACKERS: "declare attackers", COMBAT_BEGIN: "beginning of combat"}[event.data?.fields?.phase] : undefined;
    /* "At the beginning of the next cleanup step" (Necromancy; rules wave RW-6, ROB-597; CR 514.3a): its triggers put on the stack,
       and another cleanup step after (rules/turn.mjs). */
    if (event.kind === "GameEventTurnPhase" && event.data?.fields?.phase === "CLEANUP") moment = "cleanup";
    /* SUSPEND (CR 702.62a): at the beginning of its owner's upkeep, a suspended card in exile with a time counter on it has
       one removed -- and when the last is, its owner may cast it without paying its mana cost (a creature so cast has haste,
       rules/actions.mjs). One triggered ability does both, in order. */
    if (moment === "upkeep") for (const id of state.zones.exile ?? []) {
      const card = state.objects[id];
      if (!card?.suspended || (card.counters?.time ?? 0) <= 0 || card.owner !== event.data?.fields?.playerTurn?.playerId) continue;
      state.pendingTriggers.push({abilityId: "suspend", text: "Suspend: remove a time counter. When the last is removed, you may cast it without paying its mana cost.",
        controller: card.owner, source: {cardId: id, name: card.card}, cause: null, optional: false, about: {card: id, player: card.owner},
        script: {targets: [], effects: [{effect: "removeCounter", targets: "that card", counter: "time", count: 1},
          {effect: "play", from: "targets", targets: "that card", free: true, condition: {compare: {count: {countersOn: "that card", counter: "time"}, atMost: 0}}}]}});
    }
    /* A SIEGE'S OWN TRIGGER (CR 310.12b): "when the last defense counter is removed from this permanent, exile it, then you may
       cast it transformed without paying its mana cost" -- an ability every Siege has, its controller's. While it waits, the
       Siege at defense 0 is not put into its owner's graveyard (CR 704.5v; rules/sba.mjs). Cast so, it is put on the stack
       with its back face up (CR 712.11a; effects/asking.mjs, `play`'s `transformed`); or not cast, it stays in exile. */
    if (event.kind === "GameEventCardCounters" && event.data?.fields?.type === "defense" && (event.data.fields.oldValue ?? 0) > 0 && (event.data.fields.newValue ?? 0) <= 0) {
      const siege = event.data.fields.card?.cardId;
      const object = state.objects[siege];
      if (object && characteristicsOf(state, siege).subtypes.includes("Siege"))
        state.pendingTriggers.push({abilityId: "siege", text: "When the last defense counter is removed from this Siege, exile it, then you may cast it transformed without paying its mana cost.",
          controller: controllerOf(state, siege), source: {cardId: siege, name: object.card}, cause: null, optional: false, about: {card: siege, player: controllerOf(state, siege)},
          script: {targets: [], effects: [{effect: "moveZone", targets: "that card", to: "exile", remember: true},
            {effect: "play", from: "targets", targets: "remembered", free: true, transformed: true}]}});
    }
    if (moment && (state.delayedTriggers ?? []).length) {
      /* "At the beginning of your next upkeep" (rebound, `yours`) and "at the beginning of your precombat main phase" (paradigm,
         `yourTurn`): its controller's step only. "At the beginning of that player's next end step" (`player`, The Eternal
         Wanderer): only in a turn of theirs. A paradigm's lasts the game (`forever`). "At the beginning of your next upkeep"
         (Rally the Ancestors, `at: "your upkeep"`): the next upkeep of a turn that is its controller's -- another player's
         upkeep passes it by (CR 603.7). */
      const turnOf = event.data?.fields?.playerTurn?.playerId ?? state.activePlayer;
      /* "On your next turn" (Meandering Towershell, `at: "your next declare attackers"`): a turn of its controller's begun after
         the one it was made in -- not an extra combat later this turn (CR 500.8). */
      const due = state.delayedTriggers.filter((d) => (d.at === moment && (!d.yours || d.controller === turnOf) && (!d.yourTurn || d.controller === turnOf) && (d.player === undefined || d.player === turnOf))
        || (moment === "upkeep" && d.at === "your upkeep" && d.controller === turnOf)
        || ((moment === "precombat main" || moment === "postcombat main") && d.at === "your next main" && d.controller === turnOf)
        || (moment === "declare attackers" && d.at === "your next declare attackers" && d.controller === turnOf && state.turn > d.madeOnTurn)
        /* "At the beginning of that combat" (Moraug): the added combat it was numbered for (rules/turn.mjs). */
        || (moment === "beginning of combat" && d.at === "that combat" && d.turn === state.turn && d.combat === state.combatsThisTurn));
      state.delayedTriggers = state.delayedTriggers.filter((d) => !due.includes(d) || d.forever === true);
      for (const d of due) state.pendingTriggers.push({
        abilityId: "delayed", text: d.text ?? (moment === "upkeep" ? "At the beginning of the next upkeep" : "At the beginning of the next end step"), controller: d.controller,
        source: {cardId: d.source, name: (d.source !== null ? state.objects[d.source]?.card : undefined) ?? d.called ?? null}, cause: null, optional: false,
        ...(d.sourceTransforms !== undefined ? {sourceTransforms: d.sourceTransforms} : {}),
        script: {targets: [], effects: d.effects},
      });
    }
    /* A DELAYED TRIGGER THAT WAITS FOR AN EVENT (CR 603.7b): "when that creature dies this turn" fires once, for that
       creature (`watch`, the object it was as the trigger was made); "whenever a creature dies this turn" every time,
       until the turn ends (turn.mjs, cleanup). Not on the action that made it (CR 603.7a): that one is `fresh`. */
    for (const d of [...(state.delayedTriggers ?? [])]) {
      /* A delayed triggered mana ability happened with the mana ability that triggered it (manaTriggered). */
      if (!d.on || d.fresh || d.on.manaAbility) continue;
      /* What it waits on is what the event is about -- the creature that dies -- or, for damage dealt to a player (or a
         planeswalker, `planeswalkers`), the source that dealt it: "whenever that creature deals combat damage to a player or
         planeswalker this turn" (Hunter's Insight; CR 603.7c). */
      const watched = d.on.on === "GameEventPlayerDamaged" ? event.data?.fields?.source?.cardId : event.data?.fields?.card?.cardId;
      /* Each of a list it waits on (`watchEach`, effects/permanents.mjs): any one of them is what the event is about. */
      if (d.watch !== undefined && (d.watch === null || (Array.isArray(d.watch) ? !d.watch.includes(watched) : watched !== d.watch))) continue;
      for (const about of subjects(state, event, d.on, d.source, d.controller)) {
        /* A creature that deals combat damage to several things at once deals it once for a trigger that names no one it dealt it
           to (`to: "anything"`; CR 510.2, 603.2c): once for each source, for each delayed trigger, in one action. */
        if (d.on.to === "anything") {
          const done = (dealtOnce.get(d) ?? dealtOnce.set(d, new Set()).get(d));
          if (done.has(about.card)) continue;
          done.add(about.card);
        }
        /* "Whenever one or more nontoken creatures attack this turn" (Basri Ket's -2; `batch`, CR 603.2c): once for all this
           action did, about all of them -- "that many" counts them (script/amount.mjs, thoseCards). */
        if (d.on.batch === true && joined(d, about)) continue;
        state.pendingTriggers.push({
          abilityId: "delayed", text: d.text ?? "A delayed trigger", controller: d.controller,
          source: {cardId: d.source, name: (d.source !== null ? state.objects[d.source]?.card : undefined) ?? d.called ?? null}, cause: null, optional: false,
          ...(d.sourceTransforms !== undefined ? {sourceTransforms: d.sourceTransforms} : {}),
          ...(about.card !== undefined || about.player !== undefined ? {about} : {}),
          script: {targets: [], effects: d.effects},
        });
        if (d.on.batch === true) opened(d, about);
        /* Once, unless it is "whenever ... this turn"; "your next ... this turn" (`once`) is once, and gone at the turn's end. */
        if ((!d.thisTurn && !d.untilYourNextTurn) || d.once) { state.delayedTriggers = state.delayedTriggers.filter((other) => other !== d); break; }
      }
    }
    /* A trigger that watches a permanent LEAVING has to also fire for the permanent that left,
       whose object is already gone from the battlefield by the time this runs. The event's snapshot
       is the look-back (CR 603.10a), and `cause` carries the ability it belonged to. */
    if (event.kind === "GameEventCardChangeZone" && event.data?.fields?.from?.zoneType === "Battlefield") for (const gone of departed) {
      /* One that came after this left, and has left since, was not there for it either (cameAfter). */
      if (later?.has(gone.cardId)) continue;
      for (const own of gone?.abilities ?? []) {
        const ability = chosenFor(own, gone);
        if (ability.kind !== "triggered" || !ability.trigger) continue;
        /* At its Class level as it last was (CR 716.2a, 603.10a). */
        if (Number.isInteger(ability.level) && (gone.level ?? 1) < ability.level) continue;
        /* "Whenever this Equipment becomes unattached from a permanent" (Grafted Exoskeleton; CR 603.10a, 701.3d): an Equipment
           leaving the battlefield attached to something becomes unattached from it, and its own departure, looked back on, is
           that -- about what it was attached to, as it last existed. */
        const unattachedByLeaving = ability.trigger.unattached === true && event.data.fields.leftBehind?.cardId === gone.cardId
          && gone.attachedTo !== null && gone.attachedTo !== undefined;
        if (!unattachedByLeaving && !matches(state, event, ability.trigger, gone.cardId, gone.controller)) continue;
        /* Its condition as it last was, too (CR 603.10a; script/condition.mjs): the mode a Siege chose; "when this creature
           dies, if it had a -1/-1 counter on it" (Retched Wretch), its intervening "if" asked as it triggers (CR 603.4) -- the
           object is gone, and only the snapshot knows -- and about what left, as that last existed too (leftAs). */
        const about = unattachedByLeaving ? {card: gone.attachedTo}
          : {...(event.data?.fields?.becomes !== undefined ? {card: event.data.fields.becomes} : {}), ...leftAs(event.data?.fields ?? {})};
        if (!conditionHolds(state, ability.condition, {controller: gone.controller, source: gone.cardId, about, lastKnown: gone})) continue;
        /* Dying with the rest, it sees them all (CR 603.10a) -- once, for "one or more". */
        if (ability.trigger.batch && joined(`${gone.cardId}:${ability.id}`, about)) continue;
        state.pendingTriggers.push({
          abilityId: ability.id,
          text: ability.text ?? ability.id,
          controller: gone.controller,
          source: {cardId: gone.cardId, name: gone.name},
          cause: gone,
          optional: ability.optional === true,
          /* "When this dies, return it to its owner's hand": the card it became (CR 400.7e). */
          about,
          ...scriptOf(ability),
        });
        const times = triggersAgain(state, event, gone.controller, gone.cardId, gone, departed, later);
        if (times) again.push({at: state.pendingTriggers.length - 1, times});
        if (ability.trigger.batch) opened(`${gone.cardId}:${ability.id}`, about);
      }
    }
  }
  /* STATE TRIGGERS (CR 603.8): each permanent's, the moment its state holds -- and not again until that triggering has left
     the stack, so not while it waits to go on it or is there. One whose permanent left and came back is a new object's. A
     state comes to hold only by something happening, so it is read as what happened is: with no events nothing has, and
     the board is not read again (each permanent's abilities derived once, for the events above). */
  if ((events ?? []).length) for (const id of state.zones.battlefield) {
    const object = state.objects[id];
    for (const own of abilitiesNow(id)) {
      if (own.kind !== "triggered" || own.trigger?.on !== "state") continue;
      const ability = chosenFor(own, object);
      if (state.pendingTriggers.some((t) => t.source.cardId === id && t.abilityId === ability.id) || state.stack.some((e) => e.cardId === id && e.abilityId === ability.id)) continue;
      if (!conditionHolds(state, ability.trigger.state, {controller: object.controller, source: id})) continue;
      state.pendingTriggers.push({abilityId: ability.id, text: ability.text ?? ability.id, controller: object.controller, source: {cardId: id, name: object.card}, cause: null,
        optional: ability.optional === true, ...scriptOf(ability)});
    }
  }
  /* What was made during this action has now been read past (CR 603.7a), and waits for the next. */
  for (const d of state.delayedTriggers ?? []) if (d.fresh) delete d.fresh;
  for (const {at, times} of again) for (let n = 0; n < times; n += 1) state.pendingTriggers.push(structuredClone(state.pendingTriggers[at]));
  /* A SOURCE GONE BEFORE ITS TRIGGER IS PUT ON THE STACK (CR 603.3, 113.7a): a creature that enters and dies at once to a -2/-2
     (Ruthless Lawbringer under Elesh Norn) leaves no object for the stack to keep, so a trigger that says "another" keeps it as
     it last existed, here, from the action it left in (CR 109.5; script/filter.mjs). */
  for (const gone of departed) for (const waiting of state.pendingTriggers)
    if (waiting.source?.cardId === gone.cardId && !waiting.lastKnown && saysAnother(waiting.script)) waiting.lastKnown = structuredClone(gone);
  return state.pendingTriggers.length;
}

/* A scripted trigger's effects, for the stack entry; nothing for a kernel trigger that has none. */
/* A modal trigger's modes travel with it, to be chosen as it is put on the stack (CR 603.3c). */
/* Its condition goes with it as its intervening "if", asked again as it resolves (CR 603.4; rules/stack.mjs) -- all of it
   but the mode its permanent chose ("Dragons -- Whenever a creature you control leaves the battlefield", Outpost Siege):
   that says whether the permanent has the ability, asked as it triggers, and once triggered the ability resolves whether
   or not its source is still there (CR 113.7a). */
const stackCondition = ({chosen: _mode, ...rest}) => (Object.keys(rest).length ? {condition: rest} : {});
const scriptOf = (ability) => ((ability.effects ?? []).length || ability.modal ? {script: {targets: ability.targets ?? [], effects: ability.effects ?? [],
  ...(ability.condition ? stackCondition(ability.condition) : {}), ...(ability.modal ? {modal: ability.modal} : {}),
  /* Its total divided among its targets (Dragonlord Atarka; ROB-598; putOnStack). */
  ...(ability.divided ? {divided: ability.divided} : {})}} : {});

/** How many triggers are waiting to go on the stack. */
export const pendingCount = (state) => (state.pendingTriggers ?? []).length;

/* APNAP (CR 603.3b): the active player, then each other in turn order. */
const apnapOrder = (state) => {
  const count = state.players.length;
  const order = [];
  for (let step = 0; step < count; step += 1) {
    const at = (state.activePlayer + step) % count;
    if (!state.players[at].lost) order.push(at);
  }
  return order;
};

const nextToOrder = (state) => {
  for (const player of apnapOrder(state)) {
    if ((state.pendingTriggers ?? []).some((t) => t.controller === player)) return player;
  }
  return null;
};

/**
 * Put waiting triggers on the stack (CR 603.3), in APNAP order.
 *
 * A player with more than one stops the game and is asked for the order. With exactly one there is
 * nothing to decide, so nothing is asked.
 *
 * @returns {boolean} true when the engine is now waiting on an ordering decision
 */
export function openTriggers(state) {
  if (pendingCount(state) === 0) return false;
  if (askReveal(state)) return true;
  const player = nextToOrder(state);
  if (player === null) return false;
  const mine = state.pendingTriggers.filter((t) => t.controller === player);
  if (mine.length > 1) {
    state.awaiting = {kind: "order-triggers", player};
    return true;
  }
  putOnStack(state, mine);
  /* The next player's, and the one after — each in turn, so one call settles the whole round
     unless somebody has an ordering to make. Then whatever went on the stack wanting targets asks for them. */
  return openTriggers(state) || askTriggerTargets(state);
}

/* MIRACLE'S REVEAL (CR 702.94a-b; Entreat the Angels, card load 1128 W2-S09): "you may reveal this card from your hand as you
   draw it if it's the first card you've drawn this turn. When you reveal this card this way, you may cast it ...". Whether
   to reveal is its owner's choice, asked before its trigger goes on the stack -- in APNAP order, the triggers' controllers
   each in turn (CR 603.3b) -- and only of them (the question is theirs alone, game/room/decision.mjs). Not revealed, the
   trigger never was. A card that has left the hand since it was drawn is no longer there to reveal (CR 400.7): nothing is
   asked, and nothing triggers. */
function askReveal(state) {
  for (const player of apnapOrder(state)) {
    const trigger = state.pendingTriggers.find((t) => t.controller === player && t.reveal === "miracle");
    if (!trigger) continue;
    if (state.objects[trigger.source.cardId]?.zone !== "hand") {
      state.pendingTriggers.splice(state.pendingTriggers.indexOf(trigger), 1);
      return askReveal(state);
    }
    state.awaiting = {kind: "reveal-miracle", player, cardId: trigger.source.cardId};
    return true;
  }
  return false;
}

/** The reveal question (§12.1): reveal the card drawn, for its miracle, or not. */
export function revealChoice(state, awaiting) {
  const name = state.objects[awaiting.cardId]?.card ?? "this card";
  return {id: `reveal-miracle:${state.turn}:${awaiting.cardId}`, title: `Miracle: reveal ${name} as you draw it?`, mode: "one", min: 1, max: 1,
    options: [{index: 0, label: `Reveal ${name}`, cardId: awaiting.cardId}, {index: 1, label: "Don't reveal"}]};
}

/** The reveal answered: revealed, its trigger goes on the stack with the rest; not, it is gone. Then the round goes on. */
export function resolveReveal(state, awaiting, indices) {
  const [index] = indices ?? [];
  if (!Array.isArray(indices) || indices.length !== 1 || ![0, 1].includes(index)) throw new Error("Invalid selection");
  const trigger = state.pendingTriggers.find((t) => t.controller === awaiting.player && t.reveal === "miracle" && t.source.cardId === awaiting.cardId);
  state.awaiting = null;
  const events = [];
  if (trigger && index === 0) {
    delete trigger.reveal;
    events.push({kind: "GameEventCardRevealed", data: {turn: state.turn, phase: state.phase, fields: {card: eventCard(state, awaiting.cardId), player: {playerId: awaiting.player}, miracle: true}}});
  } else if (trigger) state.pendingTriggers.splice(state.pendingTriggers.indexOf(trigger), 1);
  if (!openTriggers(state)) askTriggerTargets(state);
  return events;
}

/* The stack entry a trigger-targets question is about, and the context its targets are chosen in. */
function targeting(state, stackId) {
  const entry = state.stack.find((e) => e.stackId === stackId);
  if (!entry) return null;
  const source = entry.cardId !== null && state.objects[entry.cardId] ? entry.cardId : null;
  /* What it is about, for a target described by it: "target creature that player controls" (Mistblade Shinobi). */
  /* With what it has been aimed at so far: "a second target creature you control" (script/bind.mjs, distinctFrom). */
  /* And its X, for a target "with mana value X" (Halo Forager's reflexive trigger). */
  /* And the mana spent to cast its source, as it triggered: converge's "with mana value less than or equal to the number of
     colors of mana spent to cast this creature" (Sundering Archaic; script/amount.mjs, colorsSpent), its source gone. */
  /* A permanent's own "when this dies" with its source gone (CR 603.10a): the card it became, which "another target ... card
     from your graveyard" is never (Myr Retriever; script/filter.mjs). */
  const became = source === null && entry.lastKnown && entry.about?.card !== undefined ? {became: entry.about.card} : {};
  /* Or, any other trigger's source gone before it reached the stack: the permanent it was (putOnStack; ROB-709). */
  const was = source === null && entry.anotherThan !== undefined ? {became: entry.anotherThan} : {};
  return {entry, context: {controller: entry.playerId, source, ...became, ...was, ...(entry.about ? {about: entry.about} : {}), ...(Number.isInteger(entry.x) ? {x: entry.x} : {}),
    ...(entry.spent ? {spent: entry.spent} : {}), chosenTargets: entry.targets ?? []}};
}

/**
 * Ask for the targets of the lowest trigger on the stack still waiting for them (CR 603.3d), or remove it if it has
 * none left to choose.
 *
 * @returns {boolean} true when the engine is now waiting on that choice
 */
export function askTriggerTargets(state) {
  if (state.awaiting) return true;
  for (const entry of [...state.stack]) {
    /* Its targets chosen and its division still to announce (ROB-598; askDivision): asked again. */
    if (entry.stage === "dividing") { state.awaiting = {kind: "trigger-targets", player: entry.playerId, stackId: entry.stackId}; return true; }
    if (entry.stage !== "targeting") continue;
    const {context} = targeting(state, entry.stackId);
    /* A modal trigger (CR 603.3c): its modes and their targets, asked together. With no legal way, it is removed -- also
       when it "may" choose none, which is then the only choice. */
    if (entry.script.modal) {
      if (!modalWays(state, entry.script.modal, context, modesTaken(state, entry)).length) { state.stack.splice(state.stack.indexOf(entry), 1); continue; }
      state.awaiting = {kind: "trigger-targets", player: entry.playerId, stackId: entry.stackId};
      return true;
    }
    if (!targetChoices(state, entry.script.targets, context).length) {
      state.stack.splice(state.stack.indexOf(entry), 1);
      continue;
    }
    /* Only counted targets to choose ("up to one other target creature"): there is one way to aim it before they are
       picked, so it is not asked -- its counted targets are (CR 603.3d, 601.2c; script/bind.mjs). */
    const ways = targetChoices(state, entry.script.targets, context);
    if (ways.length === 1 && ways[0].every((t) => isChoosing(t))) {
      entry.targets = structuredClone(ways[0]);
      if (askCounted(state, entry)) return true;
      continue;
    }
    state.awaiting = {kind: "trigger-targets", player: entry.playerId, stackId: entry.stackId};
    return true;
  }
  return false;
}

/* The next counted target of a trigger still to be picked, asked; or, none left, the trigger aimed and waiting. One with
   nothing it could choose is chosen as nothing. Returns whether it asked. */
function askCounted(state, entry) {
  const {context} = targeting(state, entry.stackId);
  for (let index = entry.targets.findIndex(isChoosing); index >= 0; index = entry.targets.findIndex(isChoosing)) {
    if (targetCandidates(state, entry.script.targets[index], context).length) {
      state.awaiting = {kind: "choose-targets", player: entry.playerId, stackId: entry.stackId, index};
      return true;
    }
    entry.targets[index] = [];
  }
  if (askDivision(state, entry)) return true;
  entry.stage = "waiting";
  return false;
}

/* ITS TOTAL DIVIDED AMONG ITS TARGETS (Dragonlord Atarka; ROB-598, CR 603.3d, 601.2d; rules/division.mjs): announced once its targets
   are chosen, its controller asked how with two or more of them ("trigger-targets" while it is `dividing`); with one, all of it is
   that one's, and with none there is nothing to divide -- nobody asked. Returns whether it asked. */
function askDivision(state, entry) {
  if (!entry.divided) return false;
  const among = divisionAmong(entry.targets, entry.divided);
  if (among.length > 1) {
    entry.stage = "dividing";
    state.awaiting = {kind: "trigger-targets", player: entry.playerId, stackId: entry.stackId};
    return true;
  }
  entry.division = divisionKept(entry.divided, among, among.length ? [entry.divided.total] : []);
  return false;
}

/** Whether a trigger-targets question is its division (askDivision). */
export const triggerDividing = (state, awaiting) => state.stack.find((e) => e.stackId === awaiting.stackId)?.stage === "dividing";

/** The division answered: checked (at least 1 to each, all of it), kept, and the trigger aimed -- what it is aimed at becomes its
    target then (ward, CR 702.21a), as a trigger's counted targets do (resolveTriggerCounted). */
export function resolveTriggerDivision(state, awaiting, amounts) {
  const entry = state.stack.find((e) => e.stackId === awaiting.stackId);
  const among = divisionAmong(entry.targets, entry.divided);
  const wrong = divisionWrong(entry.name ?? "That ability", entry.divided.total, among, amounts, divisionWords(entry.script.effects, entry.divided));
  if (wrong) throw new Error(wrong);
  entry.division = divisionKept(entry.divided, among, amounts);
  entry.stage = "waiting";
  state.awaiting = null;
  askTriggerTargets(state);
  return [...becameTarget(state, entry), ...crimeCommitted(state, entry)];
}

/** The question for a trigger's counted target (CR 603.3d, 601.2c): a pick-several of its legal choices (script/bind.mjs). */
export function triggerCountedChoice(state, awaiting) {
  const {entry, context} = targeting(state, awaiting.stackId);
  return countedChoice(state, entry.script.targets[awaiting.index], context, {id: `choose-targets:${entry.stackId}:${awaiting.index}`,
    name: entry.name ?? "A triggered ability", hostile: isHostile(entry.script.effects), placeholder: entry.targets[awaiting.index],
    effects: entry.script.effects, targetIndex: awaiting.index});
}

/** The counted target picked; then the next, or the next trigger's targets. */
export function resolveTriggerCounted(state, awaiting, indices) {
  const choice = triggerCountedChoice(state, awaiting);
  const picked = [...new Set(indices ?? [])].sort((a, b) => a - b);
  if (picked.length !== (indices ?? []).length || picked.length < choice.min || picked.length > choice.max || picked.some((i) => !choice.options[i]))
    throw new Error("Invalid selection");
  const {entry} = targeting(state, awaiting.stackId);
  /* "Controlled by different players" (script/bind.mjs): refused, with what to do instead, before anything is aimed. */
  const together = shareProblem(state, entry.script.targets[awaiting.index], picked.map(i => choice.options[i].targets[0]), entry.name ?? "That ability");
  if (together) throw new Error(together);
  const split = differentControllersProblem(state, entry.script.targets[awaiting.index], picked.map((i) => choice.options[i].targets[0]), entry.name ?? "That ability");
  if (split) throw new Error(split);
  entry.targets[awaiting.index] = picked.map((i) => choice.options[i].targets[0]);
  state.awaiting = null;
  if (askCounted(state, entry)) return [];
  askTriggerTargets(state);
  /* What it is aimed at becomes its target (ward, CR 702.21a); and aimed at an opponent or what is theirs, a crime (CR 700.13). */
  return [...becameTarget(state, entry), ...crimeCommitted(state, entry)];
}

/* EACH WAY TO CHOOSE A MODAL TRIGGER'S MODES AND THEIR TARGETS (CR 603.3c, 700.2): as many modes as it says, none twice
   (CR 700.2d), each with a way to aim its targets; a mode with no legal target can't be chosen. "Each mode must target a
   different player": no player twice among them. "Choose one that hasn't been chosen": never one in `taken` (modesTaken) --
   all of them chosen, and there is no way, so it is removed from the stack (CR 603.3c). */
/* "CHOOSE ONE OR MORE" (`upTo`, Black Market Connections, wave 4b): each number of modes from `choose` to `upTo`, every set of
   that many its own way. */
function modalWays(state, modal, context, taken = []) {
  const ways = [];
  for (let n = Math.min(modal.choose, modal.modes.length); n <= Math.min(modal.upTo ?? modal.choose, modal.modes.length); n += 1) ways.push(...modalWaysOf(state, modal, context, taken, n));
  return ways;
}
function modalWaysOf(state, modal, context, taken, n) {
  const ways = [];
  const pick = (from, chosen) => {
    if (chosen.length === n) {
      for (const targets of targetChoices(state, modalScript(modal, chosen).targets, context)) {
        const players = targets.filter((t) => t?.kind === "player").map((t) => t.id);
        if (modal.differentPlayers && new Set(players).size !== players.length) continue;
        ways.push({modes: chosen, targets});
      }
      return;
    }
    for (let i = from; i < modal.modes.length; i += 1) if (!taken.includes(i)) pick(i + 1, [...chosen, i]);
  };
  pick(0, []);
  return ways;
}
/* "CHOOSE ONE THAT HASN'T BEEN CHOSEN" (Gollum, Riddle Master; CR 700.2, 400.7): the modes of this ability its permanent has
   chosen, kept on the permanent by ability (`modesChosen`) -- a new object has chosen none -- or, the permanent gone before
   this trigger's modes are chosen, those it had chosen as it triggered (CR 113.7a; collectTriggers). */
function modesTaken(state, entry) {
  /* "Choose one at random" (Summon: Magus Sisters): once the game has picked it (randomMode), every other mode is taken. */
  if (entry.script?.modal?.random && Number.isInteger(entry.randomMode)) return entry.script.modal.modes.map((_, i) => i).filter((i) => i !== entry.randomMode);
  if (!entry.script?.modal?.unchosen) return [];
  const source = entry.cardId === null ? undefined : state.objects[entry.cardId];
  return source ? modesChosenBy(state, source, entry.abilityId, entry.script.modal.unchosen) : entry.modesChosenWas ?? [];
}
/* "Choose one that hasn't been chosen THIS TURN" (Monument to Endurance; `unchosen: "turn"`): only the modes chosen in this
   turn (`modesChosenOn`, the turn they were chosen in) -- in a turn after, none has been. */
function modesChosenBy(state, object, abilityId, unchosen) {
  if (unchosen === "turn" && object.modesChosenOn?.[abilityId] !== state.turn) return [];
  return object.modesChosen?.[abilityId] ?? [];
}

/** The choice (§12.1): each legal way to aim the trigger, with what it is aimed at. */
export function triggerTargetsChoice(state, awaiting) {
  const {entry, context} = targeting(state, awaiting.stackId);
  /* Its division (ROB-598; askDivision): an amount for each target. */
  if (entry.stage === "dividing")
    return divisionQuestion(state, {id: `trigger-divide:${entry.stackId}`, name: entry.name ?? "A triggered ability", total: entry.divided.total,
      among: divisionAmong(entry.targets, entry.divided), words: divisionWords(entry.script.effects, entry.divided)});
  /* A modal trigger: each way to choose its modes and their targets -- "Inkling → Maya; draws a card → Rob" -- and, when it
     may choose none, that too. */
  if (entry.script.modal) {
    const modal = entry.script.modal;
    /* "Choose one at random" (CR 700.2), not picked yet: the one thing to do is have the game pick it (resolveTriggerTargets). */
    if (modal.random && !Number.isInteger(entry.randomMode))
      return {id: `trigger-random:${entry.stackId}`, title: `${entry.name ?? "A triggered ability"}: choose one at random`, mode: "one", min: 1, max: 1,
        options: [{index: 0, label: "Choose a mode at random", random: true, ...(entry.cardId !== null ? {cardId: entry.cardId} : {})}]};
    const options = modalWays(state, modal, context, modesTaken(state, entry)).map(({modes, targets}, index) => {
      let at = 0;
      const label = modes.map((m) => {
        const mine = targets.slice(at, at += modal.modes[m].targets.length);
        /* A mode that names no target is its words alone (Tireless Provisioner's "Create a Food token"). */
        return mine.length ? `${modal.modes[m].text} → ${mine.map((t) => targetName(state, t)).join(", ")}` : modal.modes[m].text;
      }).join("; ");
      return {index, label, modes, targets, hostile: isHostile(modalScript(modal, modes).effects), ...(entry.cardId !== null ? {cardId: entry.cardId} : {})};
    });
    if (modal.mayChooseNone) options.push({index: options.length, label: "Choose none", none: true});
    return {id: `trigger-targets:${entry.stackId}`, title: `${entry.name ?? "A triggered ability"}: choose ${modal.choose}${modal.upTo ? " or more" : ""}`, mode: "one", min: 1, max: 1, options};
  }
  const hostile = isHostile(entry.script.effects);
  /* ALL REMAINING (ROB-702; Rob, 2026-12-26: "When I press the all triggers button, it would be the remaining unassigned
     triggers"): the other triggers of the same kind still waiting for their targets, and, on each way to aim this one, whether
     every one of them could be aimed the same way. Asked of each player, so it is offered, never assumed (AGENTS.md). */
  const others = stillToAim(state, entry);
  const fits = others.map((o) => new Set(targetChoices(state, o.script.targets, targeting(state, o.stackId).context).map(aimKey)));
  const options = targetChoices(state, entry.script.targets, context).map((targets, index) => ({
    index, label: targets.map((t) => targetName(state, t)).join(", "), targets, hostile,
    ...(entry.cardId !== null ? {cardId: entry.cardId} : {}),
    ...(fits.length && !targets.some(isChoosing) && fits.every((f) => f.has(aimKey(targets))) ? {allRemaining: true} : {}),
  }));
  return {
    id: `trigger-targets:${entry.stackId}`,
    title: `Choose targets for ${entry.name ?? "a triggered ability"}`,
    mode: "one",
    min: 1,
    max: 1,
    /* `remaining`: how many triggers an "all remaining" answer aims, this one with them. */
    ...(options.some((o) => o.allRemaining) ? {remaining: others.length + 1} : {}),
    options,
  };
}

/* Two triggers ask the same question when one player controls both and they read the same: the same name, the same targets
   and the same effects -- six "Niv-Mizzet deals 1 damage to any target". A modal one, a divided one, or one whose targets are
   counted is asked on its own. */
const aimKey = (targets) => JSON.stringify(targets);
const askedAlike = (a, b) => a.playerId === b.playerId && !a.script?.modal && !b.script?.modal && !a.divided && !b.divided
  && (a.name ?? null) === (b.name ?? null) && JSON.stringify(a.script?.targets) === JSON.stringify(b.script?.targets)
  && JSON.stringify(a.script?.effects) === JSON.stringify(b.script?.effects);
/* The other triggers on the stack still waiting for their targets that ask what this one asks. */
const stillToAim = (state, entry) => state.stack.filter((e) => e !== entry && e.stage === "targeting" && askedAlike(e, entry));

/** Apply the chosen targets, then ask for the next trigger's, if any. */
export function resolveTriggerTargets(state, awaiting, indices, rng = null, extra = {}) {
  const choice = triggerTargetsChoice(state, awaiting);
  const option = choice.options[indices?.[0]];
  if (!Array.isArray(indices) || indices.length !== 1 || !option) throw new Error("Invalid selection");
  /* "All remaining" (ROB-702): refused, with what to do instead, where that target can't take every one of them. */
  const all = extra?.allRemaining === true;
  if (all && option.allRemaining !== true)
    throw new Error(`${option.label} can't be the target of every remaining ${state.stack.find((e) => e.stackId === awaiting.stackId)?.name ?? "such"} trigger. Choose a target for this one.`);
  const {entry, context} = targeting(state, awaiting.stackId);
  state.awaiting = null;
  /* "Choose one at random" (Summon: Magus Sisters; CR 700.2): the game's random stream (rng.mjs) picks one of the modes that
     could be chosen -- one with a legal way to aim it (CR 603.3c) -- and its controller is then asked its targets. */
  if (option.random) {
    if (!rng) throw new Error("A mode chosen at random needs the game's random stream");
    const able = entry.script.modal.modes.map((_, i) => i).filter((i) => modalWaysOf(state, entry.script.modal, context, entry.script.modal.modes.map((__, j) => j).filter((j) => j !== i), 1).length);
    entry.randomMode = rng.pick(able);
    askTriggerTargets(state);
    return [];
  }
  /* A modal trigger: none chosen, and it is removed from the stack (CR 603.3c); else what resolves is the chosen modes'. */
  if (entry.script.modal) {
    if (option.none) {
      state.stack.splice(state.stack.indexOf(entry), 1);
      askTriggerTargets(state);
      return [];
    }
    const {modal, ...rest} = entry.script;
    /* The modes chosen, remembered on the permanent for its next time (modesTaken) -- once chosen, chosen, whatever then
       becomes of this trigger. */
    const source = modal.unchosen && entry.cardId !== null ? state.objects[entry.cardId] : undefined;
    if (source) {
      source.modesChosen = {...(source.modesChosen ?? {}), [entry.abilityId]: [...modesChosenBy(state, source, entry.abilityId, modal.unchosen), ...option.modes]};
      if (modal.unchosen === "turn") source.modesChosenOn = {...(source.modesChosenOn ?? {}), [entry.abilityId]: state.turn};
    }
    entry.script = {...rest, ...modalScript(modal, option.modes)};
    entry.modes = [...option.modes];
  }
  /* Its modes chosen as it is put on the stack (CR 603.3c): a dilemma faced (Melkotian Adjudicator; ROB-636). */
  const faced = dilemmaFaced(state, entry);
  entry.targets = structuredClone(option.targets);
  /* Its counted targets, if it has any, picked next. */
  if (entry.targets.some(isChoosing) && askCounted(state, entry)) return faced;
  entry.stage = "waiting";
  /* "All remaining" (ROB-702): each other trigger asked the same, still unaimed, aimed the same way -- as if each were answered
     with this target in turn (CR 603.3d); those of another kind are still asked. */
  const alike = all ? stillToAim(state, entry) : [];
  for (const other of alike) {
    other.targets = structuredClone(targetChoices(state, other.script.targets, targeting(state, other.stackId).context).find((w) => aimKey(w) === aimKey(option.targets)));
    other.stage = "waiting";
  }
  askTriggerTargets(state);
  /* What it is aimed at becomes its target (ward, CR 702.21a); and aimed at an opponent or what is theirs, a crime (CR 700.13). */
  return [...faced, ...[entry, ...alike].flatMap((e) => [...becameTarget(state, e), ...crimeCommitted(state, e)])];
}

function putOnStack(state, triggers) {
  for (const trigger of triggers) {
    const entry = pushAbility(state, {
      sourceId: state.objects[trigger.source.cardId] ? trigger.source.cardId : null,
      controller: trigger.controller,
      abilityId: trigger.abilityId,
      kind: "trigger",
      script: trigger.script ?? null,
      about: trigger.about ?? null,
      /* A permanent's own "when this dies" reads it as it last existed (CR 603.10a): "its power", "for each +1/+1 counter on
         this creature". Only its own departure: another creature's last state is what "that creature" means, not "this". */
      lastKnown: trigger.cause && trigger.cause.cardId === trigger.source?.cardId && !state.objects[trigger.source.cardId] ? trigger.cause : trigger.lastKnown ?? null,
      spent: trigger.spent ?? null,
      paidFor: trigger.paidFor ?? null,
      offspring: trigger.offspring === true,
      squad: trigger.squad ?? 0,
      kicked: trigger.kicked ?? 0,
      x: trigger.x ?? null,
      /* A delayed trigger's source, as it was when the trigger was made (CR 701.27f). */
      sourceTransforms: trigger.sourceTransforms,
      /* What its source is called: a source gone before its trigger was put on the stack, as it last was (CR 113.7a, 603.10a) --
         a token's among them -- and one of the game's own, which has none, its designation (CR 725.2). */
      name: trigger.source?.name ?? null,
    });
    /* Its targets are asked for once every trigger of the round is on the stack (askTriggerTargets) -- and a modal one's
       modes with them (CR 603.3c). */
    if ((entry.script?.targets ?? []).length || entry.script?.modal) entry.stage = "targeting";
    /* A total divided among its targets (Dragonlord Atarka; ROB-598, CR 603.3d, 601.2d): counted as it goes on the stack, and no
       more targets than it (rules/division.mjs); how it is divided is announced once they are chosen (askDivision). */
    if (trigger.script?.divided && entry.script) {
      const total = Math.max(0, amountOf(state, trigger.script.divided.total, {controller: entry.playerId, source: entry.cardId}));
      entry.divided = {target: trigger.script.divided.target, total};
      entry.script.targets = divisionSpecs(entry.script.targets, entry.divided, total);
    }
    /* Not its own departure's trigger: which object its source was, for "another target creature" as its targets are chosen
       (targeting, above) -- there `became` is the card it became, here the permanent it was. */
    if (trigger.lastKnown && entry.cardId === null && trigger.cause?.cardId !== trigger.source?.cardId) entry.anotherThan = trigger.lastKnown.cardId;
    if (trigger.modesChosen) entry.modesChosenWas = [...trigger.modesChosen];
    /* Its source gone before it reached the stack, an ability that names "this card" keeps which object that was, for the card
       it became (Angelic Destiny: the Aura put into the graveyard after its creature died, CR 400.7, 704.5m; script/bind.mjs). */
    if (entry.cardId === null && Number.isInteger(trigger.source?.cardId) && JSON.stringify(entry.script?.effects ?? []).includes('"this card"'))
      entry.sourceWas = trigger.source.cardId;
    const at = state.pendingTriggers.indexOf(trigger);
    if (at >= 0) state.pendingTriggers.splice(at, 1);
  }
}

/** The ordering choice (§12.1), for a player with more than one trigger waiting. */
export function triggerChoice(state, awaiting) {
  const mine = state.pendingTriggers.filter((t) => t.controller === awaiting.player);
  return {
    id: `order-triggers:${state.turn}:${awaiting.player}`,
    title: "Choose the order your triggers go on the stack",
    mode: "order",
    min: mine.length,
    max: mine.length,
    options: mine.map((trigger, index) => ({
      index,
      /* The ability's own words, because "trigger 1" and "trigger 2" is not a choice anybody can
         make. The source is named too, since a player may control two copies of one card. */
      label: `${trigger.source.name}: ${trigger.text}`,
      cardId: trigger.source.cardId,
    })),
  };
}

/**
 * Apply the ordering. The FIRST index chosen goes on the stack first, so it resolves last — which
 * is what the choice's title has to mean to a player, and what the board shows.
 */
export function resolveTriggerOrder(state, awaiting, indices) {
  const choice = triggerChoice(state, awaiting);
  const mine = state.pendingTriggers.filter((t) => t.controller === awaiting.player);
  if (!Array.isArray(indices) || indices.length !== mine.length)
    throw new Error("Order all of the triggers");
  if (new Set(indices).size !== indices.length) throw new Error("Invalid selection");
  const ordered = indices.map((index) => {
    if (!choice.options[index]) throw new Error("Invalid selection");
    return mine[index];
  });
  putOnStack(state, ordered);
  state.awaiting = null;
  /* Somebody else may still have triggers waiting, and may also have an ordering to make. */
  if (!openTriggers(state)) askTriggerTargets(state);
  return [];
}
