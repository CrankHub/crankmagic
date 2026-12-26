/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE PRESSURE A SEASONED TABLE APPLIES, READ OFF WHAT EVERYONE CAN SEE (ROB-687; Rob's instructions of 2026-12-23).
 *
 * Rob tunes decks from the games he plays against the AI seats, and "a deck that has never been pressured has not been tested." Two limits
 * are his: the seats behave the way people at a real table do, never so extreme that the pressure is unrealistic; and every behavior keys
 * off what a card is and does, never off a card's name or a known deck.
 *
 * Six behaviors, each scaled by a persona's dial from 0 (never) to 1 (roster.mjs `OVERRIDE_LIMITS`):
 *   walkerPressure  B1  attack planeswalkers: the loyalty an attack removes, as a share of what is there, times what the walker is worth
 *   ultimateWatch   B2  a walker whose ultimate is within WATCH_TURNS of its controller's turns is the first thing to answer
 *   engineFocus     B3  removal goes at the piece that multiplies, or the commander that has already paid off, not at the biggest body
 *   wipeBehind      B4  a wipe in hand is cast when an opponent's board is well ahead of its own, and kept when it is the one ahead
 *   leaderFocus     B5  attacks and answers lean toward a seat clearly ahead of the table, while it stays there
 *   openBoard       B6  a seat with no untapped blocker, or tapped out with its engine in the open, is attacked
 *
 * This module only reads: the seat's projection and public card facts in, numbers out. It never knows whether a seat is a person or an AI.
 * The pilot weighs what it says (scored-pilot.mjs), and the room keeps what came of it for the game's record (`pressureOf` there).
 */
import {has, isLink, LINKS} from "./roles.mjs";
import {PRESSURE} from "./roster.mjs";
import {flagsNow} from "./deeds.mjs";

export const DIAL_KEYS = PRESSURE;
/** What each dial's decisions are called in the game's record. */
export const PRESSURE_KINDS = Object.freeze({walkerPressure: "walkerAttack", ultimateWatch: "ultimateWatch", engineFocus: "engineRemoval", wipeBehind: "wipeBehind", leaderFocus: "leaderFocus", openBoard: "openBoard"});

/* An ultimate this many of its controller's turns away, or fewer, is watched. */
export const WATCH_TURNS = 2;
/* Under this much `ultimateWatch` a seat reacts to a game-ending ultimate only; from it on, to a strong one too. */
export const WATCHES_STRONG = 0.25;
/* "Far above the table's mean": how much a seat's threat score stands over it before it is the clear leader. */
export const LEAD = 0.08;
/* A board is well ahead when it is worth this many times another, and this much more. */
export const AHEAD = Object.freeze({times: 1.5, by: 8});
/* A commander has paid off several times once its abilities have resolved this often. */
export const PAID_OFF = 2;

const clamp = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const isLand = (c) => (c?.types ?? []).includes("Land");
const isCreature = (c) => (c?.types ?? []).includes("Creature");
export const isWalker = (c) => (c?.types ?? []).includes("Planeswalker");
const board = (view) => (view.players ?? []).flatMap((p) => p.zones?.Battlefield?.cards ?? []);

/** A persona's dials, each held to 0..1; `any` says whether one is turned up at all. */
export function dialsOf(disposition) {
  const d = Object.fromEntries(DIAL_KEYS.map((k) => [k, clamp(disposition?.[k])]));
  return {...d, any: DIAL_KEYS.some((k) => d[k] > 0)};
}

/**
 * A planeswalker as the table reads it: its loyalty, what it is worth, and how many of its controller's turns, the next one counted as the
 * first, until its ultimate can be used (Infinity with none, or one it cannot climb to).
 */
export function walkerRead(view, card, facts) {
  const loyalty = Math.max(0, card?.counters?.loyalty ?? 0), f = facts(card?.name) ?? {}, w = f.walker ?? null;
  const helps = board(view).filter((c) => c.controller === card.controller).map((c) => facts(c.name)?.loyaltyHelp ?? "");
  const gain = (w?.plus ?? 0) * (helps.some((h) => h.includes("D")) ? 2 : 1) + helps.filter((h) => h.includes("P")).length;
  const cls = w?.cls ?? 0;
  const turns = !cls ? Infinity : loyalty >= w.ultimate ? 1 : gain > 0 ? 1 + Math.ceil((w.ultimate - loyalty) / gain) : Infinity;
  return {card, loyalty, cls, ultimate: w?.ultimate ?? 0, turns, worth: 4 + 0.5 * Math.min(loyalty, 10) + 1.5 * cls};
}
/** Whether a seat with this much `ultimateWatch` is watching that planeswalker. */
export const watched = (read, dial) => dial > 0 && read.turns <= WATCH_TURNS && read.cls >= (dial >= WATCHES_STRONG ? 1 : 2);
/** How pressing a watched ultimate is, 0 to 1: a game-ending one next turn is 1. */
export const pressing = (read) => (read.cls >= 2 ? 1 : 0.6) * (read.turns <= 1 ? 1 : 0.75);

/**
 * How much of an engine a permanent is, 0 to 1: its engine links, and a commander's by the times its abilities have already resolved
 * (`view.pilotPayoffs`, what the room counted in the open). 0 is a permanent that multiplies nothing.
 */
export function engineRead(view, card, facts) {
  if (!card || isLand(card)) return 0;
  const f = {...facts(card.name), flags: flagsNow(view, card, facts)}, links = [...LINKS].filter((l) => has(f.flags, l)).length;
  const paid = view.pilotPayoffs?.[card.cardId] ?? 0;
  if (card.commander) return paid >= PAID_OFF ? clamp(0.6 + 0.1 * (paid - PAID_OFF)) : isLink(f.flags) && paid ? 0.4 : 0;
  return clamp((links ? 0.3 + 0.15 * links : 0) + (has(f.flags, "D") ? 0.2 : 0) + (links ? Math.min(0.3, 0.1 * paid) : 0));
}

/** The seat clearly ahead of the table, or null: from `pilotRules` 4 the one the whole table reads (deeds.mjs, leaderAt); before it the top
    threat, standing LEAD or more over the mean, with someone else to compare it to. */
export const leaderOf = (threats) => (threats.leader !== undefined ? threats.leader : threats.rows.length > 1 && threats.top !== null && threats.over(threats.top) >= LEAD ? threats.top : null);

/**
 * How open a seat is, 0 to 1: 1 with no untapped creature to block with, and a half when it has tapped every land with an engine in the
 * open. A board nobody has built yet (three turns each) is not a door left open.
 */
export function openRead(view, playerId, facts) {
  if ((view.turn ?? 1) <= 3 * (view.players?.length ?? 1)) return 0;
  const cards = board(view).filter((c) => c.controller === playerId);
  if (!cards.some((c) => isCreature(c) && !c.tapped)) return 1;
  const lands = cards.filter(isLand);
  return lands.length > 0 && lands.every((c) => c.tapped) && cards.some((c) => isLink(facts(c.name)?.flags)) ? 0.5 : 0;
}

/**
 * How the boards stand for a wipe: `behind` 0 to 1, how far the biggest opposing board is ahead of mine once it is well ahead (AHEAD), whose
 * it is, and `ahead`, whether mine is the biggest at the table. `worth` prices a permanent; lands are left out.
 */
export function boardsRead(view, seat, worth) {
  const total = (id) => board(view).filter((c) => c.controller === id && !isLand(c)).reduce((n, c) => n + worth(c), 0);
  const mine = total(seat);
  const foes = view.players.filter((p) => p.playerId !== seat && p.health?.status === "active").map((p) => ({playerId: p.playerId, worth: total(p.playerId)}));
  const top = foes.reduce((best, f) => (!best || f.worth > best.worth ? f : best), null);
  const well = top !== null && top.worth >= mine * AHEAD.times && top.worth - mine >= AHEAD.by;
  return {mine, top: top?.playerId ?? null, theirs: top?.worth ?? 0, behind: well ? clamp((top.worth - mine) / (3 * AHEAD.by)) : 0, ahead: top !== null && mine > top.worth};
}

/* ---- What the room keeps in the open: how often a permanent's own abilities have resolved ---- */
const PAYOFFS_KEPT = 200;
/** The payoffs so far, with this event's: an ability of a card resolved. By the object's id, so one that leaves and returns starts again. */
export function rememberPayoff(memory, event) {
  const f = event?.data?.fields;
  if (event?.kind !== "GameEventSpellResolved" || !f || f.kind === "spell" || f.hasFizzled || !Number.isInteger(f.card?.cardId)) return memory;
  const id = f.card.cardId, next = {...memory, [id]: (memory?.[id] ?? 0) + 1}, ids = Object.keys(next);
  /* The oldest objects go first: ids only rise. */
  if (ids.length > PAYOFFS_KEPT) delete next[ids.reduce((least, k) => (Number(k) < Number(least) ? k : least))];
  return next;
}
