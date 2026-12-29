/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* Additive desk facts in CrankRoomView@1. The original choice is kept private to its answering seat, as before.
   This describes its existing options and never introduces a Cancel, a target, or a shortcut past a mandatory choice. */
import {deriving} from "../engine/rules/layers.mjs";
import {offerScript} from "../engine/rules/actions.mjs";
import {graveyardUse} from "../engine/rules/from-graveyard.mjs";
import {modalScript} from "../engine/script/bind.mjs";
import {effectForTarget, targetFacts, targetGroups} from "../engine/script/decision.mjs";
import {decisionPath} from "./decision-path.mjs";
import {abilityWords, instructionFor} from "./instruction.mjs";

function scriptFor(state, action) {
  return offerScript(state, action);
}

/* Source identity is a reference into the exact view already being sent. Never recover it from a title, a last-known
   snapshot, or an ability stack entry whose old card id may now belong to a hidden zone. */
function visibleSource(state, awaiting, trigger, projected) {
  const id = awaiting?.action?.objectId ?? trigger?.cardId ?? (awaiting?.resolution === true ? state.resolving?.context?.source : null);
  const object = state.objects[id];
  if (!object || object.faceDown === true || !projected) return null;
  const named = card => card.cardId === id && typeof card.name === "string" && card.name.length > 0 && card.faceDown !== true;
  const visible = projected.players.some(player => Object.values(player.zones).some(zone => zone.cards.some(named)))
    || (object.zone === "stack" && projected.stack.some(entry => entry.kind === "spell" && named(entry)));
  return visible ? id : null;
}

/* WHAT A CARD'S FACE DOES NOT SAY OF IT, so the board never draws two permanents as one that are not the same (ROB-734): which
   lasting effects and waiting triggers name it -- the token to be sacrificed at end of turn, the creature that can't be blocked --
   and `new`, whether it came under its controller's control this turn (CR 302.6). All of it is public. The words are a key to
   compare, not to read; a permanent with nothing to say is left out. Over-telling is harmless: two are then listed, not grouped. */
function apartFrom(state) {
  const numbers = (list) => (list ?? []).map((x) => new Set(JSON.stringify(x).match(/\d+/g)?.map(Number) ?? []));
  const lasting = numbers(state.effects), waiting = numbers(state.delayedTriggers), out = {};
  for (const id of state.zones?.battlefield ?? []) {
    const said = [...lasting.flatMap((n, i) => (n.has(id) ? [`e${i}`] : [])), ...waiting.flatMap((n, i) => (n.has(id) ? [`d${i}`] : [])),
      ...(state.objects[id]?.controlledSinceTurn === state.turn ? ["new"] : [])];
    if (said.length) out[id] = said.join(",");
  }
  return Object.keys(out).length ? out : null;
}

export function describeDecision(state, choice, actions = null, projected = null) {
  if (!choice) return choice;
  return deriving(state, () => description(state, choice, actions, projected));
}
function description(state, choice, actions, projected) {
  const awaiting = state.awaiting;
  const trigger = awaiting?.stackId !== undefined ? state.stack.find(e => e.stackId === awaiting.stackId) : null;
  const sourceId = visibleSource(state, awaiting, trigger, projected);
  const base = awaiting?.action ? scriptFor(state, awaiting.action) : trigger?.script;
  const may = awaiting?.optional === true || (awaiting?.effect === "modal" && awaiting.choose === 1 && awaiting.modes.some(m => !(m.effects ?? []).length));
  /* What the card says to do, in its own words, where the question's title only names a zone or a price (instruction.mjs). The
     title stays the engine's: a run's answers, the way back and the AI seats all know the question by it. */
  const ask = instructionFor(state, awaiting);
  const apart = (choice.options ?? []).length > 1 ? apartFrom(state) : null;
  return {...choice, ...(ask ? {ask} : {}), ...(apart ? {apart} : {}), ...(sourceId !== null ? {sourceId} : {}), ...(may ? {optional: true} : {}), options: (choice.options ?? []).map((option, index) => {
    const action = actions?.[index];
    const script = action ? scriptFor(state, action) : trigger?.script?.modal && Array.isArray(option.modes)
      ? {...trigger.script, ...modalScript(trigger.script.modal, option.modes)} : base;
    const effects = awaiting?.effect === "modal" ? awaiting.modes[option.index]?.effects ?? []
      : script?.effects ?? (awaiting?.kind === "effect-choice" ? [{...awaiting, effect: awaiting.effect}] : []);
    const targets = action?.targets ?? option.targets;
    const offset = awaiting?.kind === "choose-targets" ? awaiting.index ?? 0 : 0;
    const groups = targetGroups(state, effects, targets).map((g, i) => offset ? {
      ...g, index: i + offset, effect: effectForTarget(effects, i + offset) ?? g.effect,
      targets: g.targets.map(t => ({...t, ...targetFacts(state, t, effectForTarget(effects, i + offset))}))} : g);
    const flat = groups.flatMap(g => g.targets);
    const aimed = flat.length === 1 ? targetFacts(state, flat[0], flat[0].effect) : {};
    const direct = option.playerId !== undefined ? {kind: "player", id: option.playerId}
      : option.cardId !== undefined && state.objects[option.cardId] ? {kind: "object", id: option.cardId} : null;
    const effect = effectForTarget(effects);
    const preparedFrom = action?.kind === "cast" ? state.objects[action.objectId]?.prepareOf : undefined;
    const decline = may && awaiting?.effect === "modal" && !(awaiting.modes[option.index]?.effects ?? []).length;
    /* An ability is named by what it does (ROB-734: "Goblin Trashmaster" said nothing of it). */
    const ability = action?.kind === "activate" || action?.kind === "activate-mana" ? abilityWords(state, action) : "";
    /* What using a card of a graveyard or of exile is called and costs, for its button in that pile's list (ROB-771, ROB-780). */
    const use = action ? graveyardUse(state, state.priorityPlayer, action) : null;
    return {...option, ...(ability ? {ability} : {}), ...(use ? {use} : {}), decisionPath: decisionPath(state, choice, option, action, script), ...targetFacts(state, direct), ...(effect ? {effect} : {}), ...aimed,
      ...(groups.length ? {targetGroups: groups} : {}), ...(preparedFrom !== undefined ? {preparedFrom} : {}),
      ...(may ? {optional: true} : {}), ...(decline ? {decline: true} : {})};
  })};
}
