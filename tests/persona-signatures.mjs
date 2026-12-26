/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE PERSONAS STAY WHO THEY ARE AT EVERY LEVEL (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 6.1 and 6.2, case 10). At Hard
 * every seat was raised to Dane's lean at the leader, so Vera, who hunts engines, logged fifteen attacks at a leader and three engines in six
 * games. Here: whoever is most of a kind on the roster is most of it at each level, as played; at one table, Dane's swing goes at the leader
 * and Rook's at the open seat; the one who polices the table keeps a counterspell for the leader; and an older match plays as it did.
 */
import assert from "node:assert/strict";
import {PERSONAS, PRESSURE, dispositionFor} from "../game/engine/pilots/roster.mjs";
import {dialsOf, WATCHES_STRONG} from "../game/engine/pilots/pressure.mjs";
import {LADDER, PLAYED, POLICES, PERSONA_RULES, playedDials} from "../game/engine/pilots/ladder.mjs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, seatPilot, PILOT_RULES} from "../game/room/room.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {calibrationGame, signatureTable} from "../tools/pressure-calibration.mjs";
import {table, moment, cast, spell, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const dials = (id, level) => playedDials(dialsOf(dispositionFor(level, id)), level, WATCHES_STRONG);
const most = (key, level) => {const all = PERSONAS.map((p) => ({id: p.id, v: dials(p.id, level)[key]})).sort((a, b) => b.v - a.v); return all[0].v > all[1].v ? all[0].id : null;};

/* ---- The dials as played ---- */
for (const level of LEVELS) {
  eq([most("leaderFocus", level), most("engineFocus", level), most("openBoard", level)], ["dane", "vera", "rook"], `${level}: Dane is the most at the leader, Vera at engines, Rook at the open seat`);
  for (const key of PRESSURE) for (const a of PERSONAS) for (const b of PERSONAS)
    if (dialsOf(dispositionFor(level, a.id))[key] > dialsOf(dispositionFor(level, b.id))[key]) assert.ok(dials(a.id, level)[key] >= dials(b.id, level)[key], `${level} ${key}: ${a.id} is never less than ${b.id}`);
  ok(true, `${level}: no two personas change places on any dial`);
}
{
  const vera = LEVELS.map((level) => dials("vera", level)), near = (n) => Math.round(n * 100) / 100;
  eq(vera.map((d) => near(d.engineFocus)), [0.4, 0.64, 0.8], "half of a persona at Easy, four fifths at Normal, all of it at Hard");
  eq(vera.map((d) => near(d.leaderFocus)), [0.15, 0.24, 0.5], "and a floor at Hard alone, under Dane's own");
  eq(LEVELS.map((level) => dials("sable", level).ultimateWatch), [WATCHES_STRONG, WATCHES_STRONG, 0.3], "a level never changes which ultimates a persona watches for");
  eq(LEVELS.map((level) => dials("benny", level).ultimateWatch < WATCHES_STRONG), [true, true, true], "nor starts one watching for more");
  eq(LEVELS.map((level) => playedDials(dialsOf(null), level).any), [false, false, true], "without a persona only Hard has any");
  ok(PLAYED.hard.floor.leaderFocus < POLICES && dials("dane", "normal").leaderFocus >= POLICES, "the floor makes nobody the sheriff, and Dane is one from Normal up");
  ok(LADDER.hard.lean.leaderFocus > PLAYED.hard.floor.leaderFocus, "the lean of an older match is kept as it was");
}

/* ---- One swing, at one table ---- */
const pilotOf = (id, level, rules = PILOT_RULES) => seatPilot({seat: 0, cards, level, persona: id, seed: "s", ladder: true, rules});
{
  /* Seat 3 clearly ahead behind blockers that do not stop fliers; seat 1 with nothing back. */
  const t = table();
  const mine = [t.creature(0, 4, 4, ["Flying"]), t.creature(0, 4, 4, ["Flying"])];
  for (let i = 0; i < 5; i += 1) t.creature(3, 6, 6, ["Defender"]);
  t.creature(1, 1, 1, [], {tapped: true}); t.creature(2, 3, 3); t.creature(2, 3, 3);
  const options = mine.flatMap((cardId, i) => [1, 2, 3].map((defenderId, k) => ({index: 3 * i + k, cardId, defenderId})));
  const view = {...moment(t, {phase: "COMBAT_DECLARE_ATTACKERS"}), pilotRules: PILOT_RULES, pilotDeeds: {did: {}, gained: {}}, pilotGoing: []};
  const at = (id, rules) => {const p = pilotOf(id, "hard", rules), a = p.answer(view, {id: "declare-attackers:0:17", options, min: 0, max: options.length}); return a.indices.map((i) => options[i].defenderId);};
  eq([new Set(at("dane")).has(3), new Set(at("rook")).has(1)], [true, true], "Hard: Dane swings at the leader, Rook at the seat with nobody back");
}

/* ---- The sheriff's counterspell ---- */
{
  const t = table({lives: [30, 40, 90, 40]}); t.hand("Counterspell"); t.lands(3); t.creature(0, 5, 5); t.creature(0, 5, 5);
  for (let i = 0; i < 5; i += 1) t.creature(2, 6, 6);
  const counter = (id) => cast("Counterspell", [{kind: "object", id}]), view = (stack) => ({...moment(t, {turn: 1, stack}), pilotRules: PILOT_RULES, pilotDeeds: {did: {}, gained: {}}, pilotGoing: []});
  const pick = (id, stack, rules, seed = "s", offers = stack.map((e) => counter(e.cardId))) => {
    const a = seatPilot({seat: 0, cards, level: "hard", persona: id, seed, ladder: true, rules}).choose(view(stack), [{kind: "pass"}, ...offers]);
    return a.kind === "cast" ? a.targets[0].id : null;
  };
  const seeds = Array.from({length: 40}, (_, i) => `seed-${i}`), often = (id, stack, rules) => seeds.filter((s) => pick(id, stack, rules, s) !== null).length;
  const other = [spell(1, "Phyrexian Arena")], leaders = [spell(2, "Phyrexian Arena")], wins = [spell(1, "Wrath of God")];
  eq([often("dane", other, PILOT_RULES), often("dane", leaders, PILOT_RULES)], [0, 40], "he keeps it from another seat's engine, and always has it for the leader's");
  ok(often("vera", other, PILOT_RULES) > 10 && often("vera", other, PILOT_RULES) < 40, "where Vera counters an engine, whoever casts it, most times");
  eq(often("dane", wins, PILOT_RULES), 40, "what would sweep his board he stops from anybody");
  ok(often("dane", other, PERSONA_RULES - 1) > 10, "and in a match from before he spent it on the other seat's");
  for (const p of t.state.zones.battlefield.filter((id) => t.state.objects[id].controller === 2)) t.state.objects[p].controller = 3;
  t.state.players[2].life = 40; for (let i = 0; i < 5; i += 1) t.creature(1, 6, 6);
  ok(often("dane", other, PILOT_RULES) > 10, "with nobody clearly ahead he plays it like anyone");
}

/* ---- Case 10: one board, the same offers ---- */
{
  const kinds = (level, engine, size) => {
    const t = table({lives: [40, 40, 90, 40]}), ids = [t.real(1, engine), ...Array.from({length: 4}, () => t.creature(2, size, size))];
    const view = {...moment(t, {phase: "END_OF_TURN", turn: 3}), pilotRules: PILOT_RULES, pilotDeeds: {did: {}, gained: {}}, pilotGoing: []};
    const offers = ids.map((id) => cast("Mortify", [{kind: "object", id}], {hostile: true}));
    return ["dane", "vera"].map((id) => {const p = pilotOf(id, level), action = p.choose(view, [{kind: "pass"}, ...offers]); return p.pressureOf(view, {action}).map((e) => e.kind).join();});
  };
  eq(kinds("normal", "Doubling Season", 4), ["leaderFocus", "engineRemoval"], "Normal: the same removal on the same board goes at the leader for Dane, at the engine for Vera");
  eq(kinds("hard", "Phyrexian Arena", 5), ["leaderFocus", "engineRemoval"], "Hard: and so there");
}

/* ---- A whole game ---- */
{
  const deck = (commander, land, spells, body) => ({commander: [commander], cards: [...Array(38).fill(land), ...spells.flatMap((name) => Array(8).fill(name)), ...Array(60).fill(body)].slice(0, 99)});
  const GREEN = deck("Ezuri, Renegade Leader", "Forest", ["Beast Within", "Doubling Season"], "Steel Leaf Champion"), BLACK = deck("Ayara, First of Locthwain", "Swamp", ["Murder", "Phyrexian Arena"], "Vampire Nighthawk");
  const g = await calibrationGame({decks: [GREEN, BLACK, BLACK, GREEN], personas: ["dane", "vera", "rook"], level: "hard", testLevel: "normal", seed: 1, cards: tableDefinition});
  eq([g.status, g.refused, g.seats.map((s) => s.persona)], ["finished", 0, ["dane", "vera", "rook"]], "a whole game, no answer refused, counted by persona");
  const told = async (more) => {
    const out = [], [a, b] = [GREEN, BLACK].map((d, i) => ({seatId: `s${i}`, name: `S${i}`, pilot: i ? "house" : "human", ...(i ? {level: "hard", persona: "vera"} : {}), ...d}));
    const room = await startRoom({storage: memoryStorage(), matchId: "told", seed: "told", cards: tableDefinition, pod: {pilotLadder: true, ...more, seats: [a, b]}, pilot: (o) => {out.push(o.rules); return seatPilot(o);}});
    for (let n = 1; !out.length && n < 60; n += 1) {const v = room.view(room.waitingOn), o = v.decision.options; await room.act(v.seatId, {kind: "answer", actionId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, revision: v.revision, choiceId: v.decision.id, indices: [(o.find((x) => x.act === "pass") ?? o[0]).index]});}
    return out[0];
  };
  eq([await told({pilotRules: PILOT_RULES}), await told({})], [PILOT_RULES, 0], "the room tells a seat which rules its match reads, and an older match's none");
  ok(signatureTable([g]).rows.every((r) => Object.keys(r.values).length === 3), "and every measure has a value for each, or says there is none");
}

console.log(`persona-signatures: ${t0.checks} checks passed`);
