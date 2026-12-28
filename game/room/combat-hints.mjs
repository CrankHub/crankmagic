/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A BLOCK WOULD DO, FOR THE BOARD (Linear ROB-736, playtest finding B10; the shape of ROB-362's attack hints).
 *
 * The board used to work a forecast out from the cards it could see, and was wrong in seven games: a first striker that "could
 * trade", a double striker that "kills no blocker", a 0/6 that hit for six. These are the engine's own answers: who may block
 * (`canBlock` and `canBlockAttacker`, so the hint and the ruling agree), and what one blocker against one attacker would do,
 * with first strike, double strike, deathtouch, indestructible, protection, trample and damage by toughness. Public facts only.
 *
 * A HINT THAT CAN BE WRONG IS NOT GIVEN. Where a trigger of either side changes power or toughness as the attack or the block
 * is declared (Jumbo Cactuar, bushido), or menace makes a single block no block, the pair says `unknown` and the board says
 * nothing about it.
 *
 * On `declare-attackers` options: `hints: {couldBlock: [{cardId, kills, dies, unknown?}]}`.
 * On `declare-blockers` options:  `hints: {kills, dies, through, unknown?}`.
 * `kills`: the blocker would destroy the attacker. `dies`: the attacker would destroy the blocker. `through`: the trample
 * damage that would reach what is attacked past this blocker alone (CR 702.19b). Pumps, tricks and a second blocker are not
 * modeled.
 */

import {canBlock} from "../engine/rules/combat.mjs";
import {canBlockAttacker, dealsFirstStrike, dealsRegular, lethalNeededFrom} from "../engine/keywords/combat.mjs";
import {abilitiesOf, controllerOf, keywordsOf, toughnessOf, deriving} from "../engine/rules/layers.mjs";
import {combatDamageOf} from "../engine/rules/statics.mjs";
import {protectedFrom} from "../engine/rules/protection.mjs";

const has = (state, id, keyword) => keywordsOf(state, id).includes(keyword);
const COMBAT_EVENTS = new Set(["GameEventAttackersDeclared", "GameEventBlockersDeclared"]);
const CHANGES_SIZE = /"(?:effect":"(?:pump|addCounters|setPowerToughness|switchPowerToughness|doublePower)|modal)/;

/* A triggered ability that fires on attacking or blocking and changes a creature's size: its own creature's, or (`others`)
   one that pumps whoever attacks or blocks. */
function changesSize(state, id, {others = false} = {}) {
  return abilitiesOf(state, id).some((a) => a.kind === "triggered" && COMBAT_EVENTS.has(a.trigger?.on)
    && (!others || a.trigger.who !== "self") && CHANGES_SIZE.test(JSON.stringify([a.effects ?? [], a.modal ? {modal: 1} : {}])));
}
const teamChanges = (state, player) => state.zones.battlefield.some((id) => controllerOf(state, id) === player && changesSize(state, id, {others: true}));

/* One attacker against one blocker, the two damage steps in turn (CR 510.4, 702.4b, 702.7b): lethal damage, or any damage
   from deathtouch, destroys what is not indestructible, before the next step (CR 704.5g, 704.5h). */
function duel(state, attacker, blocker) {
  const side = (id, other) => ({id,
    amount: protectedFrom(state, {card: other}, id) ? 0 : Math.max(0, combatDamageOf(state, id)),
    taken: state.objects[id].damage ?? 0, gone: false});
  const a = side(attacker, blocker), b = side(blocker, attacker);
  let through = 0;
  const trample = has(state, attacker, "Trample");
  const hurt = (to, from, amount) => {
    if (amount <= 0) return;
    to.taken += amount;
    if (!has(state, to.id, "Indestructible") && (to.taken >= toughnessOf(state, to.id) || has(state, from.id, "Deathtouch"))) to.doomed = true;
  };
  for (const step of dealsFirstStrike(state, attacker) || dealsFirstStrike(state, blocker) ? ["first", "regular"] : ["regular"]) {
    const deals = (one) => !one.gone && (step === "first" ? dealsFirstStrike(state, one.id) : dealsRegular(state, one.id));
    const aDeals = deals(a), bDeals = deals(b), blockerWasThere = !b.gone;
    let toBlocker = 0;
    if (aDeals) {
      if (!blockerWasThere) through += trample ? a.amount : 0;   /* CR 702.19d: blocked, its blocker gone */
      else if (trample) {
        const already = b.taken - (state.objects[blocker].damage ?? 0);
        toBlocker = Math.min(a.amount, Math.max(0, lethalNeededFrom(state, attacker, blocker) - already));
        through += a.amount - toBlocker;
      } else toBlocker = a.amount;
    }
    if (blockerWasThere) hurt(b, a, toBlocker);
    if (bDeals) hurt(a, b, b.amount);
    a.gone = a.doomed === true;
    b.gone = b.doomed === true;
  }
  return {kills: a.gone, dies: b.gone, through};
}

function pair(state, attacker, blocker, team) {
  if (team(controllerOf(state, attacker)) || team(controllerOf(state, blocker))
    || changesSize(state, attacker) || changesSize(state, blocker)) return {kills: false, dies: false, through: 0, unknown: true};
  return duel(state, attacker, blocker);
}

/** The decision with its hints; any other decision as it came. */
export function combatHints(state, choice) {
  const id = String(choice?.id ?? "");
  const attacks = id.startsWith("declare-attackers:"), blocks = id.startsWith("declare-blockers:");
  if (!attacks && !blocks) return choice;
  return deriving(state, () => {
    const known = new Map();
    const team = (player) => {if (!known.has(player)) known.set(player, teamChanges(state, player)); return known.get(player);};
    const options = (choice.options ?? []).map((o) => {
      if (!state.objects[o.cardId]) return o;
      if (blocks) {
        if (!state.objects[o.attackerId]) return o;
        /* Menace (CR 702.111b): one blocker is no block, so one alone says nothing. */
        return {...o, hints: has(state, o.attackerId, "Menace") ? {kills: false, dies: false, through: 0, unknown: true} : pair(state, o.attackerId, o.cardId, team)};
      }
      if (!Number.isInteger(o.defenderId)) return o;
      const could = state.zones.battlefield.filter((b) => canBlock(state, b, o.defenderId) && canBlockAttacker(state, b, o.cardId));
      const menace = has(state, o.cardId, "Menace");
      return {...o, hints: {couldBlock: (menace && could.length < 2 ? [] : could).map((b) => {
        const out = menace ? {unknown: true} : pair(state, o.cardId, b, team);
        return out.unknown ? {cardId: b, kills: false, dies: false, unknown: true} : {cardId: b, kills: out.kills, dies: out.dies};
      })}};
    });
    return {...choice, options};
  });
}
