#!/usr/bin/env node
/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* HOW MUCH PRESSURE THE PERSONAS APPLY, MEASURED (Linear ROB-687; Rob's instructions of 2026-12-23, "Calibration: the rates that make it
 * realistic"). One test deck in the first seat, three personas in the others, over seeded games, against the bands Rob gave: a deck that
 * is never pressed is not tested, and one pressed at every turn is not tested by people.
 *
 *   node tools/pressure-calibration.mjs --backup <file> --test "<deck name>" [--opponents "A|B|C"] [--personas vera,dane,rook]
 *        [--level normal] [--test-level normal] [--ladder | --signatures] [--before] [--rules N] [--games 40] [--from 1] [--jobs 12] [--json <out>]
 *
 * It watches the pilots, not the board after the fact: each AI seat's pilot is the room's own (`seatPilot`), and what it is shown and what
 * it answers is counted as it goes by. The test deck's own pilot is the plain house pilot at the same level with one habit added here and
 * nowhere else: it uses an ultimate it can pay for, which the house pilot never does, or no ultimate would ever be there to stop.
 * `--test-level` holds the test deck's own pilot at one level while the opponents' changes, as the same person plays every level.
 * `--ladder` prints the difficulty ladder (ROB-693) instead: every row of Rob's table of 2026-12-24, from each AI seat's own counts
 * (game/engine/pilots/behavior.mjs), which the room keeps for a game's record.
 * `--signatures` prints what each persona is known by (ROB-704, guidance 6.2), a column a persona: is Vera the one who removes engines,
 * Dane the one who goes at the leader, Rook the one who hits the open seat; and who missed land drops or never attacked.
 * `--before` plays the same games with the pilots as they were before the ladder, counted the same way.
 * `--rules N` plays them with the AI seats reading that much of the rules (room.mjs, `pilotRules`), to set one part of it beside the last.
 * A persona may be `none`: the plain level. Each game's `cards` (`--json`) says, for the three AI seats, on how many turns each card was
 * offered and how often it was cast, and `think` the time their pilots took.
 * Attack damage is counted as declared: the power sent, at a player or at that player's planeswalkers.
 */
import {readFileSync, writeFileSync} from "node:fs";
import {Worker, isMainThread, parentPort, workerData} from "node:worker_threads";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, seatPilot, factsFrom, PILOT_RULES} from "../game/room/room.mjs";
import {walkerRead, watched, engineRead, leaderOf, isWalker} from "../game/engine/pilots/pressure.mjs";
import {threatTable} from "../game/engine/pilots/threat.mjs";
import {has} from "../game/engine/pilots/roles.mjs";
import {decksFromBackup} from "./fuzz-live.mjs";

const TEST = 0;

/** One seeded game, watched. */
export async function calibrationGame({decks, personas, level, testLevel = level, before = false, rules = PILOT_RULES, seed, cards}) {
  const facts = factsFrom(cards);
  const seen = {declarations: 0, walkerTurns: new Set(), episodes: new Map(), engine: new Set(), wipes: 0, ledAt: 0, ledAll: 0, sent: 0, sentAt: 0, leaderTurns: new Set()};
  const board = (view) => view.players.flatMap((p) => p.zones?.Battlefield?.cards ?? []);
  /* What every seat's view says of the test deck's planeswalkers: out in this round, and close to an ultimate. */
  const look = (view) => {
    for (const c of board(view)) {
      if (c.controller !== TEST || !isWalker(c)) continue;
      seen.walkerTurns.add(Math.floor((view.turn - 1) / view.players.length));
      if (!seen.episodes.has(c.cardId) && watched(walkerRead(view, c, facts), 1)) seen.episodes.set(c.cardId, {name: c.name, turn: view.turn, answered: false, fired: false});
    }
  };
  const answered = (id) => {const e = seen.episodes.get(id); if (e && !e.fired) e.answered = true;};
  /* A run of triggers at one target in one turn is one answer, however many there are. */
  const once = (view, action, id) => seen.engine.add(`${view.turn}:${view.viewerSeatId}:${id}:${action.kind === "trigger" ? "" : action.objectId}`);
  const aimedAt = (view, action) => {
    if (action.kind === "cast" && has(facts(action.label)?.flags, "K")) seen.wipes += 1;
    if (action.hostile !== true) return;
    for (const t of (action.targets ?? []).flat()) {
      if (!t || t.kind === "player") continue;
      const card = board(view).find((c) => c.cardId === t.id), spell = card ? null : (view.stack ?? []).find((e) => e.kind === "spell" && e.playerId === TEST && (e.cardId === t.id || e.stackId === t.id));
      if (spell) {once(view, action, spell.cardId); continue;}
      if (!card || card.controller !== TEST) continue;
      answered(card.cardId);
      if (card.commander || engineRead(view, card, facts) > 0) once(view, action, card.cardId);
    }
  };
  /* What the AI seats were offered and cast, by card, and how long their pilots thought. */
  const offers = {}, think = {ms: 0, decisions: 0, slowest: 0};
  const timed = (work) => {const t = performance.now(); try {return work();} finally {const ms = performance.now() - t; think.ms += ms; think.decisions += 1; think.slowest = Math.max(think.slowest, ms);}};
  const onOffer = (view, actions, action) => {
    for (const name of new Set(actions.filter((a) => a.kind === "cast").map((a) => a.label))) {const o = offers[name] ??= {turns: [], cast: 0}, at = `${view.viewerSeatId}:${view.turn}`; if (!o.turns.includes(at)) o.turns.push(at);}
    if (action.kind === "cast") offers[action.label].cast += 1;
  };
  const pilot = (options) => {
    const inner = seatPilot(before ? {...options, ladder: false} : options);
    if (options.seat === TEST) return {...inner,
      choose(view, actions) {
        look(view);
        const w = (a) => facts(a.label)?.walker;
        const last = actions.find((a) => a.kind === "activate" && typeof a.loyalty === "number" && w(a)?.cls > 0 && -a.loyalty === w(a).ultimate);
        if (last) {const e = seen.episodes.get(last.objectId); if (e) e.fired = true; return last;}
        return inner.choose(view, actions);
      }};
    return {...inner,
      choose(view, actions) {
        look(view);
        const action = timed(() => inner.choose(view, actions));
        aimedAt(view, action); onOffer(view, actions, action);
        return action;
      },
      answer(view, choice) {
        look(view);
        const a = timed(() => inner.answer(view, choice)), id = String(choice.id ?? "");
        const picked = (a.indices ?? []).map((i) => (choice.options ?? []).find((o, at) => (o.index ?? at) === i)).filter(Boolean);
        if (id.startsWith("trigger-targets:")) picked.forEach((o) => aimedAt(view, {...o, kind: "trigger"}));
        if (id.startsWith("declare-attackers:")) {
          const mine = new Map(board(view).map((c) => [c.cardId, c])), power = (list) => list.reduce((n, o) => n + Math.max(0, mine.get(o.cardId)?.power ?? 0), 0);
          const at = picked.filter((o) => o.defenderId === TEST), walkers = at.filter((o) => o.planeswalkerId !== undefined);
          if (walkers.length) seen.declarations += 1;
          walkers.forEach((o) => answered(o.planeswalkerId));
          seen.sent += power(picked); seen.sentAt += power(at);
          if (leaderOf(threatTable(view, {seat: options.seat, cards: facts, setting: level})) === TEST) {seen.leaderTurns.add(view.turn); seen.ledAll += power(picked); seen.ledAt += power(at);}
        }
        return a;
      }};
  };
  const started = Date.now();
  const pod = {pilotPicks: true, pilotProvocation: true, pilotPressure: true, pilotLadder: true, pilotRules: rules, passEmpty: true, drawBeat: true, blocksNone: true, abilityTaps: true, abilityManaTaps: true, manaSplits: true, countedTaps: true, landTypeLoss: true, enlargedDraws: true, insteadSaid: true, pooledTaps: true, hybridTaps: true, xTaps: true, phyrexianTaps: true, permittedTaps: true, flashbackTaps: true,
    seats: decks.map((d, i) => ({seatId: `s${i}`, name: i === TEST ? "Test" : personas[i - 1], pilot: "house", level: i === TEST ? testLevel : level, ...(i === TEST || personas[i - 1] === "none" ? {} : {persona: personas[i - 1]}), commander: d.commander, cards: d.cards}))};
  const room = await startRoom({storage: memoryStorage(), matchId: `press-${seed}`, seed: `press-${seed}`, cards, pod, pilot});
  const view = room.view("s0"), episodes = [...seen.episodes.values()];
  return {seed, status: room.status, turns: view.state.turn, winner: view.result?.winner ?? null, won: view.result?.winner === "s0" || view.result?.winner === "Test", ms: Date.now() - started, think, cards: Object.fromEntries(Object.entries(offers).map(([name, o]) => [name, {turns: o.turns.length, cast: o.cast}])), refused: room.refusals.total,
    declarations: seen.declarations, walkerRounds: seen.walkerTurns.size, episodes, engine: seen.engine.size, wipes: seen.wipes, ledAt: seen.ledAt, ledAll: seen.ledAll, leaderDeclarations: seen.leaderTurns.size, sent: seen.sent, sentAt: seen.sentAt,
    pressure: room.pressure?.totals ?? null, events: room.pressure?.events ?? [], behavior: Object.entries(room.behavior ?? {}).filter(([id]) => id !== `s${TEST}`).map(([, t]) => t),
    seats: Object.entries(room.behavior ?? {}).filter(([id]) => id !== `s${TEST}`).map(([id, t]) => ({persona: personas[Number(id.slice(1)) - 1], pressure: room.pressure?.totals?.[id] ?? {}, behavior: t}))};
}

const sorted = (list) => [...list].sort((a, b) => a - b);
const median = (list) => {const s = sorted(list), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null;};
const p90 = (list) => {const s = sorted(list); return s.length ? s[Math.min(s.length - 1, Math.ceil(0.9 * s.length) - 1)] : null;};
const percent = (n, of) => (of ? 100 * n / of : null);

/** The bands Rob gave, and where these games fell. A measure with nothing to count says so, and is neither in nor out. */
export function calibrationTable(games) {
  const kept = games.filter((g) => g.walkerRounds >= 3), episodes = games.flatMap((g) => g.episodes);
  const declared = kept.map((g) => g.declarations), sum = (key) => games.reduce((n, g) => n + g[key], 0);
  const row = (measure, value, low, high, unit = "", of = "") => ({measure, value, target: `${low}${high === Infinity ? " or more" : ` to ${high}`}${unit}`, said: value === null ? "nothing to count" : `${Math.round(value * 10) / 10}${unit}`, of, ok: value === null ? null : value >= low && value <= high});
  return [
    row("Walker attack declarations a game, median", median(declared), 3, 5, "", `${kept.length} games with a walker out three rounds`),
    row("Walker attack declarations a game, 90th percentile", p90(declared), 0, 8, "", "the same games"),
    row("Games with no walker attacked", percent(declared.filter((n) => n === 0).length, kept.length), 0, 10, "%", "the same games"),
    row("Watched walkers answered before the ultimate", percent(episodes.filter((e) => e.answered).length, episodes.length), 60, 80, "%", `${episodes.length} walkers within two turns`),
    row("Answers at the commander or an engine, a game, mean", games.length ? sum("engine") / games.length : null, 1, 3, "", `median ${median(games.map((g) => g.engine))}`),
    row("Board wipes by the three AI seats, median", median(games.map((g) => g.wipes)), 1, 2),
    row("Board wipes by the three AI seats, most in a game", games.length ? Math.max(...games.map((g) => g.wipes)) : null, 0, 3, "", `${games.filter((g) => g.wipes > 3).length} games over 3`),
    row("Attack damage at the test deck while clearly ahead", percent(sum("ledAt"), sum("ledAll")), 40, 70, "%", `${sum("leaderDeclarations")} attacks; ${Math.round(percent(sum("sentAt"), sum("sent")) ?? 0)}% over all attacks`),
    row("Test deck's win rate", percent(games.filter((g) => g.won).length, games.length), 15, 45, "%", `${games.length} games, median ${median(games.map((g) => g.turns))} turns`),
  ];
}

/* THE DIFFICULTY LADDER (ROB-693, B5): Rob's starting values by level. Null where a level has no number: its value is shown and judged by
   nobody. */
export const LADDER_BANDS = {
  dead: {easy: [0, 0], normal: [0, 0], hard: [0, 0]},
  window: {easy: null, normal: [70, 100], hard: [95, 100]},
  counter: {easy: [0, 0], normal: null, hard: [60, 80]},
  counterTop: {easy: [0, 0], normal: [90, 100], hard: [90, 100]},
  target: {easy: null, normal: [60, 100], hard: [70, 100]},
  leader: {easy: [20, 45], normal: [40, 60], hard: [50, 75]},
  lethal: {easy: [30, 95], normal: [95, 100], hard: [95, 100]},
  commander: {easy: [60, 100], normal: [90, 100], hard: [95, 100]},
  wins: {easy: [45, 65], normal: [30, 45], hard: [20, 35]},
};
export function ladderTable(games, level) {
  const seats = games.flatMap((g) => g.behavior), sum = (of) => seats.reduce((n, t) => n + of(t), 0);
  const row = (key, measure, value, unit, of) => {
    const band = LADDER_BANDS[key]?.[level] ?? null;
    return {key, measure, value, target: band ? (band[0] === band[1] ? `${band[0]}${unit}` : `${band[0]} to ${band[1]}${unit}`) : "-", said: value === null ? "nothing to count" : `${Math.round(value * 10) / 10}${unit}`, of, ok: value === null || !band ? null : value >= band[0] && value <= band[1]};
  };
  const share = (key, measure, n, d, what) => row(key, measure, percent(n, d), "%", `${n} of ${d} ${what}`);
  const C = (k) => sum((t) => t.counters[k]), A = (k) => sum((t) => t.aimed[k]);
  const due = seats.filter((t) => t.commander.offered !== null && t.commander.offered <= t.commander.manaValue + 2);
  const held = seats.flatMap((t) => t.turns);
  return [
    row("dead", "Plays that do nothing", sum((t) => t.dead.length), "", `${games.length} games`),
    share("window", "Instants in a correct window", sum((t) => t.instants.inWindow), sum((t) => t.instants.cast), "instants cast"),
    share("counter", "Worthy spells countered when it could", C("used"), C("chances"), "chances"),
    share("counterTop", "...of game-winning spells and wipes", C("topUsed"), C("top"), "chances"),
    level === "hard" ? share("target", "Removal at an engine or paid-off commander, with one to take", A("engine"), A("engines"), "answers") : level === "easy" ? share("target", "Removal at the biggest creature", A("biggest"), A("n"), "answers") : share("target", "Removal at the top of the threat read, with one to take", A("top"), A("tops"), "answers"),
    share("leader", "Attackers sent at the clear leader", sum((t) => t.attacks.atLeader), sum((t) => t.attacks.whileLed), "attackers"),
    share("lethal", "Lethal on a seat taken when there", sum((t) => t.lethal.taken), sum((t) => t.lethal.could), "attacks"),
    share("commander", "Commander cast by its mana value + 2, when payable by then", due.filter((t) => t.commander.cast !== null && t.commander.cast <= t.commander.manaValue + 2).length, due.length, "seats"),
    row("commanderTurn", "Commander first cast, on its own turn, median", median(seats.filter((t) => t.commander.cast !== null).map((t) => t.commander.cast)), "", `${seats.filter((t) => t.commander.cast !== null).length} of ${seats.length} seats cast it; ${seats.filter((t) => t.commander.cast === null && t.commander.offered !== null).length} could and never did`),
    share("wins", "Test deck's win rate", games.filter((g) => g.won).length, games.length, `games, median ${median(games.map((g) => g.turns))} turns`),
    row("value", "Worth of what removal took, mean", A("n") ? A("worth") / A("n") : null, "", `${A("n")} answers`),
    share("blocks", "Able blockers that blocked", sum((t) => t.blocks.blocked), sum((t) => t.blocks.able), "able"),
    row("hand", "Cards in hand as its turn ends, mean", held.length ? held.reduce((n, x) => n + x.hand, 0) / held.length : null, "", `${held.length} turns`),
    row("think", "The AI seats' thinking, a table turn, median", median(games.filter((g) => g.think).map((g) => g.think.ms / g.turns)), " ms", `${games.reduce((n, g) => n + (g.think?.decisions ?? 0), 0)} decisions, the slowest ${Math.round(Math.max(0, ...games.map((g) => g.think?.slowest ?? 0)))} ms`),
    row("unspent", "Mana unspent as its turn ends, mean", held.length ? held.reduce((n, x) => n + x.unspent, 0) / held.length : null, "", "the same turns"),
  ];
}

/** What each persona did, a row a measure and a value a persona: a share of what it could have, or a mean a game. Judged by nobody. */
export function signatureTable(games) {
  const names = [...new Set(games.flatMap((g) => g.seats.map((s) => s.persona)))], r1 = (n) => (n === null ? null : Math.round(n * 10) / 10);
  const rows = [], add = (key, measure, unit, of) => rows.push({key, measure, unit, values: Object.fromEntries(names.map((name) => [name, r1(of(games.flatMap((g) => g.seats.filter((s) => s.persona === name))))]))});
  const sum = (seats, of) => seats.reduce((n, s) => n + of(s), 0), a = (key, measure, of) => add(key, measure, "", (seats) => (seats.length ? sum(seats, of) / seats.length : null));
  const share = (key, measure, n, d) => add(key, measure, "%", (seats) => percent(sum(seats, n), sum(seats, d)));
  const said = (kind) => (s) => s.pressure[kind] ?? 0, list = (key) => (s) => s.behavior[key] ?? [];
  a("answers", "Removal spells and counterspells, a game", (s) => list("answers")(s).length);
  share("best", "...with nothing better passed over", (s) => list("answers")(s).filter((x) => !x.over).length, (s) => list("answers")(s).length);
  a("engine", "Answers at an engine, a game", said("engineRemoval"));
  a("leader", "Attacks and answers at the leader, a game", said("leaderFocus"));
  a("open", "Attacks at an open seat, a game", said("openBoard"));
  a("walker", "Attacks and answers at planeswalkers, a game", (s) => said("walkerAttack")(s) + said("ultimateWatch")(s));
  a("wipe", "Wipes when behind, a game", said("wipeBehind"));
  share("sent", "Able attackers sent", (s) => list("swings")(s).reduce((n, x) => n + x.sent, 0), (s) => list("swings")(s).reduce((n, x) => n + x.able, 0));
  share("home", "Games it never attacked in, of those it could have", (s) => (list("swings")(s).length && list("swings")(s).every((x) => !x.sent) ? 1 : 0), (s) => (list("swings")(s).length ? 1 : 0));
  share("missed", "Turns a land drop was missed with a land in hand", (s) => list("lands")(s).filter((x) => !x.played && x.held).length, (s) => list("lands")(s).length);
  share("dry", "Turns with no land to play", (s) => list("lands")(s).filter((x) => !x.played && !x.held).length, (s) => list("lands")(s).length);
  add("unspent", "Mana unspent as its turn ends, mean", "", (seats) => {const all = seats.flatMap(list("turns")); return all.length ? all.reduce((n, x) => n + x.unspent, 0) / all.length : null;});
  a("mulligans", "Mulligans, a game", (s) => s.behavior.opening?.mulligans ?? 0);
  return {names, rows};
}

if (!isMainThread) {
  const {tableCards} = await import("../cloud/game-room.mjs");
  parentPort.on("message", async (seed) => {
    if (seed === null) {parentPort.close(); return;}
    try {parentPort.postMessage(await calibrationGame({...workerData, seed, cards: tableCards}));}
    catch (error) {parentPort.postMessage({seed, error: String(error?.stack ?? error)});}
  });
  parentPort.postMessage(null);
} else if (process.argv[1]?.replaceAll("\\", "/").endsWith("tools/pressure-calibration.mjs")) {
  const arg = (name, fallback) => {const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : fallback;};
  const backup = arg("backup"), test = arg("test");
  if (!backup || !test) {console.error("usage: node tools/pressure-calibration.mjs --backup <file> --test \"<deck name>\" [--opponents \"A|B|C\"] [--personas vera,dane,rook] [--level normal] [--games 40] [--jobs 12] [--json <out>]"); process.exit(2);}
  const file = JSON.parse(readFileSync(backup, "utf8"));
  const opponents = arg("opponents", "AI Marcus (competitive) - Inalla Wizard Combo|AI Sable (salty) - Elas il-Kor Drain|AI Marcus (competitive) - Krenko Goblin Combo").split("|");
  const decks = decksFromBackup(file, [test, ...opponents]), personas = arg("personas", "vera,dane,rook").split(","), level = arg("level", "normal"), testLevel = arg("test-level", level);
  const count = Number(arg("games", 40)), from = Number(arg("from", 1)), queue = Array.from({length: count}, (_, i) => from + i), games = [];
  await Promise.all(Array.from({length: Math.min(Number(arg("jobs", 12)), count)}, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), {workerData: {decks, personas, level, testLevel, before: process.argv.includes("--before"), rules: Number(arg("rules", PILOT_RULES))}});
    worker.on("message", (game) => {if (game) {games.push(game); if (game.error) console.error(`seed ${game.seed}: ${game.error}`);} worker.postMessage(queue.length ? queue.shift() : null);});
    worker.on("error", fail); worker.on("exit", done);
  })));
  games.sort((a, b) => a.seed - b.seed);
  const played = games.filter((g) => !g.error);
  console.log(`${test}\nagainst ${opponents.map((d, i) => `${personas[i]} (${d})`).join(", ")}, at ${level}: ${played.length} games${games.length > played.length ? `, ${games.length - played.length} threw` : ""}, ${played.reduce((n, g) => n + g.refused, 0)} AI answers refused\n`);
  if (process.argv.includes("--signatures")) {
    const {names, rows} = signatureTable(played);
    console.log(`| Measure | ${names.join(" | ")} |\n|---|${names.map(() => "---|").join("")}`);
    for (const r of rows) console.log(`| ${r.measure} | ${names.map((n) => (r.values[n] === null ? "-" : `${r.values[n]}${r.unit}`)).join(" | ")} |`);
  } else console.log("| Measure | Target | Measured | In band | Over |\n|---|---|---|---|---|");
  if (!process.argv.includes("--signatures")) for (const r of process.argv.includes("--ladder") ? ladderTable(played, level) : calibrationTable(played)) console.log(`| ${r.measure} | ${r.target} | ${r.said} | ${r.ok === null ? "-" : r.ok ? "yes" : "NO"} | ${r.of} |`);
  if (arg("json")) writeFileSync(arg("json"), JSON.stringify(games, null, 1));
}
