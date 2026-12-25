/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* COUNTERSPELLS ARE USED (game/engine/pilots/counters.mjs; Linear ROB-693, B2): Rob's AI seats drew 16 in seven games and cast none. The
 * cause was on the answering side: the seat was asked and offered the counterspell on every spell, and read its target as one of its own
 * things (F2). Each level's use is here over stacks that say what was cast, and the mana Hard and Normal keep up for one.
 */
import assert from "node:assert/strict";
import {table, moment, spell, cast, on, mana, does, at, often, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";
import {spellThreat, WORTHY} from "../game/engine/pilots/counters.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const worth = (c) => (c.power ?? 2) + (c.toughness ?? 0) / 2;
const counter = (label, id = 700) => cast(label, on(id));
const isCounter = (a) => a.kind === "cast";

/* ---- What a spell on the stack is worth stopping ---- */
{
  const t = table(); t.creature(0, 6, 6);
  const read = (entry, view = moment(t, {turn: 1, stack: [entry]})) => spellThreat(view, 0, entry, cards, worth).value;
  eq([read(spell(1, "Expropriate")), read(spell(1, "Wrath of God"))], [1, 1], "what wins the game, and a wipe of the board it has built, are worth everything");
  eq(read(spell(1, "Wrath of God"), moment(table(), {turn: 1, stack: [spell(1, "Wrath of God")]})), 0, "a wipe that costs it nothing is not");
  ok(read(spell(1, "Doubling Season")) >= WORTHY, "an engine's key piece is worthy");
  eq([read(spell(1, "Sol Ring")), read(spell(1, "Putrid Goblin")), read(spell(0, "Doubling Season"))], [0, 0, 0], "a mana rock and a small creature are not, nor its own spell");
  const c = table(); c.real(1, "Impact Tremors");
  const general = {...spell(1, "Krenko, Mob Boss"), commander: true};
  ok(spellThreat(moment(c, {turn: 1, stack: [general]}), 0, general, cards, worth).value >= 0.8, "a commander that is an engine is");
  eq(spellThreat(moment(t, {turn: 1, stack: [spell(1, "Lightning Bolt", [{kind: "player", id: 0}])]}), 0, spell(1, "Lightning Bolt", [{kind: "player", id: 0}]), cards, worth).value, 0, "three damage at forty life is not");
  const low = table({lives: [3, 40, 40, 40]}), bolt = spell(1, "Lightning Bolt", [{kind: "player", id: 0}]);
  eq(spellThreat(moment(low, {turn: 1, stack: [bolt]}), 0, bolt, cards, worth).value, 1, "at three life it is");
}

/* ---- F2: each counterspell the Queza and Ashling seats drew, at each level ---- */
{
  const t = table(); t.creature(0, 6, 6);
  const facing = (name, extra = []) => moment(t, {turn: 1, stack: [spell(1, name), ...extra]});
  for (const name of ["Negate", "Disallow", "Dovin's Veto", "An Offer You Can't Refuse", "Counterspell"])
    eq(at(facing("Wrath of God"), [counter(name)]), ["pass", name, name], `${name} at a wipe: Easy never, Normal and Hard always`);
  eq(["easy", "normal"].map((l) => often(l, facing("Doubling Season"), [counter("Counterspell")], isCounter)), [0, 0], "an engine piece short of a win: not Easy, not Normal");
  const n = often("hard", facing("Doubling Season"), [counter("Counterspell")], isCounter);
  ok(n >= 0.55 && n <= 0.75, `and Hard about two times in three (${n})`);
  eq(at(facing("Sol Ring"), [counter("Counterspell")]), ["pass", "pass", "pass"], "a mana rock is let through by all");
  const once = LEVELS.map((l) => [1, 2, 3].map(() => does(l, facing("Doubling Season"), [counter("Counterspell")]).kind));
  ok(once.every((x) => new Set(x).size === 1), "asked again about the same spell, the answer is the same");
  eq(does("hard", facing("Wrath of God", [spell(2, "Counterspell", on(700), 720)]), [counter("Negate")]).kind, "pass", "one already being countered is left alone");
  eq(does("hard", facing("Wrath of God"), [counter("Disallow"), {...counter("Counterspell"), objectId: 901}]).label, "Counterspell", "the cheaper of two is spent");
}

/* ---- The mana kept up for one ---- */
{
  const run = (ahead) => {
    const t = table({lives: [30, 40, 30, 30]}); t.lands(4); t.hand("Counterspell"); t.hand("Steel Leaf Champion");
    if (ahead) {for (let i = 0; i < 5; i += 1) t.creature(1, 6, 6); t.real(1, "Doubling Season");}
    return t;
  };
  const offers = [{...cast("Steel Leaf Champion"), objectId: 905}, ...mana(4)];
  const kinds = (ahead) => LEVELS.map((l) => does(l, moment(run(ahead)), offers).kind);
  eq(kinds(true), ["cast", "pass", "pass"], "with a seat clearly ahead, Normal and Hard keep two of four lands up, and Easy never does");
  eq(kinds(false), ["cast", "cast", "cast"], "with nobody ahead and nothing to fear, everyone casts");
}

console.log(`engine-seat-counters: ${t0.checks} checks passed`);
