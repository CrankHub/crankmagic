/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* BACK FROM THE LEGEND RULE TO THE CHOICE THAT LED TO IT (Rob, 2026-12-17: "provide a cancel option for when the legend rule
 * requires discarding a legendary (typically due to copy trigger) that allows the user to back up to the prior choice that
 * determined whether or not the legend copy occurred, if legal (e.g. with Inalla, back to when I selected to pay 1, I could go
 * back and choose not to pay 1)"). A room house rule, as the undo of a play (rules/undo-play.mjs) and going back a step
 * (step-back.mjs) are, not a legal game action: the legend rule itself is never canceled (CR 704.5j).
 *
 * A person's answer to a question inside their own spell or ability as it resolves (Inalla's "pay {1}?") keeps a private copy of
 * the game as it was asked. Later answers in the same resolution (how to pay it) keep the first copy: that is the choice that
 * decided it. When the legend rule then asks that same person which legend to keep, Cancel puts the game back at that question,
 * and they answer it again. Only while the game since is what the choice made and nothing more:
 *   - only `SAFE` events: mana paid (lands tapped, the pool), the spell or ability finishing, and a token created (a copy, which
 *     comes from nowhere and is seen by everyone);
 *   - no randomness used, and no library or hand changed (no hidden card moved or seen);
 *   - no other answer, by anyone, and no action: any of those ends the window (the room clears the copy). So the room's own
 *     bookkeeping (the taps that may be untapped, the cast that passes) cannot change inside it, and is not kept.
 * The copy is never shown to anyone; only that it exists, to the person who may use it, and the question it goes back to. */
import {hashState} from "../engine/journal.mjs";

const SAFE = new Set(["GameEventCardTapped", "GameEventManaPool", "GameEventSpellResolved"]);
/* A token created: from no zone onto the battlefield (rules/zones; a copy's token, Inalla's). */
const created = (event) => event.kind === "GameEventCardChangeZone" && (event.data?.fields?.from?.zoneType ?? null) === null
  && event.data?.fields?.to?.zoneType === "Battlefield";
const hidden = (state) => hashState({library: state.zones.library ?? null, hand: state.zones.hand ?? null});

/** The copy kept as `player` answers the pending question, or `kept` when it already holds this resolution's first choice;
 *  null when the question is not one inside their own resolving spell or ability. `title`, the question in words. */
export function beforeAnswer(state, player, rng, title, kept = null) {
  const awaiting = state.awaiting;
  if (!awaiting || awaiting.kind !== "effect-choice" || awaiting.player !== player || !state.resolving) return null;
  if (state.resolving.context?.controller !== player) return null;
  const entry = state.stack.findLast((e) => e.stage === "resolving");
  const resolvingId = entry?.stackId ?? null;
  if (kept && kept.player === player && kept.resolvingId === resolvingId && kept.turn === state.turn) return kept;
  const before = structuredClone(state);
  return {player, title, resolvingId, before, beforeHash: hashState(before), rng: hashState(rng), hidden: hidden(state),
    turn: state.turn};
}

/** The copy, still good after `events`; null once anything but what the choice made has happened. */
export const observeAnswer = (saved, events) => (saved && events.every((e) => SAFE.has(e.kind) || created(e)) ? saved : null);

/** Whether `seat` may go back to the copy's question now: the legend rule asking them, nothing hidden seen or random used. */
export function mayAnswerBack(state, saved, seat, rng) {
  if (!saved || saved.player !== seat || state.turn !== saved.turn) return false;
  if (state.awaiting?.kind !== "legend-rule" || state.awaiting.player !== seat) return false;
  return hashState(rng) === saved.rng && hidden(state) === saved.hidden;
}

/** The game as it was asked, for the room to put back; throws, changing nothing, when it may not. */
export function answerBack(state, saved, seat, rng) {
  if (!mayAnswerBack(state, saved, seat, rng) || hashState(saved.before) !== saved.beforeHash)
    throw new Error("You can't go back to that choice now: something else has happened since you made it.");
  return structuredClone(saved.before);
}
