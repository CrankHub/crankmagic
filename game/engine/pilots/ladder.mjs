/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE DIFFICULTY LADDER: WHAT EACH LEVEL DOES THAT CAN BE COUNTED (Linear ROB-693; Rob's instructions of 2026-12-24, B5).
 *
 * "The difficulty Rob selects changes how hard the game is. Today Hard is not measurably harder than Normal." So each level's numbers for
 * what a table can count are here, in one place, and tools/pressure-calibration.mjs counts them. The rule under all of it: an Easy seat
 * makes plausible mistakes, the wrong target or a slow line; no seat at any level makes a play no person would make (windows.mjs).
 *
 *   floor       the least a removal spell's target is worth, in worth (scored-pilot.mjs), before it is spent on; `cheap` of it for a spell
 *               that only takes small things (damage, -X/-X)
 *   ownTurn     how often removal goes off in its own main phase when it could have waited: a slow line, never a dead one
 *   waits       whether cards and tokens at instant speed wait for the end of the turn before its own
 *   save        the least a permanent of its own is worth before protection is spent on it
 */
export const LADDER = Object.freeze({
  easy: Object.freeze({floor: 2.5, ownTurn: 1, waits: false, save: 2}),
  normal: Object.freeze({floor: 4, ownTurn: 0.25, waits: false, save: 3}),
  hard: Object.freeze({floor: 5, ownTurn: 0, waits: true, save: 3.5}),
});
export const CHEAP = 0.6;
