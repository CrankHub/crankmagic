/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A CARD IN A GRAVEYARD CAN DO, IN WORDS (ROB-771; Rob, December 28, 2026: "if a card can be cast from the graveyard, I'd be
 * given the Call-to-Action for that card here"). The offers are the engine's (rules/actions.mjs, legalActions) and nothing here
 * makes or refuses one. This says of an offer what it is called and what it costs, for the button on the card, and of a card that
 * could be used from its owner's graveyard but isn't offered, why not -- only where that is certain. Words only. And of a card in
 * exile the same (ROB-780): what lets it be played from there, whoever owns it.
 */
import {cardsIn} from "../state/index.mjs";
import {parseManaCost, manaValue, poolSize} from "./mana.mjs";
import {abilitiesOf, deriving} from "./layers.mjs";
import {hasFlash} from "../keywords/timing.mjs";
import {castForbidden, flashGranted, sorceryTimeOnly} from "./statics.mjs";
import {inWords} from "../script/bind.mjs";
import {mayLookAt} from "../projection.mjs";
import {mostMana, mostOfEach} from "./priced-taps.mjs";
import {legalActions, castCost, flashbackCost, escapeWays, alternativeCosts, tapUnits, tappersInWords, graveyardFacts} from "./actions.mjs";

/* The keyword abilities a card has in a graveyard that name themselves ("Embalm {5}{W}", "Unearth—Pay eight {E}", "Renew — {B}, ..."). */
const NAMED = /^(Embalm|Encore|Eternalize|Renew|Scavenge|Unearth)\b[\s—-]*/;
const sign = (s) => (s.kind === "hybrid" ? `{${s.either.join("/")}}` : s.kind === "phyrexian" ? `{${s.color}/P}` : s.kind === "monohybrid" ? `{${s.amount}/${s.color}}`
  : s.kind === "snow" ? "{S}" : s.kind === "variable" ? "{X}" : `{${s.color}}`);
/* A cost as it is now, reductions and increases counted in: "{1}{R}{R}". */
const costText = (cost) => {
  const symbols = cost.symbols.filter((s) => s.kind !== "generic"), xs = symbols.filter((s) => s.kind === "variable");
  return `${xs.map(sign).join("")}${cost.generic || !symbols.length ? `{${cost.generic}}` : ""}${symbols.filter((s) => s.kind !== "variable").map(sign).join("")}`;
};
const otherCards = (n) => `exile ${inWords(n)} other card${n === 1 ? "" : "s"}`;
/* An ability of the card there, by its keyword or none, and its cost: the mana it asks, else the cost in the card's words. */
function abilityUse(ability) {
  const text = String(ability?.text ?? "").replace(/\s*\([^)]*\)\s*$/, ""), named = text.match(NAMED), mana = (ability?.cost ?? []).find((a) => a.atom === "mana")?.cost;
  const written = text.slice(named?.[0].length ?? 0).split(":")[0].replace(/\.$/, "");
  return {way: named?.[1] ?? "", cost: mana ?? written};
}

/**
 * What an offered action of a graveyard card is called and costs: `{way, cost, also?}` -- "Flashback", "{2}{R}"; "Escape", "{3}{R}", "exile
 * three other cards"; `way` "" for a card its own words or another card's simply let be cast or played. A card in exile is named so too
 * (ROB-780), one face down as the card it is: only a player who may look at it is ever offered it (CR 406.3b). Null for any other action.
 */
export function graveyardUse(state, player, action) {
  const id = action?.objectId, object = state.objects[id];
  if (!["graveyard", "exile"].includes(object?.zone) || !["cast", "activate", "play-land"].includes(action.kind)) return null;
  return graveyardFacts.faceUp(state, id, () => useOf(state, player, action, id));
}
function useOf(state, player, action, id) {
  if (action.kind === "play-land") return {way: "", cost: ""};
  if (action.kind === "activate") return abilityUse(abilitiesOf(state, id).find((a) => a.id === action.abilityId));
  const paid = (instead) => costText(castCost(state, player, id, 0, false, instead).cost);
  if (action.flashback) {
    const back = flashbackCost(state, player, id);
    const also = [back?.tap ? `tap ${tappersInWords(back.tap)}` : "", back?.sacrifice ? `sacrifice ${inWords(back.sacrifice.count)}` : "", back?.life ? `pay ${back.life} life` : ""].filter(Boolean).join(", ");
    return {way: back?.harmonize ? "Harmonize" : "Flashback", cost: back?.mana ? paid(back.mana) : "", ...(also ? {also} : {})};
  }
  if (action.escape !== undefined) {
    const way = escapeWays(state, player, id).find((w) => w.kind === action.escape);
    return {way: "Escape", cost: paid(way?.mana ?? ""), ...(way?.exile ? {also: otherCards(way.exile)} : {})};
  }
  if (action.alternative !== undefined) {
    const way = alternativeCosts(state, player, id).find((w) => w.index === action.alternative);
    return {way: way?.sneak ? "Sneak" : way?.graveyardToExile ? "Beam me up" : "", cost: way?.mana ? paid(way.mana) : "", ...(way?.exileOthers ? {also: otherCards(way.exileOthers)} : {})};
  }
  const permit = graveyardFacts.permission(state, player, id, "spell", action.via ?? null)?.ability;
  const {lifeCost} = graveyardFacts.terms(state, player, action);
  if (lifeCost !== null) return {way: "", cost: "", also: `pay ${lifeCost} life`};
  if (action.free || permit?.free) return {way: "", cost: "", also: "no mana cost"};
  return {way: "", cost: paid(typeof permit?.manaInstead === "string" ? permit.manaInstead : null)};
}

/* The most mana the pool and the untapped sources could make, and the colors among it, as whyNot counts them (rules/actions.mjs). */
function manaThere(state, player, id, actions) {
  const best = new Map(), colors = new Set(), pool = state.players[player].manaPool ?? {};
  for (const a of actions.filter((x) => x.kind === "activate-mana")) {
    const ability = abilitiesOf(state, a.objectId).find((x) => x.id === a.abilityId);
    best.set(a.objectId, Math.max(best.get(a.objectId) ?? 0, poolSize(a.mana ?? {}) - (ability?.cost ? manaValue(parseManaCost(ability.cost)) : 0)));
    for (const [color, n] of Object.entries(a.mana ?? {})) if (n > 0) colors.add(color);
  }
  for (const [color, n] of Object.entries(pool)) if (n > 0) colors.add(color);
  const units = graveyardFacts.priced(state) ? graveyardFacts.usable(state, player, tapUnits(state, player, undefined, true), {spell: id}) : [], each = mostOfEach(units);
  for (const u of units) best.set(u.id, Math.max(best.get(u.id) ?? 0, mostMana([u])));
  for (const [color, n] of Object.entries(each)) if (n > 0) colors.add(color);
  return {mana: poolSize(pool) + [...best.values()].reduce((n, v) => n + Math.max(0, v), 0), colors, units, each};
}

const later = (verb, mine) => (mine ? `${verb} it in your main phase, with nothing on the stack.` : `${verb} it on your own turn.`);
/* Why a card that may be cast from where it is, in one of `ways` (each the mana paid; null, its own mana cost), isn't offered: the time,
   then the mana, then its color. `there` counts the mana. `float`: the engine taps nothing for this cast, so its mana is to be in the pool. */
function whyNoCast(state, player, id, ways, permit, {mine, mainNow, float = false}, there) {
  const object = state.objects[id];
  if (castForbidden(state, player, id)) return "Something in play stops it from being cast.";
  const holder = mainNow ? null : sorceryTimeOnly(state, player);
  if (holder !== null) return `${holder} lets you cast spells only in your own main phase, with nothing on the stack.`;
  const slow = !(object.types ?? []).includes("Instant") && !hasFlash(state, id) && !flashGranted(state, player, id);
  if ((slow || permit?.ability.sorcery) && !mainNow) return later("Cast", mine);
  if (!ways.length) return "It can't be cast now: its targets, or another of its costs.";
  /* The way that asks the least mana: what it lacks is what the card lacks. */
  const {mana, colors, units, each} = there();
  const needs = ways.map((instead) => castCost(state, player, id, 0, false, instead).cost).map((cost) => ({cost, need: cost.generic + cost.symbols.filter((s) => !["generic", "variable", "phyrexian"].includes(s.kind)).length}))
    .sort((a, b) => a.need - b.need)[0];
  if (needs.need > mana) return `It costs ${costText(needs.cost)}, and you can make ${mana} mana now.`;
  /* "Mana of any type can be spent to cast it" (Hostage Taker): no color is missing. */
  if (ways.length === 1 && permit?.ability.anyMana !== true) {
    const missing = needs.cost.anyColor ? null : needs.cost.symbols.find((s) => s.kind === "colored" && !colors.has(s.color));
    if (missing) return `It needs {${missing.color}}, and nothing you have untapped makes it.`;
    const short = graveyardFacts.priced(state) && !needs.cost.symbols.some((s) => s.kind === "variable") ? graveyardFacts.short(state, player, id, needs.cost, units, each) : null;
    if (short) return short;
  }
  if (float && poolSize(state.players[player].manaPool ?? {}) < needs.need) return `It costs ${costText(needs.cost)}: tap your lands for the mana first, then cast it.`;
  return "It can't be cast now: its targets, or another of its costs.";
}

/**
 * WHY A CARD IN ITS OWNER'S GRAVEYARD CAN'T BE USED NOW, in a few words -- or null: when it is offered, when nothing would let it be used
 * from there, or when what would is not open (a permission used up, a condition not met) and no reason is certain.
 */
export function whyNotFromGraveyard(state, player, id, actions = legalActions(state, player)) {
  const object = state.objects[id];
  if (object?.zone !== "graveyard" || object.owner !== player || object.split || actions.some((a) => a.objectId === id)) return null;
  return deriving(state, () => {
    const mine = player === state.activePlayer, quiet = !state.stack.length, mainNow = mine && quiet && ["MAIN1", "MAIN2"].includes(state.phase);
    if ((object.types ?? []).includes("Land") && graveyardFacts.permission(state, player, id, "land", null)) {
      if (!mine) return later("Play", mine);
      if (graveyardFacts.landDrops(state, player) <= 0) return "You've played your land for this turn.";
      return mainNow ? null : later("Play", mine);
    }
    const abilities = object.abilities ?? [], others = cardsIn(state, "graveyard", player).length - 1;
    const exiles = (cost) => (cost ?? []).filter((a) => a.atom === "exileFromGraveyard").reduce((n, a) => n + (a.count ?? 1), 0);
    /* Each way it could be cast: the mana paid (null, its own mana cost). */
    const back = flashbackCost(state, player, id), permit = graveyardFacts.permission(state, player, id, "spell", null), ways = [];
    if (back) ways.push(back.mana);
    ways.push(...escapeWays(state, player, id).map((w) => w.mana), ...alternativeCosts(state, player, id).filter((w) => w.fromGraveyard && !w.sneak).map((w) => w.mana));
    if (permit ? permit.ability.payLife === undefined && permit.ability.free !== true : graveyardFacts.playable(state, player, "spell").includes(id)) ways.push(permit?.ability.manaInstead ?? null);
    const held = ways.length || !mainNow ? null : abilities.find((a) => a.kind === "static" && (a.rule === "escape" && !a.affects?.zone || a.rule === "alternative-cost" && a.zone === "graveyard") && exiles(a.cost) > others);
    if (held) return `It needs ${inWords(exiles(held.cost))} other cards in your graveyard to exile, and there ${others === 1 ? "is one" : `are ${others ? inWords(others) : "none"}`}.`;
    const there = () => manaThere(state, player, id, actions);
    if (ways.length) return whyNoCast(state, player, id, ways, permit, {mine, mainNow}, there);
    const ability = abilities.find((a) => a.kind === "activated" && a.zone === "graveyard");
    if (!ability) return null;
    if (ability.timing === "sorcery" && !mainNow) return later("Use", mine);
    const energy = (ability.cost ?? []).find((a) => a.atom === "payEnergy")?.count, have = state.players[player].counters?.energy ?? 0;
    if (Number.isInteger(energy) && energy > have) return `It costs ${energy} energy, and you have ${have}.`;
    const {cost} = abilityUse(ability), printed = (ability.cost ?? []).find((a) => a.atom === "mana")?.cost;
    if (printed && graveyardFacts.less(state, player, id, ability) === 0 && !/\{X\}/.test(printed)) {
      const {mana} = there();
      if (manaValue(parseManaCost(printed)) > mana) return `It costs ${cost}, and you can make ${mana} mana now.`;
    }
    return "It can't be used now: its cost, its target or its condition.";
  });
}

/** The view's graveyard cards of one seat's own, each that could be used from there but not now saying why (`why`). */
export function explainGraveyard(state, projected, seat, actions = legalActions(state, seat)) {
  for (const card of projected.players[seat]?.zones?.Graveyard?.cards ?? []) {
    const why = whyNotFromGraveyard(state, seat, card.cardId, actions);
    if (why) card.why = why;
  }
  return projected;
}

/* What would let this player play a card of exile but isn't open yet: "on a later turn" (plotted, CR 702.170d; warp, 702.185a), or on
   their own turn alone. */
const notYet = (state, player, id) => graveyardFacts.permissions(state, player).filter(({ability}) => (ability.ids ?? []).includes(id));

/**
 * WHY A CARD IN EXILE CAN'T BE PLAYED NOW BY THIS PLAYER (ROB-780), whoever owns it, or null, as of a graveyard's: when it is offered, when
 * nothing lets this player play it, or when no reason is certain. A suspended card is its owner's to wait for (CR 702.62a). One face down
 * is weighed as the card it is, only for a player who may look at it (CR 406.3b; rules/actions.mjs, permits).
 */
export function whyNotFromExile(state, player, id, actions = legalActions(state, player)) {
  const object = state.objects[id];
  if (object?.zone !== "exile" || object.split || actions.some(({objectId}) => objectId === id)) return null;
  if (object.suspended === true && !object.faceDown) {
    const n = object.counters?.time ?? 0;
    return object.owner === player && n > 0 ? `Suspended: it can be cast when its last time counter is removed, and it has ${inWords(n)}.` : null;
  }
  if (object.faceDown === true && !mayLookAt(state, object, player)) return null;
  return graveyardFacts.faceUp(state, id, () => deriving(state, () => {
    const card = state.objects[id], land = (card.types ?? []).includes("Land"), mine = player === state.activePlayer;
    const mainNow = mine && !state.stack.length && ["MAIN1", "MAIN2"].includes(state.phase);
    const permit = graveyardFacts.permission(state, player, id, land ? "land" : "spell", null);
    /* Face down it has no words of its own to be cast by (CR 406.3a): only another card's permission plays it. */
    if (!permit && (object.faceDown === true || land || !graveyardFacts.playable(state, player, "spell").includes(id)))
      return notYet(state, player, id).some(({ability}) => ability.afterTurn !== undefined && state.turn <= ability.afterTurn) ? "You can cast it on a later turn." : null;
    if (land) {
      if (!mine) return later("Play", mine);
      if (graveyardFacts.landDrops(state, player) <= 0) return "You've played your land for this turn.";
      return mainNow ? null : later("Play", mine);
    }
    const ability = permit?.ability, priced = ability?.payLife === undefined && ability?.free !== true;
    return whyNoCast(state, player, id, priced ? [ability?.manaInstead ?? null] : [], permit, {mine, mainNow, float: !graveyardFacts.tapped(state, player, "exile", id, null)}, () => manaThere(state, player, id, actions));
  }));
}

/** The view's exiled cards, in every seat's pile, each that this seat could play from there but not now saying why (`why`). */
export function explainExile(state, projected, seat, actions = legalActions(state, seat)) {
  for (const {zones} of projected.players) for (const card of zones?.Exile?.cards ?? []) {
    const why = whyNotFromExile(state, seat, card.cardId, actions);
    if (why) card.why = why;
  }
  return projected;
}
