/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT THE TREY PILOT LOOKS AT when it chooses what to cast in its own main phase (ROB-738, phase 2). One description
   of a candidate, used both to fit the weights (fit.mjs) and to play with them (trey-pilot.mjs), so the two cannot
   drift. A candidate is a card it could cast, or casting nothing. All of it is about kinds of card and the public board,
   never a card's name. */
import {mod} from "./lib.mjs";
import {sourceSize} from "./metrics.mjs";

const {readOffer} = await mod("game/engine/pilots/windows.mjs");

/** What an offer to cast is. `action` is the room's offer: `{kind: "cast", label, from, ...}`. */
export function kindOfCast(action, facts, commanders) {
  if (action.from === "command" || commanders.has(action.cardId) || commanders.has(action.objectId)) return "commander";
  const card = facts(action.label) ?? {}, flags = String(card.flags ?? ""), types = card.types ?? [];
  const use = readOffer(action, facts), cls = use?.cls ?? null;
  if (cls === "counter") return "counter";
  if (cls === "protection") return "protection";
  if (cls === "reaction" || cls === "trick" || cls === "redirect") return "combat";
  if (cls === "wipe" || flags.includes("K")) return "wipe";
  if (flags.includes("P") || cls === "ritual") return "ramp";
  if (types.includes("Planeswalker")) return "walker";
  if (cls === "removal" || (flags.includes("A") && !types.includes("Creature"))) return "removal";
  if (flags.includes("D") || use?.draw !== undefined) return "draw";
  if (/[WTURC]/.test(flags)) return "engine";
  if (types.includes("Creature")) return "creature";
  return "other";
}

export const KINDS = ["commander", "ramp", "walker", "draw", "engine", "creature", "removal", "wipe", "protection", "counter", "combat", "other"];
export const NAMES = [...KINDS, "manaValue", "shareOfMana", "dearest", "rampLate", "wipeWhenBehind", "nothing", "nothingWithInstant"];

const isLandName = (facts, name) => (facts(name)?.types ?? []).includes("Land");

/**
 * The board as the features read it, from the seat's own battlefield `mine` (`[{name, tapped}]`), the permanents of each
 * opponent `theirs` (counts) and the names in its hand.
 */
export function context({facts, mine, theirs, hand, lands}) {
  const untapped = mine.filter((c) => !c.tapped).reduce((n, c) => n + sourceSize(c.name).most, 0);
  const own = mine.filter((c) => !isLandName(facts, c.name)).length;
  return {untapped, lands: lands ?? mine.filter((c) => isLandName(facts, c.name)).length, behind: Math.max(0, Math.max(0, ...theirs) - own) / 10,
    instantInHand: hand.some((n) => (facts(n)?.types ?? []).includes("Instant"))};
}

/** The feature vector of each candidate, then of casting nothing. `casts` is `[{kind, manaValue}]`. */
export function vectors(casts, at) {
  const most = Math.max(0, ...casts.map((c) => c.manaValue));
  const one = (c) => NAMES.map((name) => {
    if (name === c.kind) return 1;
    if (name === "manaValue") return c.manaValue / 8;
    if (name === "shareOfMana") return Math.min(1, c.manaValue / Math.max(1, at.untapped));
    if (name === "dearest") return c.manaValue === most ? 1 : 0;
    if (name === "rampLate") return c.kind === "ramp" && at.lands >= 6 ? 1 : 0;
    if (name === "wipeWhenBehind") return c.kind === "wipe" ? at.behind : 0;
    return 0;
  });
  const nothing = NAMES.map((name) => (name === "nothing" ? 1 : name === "nothingWithInstant" && at.instantInHand ? 1 : 0));
  return [...casts.map(one), nothing];
}

export const score = (weights, vector) => vector.reduce((n, v, i) => n + v * (weights[NAMES[i]] ?? 0), 0);

/**
 * The choice among `all` (vectors(): each candidate, then casting nothing), in two steps: nothing when nothing is more
 * likely than casting at all, else the best card. Comparing nothing with each card alone would pass with a hand full of
 * castable cards, each a little less likely than passing. Returns the candidates to try, best first; none for nothing.
 */
export function ranked(weights, all) {
  const s = all.map((v) => score(weights, v)), top = Math.max(...s), p = s.map((v) => Math.exp(v - top)), z = p.reduce((a, b) => a + b, 0);
  return p.at(-1) / z > 0.5 ? [] : s.slice(0, -1).map((value, i) => ({i, value})).sort((a, b) => b.value - a.value).map((x) => x.i);
}
