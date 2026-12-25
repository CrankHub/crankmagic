/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A SPELL IS AIMED WHERE IT CHANGES THE BOARD, AND AT SOMETHING WORTH THE CARD (Linear ROB-693, B3): each example of F3 in Rob's seven
 * games as a board -- three removal spells at an indestructible god, Swords to Plowshares on a 2/2 and on a token.
 */
import assert from "node:assert/strict";
import {table, moment, spell, cast, on, mana, does, at, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";
import {takesIt, meantForThem} from "../game/engine/pilots/windows.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const NONE = ["pass", "pass", "pass"], all = (name) => [name, name, name];
const END = {phase: "END_OF_TURN", turn: 3};

/* ---- F3: nothing destroys what is indestructible ---- */
{
  const t = table(), god = t.real(1, "Purphoros, God of the Forge", {commander: true}), paid = {pilotPayoffs: {[god]: 4}};
  eq(at(moment(t, END), [cast("Stroke of Midnight", on(god))]), NONE, "Stroke of Midnight at Purphoros is not cast");
  eq(at(moment(t), [cast("Collective Effort", on(god), {modes: [0]}), ...mana(3)]), NONE, "nor Collective Effort");
  eq(at(moment(t, END), [cast("Comet Storm", on(god), {x: 5})]), NONE, "nor Comet Storm, whatever its X");
  eq(does("hard", {...moment(t, END), ...paid}, [cast("Swords to Plowshares", on(god)), cast("Stroke of Midnight", on(god))]).label, "Swords to Plowshares", "but what exiles it is, once it has paid off");
  const other = t.creature(1, 6, 6), both = [cast("Stroke of Midnight", on(god)), cast("Stroke of Midnight", on(other))];
  eq(LEVELS.map((l) => does(l, moment(t, END), both).targets?.[0].id), [other, other, other], "with something else worth it, that is destroyed");
}

/* ---- Damage takes what it can kill ---- */
{
  const t = table(), stone = t.real(1, "Doubling Season"), big = t.creature(1, 5, 5), hurt = t.creature(1, 6, 6, [], {damage: 4}), use = cards("Lightning Bolt").use;
  const card = (id) => moment(t).players[1].zones.Battlefield.cards.find((c) => c.cardId === id);
  eq([takesIt(use, card(stone)), takesIt(use, card(big)), takesIt(use, card(hurt))], [false, false, true], "three damage takes no enchantment and no 5/5, and does take a 6/6 with four damage on it");
  eq(at(moment(t, END), [cast("Lightning Bolt", on(big))]), NONE, "so it is not cast at the 5/5");
  eq(at(moment(t, END), [cast("Lightning Bolt", on(hurt))]), all("Lightning Bolt"), "and is at the hurt 6/6");
  const low = table({lives: [40, 3, 40, 40]});
  eq(at(moment(low, END), [cast("Lightning Bolt", [{kind: "player", id: 1}])]), all("Lightning Bolt"), "a player it kills is worth it");
  eq(["normal", "hard"].map((l) => does(l, moment(table(), END), [cast("Lightning Bolt", [{kind: "player", id: 1}])]).kind), ["pass", "pass"], "three off forty is not");
}

/* ---- F3: premium removal waits for something worth it, by a floor that rises with the level ---- */
{
  const t = table(), small = t.real(1, "Putrid Goblin"), token = t.creature(1, 1, 1);
  const swords = (id) => cast("Swords to Plowshares", on(id));
  eq(at(moment(t, END), [swords(token)]), NONE, "Swords to Plowshares on a token is never cast");
  eq(["normal", "hard"].map((l) => does(l, moment(t, END), [swords(small)]).kind), ["pass", "pass"], "on a 2/2 Putrid Goblin, not at Normal or Hard");
  const real = t.creature(2, 5, 5);
  eq(LEVELS.map((l) => does(l, moment(t, END), [swords(token), swords(small), swords(real)]).targets[0].id), [real, real, real], "with a real threat out, every level takes the threat");
  const mid = table(), four = mid.creature(1, 3, 2);
  eq(LEVELS.map((l) => does(l, moment(mid, END), [swords(four)]).kind), ["cast", "cast", "pass"], "a 3/2 is enough for Easy and Normal, and not for Hard");
}

/* ---- Each level's target ---- */
{
  const t = table(), body = t.creature(1, 7, 7), engine = t.real(2, "Teysa Karlov", {commander: true});
  const hit = (level) => does(level, {...moment(t, END), pilotPayoffs: {[engine]: 4}}, [cast("Murder", on(body)), cast("Murder", on(engine))]).targets[0].id;
  eq([hit("easy"), hit("hard")], [body, engine], "Easy takes the biggest creature; Hard the commander that has paid off");
}

/* ---- Its own things, and an opponent's ---- */
{
  const t = table(), mine = t.creature(0, 6, 6);
  eq(at(moment(t, END), [cast("Murder", on(mine))]), NONE, "removal is never aimed at its own creature");
  eq(meantForThem({...cast("Sudden Death", on(mine)), hostile: false}, cards), true, "-4/-4 is meant for an opponent's creature, whatever the offer says of it");
  eq(meantForThem({...cast("Blue Sun's Zenith", [{kind: "player", id: 0}], {x: 3}), hostile: true}, cards), false, "and cards drawn are meant for itself");
  const draws = [0, 1].map((id) => cast("Blue Sun's Zenith", [{kind: "player", id}], {x: 3, hostile: true}));
  eq(does("hard", moment(t, END), draws).targets[0].id, 0, "so it draws them itself");
}
ok(spell(1, "Murder").stackId === 701, "the helper's stack entry has an id of its own");

console.log(`engine-effect-check: ${t0.checks} checks passed`);
