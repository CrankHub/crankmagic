/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A SPELL DOES AND WHEN IT IS WORTH CASTING (Linear ROB-693; Rob's instructions of 2026-12-24, B1 and B3).
 *
 * Seven full game records: of 40 instants the AI seats cast, 28 went off in the seat's own upkeep or draw step -- a mass exile of
 * attackers with nobody attacking, protection with nothing to be protected from, mana that emptied before the main phase. And removal
 * went at an indestructible god three times. "The seats play the way people at a table play. That means no plays that do nothing."
 *
 * READ OFF THE CARD, NEVER ITS NAME: `useOf` reads a definition's own effects, which is what anyone reads off the card, and says what the
 * spell does and which class it is. The room hands it to every pilot with the card's other public facts (`use`; room.mjs `factsFrom`).
 *
 *   counter      counters a spell                        only in response to a spell
 *   reaction     takes the attackers, or a fog           only when it is being attacked
 *   protection   indestructible, hexproof, phasing ...   only in response to removal, a wipe, or lethal combat damage
 *   ritual       adds mana                               only in its own main phase, with a spell it pays for
 *   wipe         takes a board                           its own main phase, or the end of the turn before its own
 *   removal      takes one thing                         in response to it, when it attacks, or the end of the turn before its own;
 *                                                        on its own turn only to clear a blocker for an attack
 *   trick        a pump                                  in combat, for a creature that is in it
 *   redirect     copies or turns a spell                 only in response to one
 *   value        cards, tokens, anything else            the end of the turn before its own, or its own main phase
 *
 * Everything here is pure over the seat's view and public facts, and knows no difficulty: a level's numbers are in ladder.mjs.
 */

import {dealt, staysHome} from "./combat-read.mjs";

const MAIN = ["MAIN1", "MAIN2"];
/** The steps in which attackers are declared and damage is still to come. */
const FIGHTING = ["COMBAT_DECLARE_ATTACKERS", "COMBAT_DECLARE_BLOCKERS", "COMBAT_FIRST_STRIKE_DAMAGE"];
const isCreature = (card) => (card?.types ?? []).includes("Creature");
const isLand = (card) => (card?.types ?? []).includes("Land");
const has = (card, keyword) => (card?.keywords ?? []).includes(keyword);
const listOf = (v) => (v === undefined || v === null ? [] : [].concat(v));

/* ---- What a spell does, off its definition ---- */

const PROTECTS = ["Indestructible", "Hexproof", "Shroud"];
const PROTECT_RULES = {"protection": "hexproof", "player-hexproof": "hexproof", "hexproof-from": "hexproof"};

/* One list of effects and its target specs, read into flat facts. An amount is a number, "X", or null where the card counts it.
   `close` reads more of the card (ROB-732), for matches from `pilotRules` 10: `damageOf` the target whose power is the damage; `over` the
   target whose power a wipe spares; `revives` what it returns from the graveyard all at once; `gives` the target player whose creatures it
   grows; `drawn` that it counts the cards drawn this turn; `shares` that it and an opponent both draw; `regrows` that its target is a card
   in a graveyard, for this seat; and a spell that copies only itself is what the rest of it does. */
function readEffects(effects, specs = [], close = false) {
  const r = close ? {close} : {};
  const spec = (e) => specs[e.targets?.target ?? e.who?.target ?? 0] ?? null;
  const kindsOf = (s) => (s ? [s, ...(s.anyOf ?? [])] : []);
  const yours = (s) => kindsOf(s).some((k) => k.controller === "you");
  const permanent = (s) => kindsOf(s).some((k) => k.what === "permanent");
  const amountOf = (v) => (typeof v === "number" ? v : v === "X" || v?.x === true ? "X" : null);
  const protect = (kind, e) => {r.protects = {...(r.protects ?? {}), [kind]: true}; if (e.targets?.target === undefined) r.protectsAll = true;};
  const walk = (list) => {
    for (const e of list ?? []) {
      if (!e?.effect) continue;
      const s = spec(e), aimed = e.targets?.target !== undefined, sel = e.selector ?? {};
      if (close) {
        if (e.effect === "copySpell" && e.spells === "self") continue;
        if (e.effect === "exileUntil" && aimed && permanent(s) && !yours(s)) {r.takes = "exile"; r.until = true; continue;}
        if (e.effect === "dealDamage" && e.amount?.powerOf?.target !== undefined) r.damageOf = e.amount.powerOf.target;
        if (e.effect === "destroyAll" && sel.power?.moreThan?.powerOf?.target !== undefined) r.over = sel.power.moreThan.powerOf.target;
        if (e.effect === "moveZoneAll" && e.to === "battlefield" && sel.zone === "graveyard") r.revives = sel;
        if (e.effect === "moveZone" && e.to === "battlefield" && aimed && s?.zone === "graveyard") r.regrows = true;
        if ((e.effect === "putCounterAll" ? /^\+/.test(e.counter ?? "") : e.effect === "pumpAll" && e.power > 0) && sel.controller?.target !== undefined) r.gives = sel.controller.target;
        if (e.count?.cardsDrawnThisTurn !== undefined) r.drawn = true;
        if (e.effect === "draw" && e.who?.target !== undefined && r.draw !== undefined && r.drawsFor === "you") r.shares = true;
      }
      switch (e.effect) {
        case "counterSpell": r.counter = true; if (e.selector) r.counterAll = true; break;
        case "changeTargets": case "copySpell": r.redirect = e.effect; break;
        case "destroy": if (aimed && !yours(s)) r.destroy = true; break;
        case "moveZone":
          if (e.to === "battlefield") {r.returns = true; break;}
          if (aimed && kindsOf(s).some((k) => k.what === "spell")) {r.counter = true; break;}
          if (aimed && permanent(s)) {if (yours(s)) r.saves = true; else r.takes = e.to;}
          break;
        case "gainControl": if (aimed && !yours(s)) r.takes = "control"; break;
        case "dealDamage": if (aimed || e.who?.target !== undefined) {r.damage = amountOf(e.amount); r.face = kindsOf(s).some((k) => k.what === "player"); r.body = permanent(s);} break;
        case "fight": r.fight = true; break;
        case "sacrifice": if (e.who && e.who !== "you") r.edict = true; break;
        case "loseGame": r.wins = true; break;
        case "destroyAll": case "damageAll": case "moveZoneAll":
          if (sel.attacking) r.reaction = "attackers";
          else if (sel.what === "spell") {r.counter = true; r.counterAll = true;}
          else if (sel.what !== "card" && e.to !== "battlefield" && sel.controller !== "you") r.wipe = e.effect === "destroyAll" ? "destroy" : e.effect === "damageAll" ? "damage" : "move";
          break;
        case "pump": case "pumpAll": {
          const toughness = typeof e.toughness === "number" ? e.toughness : 0;
          if (toughness < 0) {if (e.effect === "pump") r.shrink = Math.min(r.shrink ?? Infinity, -toughness); else if (sel.controller !== "you") r.wipe = "shrink"; break;}
          const kept = (e.keywords ?? []).filter((k) => PROTECTS.includes(k));
          for (const k of kept) protect(k === "Indestructible" ? "indestructible" : "hexproof", e);
          if (!kept.length) {r.pump = true; r.pumpBy = {power: typeof e.power === "number" ? e.power : 0, toughness, keywords: e.keywords ?? [], all: e.effect === "pumpAll"};}
          break;
        }
        case "putCounter": if (aimed && !yours(s) && e.counter === "-1/-1") r.shrink = amountOf(e.count ?? 1) ?? 1; else r.other = true; break;
        case "phaseOut": if (!aimed || yours(s)) protect("phase", e); else r.takes = "phase"; break;
        case "regenerate": protect("indestructible", e); break;
        case "effectUntil":
          if (e.rule === "prevent-damage") {if (e.apply?.combat && !e.targets) r.reaction = "fog"; else protect("prevent", e);}
          else if (PROTECT_RULES[e.rule]) protect(PROTECT_RULES[e.rule], e);
          break;
        case "addMana": r.mana = e.mana ?? {}; break;
        case "draw": r.draw = amountOf(e.count ?? 1); r.drawsFor = e.who?.target !== undefined ? "target" : "you"; break;
        case "addTurn": r.wins = true; break;
        default: r.other = true;
      }
      for (const m of e.modes ?? []) walk(m.effects);
      walk(e.effects); walk(e.then); walk(e.otherwise);
    }
  };
  walk(effects);
  return r;
}

/* The class of what was read: the narrowest window it has, since a card that also draws a card is still cast for the rest. */
function classOf(r) {
  const removes = r.destroy || (r.takes && !(r.returns && r.takes === "exile")) || (r.damage !== undefined && (r.body || r.face)) || r.shrink || r.fight || r.edict;
  return r.counter ? "counter" : r.reaction ? "reaction" : r.redirect ? "redirect" : r.wipe ? "wipe" : removes ? "removal"
    : r.protects ? "protection" : r.mana ? "ritual" : r.pump && r.draw === undefined ? "trick" : "value";
}
const read = (effects, specs, close) => {const r = readEffects(effects, specs, close); return {...r, cls: classOf(r)};};

/* What a permanent does that a pilot weighs beside its body: `enters`, what its own trigger as it enters does, with `anyones` when that must
   take a creature of its own if there is no other; `strikes`, damage by the power of each creature that enters; `lord`, what it adds to
   the power of the others of its controller's, and of which subtypes. */
function permanentNow(definition) {
  const out = {};
  for (const a of definition.abilities ?? []) {
    if (a.kind === "triggered" && a.trigger?.on === "GameEventCardChangeZone" && a.trigger.to === "Battlefield") {
      if (a.trigger.who === "self" && !out.enters) {
        const r = read(a.effects, a.targets, true);
        if (r.cls === "removal") out.enters = {...r, ...((a.targets ?? []).some((t) => t.controller === undefined && !(t.min === 0) && !t.upTo) && !a.optional ? {anyones: true} : {})};
      } else if (a.trigger.who === "any" && (a.effects ?? []).some((e) => e.effect === "dealDamage" && e.amount?.powerOf === "that card" && e.targets?.target !== undefined)) out.strikes = true;
    }
    if (a.kind === "static" && a.affects?.controller === "you" && (a.affects.types ?? []).includes("Creature") && a.apply?.power > 0 && !out.lord) out.lord = {power: a.apply.power, subtypes: a.affects.subtypes ?? null};
  }
  return Object.keys(out).length ? out : null;
}

/**
 * What a card's spell does, or null for a card with none: `{instant, cls, ...}` as read above, `modes` the same for each mode of a modal
 * spell, and `uncounterable` for any card that says so. `now` is the closer reading (`close`, above), which a pilot takes in a match from
 * `pilotRules` 10 (scored-pilot.mjs, `known`); the rest is what every match before it was played by.
 */
export function useOf(definition) {
  if (!definition) return null;
  const uncounterable = (definition.abilities ?? []).some((a) => a.kind === "static" && a.rule === "cant-be-countered" && a.affects?.self === true);
  const spell = definition.spell;
  if (!spell) {
    const more = permanentNow(definition);
    return uncounterable || more ? {...(uncounterable ? {uncounterable} : {}), ...(more ? {now: more} : {})} : null;
  }
  const modal = (spell.effects ?? []).length === 1 && spell.effects[0].effect === "modal" && !spell.effects[0].chooser ? spell.effects[0] : spell.modal ?? null;
  const reading = (close) => ({instant: (definition.types ?? []).includes("Instant"), ...read(spell.effects, spell.targets, close), ...(modal ? {modes: modal.modes.map((m) => read(m.effects, m.targets, close))} : {}), ...(uncounterable ? {uncounterable} : {})});
  return {...reading(false), now: reading(true)};
}

/** What one offer does: its chosen modes read together, the one with the narrowest window first; null for no spell. */
export function readOffer(action, facts) {
  const use = facts(action?.label)?.use;
  if (!use || !use.cls || action.kind !== "cast") return null;
  if (!use.modes || !Array.isArray(action.modes) || !action.modes.length) return use;
  const chosen = action.modes.map((i) => use.modes[i]).filter(Boolean);
  const merged = Object.assign({}, ...chosen.slice().reverse());
  return {...merged, instant: use.instant, cls: classOf(merged)};
}

/** Whether an offer is meant for an opponent's things. The engine's word for it, corrected where the card says otherwise: -4/-4 is not a
    gift, and cards drawn are not a punishment because the spell shuffles itself away. */
export function meantForThem(action, facts) {
  const r = readOffer(action, facts);
  if (!r) return action?.hostile === true;
  if (r.cls === "counter" || r.cls === "removal") return true;
  if (r.shares) return true;
  if (r.regrows || r.gives !== undefined) return false;
  if (r.cls === "protection" || (r.draw !== undefined && r.drawsFor === "target")) return false;
  return action.hostile === true;
}

/* ---- When ---- */

/* One look at the board a view: a seat is offered a spell once for each way to aim it, and every one of them asks. */
const looked = new WeakMap();
const look = (view) => looked.get(view) ?? (() => {
  const cards = (view.players ?? []).flatMap((p) => p.zones?.Battlefield?.cards ?? []), seen = {cards, where: new Map(cards.map((c) => [c.cardId, c]))};
  looked.set(view, seen);
  return seen;
})();
const board = (view) => look(view).cards;
const targetsOf = (x) => (x?.targets ?? []).flat().filter(Boolean);
const names = (x, card) => targetsOf(x).some((t) => t.kind === "object" && t.id === card.cardId);

/** Whether the next turn is this seat's: the next living seat after the one whose turn it is. */
export function nextIsMine(view, seat) {
  const n = view.players.length;
  for (let i = 1; i < n; i += 1) {
    const p = view.players[(view.turnPlayerId + i) % n];
    if (p.health?.status === "active") return p.playerId === seat;
  }
  return false;
}
export const endBeforeMine = (view, seat) => view.phase === "END_OF_TURN" && view.turnPlayerId !== seat && nextIsMine(view, seat);
export const inOwnMain = (view, seat) => view.turnPlayerId === seat && MAIN.includes(view.phase);
/** The attacks on this seat, while there is still damage to come. */
export const attacksOn = (view, seat) => (FIGHTING.includes(view.phase) ? view.combat?.attacks ?? [] : []).filter((a) => a.defender === seat);

/** What is on the stack against this seat: every opposing spell or ability, with the permanents of its own that it is aimed at. */
export function comingAt(view, seat, facts) {
  const mine = new Map(board(view).filter((c) => c.controller === seat).map((c) => [c.cardId, c]));
  return (view.stack ?? []).filter((e) => e.playerId !== seat).map((e) => {
    const use = e.kind === "spell" ? facts(e.name)?.use ?? null : null;
    return {entry: e, use, at: targetsOf(e).map((t) => (t.kind === "object" ? mine.get(t.id) : null)).filter(Boolean)};
  });
}

/* Whether this protection stops that: an opposing spell that takes what it is aimed at, or a wipe. */
function saves(protects, use, all) {
  if (!use) return false;
  const kills = use.destroy || use.damage !== undefined || use.wipe === "destroy" || use.wipe === "damage" || use.fight;
  if (protects.phase) return true;
  if (protects.indestructible && kills) return true;
  if (protects.prevent && (use.damage !== undefined || use.wipe === "damage")) return true;
  return Boolean(protects.hexproof && !all && !use.wipe);
}

/* A creature of this seat's that combat is about to kill, worked out by the caller's `fight` (scored-pilot.mjs). */
function dyingInCombat(view, seat, fight) {
  if (!["COMBAT_DECLARE_BLOCKERS", "COMBAT_FIRST_STRIKE_DAMAGE"].includes(view.phase) || !fight) return [];
  const where = look(view).where, out = [];
  for (const a of view.combat?.attacks ?? []) {
    const attacker = where.get(a.attacker), blockers = listOf(a.blockers).map((b) => where.get(b?.cardId ?? b)).filter(Boolean);
    if (!attacker || !blockers.length) continue;
    if (attacker.controller === seat && blockers.some((b) => fight(attacker, b).attackerDies)) out.push(attacker);
    for (const b of blockers) if (b.controller === seat && fight(attacker, b).blockerDies) out.push(b);
  }
  return out;
}

/** The permanents of its own this protection would save now, by what is on the stack or in combat. */
export function savedBy(view, seat, action, facts, {fight = null} = {}) {
  const r = readOffer(action, facts);
  if (!r?.protects) return [];
  const mine = board(view).filter((c) => c.controller === seat);
  const covers = (c) => r.protectsAll || names(action, c) || targetsOf(action).some((t) => t.kind === "choose");
  const saved = new Map();
  for (const {use, at} of comingAt(view, seat, facts)) {
    const threatened = use?.wipe ? mine.filter((c) => (use.wipe === "move" ? !isLand(c) : isCreature(c))) : at;
    for (const c of threatened) if (covers(c) && !(has(c, "Indestructible") && r.protects.indestructible) && saves(r.protects, use, Boolean(use?.wipe))) saved.set(c.cardId, c);
  }
  if (r.protects.indestructible || r.protects.prevent || r.protects.phase) for (const c of dyingInCombat(view, seat, fight)) if (covers(c)) saved.set(c.cardId, c);
  return [...saved.values()];
}

/* A blocker in the way of an attack this seat could make now: untapped, theirs, and one of its own attackers would meet it. */
function clearsTheWay(view, seat, card) {
  if (view.phase !== "MAIN1" || !isCreature(card) || card.tapped) return false;
  const walls = board(view).filter((c) => c.controller === card.controller && isCreature(c) && !c.tapped).length;
  const ready = board(view).filter((c) => c.controller === seat && isCreature(c) && !c.tapped && !c.sick && dealt(c) > 0 && !staysHome(c)).length;
  return ready >= walls;
}

/**
 * WHETHER AN INSTANT IS CAST IN ITS WINDOW, by the table at the top: `{ok, why}`. A card that is no instant has the whole of its own main
 * phase, and, cast at any other time (flash), the window of `value`.
 */
export function windowFor(view, seat, action, facts, tools = {}) {
  const r = readOffer(action, facts), stack = view.stack ?? [], where = look(view).where;
  const said = (ok, why) => ({ok: Boolean(ok), why});
  const quiet = (view.stackSize ?? stack.length) === 0;
  const cls = r?.instant ? r.cls : "value";
  if (cls !== "value" && cls !== "wipe" && !r) return said(false, "nothing to read");
  switch (cls) {
    case "counter": return said(stack.some((e) => e.kind === "spell" && e.playerId !== seat), "in response to a spell");
    case "redirect": return said(!quiet, "in response to a spell");
    case "reaction": return said(attacksOn(view, seat).length > 0, "when it is attacked");
    case "protection": return said(savedBy(view, seat, action, facts, tools).length > 0, "in response to removal, a wipe or lethal damage");
    case "ritual": return said(inOwnMain(view, seat), "in its own main phase");
    case "trick": return said(view.phase === "COMBAT_DECLARE_BLOCKERS" && (view.combat?.attacks ?? []).some((a) => [a.attacker, ...listOf(a.blockers).map((b) => b?.cardId ?? b)].some((id) => where.get(id)?.controller === seat)), "in combat");
    case "removal": {
      if (endBeforeMine(view, seat)) return said(true, "at the end of the turn before its own");
      const aimed = targetsOf(action).map((t) => (t.kind === "object" ? where.get(t.id) : null)).filter(Boolean);
      if (aimed.some((c) => stack.some((e) => e.playerId !== seat && (e.cardId === c.cardId || names(e, c))))) return said(true, "in response to it");
      if (FIGHTING.includes(view.phase) && aimed.some((c) => (view.combat?.attacks ?? []).some((a) => a.attacker === c.cardId))) return said(true, "as it attacks");
      if (quiet && view.turnPlayerId === seat && aimed.some((c) => clearsTheWay(view, seat, c))) return said(true, "to clear a blocker");
      return said(false, "with no reason for the moment");
    }
    default: return said((quiet && inOwnMain(view, seat)) || endBeforeMine(view, seat), "at the end of the turn before its own, or in its own main phase");
  }
}

/* ---- Whether it does anything ---- */

/** Whether a removal spell read as `r` would take this permanent off the table, `x` its X: nothing destroys what is indestructible, and
    damage or a shrink short of what is left of a creature's toughness takes nothing. */
export function takesIt(r, card, x = null) {
  if (!r || !card) return false;
  if (r.takes || r.fight || r.edict) return true;
  const left = (card.toughness ?? 0) - (card.damage ?? 0), sturdy = has(card, "Indestructible");
  if (r.shrink && isCreature(card) && r.shrink >= left) return true;
  if (r.destroy && !sturdy) return true;
  if (r.damage !== undefined && r.body) {
    const n = r.damage === "X" || r.damageOf !== undefined ? x : r.damage;
    if (isCreature(card)) return !sturdy && (n === null || n >= left);
    if ((card.types ?? []).includes("Planeswalker")) return n === null || n >= (card.counters?.loyalty ?? 0);
  }
  return false;
}

/** The X a removal spell is read with: the offer's, or the power of the creature whose power is its damage. */
export const reachOf = (view, action, r) => {
  if (r?.damageOf === undefined) return action.x ?? null;
  const t = [action.targets?.[r.damageOf]].flat()[0], c = t?.kind === "object" ? look(view).where.get(t.id) : null;
  return c ? Math.max(0, c.power ?? 0) : null;
};
/** The creatures a wipe that spares what is no stronger than its target takes. */
export function takenOver(view, action, r) {
  const t = [action.targets?.[r.over]].flat()[0], c = t?.kind === "object" ? look(view).where.get(t.id) : null;
  return c ? board(view).filter((x) => isCreature(x) && (x.power ?? 0) > (c.power ?? 0) && !has(x, "Indestructible")) : [];
}
/* What the closer reading (`close`) sees a spell do nothing for: why, or null. */
function idle(view, seat, action, facts, r) {
  if (action.x === 0) return "for nothing";
  if (r.drawn && view.turnPlayerId !== seat) return "no card drawn this turn";
  if (r.revives) {
    const max = r.revives.manaValue?.max, most = max === "X" ? action.x ?? 0 : max ?? Infinity;
    const back = (p) => (p.zones?.Graveyard?.cards ?? []).filter((c) => (!r.revives.types || r.revives.types.some((t) => (c.types ?? []).includes(t))) && (facts(c.name)?.manaValue ?? 0) <= most);
    if (!(view.players ?? []).filter((p) => p.playerId === seat || !(r.revives.owner === "you" || r.revives.controller === "you")).some((p) => back(p).length)) return "nothing to bring back";
  }
  if (r.gives !== undefined) {
    const t = [action.targets?.[r.gives]].flat()[0];
    if (t?.kind === "player" && t.id !== seat) return "it would grow an opponent's creatures";
    if (targetsOf(action).some((x) => x.kind === "object" && (look(view).where.get(x.id)?.controller ?? seat) !== seat)) return "it would help an opponent's creature";
    if (!board(view).some((c) => c.controller === seat && isCreature(c))) return "no creature of its own";
  }
  if (r.over !== undefined && !takenOver(view, action, r).some((c) => c.controller !== seat)) return "nothing to wipe";
  return null;
}

/** Whether a spell would change anything in the state it is cast in: `{ok, why}`. Pure; every level asks it, and the measure does too. */
export function doesSomething(view, seat, action, facts, tools = {}) {
  const r = readOffer(action, facts), said = (ok, why) => ({ok: Boolean(ok), why});
  if (!r) return said(true, "");
  const nothing = r.close ? idle(view, seat, action, facts, r) : null;
  if (nothing) return said(false, nothing);
  const where = look(view).where, aimed = targetsOf(action);
  if (r.cls === "removal") {
    const things = aimed.filter((t) => t.kind === "object").map((t) => where.get(t.id)).filter((c) => c && (r.damageOf === undefined || c.controller !== seat));
    if (things.length && !things.some((c) => takesIt(r, c, reachOf(view, action, r)))) return said(false, `${action.label} would not take ${things[0].name}`);
    if (r.damage === "X" && action.x === 0) return said(false, "for nothing");
    return said(true, "");
  }
  if (r.cls === "reaction") return said(attacksOn(view, seat).length > 0, "nobody is attacking it");
  if (r.cls === "protection") return said(savedBy(view, seat, action, facts, tools).length > 0, "nothing to be saved from");
  if (r.cls === "counter") return said((view.stack ?? []).some((e) => e.kind === "spell" && e.playerId !== seat), "nothing to counter");
  if (r.cls === "ritual") return said(inOwnMain(view, seat), "the mana would empty");
  if (r.cls === "wipe") return said(board(view).some((c) => c.controller !== seat && !isLand(c)), "nothing to wipe");
  if (r.draw === "X" && !(action.x > 0)) return said(false, "for nothing");
  return said(true, "");
}
