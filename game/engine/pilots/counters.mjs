/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHICH SPELLS ARE WORTH A COUNTERSPELL (Linear ROB-693; Rob's instructions of 2026-12-24, B2).
 *
 * In seven games the AI seats drew 16 counterspells and cast none, while Rob resolved everything he had. "Rob wants to test cards that
 * protect a commander from counterspells. That cannot be tested until the seats counter something."
 *
 * `spellThreat` reads an opposing spell on the stack -- public, as everything on it is -- and says how much it is worth stopping, 0 to 1:
 *   1      it wins the game, takes an extra turn, kills this seat, completes a loop, or wipes a board this seat has built
 *   0.8    a commander that is an engine
 *   0.55+  an engine piece (a doubler, or one beside two others, more), removal at this seat's own best thing, a game changer, a giant
 *   0      anything else: a person keeps the card
 * WORTHY is where a counterspell is worth spending at all, the same for every level and for the measure (tools/pressure-calibration.mjs);
 * what a level does with a worthy one is ladder.mjs `counter`.
 */
import {has, isLink} from "./roles.mjs";

export const WORTHY = 0.5;
/* A board of this much worth is one a wipe would cost this seat; a permanent of this much is one worth protecting with a counter. */
const BUILT = 8, PRIZED = 6;

const isLand = (c) => (c?.types ?? []).includes("Land");
const ids = (x) => (x?.targets ?? []).flat().filter(Boolean).map((t) => t.id);

/** Whether an offer (or a stack entry) is aimed at this stack entry. */
export const aimedAtEntry = (x, entry) => ids(x).some((id) => id === entry.cardId || id === entry.stackId);

export function spellThreat(view, seat, entry, facts, worth) {
  const no = {value: 0, why: ""};
  if (!entry || entry.kind !== "spell" || !entry.name || entry.playerId === seat) return no;
  const f = facts(entry.name) ?? {}, use = f.use ?? {};
  if (use.uncounterable) return no;
  /* Somebody's counterspell is at it already. */
  if ((view.stack ?? []).some((e) => e !== entry && e.kind === "spell" && facts(e.name)?.use?.cls === "counter" && aimedAtEntry(e, entry))) return no;
  const board = (view.players ?? []).flatMap((p) => p.zones?.Battlefield?.cards ?? []), mine = board.filter((c) => c.controller === seat && !isLand(c));
  const links = board.filter((c) => c.controller === entry.playerId && isLink(facts(c.name)?.flags)).length;
  const at = new Set(ids(entry)), prized = mine.filter((c) => at.has(c.cardId)).reduce((m, c) => Math.max(m, worth(c) + (c.commander ? PRIZED : 0)), 0);
  const life = view.players[seat].life, atMe = (entry.targets ?? []).flat().some((t) => t?.kind === "player" && t.id === seat);
  const theirCommander = (view.players[entry.playerId]?.zones?.Command?.cards ?? []).concat(board).some((c) => c.commander && c.name === entry.name) || entry.commander === true;
  if (use.wins || has(f.flags, "X")) return {value: 1, why: "it wins the game or takes another turn"};
  if (atMe && typeof use.damage === "number" && use.damage >= life) return {value: 1, why: "it kills this seat"};
  if ((use.wipe || has(f.flags, "K")) && mine.reduce((n, c) => n + worth(c), 0) >= BUILT) return {value: 1, why: "it wipes a board this seat has built"};
  if (has(f.flags, "L") && links >= 2) return {value: 1, why: "it completes a loop"};
  if (theirCommander && (isLink(f.flags) || has(f.flags, "B") || (f.commanderClass ?? 0) >= 0.5)) return {value: 0.8, why: "a commander that is an engine"};
  if (prized >= PRIZED && (use.cls === "removal" || use.cls === "wipe")) return {value: 0.7, why: "it takes this seat's best thing"};
  if (has(f.flags, "D") || (isLink(f.flags) && links >= 2)) return {value: 0.7, why: "a key piece of an engine"};
  if (isLink(f.flags) || has(f.flags, "BL")) return {value: 0.55, why: "a piece of an engine"};
  if (has(f.flags, "GS")) return {value: 0.55, why: "a game changer"};
  if ((f.manaValue ?? 0) >= 7) return {value: 0.5, why: "the biggest thing at the table"};
  /* A counterspell at this seat's own spell. */
  const own = (view.stack ?? []).find((e) => e.kind === "spell" && e.playerId === seat && aimedAtEntry(entry, e));
  if (own && use.cls === "counter" && (facts(own.name)?.manaValue ?? 0) >= 4) return {value: 0.6, why: "it counters this seat's own spell"};
  return no;
}

/** The opposing spells this seat could counter now, off its own offers: `{entry, value, why, offers}`, worth most first. */
export function counterChances(view, seat, offered, facts, worth, read) {
  const counters = offered.filter((a) => a.kind === "cast" && !a.convoke && read(a, facts)?.cls === "counter");
  if (!counters.length) return [];
  return (view.stack ?? []).filter((e) => e.kind === "spell" && e.playerId !== seat).map((entry) => ({entry, ...spellThreat(view, seat, entry, facts, worth),
    offers: counters.filter((a) => aimedAtEntry(a, entry) || ((a.targets ?? []).length === 0 && read(a, facts).counterAll))}))
    .filter((c) => c.offers.length).sort((a, b) => b.value - a.value || a.entry.stackId - b.entry.stackId);
}
