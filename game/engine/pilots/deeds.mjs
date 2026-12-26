/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A PERMANENT HAS DONE, WHAT IT IS ABOUT TO DO, AND WHETHER IT IS ON ITS WAY OUT (Linear ROB-704;
 * docs/ai-players/GUIDANCE-2026-12-25.md, 4.4 and 4.5).
 *
 * Seven removal spells in four of Rob's games: one went at a Saga on its last chapter, one at a mana rock that had drawn its one card, one
 * at a 1/1 while a 33/37 with menace faced the caster. A card's role flags say what it could do; the table sees what it did. In order:
 *   1. a seat the board kills next turn aims at what will kill it (`dangerOf`);
 *   2. damage dealt, cards drawn and tokens made count above flags (`deedWorth`);
 *   3. nothing that is leaving, and nothing whose one trigger is spent (`leaving`, `flagsNow`);
 *   4. between equals, the leader's (scored-pilot.mjs).
 * And one leader for the whole table, the same whoever asks (`leaderAt`): nobody before each seat has had four turns, nor without a real gap.
 *
 * Everything here is off public events, the seat's projection and public card facts, never a card by name. For matches whose seats read
 * this much (room.mjs, `pilotRules` 4); an older one replays as it was played.
 */
import {has, LINKS} from "./roles.mjs";
import {dealt, staysHome} from "./combat-read.mjs";

export const DEEDS_RULES = 4;
export const reads = (view) => (view?.pilotRules ?? 0) >= DEEDS_RULES;

const isLand = (c) => (c?.types ?? []).includes("Land"), isCreature = (c) => (c?.types ?? []).includes("Creature");
const board = (view) => (view.players ?? []).flatMap((p) => p.zones?.Battlefield?.cards ?? []);

/* ---- What the room keeps ---- */
const KEPT = 200;
export const emptyDeeds = () => ({did: {}, gained: {}});
/** The deeds so far, with one action's events: by the object's id, so a permanent that leaves and returns starts again; and life gained, by
    player. A draw or a token counts for the ability whose resolving it came with, when its controller has the good of it. */
export function rememberDeeds(memory, events) {
  let next = null, waiting = [];
  const mine = () => (next ??= structuredClone(memory ?? emptyDeeds()));
  const add = (id, what, n) => {const d = mine().did; d[id] = {...d[id], [what]: (d[id]?.[what] ?? 0) + n};};
  for (const e of events) {
    const f = e?.data?.fields;
    if (!f) continue;
    if (e.kind === "GameEventPlayerDamaged" && Number.isInteger(f.source?.cardId) && f.amount > 0 && f.source.controller !== f.target?.playerId) add(f.source.cardId, "damage", f.amount);
    else if (e.kind === "GameEventPlayerLivesChanged" && f.newLives > f.oldLives) {const g = mine().gained, p = f.player.playerId; g[p] = (g[p] ?? 0) + f.newLives - f.oldLives;}
    else if (e.kind === "GameEventCardChangeZone" && f.drawn === true) waiting.push({what: "cards", player: f.to?.player?.playerId});
    else if (e.kind === "GameEventCardChangeZone" && f.createdAsToken === true && f.to?.zoneType === "Battlefield") waiting.push({what: "tokens", player: f.to?.player?.playerId});
    else if (e.kind === "GameEventSpellResolved") {
      if (f.kind !== "spell" && !f.hasFizzled && Number.isInteger(f.card?.cardId)) for (const w of waiting) if (w.player === f.playerId) add(f.card.cardId, w.what, 1);
      waiting = [];
    }
  }
  if (!next) return memory;
  /* The oldest objects go first: ids only rise. */
  const ids = Object.keys(next.did).map(Number).sort((a, b) => a - b);
  for (const id of ids.slice(0, Math.max(0, ids.length - KEPT))) delete next.did[id];
  return next;
}
/** The permanents a delayed trigger already made will sacrifice, exile or return: "sacrifice it at the beginning of the next end step". */
export function goingSoon(state) {
  const out = new Set();
  for (const d of state.delayedTriggers ?? []) if (d.at) for (const e of d.effects ?? []) if (e.effect === "moveZone" && e.to !== "battlefield")
    for (const id of [e.targets === "self" ? d.source : e.targets].flat()) if (Number.isInteger(id) && state.objects[id]?.zone === "battlefield") out.add(id);
  return [...out].sort((a, b) => a - b);
}

/* ---- What a pilot reads ---- */
/** Whether it is going whatever anybody does: a Saga with its last chapter reached (CR 714.4), or a permanent already due to go. */
export const leaving = (view, card, facts) => {
  const last = facts(card?.name)?.chapters ?? 0;
  return (last > 0 && (card.counters?.lore ?? 0) >= last) || (view.pilotGoing ?? []).includes(card?.cardId);
};
/** Its role flags as they stand: an engine link that was one trigger as it entered is over once it is on the battlefield. */
export function flagsNow(view, card, facts) {
  const f = facts(card?.name) ?? {};
  return reads(view) && f.once ? [...(f.flags ?? "")].filter((l) => !LINKS.includes(l)).join("") : f.flags;
}
/** Public card facts with that read in, for a module that takes facts by name of what is on the battlefield. */
export const factsNow = (view, facts) => (reads(view) ? (name) => {const f = facts(name); return f?.once ? {...f, flags: flagsNow(view, {name}, facts)} : f;} : facts);
/** What it has done, in worth: twenty damage outweighs any flag. */
export const DEED = Object.freeze({damage: 1.5, cards: 1.5, tokens: 1, most: 40});
export function deedWorth(view, card) {
  const d = view.pilotDeeds?.did?.[card?.cardId];
  return d ? Math.min(DEED.most, DEED.damage * (d.damage ?? 0) + DEED.cards * (d.cards ?? 0) + DEED.tokens * (d.tokens ?? 0)) : 0;
}
/**
 * What will kill this seat before its next turn: by card id, 1 for a creature whose going saves it, less for one that only cuts what gets
 * through; empty when nobody's creatures would. One opponent at a time, as they swing; an attack already under way counts as declared.
 * `through(attackers)` is what they get past this seat's blockers.
 */
export function dangerOf(view, seat, through) {
  const out = new Map(), me = view.players[seat], life = me.life, where = new Map(board(view).map((c) => [c.cardId, c]));
  const now = (view.combat?.attacks ?? []).filter((a) => a.defender === seat && a.planeswalker === undefined && !a.blocked).map((a) => where.get(a.attacker)).filter(Boolean);
  const swings = now.length ? [now] : view.players.filter((p) => p.playerId !== seat && p.health?.status === "active")
    .map((p) => [...where.values()].filter((c) => c.controller === p.playerId && isCreature(c) && !staysHome(c) && dealt(c) > 0));
  for (const swing of swings) {
    const all = swing.length ? through(swing) : 0;
    if (all < life) continue;
    for (const c of swing) {
      const rest = through(swing.filter((x) => x !== c)), v = rest < life ? 1 : 0.6 * (all - rest) / all;
      if (v > (out.get(c.cardId) ?? 0)) out.set(c.cardId, v);
    }
  }
  return out;
}

/* ---- The one leader ---- */
/** Turns each seat has had before anyone leads; and how far ahead of the next the first must stand: this many times as much, and this much more. */
export const LEADER = Object.freeze({turns: 4, times: 1.25, by: 8});
/** How a seat stands, in worth: what is on its board, what that has done, and the life it has gained past where it started. */
export function standingOf(view, player, facts, said = null) {
  const start = view.startingLife ?? 40;
  const cards = board(view).filter((c) => c.controller === player.playerId && !isLand(c));
  const held = cards.reduce((n, c) => {
    const mv = facts(c.name)?.manaValue, links = [...LINKS].filter((l) => has(flagsNow(view, c, facts), l)).length;
    if (said) {said.engines += 3 * links; said.deeds += Math.min(12, deedWorth(view, c) / 2);}
    return n + (isCreature(c) ? dealt(c) + Math.max(0, c.toughness ?? 0) / 2 : Number.isFinite(mv) ? Math.min(mv, 8) : 2) + 3 * links + Math.min(12, deedWorth(view, c) / 2);
  }, 0);
  return held + Math.min(40, Math.max(0, player.life - start) / 4);
}
/** The same read said for the record (behavior.mjs): who leads, who stands first, by how much over the next, and what the first's standing is
    made of -- its board, its engines, what they have done, the life past its start. */
export function leaderRead(view, facts) {
  const all = view.players.filter((p) => p.health?.status === "active").map((p) => {
    const of = {engines: 0, deeds: 0}, v = standingOf(view, p, facts, of), life = Math.min(40, Math.max(0, p.life - (view.startingLife ?? 40)) / 4);
    return {id: p.playerId, v, of: {board: v - of.engines - of.deeds - life, ...of, life}};
  }).sort((a, b) => b.v - a.v || a.id - b.id);
  const r = (n) => Math.round(n * 10) / 10;
  return {leader: leaderAt(view, facts), first: all[0].id, by: r(all[0].v - (all[1]?.v ?? 0)), of: Object.fromEntries(Object.entries(all[0].of).map(([k, n]) => [k, r(n)]))};
}
/** The seat clearly ahead of the whole table, whoever asks, or null. */
export function leaderAt(view, facts) {
  if ((view.turn ?? 1) <= LEADER.turns * view.players.length) return null;
  const all = view.players.filter((p) => p.health?.status === "active").map((p) => ({id: p.playerId, v: standingOf(view, p, facts)})).sort((a, b) => b.v - a.v || a.id - b.id);
  if (all.length < 3) return null;
  return all[0].v >= LEADER.times * all[1].v && all[0].v - all[1].v >= LEADER.by ? all[0].id : null;
}
/** Two signals of life on their own, 0 to 1: how far past its start a seat stands, and how fast it gains. */
export function lifeSignals(view, player, turns) {
  const start = view.startingLife ?? 40, clamp = (v) => Math.max(0, Math.min(1, v));
  return {lifeUp: clamp((player.life - start) / (2 * start)), lifeGain: clamp((view.pilotDeeds?.gained?.[player.playerId] ?? 0) / Math.max(1, turns) / 10)};
}
