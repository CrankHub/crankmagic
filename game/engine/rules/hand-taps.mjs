/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CASTS A PLAYER CAN PAY FOR BY TAPPING BY HAND (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.3).
 *
 * A cast is offered when the pool pays for it, or when plain sources can be tapped for it as it is cast (rules/actions.mjs, tapUnits).
 * A source that asks something of its player is left out of that, rightly: mana for one kind of spell only, mana that does something when
 * it is spent, a color that costs a life, a filter that costs mana, a Treasure. A person taps those by hand first. An AI seat never did,
 * so four commanders in eight games were never cast, two of them with the color on the battlefield.
 *
 * This finds those taps for a seat's hand and command zone, cheapest first, and tries them on a copy of the game: what comes back is a
 * cast the rules offer once they are made. It reads the game and changes nothing. Same game, same answer.
 */
import {parseManaCost, manaValue, sourceTapPlans, splitsFor, automaticPayment, canPay, paymentOptions, poolSize, MANA_KEYS} from "./mana.mjs";
import {manaOffers, manaAlternatives, splitOf, castCost, legalActions, applyAction} from "./actions.mjs";
import {abilitiesOf, deriving} from "./layers.mjs";
import {poolFor, wouldPay} from "./restricted-mana.mjs";
import {commanderTax} from "./commander.mjs";
import {cardsIn} from "../state/index.mjs";

/** What a way to pay costs its player, in mana: a life, and a permanent used up. */
export const LIFE_PRICE = 0.25, USED_PRICE = 1;
/** Life is never paid below this. */
const LIFE_KEPT = 3;
/* How many spells are tried in one decision, the ways tried for each filter, and the steps in all. */
const MOST_SPELLS = 6, MOST_WAYS = 3, MOST_STEPS = 200, MOST_FILTERS = 2;

/* What tapping it does besides, as life: only damage to its own player is read; anything else is not weighed here. */
const pain = (ability) => {
  const then = ability.then ?? [];
  if (!then.every((e) => e.effect === "dealDamage" && e.who === "you" && Number.isInteger(e.amount))) return null;
  return then.reduce((n, e) => n + e.amount, 0) + (Number.isInteger(ability.payLife) ? ability.payLife : 0);
};

/* This player's sources for this spell: `units` for the planner (rules/mana.mjs, sourceTapPlans), each output the mana it makes, and
   what it costs beside it; `filters`, the ones that take mana first. */
function sourcesFor(state, player, id, offers, cost) {
  const units = new Map(), filters = [];
  const ways = [];
  for (const o of offers) {
    if (o.costChoice || o.extra) continue;
    const ability = abilitiesOf(state, o.objectId).find((a) => a.id === o.abilityId);
    if (ability && !ability.cost) for (const mana of o.split ? splitsFor(o.split, cost) : [o.mana]) ways.push({ability, o, mana});
  }
  /* A filter is offered only once the pool can pay for it, so it is read off the battlefield. */
  for (const objectId of state.zones.battlefield) {
    const object = state.objects[objectId];
    if (object.controller !== player || object.tapped || (object.types ?? []).includes("Creature")) continue;
    for (const ability of abilitiesOf(state, objectId)) if (ability.kind === "mana" && ability.cost && ability.zone !== "hand") {
      const split = splitOf(state, player, ability, objectId);
      for (const mana of split ? splitsFor(split, cost) : manaAlternatives(state, player, ability, objectId)) ways.push({ability, o: {objectId, abilityId: ability.id}, mana});
    }
  }
  for (const {ability, o, mana} of ways) {
    if (!(ability.tapSelf || ability.sacrificeSelf) || ability.sacrifice || ability.tapCreature || ability.discardCost || ability.exileFromGraveyard || ability.exileSelf || ability.counterCost
      || ability.countersFirst || ability.millCost || ability.cantSpend || !poolSize(mana ?? {})) continue;
    if (ability.spendOnly && !wouldPay(state, player, ability.spendOnly, o.objectId, {spell: id})) continue;
    const life = pain(ability);
    if (life === null) continue;
    const way = {objectId: o.objectId, abilityId: ability.id, mana, life, used: ability.sacrificeSelf ? 1 : 0};
    if (ability.cost) {filters.push({...way, cost: parseManaCost(ability.cost)}); continue;}
    if (!units.has(o.objectId)) units.set(o.objectId, {id: o.objectId, outputs: {}, ways: {}});
    const unit = units.get(o.objectId), key = `${MANA_KEYS.filter((k) => mana[k]).map((k) => `${k}${mana[k]}`).join("")}${"!".repeat(life)}${way.used ? "$" : ""}`;
    unit.outputs[key] ??= mana; unit.ways[key] ??= way;
  }
  return {units: [...units.values()], filters};
}

const priceOf = (steps) => steps.reduce((n, s) => n + LIFE_PRICE * s.life + USED_PRICE * s.used, 0);
/* The units with only the outputs within this much trouble: 0 free, 1 with life, 2 with a permanent used up. */
const within = (units, most) => units.map((u) => ({...u, outputs: Object.fromEntries(Object.entries(u.outputs).filter(([k]) => (u.ways[k].used ? 2 : u.ways[k].life ? 1 : 0) <= most))}))
  .filter((u) => Object.keys(u.outputs).length);

/* The cheapest taps that pay `cost` on top of this pool, in order, or null. */
function plan(units, filters, pool, cost, life, budget, depth = 0) {
  if ((budget.left -= 1) < 0) return null;
  for (let most = 0; most <= 2; most += 1) {
    const found = sourceTapPlans(within(units, most), pool, cost, 12).map((p) => p.taps.map((t) => units.find((u) => u.id === t.id).ways[t.color]))
      .filter((steps) => steps.reduce((n, s) => n + s.life, 0) <= life).sort((a, b) => priceOf(a) - priceOf(b));
    if (found.length) return found[0];
  }
  if (depth >= MOST_FILTERS) return null;
  let best = null;
  for (const f of filters) {
    if (f.life > life) continue;
    for (const paid of sourceTapPlans(within(units.filter((u) => u.id !== f.objectId), 0), pool, f.cost, MOST_WAYS)) {
      const left = {...pool};
      for (const t of paid.taps) plus(left, units.find((u) => u.id === t.id).outputs[t.color]);
      /* The pool pays it only one way, or the rules would ask which: left to a person. */
      const ways = paymentOptions(left, f.cost, {life: 0}, 2);
      if (ways.length !== 1) continue;
      for (const k of MANA_KEYS) left[k] = (left[k] ?? 0) - (ways[0].mana[k] ?? 0);
      plus(left, f.mana);
      const spent = new Set([f.objectId, ...paid.taps.map((t) => t.id)]);
      const rest = plan(units.filter((u) => !spent.has(u.id)), filters.filter((g) => !spent.has(g.objectId)), left, cost, life - f.life, budget, depth + 1);
      if (!rest) continue;
      const steps = [...paid.taps.map((t) => units.find((u) => u.id === t.id).ways[t.color]), f, ...rest];
      if (!best || priceOf(steps) < priceOf(best) || (priceOf(steps) === priceOf(best) && steps.length < best.length)) best = steps;
    }
  }
  return best;
}

/* Mana counted in a plan's own sum, never in a player's pool (rules/restricted-mana.mjs, addPoolMana, is the only way into that). */
function plus(sum, mana) {for (const k of MANA_KEYS) sum[k] = (sum[k] ?? 0) + (mana[k] ?? 0);}
const sameMana = (a, b) => MANA_KEYS.every((k) => (a?.[k] ?? 0) === (b?.[k] ?? 0));
const offerOf = (offers, step) => offers.find((o) => o.objectId === step.objectId && o.abilityId === step.abilityId && !o.costChoice && !o.extra && (o.split !== undefined || sameMana(o.mana, step.mana)));

/* The spells in a seat's command zone and hand, but these, each with its cost now: its commander first, then the largest. */
const spellsHeld = (state, player, have = new Set()) => ["command", "hand"].flatMap((from) => cardsIn(state, from, player).map((id) => ({id, from})))
  .filter(({id}) => !have.has(id) && state.objects[id].manaCost && !(state.objects[id].types ?? []).includes("Land"))
  .map(({id, from}) => {
    const {cost, x} = castCost(state, player, id, from === "command" ? commanderTax(state, player, id) : 0);
    return {id, from, cost: {...cost, generic: cost.generic + x}, size: manaValue(cost)};
  })
  .sort((a, b) => Number(b.from === "command") - Number(a.from === "command") || b.size - a.size || a.id - b.id);

/**
 * How an AI seat asked how much of each color its mana is (rules/actions.mjs, splitOf) splits it: `{indices, amounts}`, so that with
 * what stays in its pool it pays for its commander, or else the largest spell it holds that some split pays for. Null when that is not
 * what is asked, or no split pays for anything: any split does then.
 */
export function splitAnswer(state) {
  const {kind, player, action} = state.awaiting ?? {};
  if (kind !== "choose-cost" || !action?.split || action.mana) return null;
  const ability = abilitiesOf(state, action.objectId).find((a) => a.id === action.abilityId);
  const paid = ability?.cost ? automaticPayment(state.players[player].manaPool, parseManaCost(ability.cost), {life: 0})?.mana ?? {} : {};
  for (const {id, cost} of deriving(state, () => spellsHeld(state, player))) {
    if (ability?.spendOnly && !wouldPay(state, player, ability.spendOnly, action.objectId, {spell: id})) continue;
    const pool = poolFor(state, player, {spell: id});
    for (const mana of splitsFor(action.split, cost)) {
      const have = Object.fromEntries(MANA_KEYS.map((k) => [k, (pool[k] ?? 0) - (paid[k] ?? 0) + (mana[k] ?? 0)]));
      if (canPay(have, cost, {life: 0})) return {indices: [], amounts: action.split.colors.map((c) => (mana[c] ?? 0) / action.split.times)};
    }
  }
  return null;
}

/**
 * The casts `player` could pay for by tapping by hand, that are not on offer among `offered` (their legal actions now). Each is the
 * offer as the rules would make it once the taps are made, with `first`, the tap to make now -- one of `offered` -- `taps`, every
 * permanent tapped, and `price`, what the taps cost beside mana. Only in their own main phase with the stack empty.
 */
export function handTaps(state, player, offered) {
  if (state.activePlayer !== player || state.stack.length || !["MAIN1", "MAIN2"].includes(state.phase) || state.awaiting) return [];
  const offers = offered.filter((a) => a.kind === "activate-mana");
  if (!offers.length) return [];
  const have = new Set(offered.filter((a) => a.kind === "cast").map((a) => a.objectId));
  const tried = deriving(state, () => spellsHeld(state, player, have).slice(0, MOST_SPELLS)
    .map((s) => {
      const {units, filters} = sourcesFor(state, player, s.id, offers, s.cost);
      return {...s, steps: plan(units, filters, poolFor(state, player, {spell: s.id}), s.cost, state.players[player].life - LIFE_KEPT, {left: MOST_STEPS})};
    }));
  const out = [];
  for (const {id, steps} of tried) {
    if (!steps?.length) continue;
    const first = offerOf(offers, steps[0]);
    if (!first) continue;
    const copy = structuredClone(state);
    try {
      for (const step of steps) {
        const now = manaOffers(copy, player), tap = offerOf(now, step);
        if (!tap || copy.awaiting) throw new Error("that tap is not there");
        applyAction(copy, player, tap.split ? {...tap, mana: step.mana} : tap, {offered: now});
      }
      if (copy.awaiting || copy.priorityPlayer !== player) continue;
      for (const a of legalActions(copy, player)) if (a.kind === "cast" && a.objectId === id) out.push({...a, first, taps: steps.map((s) => s.objectId), price: priceOf(steps)});
    } catch { /* The rules would not have it so: no cast this way. */ }
  }
  return out;
}
