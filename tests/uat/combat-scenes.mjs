/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* The creatures of the playtest's forecast findings (ROB-736, B10), set on an engine table with Rob attacking AI 2, or AI 2
   attacking Rob. Shared by tests/room-attack-hints.mjs and tests/board-combat-forecast.mjs, so the board is shown what the room
   says. Cards with their own triggers or statics are the table's own definitions; the rest are plain bodies. */
import {createState, addObject} from "../../game/engine/state/index.mjs";
import {awaitingChoice} from "../../game/engine/rules/turn.mjs";
import {tableDefinition} from "../../game/engine/cards/definitions.mjs";

const PLAIN = {types: ["Creature"], subtypes: [], manaCost: "{1}{W}", colors: ["W"]};

export function table(mine, theirs, {blocking = false} = {}) {
  const s = createState({matchId: "forecast", seed: "forecast", players: [{name: "Rob"}, {name: "AI 2"}]});
  const put = (seat, [card, power, toughness, keywords = []]) => {
    const def = power === null ? tableDefinition(card) : null;
    const base = def ? {...def.definition ?? def} : {...PLAIN, power, toughness, keywords};
    return addObject(s, {...structuredClone(base), card, owner: seat, controller: seat}, "battlefield");
  };
  const a = mine.map((c) => put(0, c)), b = theirs.map((c) => put(1, c));
  const attacker = blocking ? 1 : 0;
  s.activePlayer = attacker; s.turn = 5; s.priorityPlayer = attacker;
  s.players[attacker].turnBegan = 5;
  if (!blocking) {
    s.phase = "COMBAT_DECLARE_ATTACKERS";
    s.awaiting = {kind: "declare-attackers", player: 0};
  } else {
    s.phase = "COMBAT_DECLARE_BLOCKERS";
    s.combat = {attackingPlayerId: 1, defenders: [0], firstStrike: false, attacks: b.map((id) => ({attacker: id, defender: 0, blocked: false, blockers: []}))};
    s.awaiting = {kind: "declare-blockers", player: 0};
  }
  return {s, mine: a, theirs: b, choice: awaitingChoice(s)};
}

/* [name, power, toughness, keywords]; power null takes the card's own definition. */
export const DANITHA = ["Danitha", 2, 2, ["First Strike"]], BEAR = ["Bear", 2, 2], SPIRIT = ["Spirit", 2, 2, ["Double Strike"]], OGRE = ["Ogre", 3, 3],
  CACTUAR = ["Jumbo Cactuar", null], TORTOISE = ["Bedrock Tortoise", null], BIRD = ["Bird", 1, 1, ["Flying"]], HULK = ["Hulk", 6, 6, ["Trample"]];
