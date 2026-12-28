/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A QUESTION WITH ONE ANSWER IS NO QUESTION (ROB-734; the real-board playtest of December 28, 2026, B3 and B4).
 *
 * `onlyAnswer(state, choice)` gives the one answer to the question the game is waiting on, or null when a player has anything
 * to decide. The room gives it for a person (room.mjs, `oneAnswer`), as it does for a declaration of no blockers. The rule it
 * keeps is AGENTS.md's: decisions belong to the players. So a question is answered here only when the rules leave one legal
 * answer, or when every answer is the same game; anything it cannot prove is asked. Three kinds, and no other:
 *
 *   1. ORDERING TRIGGERS THAT ARE ALL ALIKE (CR 603.3b). The player orders their triggers, and one order of identical
 *      triggers is every order: see `alike`.
 *   2. CHOOSING FROM YOUR OWN HAND, NOTHING IN IT TO CHOOSE (CR 608.2d): "you may put a land card from your hand onto the
 *      battlefield" with no land there. None is the only answer. A library is still asked, nothing to find or not: its searcher
 *      looks at every card of it (CR 701.23a). So is another player's hand, which the chooser is being shown.
 *   3. AN OPTIONAL COST NOBODY COULD PAY (CR 118.3, a player can't pay a cost without the resources): only "Don't pay" is on
 *      offer, and declining is the only answer.
 *
 * What is NOT here, on purpose: combat damage divided among blockers, which its controller may divide any way at all (CR
 * 510.1c), so 23 damage at two 1/1 creatures has many answers; proliferate, twice in a row, two choices (CR 701.34a); a "may". */

/* The effects that do the same thing whatever caused the trigger, unless they say otherwise (`readsCause`). */
const PLAIN = new Set(["gainLife", "loseLife", "dealDamage", "draw", "createToken", "scry", "surveil", "mill", "proliferate", "putCounter", "pump", "pumpAll"]);
const PLAIN_KEYS = new Set(["effect", "effects", "targets", "target", "amount", "count", "who", "what", "types", "subtypes", "supertypes", "nonTypes", "nonSubtypes",
  "controller", "another", "selector", "power", "toughness", "keywords", "counter", "until", "max", "min", "anyOf", "zone", "tapped", "token", "id", "text"]);
/* Whether a trigger's own script may read what caused it ("that creature", "that much", "the attacking player"). Read as yes for
   any word or fact not known to be plain, so an ability this has never met has its causes compared, and is asked. */
function readsCause(script) {
  if (!script || script.modal || script.condition || script.divided) return true;
  if (!(script.effects ?? []).every((e) => PLAIN.has(e?.effect))) return true;
  const looks = (value, key, inToken) => {
    if (typeof value === "string") return key !== "text" && key !== "name" && /\b(that|those|this|the)\b|attack|remember|chosen|enchanted|equipped/i.test(value);
    if (Array.isArray(value)) return value.some((v) => looks(v, key, inToken));
    if (value && typeof value === "object") return Object.entries(value).some(([k, v]) => (!inToken && !PLAIN_KEYS.has(k)) || looks(v, k, inToken || k === "token"));
    return false;
  };
  return looks(script.effects ?? [], "effects", false) || looks(script.targets ?? [], "targets", false);
}
/* IDENTICAL TRIGGERS: the same ability of the same permanent, with everything the stack would keep of each the same (rules/
   trigger.mjs, putOnStack). What each was about -- which Goblin entered -- counts unless its script never reads it. One that
   targets chooses its targets after it is on the stack (CR 603.3d), each asked in turn, so identical ones are still the same
   here: whichever is asked first, the same targets may be given to the same places on the stack. */
function sameTrigger(trigger) {
  const {cause, about, ...rest} = trigger;
  const own = cause && cause.cardId === trigger.source?.cardId; // Its own departure: read as it last existed (CR 603.10a).
  return JSON.stringify([rest, readsCause(trigger.script) || own ? [cause ?? null, about ?? null] : null]);
}
function alike(state, player) {
  const mine = state.pendingTriggers.filter((t) => t.controller === player);
  if (mine.length < 2) return false;
  const first = sameTrigger(mine[0]);
  return mine.every((t) => sameTrigger(t) === first);
}

export function onlyAnswer(state, choice) {
  const awaiting = state.awaiting;
  if (!awaiting || !choice) return null;
  const options = choice.options ?? [];
  if (awaiting.kind === "order-triggers") return alike(state, awaiting.player) ? {indices: options.map((o) => o.index)} : null;
  if (awaiting.kind !== "effect-choice") return null;
  if (awaiting.effect === "chooseCard") {
    const ownHand = awaiting.zone === "hand" && !awaiting.zones && !awaiting.steps && awaiting.searcher === undefined && !awaiting.behold;
    return ownHand && options.length === 0 && (choice.min ?? 0) === 0 ? {indices: []} : null;
  }
  if (awaiting.effect === "unlessPays") return options.length === 1 && options[0].pay === false ? {indices: [options[0].index]} : null;
  return null;
}
