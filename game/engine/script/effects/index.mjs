/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE EFFECT REGISTRY: WHERE A CARD DEFINITION STOPS BEING A DOCUMENT.
 *
 * `docs/engine/PLAN.md` §6, phase 2.2 — "effect primitives for the top 25 deck primitives".
 *
 * THE TWENTY-FIVE ARE MEASURED, NOT CHOSEN. `game/docs/engine-inventory.json` counted every Forge
 * API used across Rob's seven decks: 64 distinct names and 821 uses, of which the top 25 are 90.9%.
 * Building in frequency order means the first thing that works is the thing most of his cards
 * actually do, and the number is checkable rather than a judgment somebody made.
 *
 * FOUR OF THE TWENTY-FIVE ASK A PLAYER SOMETHING -- `dig`, `scry`, `discard` and `modal` -- and
 * none of them can be written as a function that returns events. They are `open`/`apply` pairs in
 * `effects/asking.mjs`, driven by `resolution.mjs`, which is what lets an effect stop half way
 * through and carry on. `runEffect` refuses to call one directly rather than running half of it.
 *
 * EVERY PRIMITIVE HAS THE SAME SHAPE: `(state, params, context, rng) => events` -- `rng` the game's random stream, for
 * "then shuffle" and "in a random order" (batch 80), handed in rather than kept. It mutates the state
 * and hands back what happened; nothing here holds a journal, for the same reason no rules module
 * does — a rollback discards the events with the state rather than leaving a record of something
 * that did not happen.
 *
 * `context` is `{controller, source, targets, x, remembered}`: who is doing this, which object it
 * came from, what it was aimed at, the value chosen for X, and the resolution's scratch space.
 */

import {isPrimitive} from "../../vocabulary.mjs";
import {bindEffect} from "../bind.mjs";
import {countEffect} from "../amount.mjs";
import {conditionHolds} from "../condition.mjs";
import {controllerOf, typesOf} from "../../rules/layers.mjs";
import {moveZone, moveZoneAll, draw, destroy, destroyAll, mill, counterSpell, sacrificeAll, digUntil, peekAndReveal, shuffle, exileUntil, mayPlay, manifest} from "./zones.mjs";
import {
  addMana, tap, untap, untapAll, tapAll, gainLife, loseLife, dealDamage,
  putCounter, putCounterAll, removeCounter, proliferate, damageAll, fight, poison, winGame, loseGame, multiplyCounters,
  exchangeLife, damageEach, moveCounters, becomeMonarch, rollDie, flipCoin, increaseSpeed,
} from "./resources.mjs";
import {
  createToken, animate, animateAll, pump, pumpAll, effectUntil, delayedTrigger, cleanup, attach, unattach, copyPermanent, regenerate, addPhase, gainControl,
  becomeCopy, earthbend, goad, immediateTrigger, investigate, phaseOut, setState, exchangeControl, incubate, emblem, leaveCombat, pair,
} from "./permanents.mjs";
import {alterAttribute} from "./attributes.mjs";
import {addTurn} from "./turns.mjs";

/**
 * The twenty-five most-used primitives across Rob's seven decks, in frequency order, with the count
 * from `game/docs/engine-inventory.json` beside each. Together they are 90.9% of 821 uses.
 */
export const TOP_25 = Object.freeze([
  "moveZone",       /* ChangeZone 100 */
  "addMana",        /* Mana 97 */
  "draw",           /* Draw 69 */
  "createToken",    /* Token 67 */
  "tap",            /* Tap 55 */
  "cleanup",        /* Cleanup 41 */
  "destroy",        /* Destroy 41 */
  "putCounter",     /* PutCounter 30 */
  "gainLife",       /* GainLife 28 */
  "loseLife",       /* LoseLife 27 */
  "dealDamage",     /* DealDamage 24 */
  "pump",           /* Pump 23 */
  "proliferate",    /* Proliferate 21 */
  "modal",          /* Charm 20 — 2.2b, asks which mode */
  "pumpAll",        /* PumpAll 19 */
  "effectUntil",    /* Effect 16 */
  "dig",            /* Dig 12 — 2.2b, asks which card */
  "scry",           /* Scry 11 — 2.2b, asks top or bottom */
  "discard",        /* Discard 7 — 2.2b, asks which card */
  "moveZoneAll",    /* ChangeZoneAll 7 */
  "animate",        /* Animate 7 */
  "counterSpell",   /* Counter 7 */
  "untap",          /* Untap 6 */
  "putCounterAll",  /* PutCounterAll 6 */
  "delayedTrigger", /* DelayedTrigger 5 */
]);

/**
 * The four that ask a player something.
 *
 * They are deliberately NOT in `EFFECTS`, because `EFFECTS` is the set of things that can be called
 * as `(state, params, context) => events` and none of these can: each is an `open`/`apply` pair in
 * `effects/asking.mjs`, driven by `resolution.mjs`. Putting a throwing stub in the registry would
 * have made "is this built" answer yes to something no caller can use.
 */
export const NEEDS_A_DECISION = Object.freeze(["mergePermanent", "ringTempts", "dig", "scry", "surveil", "discard", "modal", "chooseCard", "proliferate", "sacrifice", "populate", "amass", "unlessPays", "copySpell", "chooseType", "chooseColor", "play", "changeTargets", "empowerJace", "twoPiles", "chooseSource", "vote",
  /* "Choose an opponent" (Faramir, Prince of Ithilien; Master Table column AL load): which, unless there is only one. */
  "choosePlayer",
  /* Connive (CR 701.50): which permanent connives next, and what its controller discards. */
  "connive",
  /* Explore (CR 701.44): whether the revealed nonland card goes to the graveyard. */
  "explore",
  /* "Look at the top three cards of your library, then put them back in any order" (Ponder; wave 4b): their order. */
  "rearrangeTop",
  /* "Choose a nonland card name" (CR 201.3; ROB-586, Tamiyo, Collector of Tales): which name. */
  "chooseCardName",
  /* "You may reselect which player or permanent target attacking creature is attacking" (Misleading Signpost; precons B,
     CR 508.7): which, or none. */
  "reselectAttack"]);

/* What "each" ranges over (`repeatFor`), each with what it binds: a player -- in turn order from the active player
   (CR 101.4) -- as "that player"; a creature as "that card", and its controller as "that player". */
export function eachOf(state, each, context, params = {}) {
  const seats = state.players.map((p) => p.id), from = seats.indexOf(state.activePlayer ?? 0);
  const players = [...seats.slice(from), ...seats.slice(0, from)].filter((id) => !state.players[id].lost);
  if (each === "player") return players.map((player) => ({player}));
  if (each === "opponent") return players.filter((player) => player !== context.controller).map((player) => ({player}));
  if (each === "creature") return state.zones.battlefield.filter((id) => typesOf(state, id).includes("Creature")).map((card) => ({card, player: controllerOf(state, card)}));
  /* "One or two target creatures you control EACH deal damage equal to their power to target creature an opponent controls"
     (Common Goal; ROB-636, CR 608.2b, 608.2c): each object chosen for the first target that is still legal as the resolution began
     (script/bind.mjs, recheckTargets, drops a counted target's illegal ones), as "that card" -- its controller, or its owner off the battlefield, "that
     player" -- each doing it in turn. */
  if (each === "first target") return [].concat((context.targets ?? [])[0] ?? []).filter((t) => t?.kind === "object" && state.objects[t.id])
    .map((t) => ({card: t.id, player: state.objects[t.id].zone === "battlefield" ? controllerOf(state, t.id) : state.objects[t.id].owner}));
  /* "For each of those cards, pay 4 life or put the card on top of your library" (Sylvan Library): each card an earlier effect
     remembered, still there, in the order it was chosen, as "that card" -- its owner "that player". */
  if (each === "remembered") return (context.remembered ?? []).filter((id) => state.objects[id]).map((card) => ({card, player: state.objects[card].owner}));
  /* "For each opponent other than defending player" (myriad, CR 702.116a): the player the attack trigger is about left out. */
  if (each === "other opponent") return players.filter((player) => player !== context.controller && player !== context.about?.player).map((player) => ({player}));
  /* "For each opponent who searches a library this way, search your library for a land card" and "then each player who searched a
     library this way shuffles" (Tempt with Discovery; CR 207.2c, 101.4): the players who did what this resolution offered them (a
     modal mode's `did`, effects/asking.mjs), in turn order, once each -- not an opponent who declined, nor one who has left the
     game (CR 800.4a). */
  if (each === "who did") return players.filter((player) => (context.whoDid ?? []).includes(player)).map((player) => ({player}));
  /* "For each money vote, choose a permanent owned by the voter and gain control of it" (Expropriate; CR 701.38): each player who
     voted for `voted` in this resolution's vote (effects/asking.mjs) -- one vote each -- in turn order, still in the game. */
  if (each === "voter") return players.filter((player) => (context.voters?.[params.voted] ?? []).includes(player)).map((player) => ({player}));
  /* "Choose an opponent. You and that player each create ..." (Benevolent Offering; ROB-636): the opponent the choosePlayer before
     it chose in this resolution (effects/asking.mjs; CR 608.2c, a player chosen, never targeted, CR 115.1), as "that player" --
     each later choosePlayer choosing anew, so two "choose an opponent"s may name two players. None chosen, or one who has left
     the game since (CR 800.4a), and it is done for nobody. */
  if (each === "chosen player") return players.filter((player) => player === context.chosenPlayer).map((player) => ({player}));
  return [];
}
/* The most passes a process repeated "again" makes: more than any library holds, so only a library run out ends it. */
const REPEAT_LIMIT = 1000;
const RANGES = Object.freeze(["player", "opponent", "first target", "creature", "remembered", "other opponent", "who did", "chosen player"]);
/** What `repeatFor` may range over: and the voters for a choice (Expropriate; card load 1128 W2-S05). */
export const REPEAT_EACH = Object.freeze([...RANGES, "voter"]);

/**
 * `repeatFor` — Forge's RepeatEach: "deals damage to each player equal to twice the number of nonbasic lands that
 * player controls". Its effects, once for each player, opponent or creature, in that order, with "that player" and
 * "that card" bound to it and every amount counted for it (CR 608.2h, each as it is done). What it repeats does not
 * stop to ask (cards/index.mjs refuses one that would).
 */
function repeatFor(state, params, context, rng = null) {
  const events = [];
  /* "Create a 1/1 ... Insect creature token, then mill a card. If an Insect card was milled this way, put a loyalty counter on
     Grist and repeat this process" (Grist, the Hunger Tide): `again`, a condition asked after each pass, the effects done once
     more while it holds -- no `each`. A pass that mills an empty library mills nothing, and the process ends there. */
  if (params.again !== undefined) {
    for (let pass = 0; pass < REPEAT_LIMIT; pass += 1) {
      for (const effect of params.effects ?? []) events.push(...runEffect(state, countEffect(state, bindEffect(effect, context), context), context, rng));
      if (!conditionHolds(state, params.again, {controller: context.controller, source: context.source ?? null, remembered: context.remembered, targets: context.targets})) break;
    }
    return events;
  }
  for (const about of eachOf(state, params.each, context, params)) {
    const each = {...context, about: {...(context.about ?? {}), ...about}};
    for (const effect of params.effects ?? []) events.push(...runEffect(state, countEffect(state, bindEffect(effect, each), each), each, rng));
    /* What the pass remembered (a token made for each opponent, `rememberMore`: Shredder, Shadow Master's "sacrifice those tokens at
       end of combat") is the resolution's, for the effects after the repetition -- and for the next pass to add to. */
    if (each.remembered !== context.remembered) context.remembered = each.remembered;
  }
  return events;
}

/**
 * `branch` — Forge's Branch: one way or the other, by a condition asked now ("draw a card if its power is 3 or greater.
 * Otherwise, put two +1/+1 counters on it"). In a resolution it is spliced into the queue (script/resolution.mjs), so a
 * question inside it can be asked; called directly (what repeats for each), what it does must not ask.
 */
function branch(state, params, context, rng = null) {
  const holds = conditionHolds(state, params.if, {controller: context.controller, source: context.source ?? null, about: context.about, remembered: context.remembered, targets: context.targets, cast: context.cast,
    movedWas: context.movedWas, searched: context.searched, lastKnown: context.lastKnown});
  const events = [];
  for (const effect of (holds ? params.then : params.otherwise) ?? []) events.push(...runEffect(state, countEffect(state, bindEffect(effect, context), context), context, rng));
  return events;
}

/** Every primitive that can be called directly. A name here the catalog does not declare is a bug. */
export const EFFECTS = Object.freeze({
  /* Speed's rise (CR 702.179; Perilous Snare, ROB-636): the game's own trigger of a player with speed (rules/trigger.mjs). */
  increaseSpeed,
  moveZone, moveZoneAll, draw, destroy, counterSpell,
  /* Past the twenty-five, by what blocks the seven decks next (docs/engine/coverage.md): a board wipe, and mill. */
  destroyAll, mill,
  addMana, tap, untap, untapAll, gainLife, loseLife, dealDamage,
  /* Card load 1128 R4 (ROB-563): "tap all untapped permanents of the chosen type target player controls" (Turnabout; CR 701.26a). */
  tapAll,
  putCounter, putCounterAll, removeCounter, proliferate,
  /* The live-game plan of 2026-10-04: "double the number of each kind of counter" (Deepglow Skate). */
  multiplyCounters,
  createToken, animate, animateAll, pump, pumpAll, effectUntil, delayedTrigger, cleanup,
  /* Phase 3, batch 6: Equip. Batch 13: a token that's a copy (CR 707). */
  attach, copyPermanent,
  /* Card load 1128 W2-S07: reconfigure's "unattach this permanent" (Lion Sash; CR 702.151a, 701.3d). */
  unattach,
  /* Batch 24: damage to each creature and each opponent. Batch 28: a regeneration shield. Batch 33: extra phases.
     Batch 36: the same for each player, opponent or creature. */
  damageAll, regenerate, addPhase, repeatFor,
  /* Wave 4d L3: "remove target attacking creature you control from combat" (Reconnaissance; CR 506.4). */
  removeFromCombat: leaveCombat,
  /* Batch 52: two creatures fight (CR 701.14). */
  fight,
  /* Batch 40: a change of control, for a turn or for good. Batch 49: every permanent a selector fits, sacrificed. */
  gainControl, sacrificeAll,
  /* Batch 58: a permanent becomes a copy (CR 707.2, layer 1). */
  becomeCopy,
  /* Batch 62: cards from the top of a library until one fits. */
  digUntil,
  /* Batch 64: poison counters on players. */
  poison,
  /* Batch 65: a land made a creature, its counters, and its return. */
  earthbend,
  /* Batch 68: "you win the game". Train C phase 2 (p6-combat): "that player loses the game" (CR 104.3e). */
  winGame, loseGame,
  /* Batch 69: goad. */
  goad,
  /* Batch 72: one way or the other, and a reflexive trigger ("when you do"). */
  branch, immediateTrigger,
  /* Batch 73: the top of a library looked at, or revealed. */
  peekAndReveal,
  /* Batch 80: a library shuffled (CR 701.24), from the game's random stream. */
  shuffle,
  /* X5k: "exile ... until this leaves the battlefield" (CR 610.3). */
  exileUntil,
  /* Rob's Priority Batch 10.3, its twenty-second slice: investigate, a Clue token (CR 701.16a). Its twenty-third: "you may
     play that card" until a time, a permission (rules/actions.mjs reads it). */
  investigate, mayPlay,
  /* The live-game plan of 2026-10-04: phasing out (CR 702.26; Teferi's Reproach). */
  phaseOut,
  /* claude/cards-faces-class: a permanent's state -- a Class's level (CR 716.2a), and transforming (CR 701.27a) -- and
     the top card of a library manifested (CR 701.40a). */
  setState, manifest,
  /* Train B (X11): life totals exchanged (CR 701.12), damage dealt by each of a set (Forge's EachDamage), and a designation
     given or taken -- monstrous (CR 701.37), prepared (CR 722.3). */
  exchangeLife, damageEach, alterAttribute,
  /* Train B (X11): counters moved from one permanent to another (CR 122.5; Tidus, Yuna's Guardian), and extra turns (CR
     500.7; Ichormoon Gauntlet). */
  moveCounters, addTurn,
  /* "Loses all abilities" (Train D): control of two permanents exchanged (CR 701.12b; Oko, Thief of Crowns). */
  exchangeControl,
  /* The library load's L1: "you get an emblem with ..." (CR 114; Teferi, Hero of Dominaria). */
  emblem,
  /* Train E: incubate (CR 701.53a; Sunfall), an Incubator token entering with +1/+1 counters. */
  incubate,
  /* Train E: "you become the monarch" (CR 725; Ginger, Queen of Sweets), and the monarch's own trigger (rules/trigger.mjs). */
  becomeMonarch,
  /* Wave 4c: "roll a d20" (CR 706; Ancient Copper Dragon), its result for what follows. */
  rollDie,
  /* The Rakdos copy deck of 2026-11-05: "flip a coin until you lose a flip" (Mirror March; CR 705). */
  flipCoin,
  /* And soulbond (CR 702.95; Mirage Phalanx): two creatures paired. */
  pair,
});

/** Whether the engine can perform this primitive at all, by either route. */
export const isBuilt = (name) => Boolean(EFFECTS[name]) || NEEDS_A_DECISION.includes(name);

/**
 * Run one effect.
 *
 * Refuses in two different ways on purpose, because they are two different problems. A name the
 * catalog does not declare is a bad document — somebody wrote `destroyCreature`. A name the catalog
 * declares and this does not implement is a gap in the engine, and saying which it is turns "why
 * did nothing happen" into a one-line answer.
 */
export function runEffect(state, effect, context = {}, rng = null) {
  const name = effect?.effect;
  if (!isPrimitive(name))
    throw new Error(`${JSON.stringify(name)} is not a primitive in the catalog (§12.2)`);
  const run = EFFECTS[name];
  if (!run) {
    const why = NEEDS_A_DECISION.includes(name)
      ? "it asks a player something; run it through resolution.mjs, which can stop and resume"
      : "it is declared in the catalog and not implemented yet";
    throw new Error(`The primitive ${name} cannot be run directly: ${why}`);
  }
  return run(state, effect, context, rng) ?? [];
}

/**
 * What follows a prevention (CR 615.5; rules/replacement.mjs, `followUps`): "each opponent mills that many cards" (The
 * Mindskinner), immediately after the damage event, done by whatever dealt the damage -- each effect bound to what the
 * damage was about and counted then. What follows never asks (cards/index.mjs refuses one that would).
 */
export function runFollowUps(state, proposal) {
  const events = [];
  for (const {effects, context} of proposal.followUps ?? [])
    for (const effect of effects) {
      /* "If damage from a creature source is prevented this way, ... that creature" (Comeuppance; ROB-606, CR 615.5): a step of
         what follows a prevention done only if its condition holds, "that card" the damage's source. */
      if (effect.if !== undefined && !conditionHolds(state, effect.if, context)) continue;
      events.push(...runEffect(state, countEffect(state, bindEffect(effect, context), context), context));
    }
  return events;
}

/** Run a list of effects in order, collecting what happened. */
export function runEffects(state, effects, context = {}, rng = null) {
  const events = [];
  for (const effect of effects ?? []) events.push(...runEffect(state, effect, context, rng));
  return events;
}
