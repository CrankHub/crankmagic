/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* REMOVAL AT THE RIGHT THING, AND ONE LEADER (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.4 and 4.5, cases 4 to 7). Six of seven
 * removal spells in four of Rob's games went at other AI seats: a 1/1 while a 33/37 with menace faced the caster, a mana rock that had drawn
 * its one card, a Saga on its last chapter. Here each is a board, at every level; what the room counts off public events is checked against
 * the rules engine's own; and a match from before chooses as it did.
 */
import assert from "node:assert/strict";
import {memoryStorage} from "../game/engine/storage.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";

import {rememberDeeds, emptyDeeds, goingSoon, leaderAt, lifeSignals, deedWorth, dangerOf, leaving, DEEDS_RULES} from "../game/engine/pilots/deeds.mjs";
import {threatTable} from "../game/engine/pilots/threat.mjs";
import {threatsOnTable} from "../game/engine/pilots/urgency.mjs";
import {engineRead, leaderOf} from "../game/engine/pilots/pressure.mjs";
import {scoredPilot, absorb} from "../game/engine/pilots/scored-pilot.mjs";
import {event} from "../game/engine/script/effects/zones.mjs";
import {startRoom, openRoom, PILOT_RULES} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {table, moment, cast, on, mana, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const END = {phase: "END_OF_TURN", turn: 3};
const seen = (t, extra = {}, when = END) => ({...moment(t, when), pilotRules: DEEDS_RULES, pilotDeeds: {did: {}, gained: {}}, pilotGoing: goingSoon(t.state), ...extra});
const kill = (id, name = "Mortify") => cast(name, on(id), {hostile: true, objectId: 900});
const pilotAt = (level, seed = "s") => scoredPilot({seat: 0, cards, setting: level, seed, ladder: true});
/* The one this level's removal goes at, or null for a pass. */
const aims = (level, view, ids, name) => {const a = pilotAt(level).choose(view, [{kind: "pass"}, ...ids.map((id) => kill(id, name))]); return a.kind === "cast" ? a.targets[0].id : null;};

/* ---- Case 4: what kills the caster next turn ---- */
{
  const t = table({lives: [30, 40, 40, 40]});
  const giant = t.creature(3, 33, 37, ["Menace"]), one = t.real(1, "Elvish Mystic"), angel = t.creature(2, 6, 6, ["Flying"]), engine = t.real(2, "Phyrexian Arena");
  for (const level of LEVELS) eq(aims(level, seen(t), [one, engine, angel, giant]), giant, `${level}: the removal goes at the attacker that kills it, not another seat's engine`);
  /* The same seat with a smaller killer beside a bigger body that cannot attack. */
  const u = table({lives: [6, 40, 40, 40]});
  const wall = u.creature(1, 12, 12, ["Defender"]), bear = u.creature(2, 6, 4), rich = u.real(3, "Phyrexian Arena");
  const did = {pilotDeeds: {did: {[rich]: {cards: 12}}, gained: {}}};
  for (const level of LEVELS) eq(aims(level, seen(u, did), [wall, bear, rich]), bear, `${level}: a smaller body that kills it comes before a bigger one that cannot, and before what has done the most`);
  const through = (list) => absorb(list, []);
  eq([...dangerOf(seen(u), 0, through)], [[bear, 1]], "only what kills it is a danger");
  u.state.players[0].life = 7;
  eq([...dangerOf(seen(u), 0, through)], [], "and nothing is at a life that lives through it");
  const two = table({lives: [8, 40, 40, 40]}), a = two.creature(1, 5, 5), b = two.creature(1, 4, 4), c = two.creature(2, 7, 7);
  eq([...dangerOf(seen(two), 0, through)].map(([id]) => id), [a, b], "two of one seat's together are; another seat's that does not reach is not");
  void c;
  const many = table({lives: [5, 40, 40, 40]}), big = many.creature(1, 9, 9), small = many.creature(1, 6, 6), d = dangerOf(seen(many), 0, through);
  ok(d.get(big) > d.get(small) && d.get(big) < 1, "where taking one does not save it, the one that cuts the most comes first");
  const attack = {attackingPlayerId: 1, attacks: [{attacker: small, defender: 0, blocked: false, blockers: []}, {attacker: big, defender: 2, blocked: false, blockers: []}]};
  eq([...dangerOf(seen(many, {combat: attack}), 0, through)], [[small, 1]], "in an attack already made, only what is coming at it");
}

/* ---- Case 5: what it has done, above what its flags say ---- */
{
  const t = table({lives: [30, 40, 40, 40]});
  const prism = t.real(1, "Prophetic Prism"), hitter = t.creature(3, 4, 4), body = t.creature(2, 5, 5);
  const did = {pilotDeeds: {did: {[hitter]: {damage: 20}}, gained: {}}};
  for (const level of LEVELS.slice(1)) eq(aims(level, seen(t, did), [prism, body, hitter]), hitter, `${level}: the creature that has dealt twenty damage, before a spent mana rock and a bigger body`);
  eq(aims("easy", seen(t, did), [prism, body, hitter]), body, "Easy goes for the biggest creature, which is its mistake to make");
  ok(LEVELS.every((level) => aims(level, seen(t, did), [prism]) !== prism || level === "easy"), "and the rock alone is not worth the card");
  eq([deedWorth(seen(t, did), {cardId: hitter}), deedWorth(seen(t, {pilotDeeds: {did: {[hitter]: {cards: 4, tokens: 3}}, gained: {}}}), {cardId: hitter}), deedWorth(seen(t), {cardId: hitter})], [30, 9, 0], "damage, cards and tokens each count");
  const view = seen(t), card = view.players[1].zones.Battlefield.cards.find((c) => c.cardId === prism), arena = t.real(2, "Phyrexian Arena");
  eq(engineRead(view, card, cards), 0, "a rock that drew its one card is no engine");
  ok(engineRead({...view, pilotRules: 3}, card, cards) > 0, "where a match from before reads its flag");
  const urgent = (v) => threatsOnTable(v, {seat: 0, facts: cards}).items;
  ok(urgent(seen(t)).get(prism).urgency < urgent({...seen(t), pilotRules: 3}).get(prism).urgency && urgent(seen(t)).get(arena).urgency > 0, "nor urgent, and a card that draws every turn still is");
}

/* ---- Case 6: nothing that is leaving ---- */
{
  const t = table(), saga = t.real(3, "The Eldest Reborn", {counters: {lore: 3}}), read = (v) => leaving(v, v.players[3].zones.Battlefield.cards.find((c) => c.cardId === saga), cards);
  ok(read(seen(t)), "a Saga whose last chapter is reached is leaving");
  for (const level of LEVELS) {
    eq(aims(level, seen(t), [saga]), null, `${level}: it is never the target, even alone`);
    eq(aims(level, seen(t, {}, {phase: "MAIN1", turn: 0}), [saga], "Vindicate"), null, `${level}: nor for a sorcery in its own turn`);
  }
  const picked = {id: "trigger-targets:9:0", mode: "one", min: 1, max: 1, options: [saga, t.creature(1, 2, 2)].map((id, index) => ({index, label: "x", hostile: true, targets: [{kind: "object", id}]}))};
  for (const level of LEVELS) eq(pilotAt(level).answer(seen(t), picked).indices, [1], `${level}: a trigger takes something else`);
  const small = t.creature(2, 2, 2), plain = scoredPilot({seat: 0, cards, setting: "normal", seed: "s"});
  eq(plain.choose(seen(t, {}, {phase: "MAIN1", turn: 0}), [{kind: "pass"}, kill(saga, "Vindicate"), kill(small, "Vindicate"), ...mana(3)]).targets[0].id, small, "off the ladder too, the smaller thing that stays");
  t.state.objects[saga].counters.lore = 2;
  ok(!read(seen(t)), "with a chapter to come it is not");
  const token = t.creature(2, 9, 9, [], {token: true}), stay = t.creature(1, 5, 5);
  t.state.delayedTriggers = [{at: "end step", controller: 2, source: null, effects: [{effect: "moveZone", targets: [token], to: "graveyard", sacrifice: true}]}];
  eq(goingSoon(t.state), [token], "a token that will be sacrificed is going");
  for (const level of LEVELS) eq(aims(level, seen(t), [token, stay]), stay, `${level}: and is let go`);
  t.state.delayedTriggers = [{at: "end step", controller: 2, source: null, effects: [{effect: "moveZone", targets: [token], to: "battlefield"}]}];
  eq(goingSoon(t.state), [], "one that comes back is not");
}

/* ---- Equals: the leader's ---- */
{
  const t = table({lives: [40, 40, 40, 40]});
  const theirs = t.creature(1, 5, 5), leads = t.creature(3, 5, 5);
  for (let i = 0; i < 4; i += 1) t.creature(3, 5, 5, ["Defender"]);
  eq(leaderAt(seen(t), cards), 3, "one seat clearly ahead");
  for (const level of LEVELS) eq(aims(level, seen(t), [theirs, leads]), leads, `${level}: of two alike, the leader's`);
}

/* ---- Case 7, and one leader at a time ---- */
{
  const t = table(), lead = (v) => leaderAt(v, cards);
  t.real(3, "Phyrexian Arena"); t.lands(2);
  eq([2, 5, 8, 16].map((turn) => lead({...seen(t), turn})), [null, null, null, null], "nobody leads before each seat has had four turns");
  eq(lead({...seen(t), turn: 17}), null, "nor with one permanent more than the rest");
  for (const level of LEVELS) eq(leaderOf(threatTable({...seen(t), turn: 7}, {seat: 0, cards, setting: level})), null, `${level}: turn 2, no seat is clearly ahead`);
  ok(LEVELS.some((level) => leaderOf(threatTable({...seen(t), turn: 7, pilotRules: 3}, {seat: 0, cards, setting: level})) !== null), "where a match from before named one");
  for (let i = 0; i < 4; i += 1) t.creature(2, 6, 6);
  const v = {...seen(t), turn: 21};
  eq(lead({...v, turn: 16}), null, "a big board on turn four is only that");
  eq(lead(v), 2, "after it, a real gap is a lead");
  eq([0, 1, 3].flatMap((seat) => LEVELS.map((setting) => leaderOf(threatTable({...v, viewerSeatId: seat}, {seat, cards, setting})))), Array(9).fill(2), "the same seat, whoever asks and at any level");
  for (let i = 0; i < 4; i += 1) t.creature(1, 6, 5);
  eq(lead({...seen(t), turn: 21}), null, "two seats level with each other: neither leads");
  const mine = table(); for (let i = 0; i < 5; i += 1) mine.creature(0, 6, 6);
  eq([leaderAt(seen(mine), cards), leaderOf(threatTable(seen(mine), {seat: 0, cards, setting: "hard"}))], [0, 0], "a seat well ahead itself names nobody else");
}

/* ---- Life past its start ---- */
{
  const t = table({lives: [40, 180, 40, 40]}), of = (v, setting = "normal") => threatTable(v, {seat: 0, cards, setting});
  eq(lifeSignals(seen(t), {playerId: 1, life: 180}, 5), {lifeUp: 1, lifeGain: 0}, "life past the start is a signal of its own");
  eq(lifeSignals(seen(t, {pilotDeeds: {did: {}, gained: {1: 25}}}), {playerId: 1, life: 40}, 5), {lifeUp: 0, lifeGain: 0.5}, "and so is what it gains a turn");
  eq(lifeSignals(seen(t, {startingLife: 20}), {playerId: 1, life: 30}, 5).lifeUp, 0.25, "past where this game started");
  const at = (life) => {t.state.players[1].life = life; return of(seen(t)).of(1);};
  ok(at(120) > at(80) && at(80) > at(45), "it goes on rising, where a share of the highest life stood still");
  t.state.players[1].life = 180;
  const old = {...seen(t), pilotRules: 3};
  eq(Object.keys(of(old).rows[0].signals).length, 6, "a match from before reads the six it did");
  t.creature(1, 2, 2);
  eq(leaderAt(seen(t), cards), 1, "with that much life it leads, and a table can say so");
}

/* ---- What the room counts, against the rules engine's own events ---- */
{
  const t = table(), draws = t.real(0, "Phyrexian Arena"), at = {state: t.state};
  const ev = (kind, f) => event(kind, at.state, f), to = (p, z) => ({zoneType: z, player: {playerId: p}});
  const drew = (p) => ev("GameEventCardChangeZone", {drawn: true, card: {cardId: 1}, to: to(p, "Hand")}), made = (p) => ev("GameEventCardChangeZone", {createdAsToken: true, card: {cardId: 2}, to: to(p, "Battlefield")});
  const done = (id, playerId, kind = "trigger") => ev("GameEventSpellResolved", {kind, card: {cardId: id}, playerId, hasFizzled: false});
  const hurt = (id, controller, playerId, amount) => ev("GameEventPlayerDamaged", {source: {cardId: id, controller}, target: {playerId}, amount});
  const life = (p, a, b) => ev("GameEventPlayerLivesChanged", {player: {playerId: p}, oldLives: a, newLives: b});
  const after = (...lists) => lists.reduce(rememberDeeds, emptyDeeds());
  eq(after([drew(0), drew(1), made(0), done(draws, 0)], [hurt(9, 1, 0, 3), hurt(9, 1, 2, 4), hurt(9, 1, 1, 5)], [life(1, 40, 43), life(1, 43, 41), life(1, 41, 42)]),
    {did: {[draws]: {cards: 1, tokens: 1}, 9: {damage: 7}}, gained: {1: 4}}, "cards and tokens by the ability that made them, damage to others, life gained");
  eq(after([drew(0), done(5, 0, "spell"), drew(0), done(6, 0)]).did, {6: {cards: 1}}, "a spell is no permanent's deed, nor are its cards the next ability's");
  const none = emptyDeeds();
  eq(rememberDeeds(none, [life(1, 40, 30)]) === none, true, "nothing done, nothing changed");
  eq(Object.keys(after(Array.from({length: 230}, (_, i) => hurt(i + 1, 1, 0, 1))).did).length, 200, "two hundred are kept, the newest");
}

/* ---- A whole game: the counts are kept, survive a restart, and replay ---- */
{
  ok(PILOT_RULES >= DEEDS_RULES, "a new match reads all this");
  const deck = (commander, land, body) => ({commander: [commander], cards: [...Array(40).fill(land), ...Array(8).fill("Beast Within"), ...Array(51).fill(body)]});
  const FOREST = deck("Ezuri, Renegade Leader", "Forest", "Steel Leaf Champion");
  const play = async (every) => {
    const storage = memoryStorage(), args = {storage, cards: tableDefinition, matchId: "m"};
    let room = await startRoom({...args, seed: "deeds", pod: {passEmpty: true, pilotLadder: true, pilotPressure: true, pilotRules: PILOT_RULES, seats: [
      {seatId: "s0", name: "Person", pilot: "human", ...FOREST}, {seatId: "s1", name: "Rook", pilot: "house", level: "hard", ...FOREST}]}}), last = null;
    for (let n = 1; room.status !== "finished" && n < 900; n += 1) {
      const v = room.view(room.waitingOn), o = v.decision.options, option = o.find((x) => /keep/i.test(x.label ?? "")) ?? o.find((x) => x.act === "play-land") ?? o.find((x) => x.act === "cast") ?? o.find((x) => x.act === "pass");
      await room.act(v.seatId, {kind: "answer", actionId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, revision: v.revision, choiceId: v.decision.id, indices: option ? [option.index] : Array.from({length: v.decision.min ?? 0}, (_, i) => o[i].index)});
      if (every && n % every === 0) room = await openRoom(args);
      last = JSON.parse(await storage.get("room/m")).pilotDeeds ?? last;
    }
    eq(room.status, "finished", "the game ends");
    return {storage, deeds: last, behavior: room.behavior};
  };
  const [straight, broken] = await Promise.all([play(0), play(20)]);
  ok(Object.values(straight.deeds.did).some((d) => d.damage > 0), "the damage each creature dealt is kept");
  eq([broken.deeds, broken.behavior], [straight.deeds, straight.behavior], "a room closed and opened again counts and plays the same");
  ok((await replayMatch({storage: straight.storage, cards: tableDefinition, matchId: "m"})).same, "and the game replays the same");
}

console.log(`engine-deeds: ${t0.checks} checks passed`);
