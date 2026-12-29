/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A GAME DID FOR ONE SEAT, off its journal alone (ROB-738), so a record a person played and a game a pilot played
   are measured the same way. "The seat's turn" is its own turns, counted from 1.

   Mana available in a turn is what the seat's lands and other mana permanents could have made in it, one tap each (the
   most a source makes; a creature only from the turn after it arrived; a Treasure counts one). Mana spent is what the
   seat's sources did make in its own turn. The share is one over the other, summed over its turns: the same rough
   measure for both, not an exact one. */
import {mod} from "./lib.mjs";

const {tableDefinition} = await mod("game/engine/cards/definitions.mjs");

const cache = new Map();
/* The most one tap of a card makes; 0 for a card that makes no mana by tapping. */
export function sourceSize(name) {
  if (!cache.has(name)) {
    const d = tableDefinition(name);
    let most = name === "Treasure" ? 1 : 0;
    for (const a of d?.abilities ?? []) {
      if (a.kind !== "mana" || a.zone === "hand") continue;
      const lists = [].concat(a.produces ?? []).map((m) => Object.values(m).reduce((x, y) => x + (typeof y === "number" ? y : 0), 0));
      const made = typeof a.count === "number" ? a.count : lists.length ? Math.max(...lists) : 1;
      most = Math.max(most, made - (a.cost ? 1 : 0));
    }
    cache.set(name, {most, creature: Boolean(d?.types?.includes("Creature"))});
  }
  return cache.get(name);
}

/** The figures for seat `seat`, whose commanders are named in `commanders`. */
export function measure(journal, {seat = 0, commanders = []} = {}) {
  const field = new Map(), turns = [], leaders = new Set(commanders.flatMap((c) => [c, ...c.split(" // ")]));
  let turn = null, active = null, commanderTurn = null, commanderTurnAll = null;
  const close = () => {
    if (!turn) return;
    let avail = 0;
    for (const c of field.values()) {const s = sourceSize(c.name); if (!(s.creature && c.since === turn.n)) avail += s.most;}
    turn.available = Math.max(avail, turn.spent);
    turn.lands = [...field.values()].filter((c) => tableDefinition(c.name)?.types?.includes("Land")).length;
    turns.push(turn);
    turn = null;
  };
  let own = 0, casts = 0;
  for (const event of journal) {
    const f = event.data?.fields ?? {};
    switch (event.kind) {
      case "GameEventTurnPhase":
        if (f.phase !== "UNTAP") break;
        close();
        active = f.playerTurn?.playerId;
        if (active === seat) {own += 1; turn = {n: own, spent: 0, casts: 0, landPlayed: false};}
        break;
      case "GameEventCardChangeZone": {
        const card = f.card;
        if (!card) break;
        if (f.to?.zoneType === "Battlefield" && (card.controller ?? card.owner) === seat) field.set(card.cardId, {name: card.name, since: active === seat ? own : null});
        else if (f.from?.zoneType === "Battlefield") field.delete(card.cardId);
        break;
      }
      case "GameEventManaPool":
        if (f.player?.playerId === seat && turn && f.produced) turn.spent += Object.values(f.produced).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
        break;
      case "GameEventLandPlayed":
        if (f.player?.playerId === seat && turn) turn.landPlayed = true;
        break;
      case "GameEventSpellAbilityCast": {
        if (f.sa?.isSpell !== true || f.si?.actor?.playerId !== seat) break;
        casts += 1;
        if (turn) turn.casts += 1;
        if (commanderTurn === null && f.castFrom === "command" && leaders.has(f.card?.name)) commanderTurn = own;
        break;
      }
      default:
    }
  }
  close();
  const spent = turns.reduce((n, t) => n + t.spent, 0), available = turns.reduce((n, t) => n + t.available, 0);
  return {turns: own, commanderTurn, casts, spellsPerTurn: own ? casts / own : 0, manaSpent: spent, manaAvailable: available,
    spentShare: available ? spent / available : 0, idleTurns: turns.filter((t) => !t.casts && !t.landPlayed).length, byTurn: turns};
}
