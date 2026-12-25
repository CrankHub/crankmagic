/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* GO BACK A STEP (Rob, 2026-12-16: "make it possible for a player to go back a step when in their turn, when they have not
 * taken the first action in the next step"). A room house rule, as the undo of a play is (rules/undo-play.mjs), not a legal
 * game action: a press of Next step in a person's own turn, the stack empty, keeps a private copy of the game as it was, and
 * the person may go back to it while the game is exactly as that press left it.
 *
 * The window is the pass and what the room and the AI seats did with it until the person is asked again: passes, and steps
 * changing with nothing in them. Anything else closes it, because it cannot be taken back fairly:
 *   - an event other than a step changing or a mana pool emptying (`SAFE`): a card drawn (hidden information seen), a
 *     trigger, an opponent's spell or ability, damage;
 *   - randomness used (the room's random stream moved);
 *   - another person's decision (their answer, even a pass, is theirs and stays);
 *   - the turn ending (the window never crosses into another player's turn);
 *   - any input of the person's own in the new step: their first action there is where the window ends.
 * The copy is never shown to anyone; only that it exists, to the person who may use it, and the step it goes back to. */
import {hashState} from "../engine/journal.mjs";

const SAFE = new Set(["GameEventTurnPhase", "GameEventManaPool"]);
/* A press of End turn ends the turn: the next step is another player's, so it is never kept. */
const LAST = new Set(["END_OF_TURN", "CLEANUP"]);

/** The copy kept as `player` presses Next step, or null when the press can't be gone back on. `extra` is the room's own,
 *  restored with it (the run of taps that may be untapped, the step's bookkeeping). */
export function beforeStep(state, player, rng, extra = {}) {
  if (state.activePlayer !== player || state.priorityPlayer !== player || state.stack.length || state.awaiting || state.resolving) return null;
  if (state.stepIndex === undefined || LAST.has(state.phase)) return null;
  const before = structuredClone(state);
  return {player, before, beforeHash: hashState(before), rng: hashState(rng), turn: state.turn, stepIndex: state.stepIndex,
    phase: state.phase, ...structuredClone(extra)};
}

/** The copy after these events: the same copy, or null once one of them closes the window. */
export const observeStep = (saved, events) => (saved && events.every((e) => SAFE.has(e.kind)) ? saved : saved && null);

/** Whether `seat`, asked now, may go back: the window open, the turn the same, the game in a later step, nothing random. */
export function mayStepBack(state, saved, seat, rng, asked) {
  return Boolean(saved && asked && saved.player === seat && state.turn === saved.turn && state.activePlayer === seat
    && state.stepIndex !== saved.stepIndex && !state.stack.length && !state.resolving && hashState(rng) === saved.rng);
}

/** The game as it was before the press, checked against the copy's own hash. Throws, changing nothing, when it may not. */
export function stepBack(state, saved, seat, rng, asked) {
  if (!mayStepBack(state, saved, seat, rng, asked) || hashState(saved.before) !== saved.beforeHash)
    throw new Error("You can't go back a step now: something has happened since you moved on.");
  return structuredClone(saved.before);
}
