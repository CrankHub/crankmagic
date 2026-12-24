/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE DIFFICULTY LADDER (game/engine/pilots/ladder.mjs; Linear ROB-693, B5 and B6): what each level does differently, on boards that can be
 * counted; what is counted (behavior.mjs) and how it is judged against Rob's bands (tools/pressure-calibration.mjs `--ladder`); and one
 * whole game a level in which no seat casts a spell that does nothing. The forty games a level are that tool's, over Rob's own decks.
 */
import assert from "node:assert/strict";
import {table, moment, cast, on, mana, does, often, cards, counted, spell, LEVELS} from "./helpers/ladder-table.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {attackers} from "../game/engine/rules/combat.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";
import {LADDER} from "../game/engine/pilots/ladder.mjs";
import {emptyTally, tally, closeTurn, standing, recorded} from "../game/engine/pilots/behavior.mjs";
import {ladderTable, LADDER_BANDS, calibrationGame} from "../tools/pressure-calibration.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";

const t0 = counted(assert), {eq, ok} = t0;

function declare(t, level, {seed = "s", disposition = null, ladder = true} = {}) {
  Object.assign(t.state, {phase: "COMBAT_DECLARE_ATTACKERS", awaiting: null});
  t.state.players[0].turnBegan = 17;
  ok(attackers.open(t.state), "the rules open the declaration");
  const choice = attackers.choice(t.state, t.state.awaiting), view = projectFor(t.state, 0);
  const pilot = scoredPilot({seat: 0, cards, setting: level, seed, disposition, ladder}), answer = pilot.answer(view, choice);
  const picked = answer.indices.map((i) => choice.options.find((o) => o.index === i));
  return {at: (id) => picked.filter((o) => o.defenderId === id).length, n: picked.length, notes: pilot.behaviorOf(view, {choice, answer})};
}

/* ---- F4: nineteen attackers, and the seat about to win at 7 life ---- */
{
  const run = () => {
    const t = table({lives: [30, 7, 40, 40]}); for (let i = 0; i < 9; i += 1) t.creature(0, 2, 2);
    t.creature(1, 1, 1); t.real(1, "Doubling Season"); for (let i = 0; i < 4; i += 1) t.creature(2, 3, 3); for (let i = 0; i < 4; i += 1) t.creature(3, 3, 3);
    return t;
  };
  for (const level of ["normal", "hard"]) {
    const a = declare(run(), level);
    ok(a.at(1) >= 5, `${level}: the seat at 7 life is killed`);
    eq(a.notes.find((n) => n.note === "lethal"), {note: "lethal", taken: true}, "and the count says a kill was there and taken");
  }
  const sees = Array.from({length: 40}, (_, i) => declare(run(), "easy", {seed: `e${i}`}).at(1) >= 5).filter(Boolean).length;
  ok(sees > 12 && sees < 40, `Easy sees it sometimes (${sees} of 40)`);
}

/* ---- Whom it attacks: the clear leader more at Hard, whoever it fancies at Easy ---- */
{
  const run = () => {
    const t = table(); for (let i = 0; i < 3; i += 1) t.creature(0, 3, 3, ["Flying"]);
    for (let i = 0; i < 5; i += 1) t.creature(1, 4, 4, [], {tapped: true}); t.real(1, "Doubling Season");
    t.creature(2, 1, 1, [], {tapped: true}); t.creature(3, 1, 1, [], {tapped: true});
    return t;
  };
  const share = (level, disposition) => {let at = 0, n = 0; for (let i = 0; i < 40; i += 1) {const a = declare(run(), level, {seed: `w${i}`, disposition}); at += a.at(1); n += a.n;} return at / Math.max(1, n);};
  const easy = share("easy"), hard = share("hard");
  ok(easy > 0.15 && easy < 0.55, `Easy goes about evenly round the table (${easy.toFixed(2)} at the leader)`);
  ok(hard > 0.9, `Hard goes at the seat clearly ahead (${hard.toFixed(2)})`);
  eq(share("hard", {walkerPressure: 0.5, ultimateWatch: 0.5}) > 0.9, true, "and so does a persona whose own dials say nothing of a leader, as Sable's and Marcus's do not");
}

/* ---- Easy's slow lines ---- */
{
  const t = table(); t.lands(3); t.state.objects[t.lands(1)[0]].tapped = true;
  const n = often("easy", moment(t), [cast("Steel Leaf Champion"), ...mana(3)], (a) => a.kind === "cast");
  ok(n > 0.25 && n < 0.55, `with a spell cast already, Easy often stops at one (${n})`);
  eq(often("hard", moment(t), [cast("Steel Leaf Champion"), ...mana(3)], (a) => a.kind === "cast"), 1, "Hard never does");
}

/* ---- The numbers climb ---- */
{
  const up = (key) => {const [a, b, c] = LEVELS.map((l) => LADDER[l][key]); return a <= b && b <= c;};
  ok(["floor", "commander", "finish", "block", "save"].every(up), "each number that says how well it plays rises, or holds, from Easy to Hard");
  eq([LADDER.easy.counter, LADDER.easy.hold], [null, "never"], "Easy never counters, nor holds mana to");
  eq(Object.values(LADDER_BANDS).every((row) => LEVELS.every((l) => l in row)), true, "every row of the ladder says something of every level");
}

/* ---- What is counted ---- */
{
  const t = table(); t.creature(0, 6, 6); t.hand("Counterspell"); t.lands(3);
  const stack = [spell(1, "Wrath of God")], view = moment(t, {turn: 1, stack}), counter = cast("Counterspell", on(700)), pass = {kind: "pass"};
  const pilot = scoredPilot({seat: 0, cards, setting: "hard", seed: "s", ladder: true}), notes = (action, v = view, actions = [pass, counter]) => pilot.behaviorOf(v, {actions, action});
  const c = tally(tally(emptyTally(), notes(pass)), notes(pass));
  eq([c.counters.chances, c.counters.used, c.counters.top], [1, 0, 1], "a chance passed up is one chance, however often it was asked");
  tally(c, notes(counter));
  eq([c.counters.used, c.counters.topUsed, c.instants], [1, 1, {cast: 1, inWindow: 1}], "and taken, one use, in its window");
  const settle = cast("Settle the Wreckage", [{kind: "player", id: 1}]), early = moment(t, {phase: "UPKEEP"});
  const d = tally(emptyTally(), notes(settle, early, [pass, settle]));
  eq([d.dead, d.instants], [[{card: "Settle the Wreckage", turn: 17, phase: "UPKEEP"}], {cast: 1, inWindow: 0}], "a play that does nothing is counted dead, whoever makes it");
  const block = pilot.behaviorOf(view, {choice: {id: "declare-blockers:0:17", options: [{index: 0, cardId: 1, attackerId: 9}, {index: 1, cardId: 1, attackerId: 8}, {index: 2, cardId: 2, attackerId: 9}]}, answer: {indices: [1]}});
  eq(tally(emptyTally(), block).blocks, {asked: 1, able: 2, blocked: 1}, "two creatures could block and one did");
  const stood = standing(moment(t), 0, cards), done = recorded(closeTurn(c, stood));
  eq([done.turns, done.held, done.counters.held, "seen" in done], [[{turn: 17, hand: 1, unspent: 3}], ["Counterspell"], 1, false], "a turn's end: the hand, the mana unspent, the counterspell held");
  eq(closeTurn(closeTurn(emptyTally(), stood), {...stood, unspent: 1}).turns, [{turn: 17, hand: 1, unspent: 1}], "a turn that ends twice, a play taken back in it, is one turn");
}

/* ---- How it is judged ---- */
{
  const tallyOf = (o) => ({...emptyTally(), ...o}), game = (won, o) => ({won, turns: 30, behavior: [tallyOf(o)]});
  const games = [game(true, {instants: {cast: 4, inWindow: 2}, dead: [{card: "X"}]}), game(false, {instants: {cast: 4, inWindow: 4}})];
  const row = (key, level) => ladderTable(games, level).find((r) => r.key === key);
  eq([row("window", "normal").value, row("window", "normal").ok, row("window", "hard").ok, row("window", "easy").ok], [75, true, false, null], "three in four in the window is enough for Normal, not for Hard, and Easy has no number");
  eq([row("dead", "easy").ok, row("wins", "easy").value, row("wins", "easy").ok], [false, 50, true], "one dead play in any game is out at every level");
  eq(row("counter", "hard").ok, null, "nothing to count is neither in nor out");
}

/* ---- One whole game a level ---- */
{
  /* Three decks of a kind each, full of the instants that were wasted. */
  const deck = (commander, lands, spells, body) => ({commander: [commander], cards: [...lands, ...spells.flatMap((name) => Array(5).fill(name)), ...body]}).valueOf();
  const fill = (d) => ({...d, cards: d.cards.slice(0, 99)});
  const decks = [
    deck("Ezuri, Renegade Leader", Array(38).fill("Forest"), ["Heroic Intervention", "Beast Within"], Array(51).fill("Steel Leaf Champion")),
    deck("Teysa Karlov", [...Array(19).fill("Plains"), ...Array(19).fill("Swamp")], ["Swords to Plowshares", "Murder", "Village Rites", "Rootborn Defenses", "Settle the Wreckage"], Array(36).fill("Putrid Goblin")),
    deck("Talrand, Sky Summoner", Array(38).fill("Island"), ["Counterspell", "Negate", "Aetherize", "Brainstorm", "Blue Sun's Zenith"], Array(36).fill("Harrier Strix")),
  ].map(fill);
  eq(decks.every((d) => d.cards.length === 99 && d.cards.every((name) => tableDefinition(name))), true, "decks of cards the table knows");
  for (const level of LEVELS) {
    const g = await calibrationGame({decks, personas: ["marcus", "sable"], level, testLevel: "normal", seed: 7, cards: tableDefinition});
    eq([g.status, g.refused, g.behavior.length], ["finished", 0, 2], `${level}: a whole game, no answer refused, each AI seat counted`);
    eq(g.behavior.flatMap((b) => b.dead), [], "no seat cast a spell that does nothing");
    if (level === "hard") ok(g.behavior.every((b) => b.instants.cast === b.instants.inWindow), "and at Hard every instant was in its window");
    if (level === "easy") eq(g.behavior.map((b) => b.counters.used), [0, 0], "and at Easy none was countered");
  }
}

console.log(`engine-ladder: ${t0.checks} checks passed`);
