/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT A BATCH SAYS, DECK BY DECK (ROB-738, phase 5): from the lines batch.mjs wrote, four files for each deck --
   summary.json, cards.csv, colors.json and plan.json -- and overview.json and overview.md for the run. A game the time
   limit stopped is never a win or a loss; it counts toward a figure only as far as it got.

   Usage: node tools/sim/table/batch-report.mjs --in <dir with games.jsonl> --decks <file.json> [--guides <deck-guides.json>]
          --out <dir> */
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import path from "node:path";
import {existsSync, readdirSync} from "node:fs";
import {arg, mod} from "./lib.mjs";
import {piecesOf} from "./pieces.mjs";

const inDir = arg("in"), deckFile = arg("decks"), out = arg("out");
if (!inDir || !deckFile || !out) throw new Error("Say --in <dir> --decks <file> --out <dir>.");
const decks = JSON.parse(readFileSync(deckFile, "utf8"));
const guides = arg("guides") ? JSON.parse(readFileSync(arg("guides"), "utf8")) : {};
const games = readFileSync(path.join(inDir, "games.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const {resolveName} = await import("./batch-game.mjs");

const round = (x, d = 3) => (x === null || Number.isNaN(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const share = (a, b) => (b ? round(a / b) : null);
/* The Wilson 95% interval for a share. */
function interval(k, n) {
  if (!n) return null;
  const z = 1.959964, p = k / n, d = 1 + (z * z) / n, mid = (p + (z * z) / (2 * n)) / d, half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [round(Math.max(0, mid - half)), round(Math.min(1, mid + half))];
}
const rate = (k, n) => ({games: n, wins: k, rate: share(k, n), ci95: interval(k, n)});
const median = (list) => {if (!list.length) return null; const s = list.slice().sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;};
const quantile = (list, q) => {if (!list.length) return null; const s = list.slice().sort((a, b) => a - b); return s[Math.floor(q * (s.length - 1))];};
const sum = (list) => list.reduce((a, b) => a + (b ?? 0), 0);
const count = (list) => list.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {});
const won = (g) => g.winner === g.seat;

const overview = [];
for (const slot of Object.keys(decks)) {
  const all = games.filter((g) => g.slot === slot);
  if (!all.length) continue;
  const read = all.filter((g) => g.table);
  const done = read.filter((g) => g.finished), stopped = all.filter((g) => g.stopped), failed = all.filter((g) => g.error);
  const wins = done.filter(won).length;
  const dir = path.join(out, slot);
  mkdirSync(dir, {recursive: true});
  const listedName = new Map();
  for (const n of decks[slot].cards) for (const k of [n, resolveName(n), ...(resolveName(n) ?? n).split(" // ")]) listedName.set(k, n);
  const deckTitle = (s) => `${s} ${decks[s].commander}`;

  /* --- summary.json --------------------------------------------------------------------------------------------- */
  const opponents = {};
  for (const s of Object.keys(decks).filter((s) => s !== slot)) {
    const faced = done.filter((g) => g.table.some((t) => t.slot === s));
    opponents[s] = {deck: decks[s].commander, ...rate(faced.filter(won).length, faced.length)};
  }
  const lost = done.filter((g) => !won(g));
  const deaths = lost.map((g) => ({g, e: g.eliminated.find((e) => e.seat === g.seat)})).filter((x) => x.e);
  const turnCount = (g) => g.meTurns;
  const commander = {
    firstCastOwnTurn: count(read.filter((g) => g.commanderTurn[g.seat] !== null).map((g) => g.commanderTurn[g.seat])),
    medianFirstCastTurn: median(read.filter((g) => g.commanderTurn[g.seat] !== null).map((g) => g.commanderTurn[g.seat])),
    neverCastInFinishedGames: done.filter((g) => g.commanderTurn[g.seat] === null).length,
  };
  const summary = {
    playedBy: "the app's Hard scored pilot in all four seats; these figures are not a judgment of the list",
    deck: deckTitle(slot), title: decks[slot].title ?? null, games: all.length, finished: done.length, stoppedEarly: stopped.length, errors: failed.length,
    finishedShare: share(done.length, all.length),
    stopped: {byReason: count(stopped.map((g) => g.stopped)), medianTableTurnReached: median(stopped.map((g) => g.turns ?? g.reached?.turns).filter((t) => t)),
      robAlreadyOut: stopped.filter((g) => g.eliminated?.some((e) => e.seat === g.seat)).length},
    result: rate(wins, done.length), draws: done.filter((g) => g.winner === null).length,
    winRateByOpponentDeck: opponents,
    commander,
    manaSpentShare: share(sum(read.map((g) => sum(g.spent))), sum(read.map((g) => sum(g.available)))),
    spellsPerTurn: share(sum(read.map((g) => sum(g.spells))), sum(read.map(turnCount))),
    deadTurnsShare: share(sum(read.map((g) => g.idle)), sum(read.map(turnCount))),
    noCastTurnsShare: share(sum(read.map((g) => g.noCast)), sum(read.map(turnCount))),
    mulligansPerGame: share(sum(read.map((g) => g.mulligans)), read.length),
    howItLost: {
      games: lost.length,
      killedByDeck: count(deaths.filter((x) => x.e.by != null && x.e.by !== x.g.seat).map((x) => deckTitle(x.g.table[x.e.by].slot))),
      ownDoing: deaths.filter((x) => x.e.by === x.g.seat).length,
      manner: count(deaths.map((x) => x.e.how)),
      topSources: Object.entries(count(deaths.filter((x) => x.e.source).map((x) => x.e.source))).sort((a, b) => b[1] - a[1]).slice(0, 10),
      outOnOwnTurnMedian: median(deaths.map((x) => x.e.ownTurn)),
      outOnOwnTurn: count(deaths.map((x) => x.e.ownTurn)),
    },
    topDamageSources: Object.entries(read.reduce((m, g) => {for (const [n, v] of Object.entries(g.damageBy)) m[n] = (m[n] ?? 0) + v; return m;}, {}))
      .sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, v]) => ({source: n, damagePerGame: share(v, read.length)})),
    tableTurnsMedian: median(done.map((g) => g.turns)), ownTurnsMedian: median(done.map((g) => g.meTurns)),
    seconds: {median: round(median(all.map((g) => g.ms / 1000)), 1), p90: round(quantile(all.map((g) => g.ms / 1000), 0.9), 1)},
    refusals: sum(all.map((g) => g.refusals)),
  };
  writeFileSync(path.join(dir, "summary.json"), JSON.stringify(summary, null, 2) + "\n");

  /* --- cards.csv ------------------------------------------------------------------------------------------------ */
  const names = [...new Set(decks[slot].cards)].filter((n) => n !== decks[slot].commander).sort();
  const copies = count(decks[slot].cards);
  const reached6 = read.filter((g) => g.finished || g.meTurns > 6);
  const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const cell = (x) => (x === null || x === undefined ? "" : String(x));
  const winCells = (list) => {const r = rate(list.filter(won).length, list.length); return [r.games, cell(r.rate), cell(r.ci95?.[0]), cell(r.ci95?.[1])];};
  const rows = [["card", "copies", "games_in_opening_hand", "games_drawn_by_turn_6", "of_games_reaching_turn_6", "games_drawn_finished", "cast_rate_when_drawn", "median_turns_held",
    "win_n_opening", "win_rate_opening", "low", "high", "win_n_drawn_by_6", "win_rate_drawn_by_6", "low", "high", "win_n_never_drawn", "win_rate_never_drawn", "low", "high"].join(",")];
  for (const name of names) {
    const of = (g) => g.cards[name] ?? [null, null];
    const drawnIn = (g) => of(g)[0] !== null;
    const by6 = (g) => drawnIn(g) && of(g)[0] <= 6;
    const drawn = done.filter(drawnIn);
    const held = drawn.filter((g) => of(g)[1] !== null && of(g)[1] >= of(g)[0]).map((g) => of(g)[1] - of(g)[0]);
    rows.push([q(name), copies[name], read.filter((g) => g.opening.includes(name)).length, reached6.filter(by6).length, reached6.length, drawn.length,
      cell(share(drawn.filter((g) => of(g)[1] !== null).length, drawn.length)), cell(median(held)),
      ...winCells(done.filter((g) => g.opening.includes(name))), ...winCells(done.filter(by6)), ...winCells(done.filter((g) => !drawnIn(g)))].join(","));
  }
  writeFileSync(path.join(dir, "cards.csv"), rows.join("\n") + "\n");

  /* --- colors.json ---------------------------------------------------------------------------------------------- */
  const colors = {commander: decks[slot].commander,
    how: "'castable' is a reading of the battlefield at the end of each own turn (one unit per mana source, its colors); it misses tapped lands, mana from Auras, cost reducers and spending restrictions. 'cast' is what the engine did.", turns: {}};
  for (let t = 3; t <= 7; t += 1) {
    const counted = read.filter((g) => g.meTurns > t || g.finished && g.meTurns >= t || (g.commanderTurn[g.seat] !== null && g.commanderTurn[g.seat] <= t) || g.missingAt.length >= t);
    const cast = counted.filter((g) => g.commanderTurn[g.seat] !== null && g.commanderTurn[g.seat] <= t);
    const castable = counted.filter((g) => (g.commanderTurn[g.seat] !== null && g.commanderTurn[g.seat] <= t) || (g.commanderCastable[g.seat] !== null && g.commanderCastable[g.seat] <= t));
    const not = counted.filter((g) => !castable.includes(g) && g.missingAt[t - 1]);
    colors.turns[t] = {games: counted.length, castShare: share(cast.length, counted.length), castableShare: share(castable.length, counted.length), notCastable: not.length,
      colorMissing: count(not.flatMap((g) => g.missingAt[t - 1].colors)), manaShortBy: count(not.map((g) => g.missingAt[t - 1].short)),
      onlyColorShort: not.filter((g) => g.missingAt[t - 1].short === 0).length, onlyManaShort: not.filter((g) => !g.missingAt[t - 1].colors.length).length};
  }
  writeFileSync(path.join(dir, "colors.json"), JSON.stringify(colors, null, 2) + "\n");

  /* --- plan.json ------------------------------------------------------------------------------------------------ */
  const pieces = piecesOf(decks[slot], guides[slot]), isPiece = new Set(pieces);
  const inPlay = (g) => g.fields.map((f) => [...new Set(f.map((n) => listedName.get(n)).filter((n) => n && isPiece.has(n)))]);
  const firstWith = (g, k) => {const i = inPlay(g).findIndex((f) => f.length >= k); return i < 0 ? null : i + 1;};
  const together = (k) => {
    const first = read.map((g) => firstWith(g, k)).filter((t) => t !== null);
    return {share: share(first.length, read.length), medianOwnTurnFirst: median(first), byOwnTurn8: share(first.filter((t) => t <= 8).length, read.length)};
  };
  const pairs = {};
  for (const g of read) {
    const seen = new Set();
    for (const f of inPlay(g)) for (const a of f) for (const b of f) if (a < b) seen.add(`${a} + ${b}`);
    for (const p of seen) pairs[p] = (pairs[p] ?? 0) + 1;
  }
  const plan = {deck: deckTitle(slot), strategy: guides[slot]?.strategy ?? null,
    how: "Named pieces are the deck's cards its guide mentions by name. 'In play' is at the end of one of this seat's own turns.",
    namedPieces: pieces.map((p) => ({card: p, castShare: share(read.filter((g) => g.cards[p]?.[1] !== null && g.cards[p]?.[1] !== undefined).length, read.length),
      inPlayShare: share(read.filter((g) => inPlay(g).some((f) => f.includes(p))).length, read.length)})).sort((a, b) => b.castShare - a.castShare),
    piecesTogether: {two: together(2), three: together(3), four: together(4)},
    mostSeenPairs: Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([p, n]) => ({pair: p, share: share(n, read.length)})),
    turnsWithNothingCastShare: summary.noCastTurnsShare, turnsWithNoCastAndNoLandShare: summary.deadTurnsShare};
  writeFileSync(path.join(dir, "plan.json"), JSON.stringify(plan, null, 2) + "\n");

  overview.push({slot, commander: decks[slot].commander, games: all.length, finished: done.length, stopped: stopped.length, errors: failed.length, wins, winRate: share(wins, done.length), ci95: interval(wins, done.length),
    commanderTurnMedian: commander.medianFirstCastTurn, commanderNever: share(commander.neverCastInFinishedGames, done.length), manaSpent: summary.manaSpentShare, spellsPerTurn: summary.spellsPerTurn,
    nothingCast: summary.noCastTurnsShare, stoppedRobOut: summary.stopped.robAlreadyOut, pieces: pieces.length});
}

/* --- The table: the measures of phase 3, taken from these same games -------------------------------------------- */
const read = games.filter((g) => g.table);

/* Attacks on planeswalkers are read from the full records a batch keeps (a sample of its games): the journal names the
   planeswalker attacked beside the player who defends it. */
const {tableDefinition} = await mod("game/engine/cards/definitions.mjs");
function walkerAttacks(dir) {
  const got = {records: 0, declarationsWithAWalkerToAttack: 0, declarationsThatAttackedOne: 0};
  if (!existsSync(dir)) return {...got, shareThatAttackedOne: null};
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const journal = JSON.parse(readFileSync(path.join(dir, file), "utf8")).journal;
    if (!journal) continue;
    got.records += 1;
    const walkers = new Map(), out = new Set();
    for (const {kind, data} of journal) {
      const f = data?.fields ?? {}, c = f.card;
      if (kind === "GameEventCardChangeZone" && c) {
        if (f.to?.zoneType === "Battlefield" && tableDefinition(c.name)?.types?.includes("Planeswalker")) walkers.set(c.cardId, c.controller ?? c.owner);
        else if (f.from?.zoneType === "Battlefield") walkers.delete(c.cardId);
      } else if (kind === "GameEventPlayerLivesChanged" && f.newLives <= 0) out.add(f.player?.playerId);
      else if (kind === "GameEventAttackersDeclared") {
        const list = f.attackers ?? [];
        if (!list.length || ![...walkers.values()].some((who) => who !== f.player?.playerId && !out.has(who))) continue;
        got.declarationsWithAWalkerToAttack += 1;
        if (list.some((a) => a.defender?.planeswalker)) got.declarationsThatAttackedOne += 1;
      }
    }
  }
  return {...got, shareThatAttackedOne: share(got.declarationsThatAttackedOne, got.declarationsWithAWalkerToAttack)};
}
const withinTwo = (seats) => {
  let chances = 0, kept = 0;
  for (const g of read) for (const i of seats(g)) {
    const able = g.commanderCastable[i], cast = g.commanderTurn[i];
    if (able === null) continue;
    if (cast === null && g.seatTurns[i] < able + 2) continue;
    chances += 1;
    if (cast !== null && cast - able <= 2) kept += 1;
  }
  return {chances, share: share(kept, chances)};
};
const personas = {};
for (const g of read) g.table.forEach((t, i) => {if (t.persona) (personas[t.persona] ??= []).push([g, i]);});
const attacks = read.reduce((a, g) => {for (const k of Object.keys(g.attacks)) a[k] = (a[k] ?? 0) + g.attacks[k]; return a;}, {});
const pressure = {
  commanderWithinTwoTurns: {aiSeats: withinTwo((g) => [0, 1, 2, 3].filter((i) => i !== g.seat)), robSeat: withinTwo((g) => [g.seat]),
    byPersona: Object.fromEntries(Object.entries(personas).map(([p, list]) => {
      let chances = 0, kept = 0;
      for (const [g, i] of list) {
        const able = g.commanderCastable[i], cast = g.commanderTurn[i];
        if (able === null || (cast === null && g.seatTurns[i] < able + 2)) continue;
        chances += 1;
        if (cast !== null && cast - able <= 2) kept += 1;
      }
      return [p, {chances, share: share(kept, chances)}];
    }))},
  attacksWhenOneSeatIsClearlyAhead: {attackers: attacks.leaderChances, shareAtTheLeader: share(attacks.atLeader, attacks.leaderChances), evenShare: share(attacks.fairShare, attacks.leaderChances)},
  planeswalkersDrawAttacks: walkerAttacks(path.join(inDir, "records")),
  robSeatFirstAttacked: {medianOwnTurn: median(read.filter((g) => g.firstAttacked !== null).map((g) => g.firstAttacked)), neverShare: share(read.filter((g) => g.firstAttacked === null).length, read.length),
    notBeforeOwnTurn6Share: share(read.filter((g) => g.firstAttacked === null || g.firstAttacked >= 6).length, read.length)},
  notMeasured: ["wasted casts (no useful target, X of 0, removal that cannot kill)", "a counterspell used on a commander or engine when the seat has one and the mana"],
};
const totals = {games: games.length, finished: games.filter((g) => g.finished).length, stopped: games.filter((g) => g.stopped).length, errors: games.filter((g) => g.error).length,
  refusedAnswers: sum(games.map((g) => g.refusals)), gamesWithARefusal: games.filter((g) => g.refusals).length,
  seconds: {median: round(median(games.map((g) => g.ms / 1000)), 1), p90: round(quantile(games.map((g) => g.ms / 1000), 0.9), 1), p99: round(quantile(games.map((g) => g.ms / 1000), 0.99), 1), max: round(Math.max(...games.map((g) => g.ms / 1000)), 1), hoursOfPlay: round(sum(games.map((g) => g.ms)) / 3.6e6, 2)},
  robSeatByTurnOrder: [0, 1, 2, 3].map((seat) => {const d = read.filter((g) => g.finished && g.seat === seat); return {seat: seat + 1, ...rate(d.filter(won).length, d.length)};})};
const playedBy = "All four seats were played by the app's Hard scored pilot. Win rates and cast rates describe that pilot's play; they are not a judgment of the deck list.";
writeFileSync(path.join(out, "overview.json"), JSON.stringify({playedBy, totals, decks: overview, pressure}, null, 2) + "\n");
const pct = (x) => (x === null ? "n/a" : `${(100 * x).toFixed(0)}%`);
const md = [playedBy, "", "| Deck | Finished | Stopped early | Errors | Wins of finished | 95% interval | Commander first cast (median turn) | Never cast | Mana spent | Spells per turn | Turns with nothing cast |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...overview.map((r) => `| ${r.slot} ${r.commander} | ${r.finished} of ${r.games} | ${r.stopped} | ${r.errors} | ${pct(r.winRate)} | ${r.ci95 ? `${pct(r.ci95[0])} to ${pct(r.ci95[1])}` : "n/a"} | ${r.commanderTurnMedian ?? "n/a"} | ${pct(r.commanderNever)} | ${pct(r.manaSpent)} | ${r.spellsPerTurn?.toFixed(2) ?? "n/a"} | ${pct(r.nothingCast)} |`)].join("\n");
writeFileSync(path.join(out, "overview.md"), md + "\n");
console.log(md);
console.log(JSON.stringify({totals, pressure}, null, 1));
