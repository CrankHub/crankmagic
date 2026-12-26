#!/usr/bin/env node
/* GAME LOGS AS A DECK-TUNING DATASET (Rob, 2026-12-21, ROB-668: "export game logs from the prior 24 hours for all games
 * played on Crank Magic. It needs the detail that an AI system would need to evaluate and fine-tune the decks by
 * identifying the cards that did not play well, the groups, types of cards such as ramp and draw and similar, how well its
 * engine performed, the choice of cards when any given 7 cards were in the hand, the round that those occurred on, and
 * similar.")
 *
 *   node tools/game-log-report.mjs <export.json> [--out <dir>]
 *        an export saved from GET /api/admin/games (cloud/game-export.mjs), in the browser as CrankMagic's owner
 *   node tools/game-log-report.mjs --fetch <site> [--hours 24] [--out <dir>]
 *        fetched here instead, where the site admits this machine (a local `wrangler dev`, or a site whose Access lets the
 *        service token in: CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET from the environment, never a command line)
 *
 * It writes, into <dir> (default: game-logs-<date> beside the export):
 *   summary.md      what each file holds, then each deck: record, engine, groups, and the cards that played worst and best
 *   games.jsonl     one game a line: seats (deck, commander, pilot), winner, turns, rounds, how it ended, refused AI answers
 *   openings.jsonl  one seat's opening a line: every seven it saw, the mulligans, what it put on the bottom, the hand kept
 *   turns.jsonl     one seat's own turn a line: the round, the hand as the turn began, what it drew, played and held,
 *                   its lands and the mana it made
 *   plays.jsonl     one choice a line: each land played and spell cast, with the hand it was chosen from, the round, the
 *                   phase, whose turn, and the lands in play
 *   cards.jsonl     one card of one deck a line, over every game: seen, drawn, cast, the rounds, held, stranded, damage,
 *                   wins when cast, its groups, and flags for the ones that did not play well
 *   decks.jsonl     one deck a line: games, wins, mulligans, lands and mana by round, commander casts, extra cards drawn,
 *                   and each group's numbers (ramp, draw, removal, wipe, tutor, protection, recursion, finisher ...)
 *
 * EVERYTHING COMES FROM THE ENGINE'S JOURNAL, not a replay: it names every card that moved (hidden ones included -- the
 * export is the owner's), so the journal alone gives each hand, and a game played under an older engine reads the same.
 * Card groups come from data/graph.json's roles and type lines (the catalog the Decks screen uses), with the pilots' flags
 * (game/engine/pilots/roles.mjs) beside them. No address is in an export, and nothing here adds one.
 */
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {fold, flagsOf} from "../game/engine/pilots/roles.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPORT_SCHEMA = "CrankGameReport@1";
/* The groups a deck is read by: the catalog's roles that tune a deck, then card types. */
export const ROLE_GROUPS = ["ramp", "draw", "removal", "wipe", "tutor", "protection", "recursion", "finisher", "counters", "cost-reduction", "sac-outlet", "untap", "copy", "blink", "graveyard", "extra-turn"];
export const TYPE_GROUPS = ["land", "creature", "artifact", "enchantment", "instant", "sorcery", "planeswalker", "battle"];
const FLAG_WORDS = {D: "doubler", W: "draw engine", T: "token engine", U: "untapper", R: "recursion engine", C: "copier", L: "loop piece", X: "extra turn", B: "bleed", G: "game changer", S: "salty", A: "answer", K: "wipe", P: "ramp"};

/** What the catalog says of each card: mana value, type line, roles, whether it is a land. Keyed by the engine's fold. */
export function loadFacts(path = join(ROOT, "data/graph.json")) {
  const graph = JSON.parse(readFileSync(path, "utf8")), facts = new Map();
  for (const c of graph.cards || []) {
    const key = fold(c.name);
    if (!facts.has(key)) facts.set(key, {mv: Number.isFinite(c.mv) ? c.mv : null, type: c.type || "", roles: [...(c.roles || [])], isLand: c.isLand === true || /\bLand\b/.test(c.type || "")});
    /* A double-faced card is also known by its front face, the name the engine usually shows. */
    const front = String(c.name).split(" // ")[0];
    if (front !== c.name && !facts.has(fold(front))) facts.set(fold(front), facts.get(key));
  }
  return facts;
}

/** A card's groups: its catalog roles that tune a deck, its types, and the pilots' flags in words. */
export function groupsOf(name, facts) {
  const f = facts.get(fold(name)) || {mv: null, type: "", roles: [], isLand: /^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(name)};
  const type = String(f.type).toLowerCase();
  const types = TYPE_GROUPS.filter((t) => (t === "land" ? f.isLand : type.includes(t)));
  const roles = ROLE_GROUPS.filter((r) => f.roles.includes(r) || (r === "ramp" && flagsOf(name).includes("P")) || (r === "removal" && flagsOf(name).includes("A")) || (r === "wipe" && flagsOf(name).includes("K")));
  return {mv: f.mv, type: f.type, isLand: f.isLand, types, roles, flags: [...flagsOf(name)].map((l) => FLAG_WORDS[l] || l)};
}

/* A journal event as the export shortens it ({s, k, t, p, f}) or as the table stores it ({sequence, kind, data}). */
const norm = (e) => (e && e.k ? e : {s: e.sequence, k: e.kind, t: e.data?.turn ?? null, p: e.data?.phase ?? null, f: e.data?.fields ?? {}});
const take = (list, name) => {const i = list.indexOf(name); if (i >= 0) list.splice(i, 1); return i >= 0;};
const mean = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);
const rate = (n, d) => (d ? Math.round((n / d) * 1000) / 1000 : null);

/** The deck a seat played, named the same in every game: its name where the table knew it, else its commanders. */
export const deckKeyOf = (game, seatId, commander) => (game.deckNames && game.deckNames[seatId]) || commander.join(" + ") || seatId;

/**
 * One game read off its journal.
 * @returns {{game, openings, turns, plays, cards}} rows; `cards` is one row per card per seat for this game
 */
export function readGame(game, facts) {
  const podSeats = (game.pod && game.pod.seats) || [];
  const seatInfo = podSeats.map((p, i) => {
    const shown = (game.seats || []).find((s) => s.seatId === p.seatId) || {};
    const commander = [...(p.commander || [])];
    return {seatId: p.seatId, index: i, name: p.name, pilot: p.pilot === "human" ? "person" : "ai", level: shown.level ?? p.level ?? null, persona: shown.persona ?? p.persona ?? null,
      commander, deck: deckKeyOf(game, p.seatId, commander), list: [...commander, ...(p.cards || [])]};
  });
  const n = seatInfo.length, winner = game.result && game.result.winner;
  const hand = seatInfo.map(() => []), field = seatInfo.map(() => []);
  const opening = seatInfo.map(() => ({seen: [], mulligans: 0, bottomed: [], kept: null}));
  const perCard = seatInfo.map(() => new Map());
  const card = (p, name) => {
    let c = perCard[p].get(name);
    if (!c) {c = {name, copies: 0, seen: 0, firstSeenRound: null, drawn: 0, cast: 0, castRounds: [], played: 0, playedRounds: [], heldRounds: [], damage: 0, resolved: 0, countered: 0, diedOrLeft: 0, inHandAtEnd: 0, enteredRound: []}; perCard[p].set(name, c);}
    return c;
  };
  for (const s of seatInfo) for (const name of s.list) card(s.index, name).copies += 1;
  const turns = [], plays = [];
  let round = 0, active = null, turnNo = 0, row = null, openingDone = false;
  const draws = seatInfo.map(() => ({opening: 0, step: 0, extra: 0}));
  const mana = seatInfo.map(() => new Map()), lifeEnd = seatInfo.map(() => null), damageTaken = seatInfo.map(() => 0);
  const commanderCasts = seatInfo.map(() => []);
  const landsOf = (p) => field[p].filter((x) => groupsOf(x, facts).isLand).length;
  const seenAt = new Map();               // `${p}|${name}` -> rounds a copy entered hand, oldest first
  const enterHand = (p, name) => {
    hand[p].push(name);
    const c = card(p, name); c.seen += 1; if (c.firstSeenRound === null) c.firstSeenRound = round;
    const k = `${p}|${name}`; seenAt.set(k, [...(seenAt.get(k) || []), round]);
  };
  const leaveHand = (p, name) => {
    if (!take(hand[p], name)) return null;
    const k = `${p}|${name}`, list = seenAt.get(k) || [], since = list.shift(); seenAt.set(k, list);
    return since ?? null;
  };
  const closeTurn = () => {
    if (!row) return;
    const p = row.player, made = mana[p].get(row.turn) || 0;
    row.handAtEnd = [...hand[p]]; row.landsAtEnd = landsOf(p); row.manaMade = made;
    const reach = Math.max(row.landsAtEnd, made);
    row.castableHeld = hand[p].filter((x) => {const g = groupsOf(x, facts); return !g.isLand && g.mv !== null && g.mv <= reach;});
    row.landInHandUnplayed = !row.played.some((x) => x.kind === "land") && hand[p].some((x) => groupsOf(x, facts).isLand);
    for (const x of hand[p]) card(p, x).heldRounds.push(row.round);
    turns.push(row); row = null;
  };
  const finishOpening = () => {
    if (openingDone) return;
    openingDone = true;
    for (let p = 0; p < n; p += 1) opening[p].kept = [...hand[p]];
  };
  for (const raw of game.journal || []) {
    const e = norm(raw), f = e.f || {};
    if ((e.t ?? 0) >= 1) finishOpening();
    if (e.k === "GameEventTurnPhase" && Number.isInteger(f.round)) {
      closeTurn();
      round = f.round; active = f.playerTurn ? f.playerTurn.playerId : null; turnNo = e.t;
      if (Number.isInteger(active) && active < n)
        row = {matchId: game.matchId, seat: seatInfo[active].seatId, deck: seatInfo[active].deck, player: active, round, turn: turnNo, handAtStart: [...hand[active]], drawn: [], played: []};
      continue;
    }
    if (e.k === "GameEventShuffle" && (e.t ?? 0) === 0 && !openingDone) {
      const p = f.player && f.player.playerId;
      if (Number.isInteger(p) && hand[p].length) {
        opening[p].seen.push([...hand[p]]); opening[p].mulligans += 1;
        for (const x of [...hand[p]]) {leaveHand(p, x); card(p, x).seen -= 1;}
      }
      continue;
    }
    if (e.k === "GameEventCardChangeZone") {
      const name = f.card && f.card.name, from = f.from && f.from.zoneType, to = f.to && f.to.zoneType;
      const pFrom = f.from && f.from.player ? f.from.player.playerId : null, pTo = f.to && f.to.player ? f.to.player.playerId : null;
      const owner = f.card && Number.isInteger(f.card.owner) ? f.card.owner : pTo ?? pFrom;
      if (!name) continue;
      if (to === "Hand" && Number.isInteger(pTo) && pTo < n) {
        enterHand(pTo, name);
        if (from === "Library") {
          if ((e.t ?? 0) === 0) draws[pTo].opening += 1;
          else if (e.p === "DRAW" && pTo === active) draws[pTo].step += 1;
          else draws[pTo].extra += 1;
          card(pTo, name).drawn += 1;
          if (row && row.player === pTo) row.drawn.push(name);
        }
      }
      if (from === "Hand" && Number.isInteger(pFrom) && pFrom < n) {
        if (to === "Library" && f.toBottom && !openingDone) opening[pFrom].bottomed.push(name);
        leaveHand(pFrom, name);
      }
      if (to === "Battlefield" && Number.isInteger(pTo) && pTo < n) {field[pTo].push(name); if (Number.isInteger(owner) && owner < n) card(owner, name).enteredRound.push(round);}
      if (from === "Battlefield" && Number.isInteger(pFrom) && pFrom < n) {take(field[pFrom], name); if (Number.isInteger(owner) && owner < n) card(owner, name).diedOrLeft += 1;}
      continue;
    }
    /* A land taken back (room.mjs, `takeBackLand`): the play never was. */
    if (e.k === "GameEventLandTakenBack") {
      const name = f.land && f.land.name, p = f.player && f.player.playerId;
      const at = plays.findLastIndex((x) => x.kind === "land" && x.card === name && x.turn === e.t && Number.isInteger(p) && x.seat === seatInfo[p]?.seatId);
      if (at < 0) continue;
      const [play] = plays.splice(at, 1);
      const c = card(p, name); c.played -= 1; c.playedRounds.pop(); c.enteredRound.pop();
      take(field[p], name); enterHand(p, name); c.seen -= 1;
      const waited = seenAt.get(`${p}|${name}`); waited.push(waited.pop() - (play.roundsInHand ?? 0));
      if (row && row.player === p) row.played.splice(row.played.findLastIndex((x) => x.kind === "land" && x.card === name), 1);
      continue;
    }
    if (e.k === "GameEventLandPlayed" || (e.k === "GameEventSpellAbilityCast" && f.sa && f.sa.isSpell)) {
      const land = e.k === "GameEventLandPlayed", name = land ? f.land && f.land.name : f.card && f.card.name;
      const p = land ? f.player && f.player.playerId : f.si && f.si.actor ? f.si.actor.playerId : f.card && f.card.controller;
      if (!name || !Number.isInteger(p) || p >= n) continue;
      const from = land ? "hand" : f.castFrom || "hand";
      /* The hand it was chosen from: the journal says the cast before the card leaves the hand, so the card is still in it. */
      const before = [...hand[p]];
      const g = groupsOf(name, facts), c = card(p, name);
      const k = `${p}|${name}`, waiting = (seenAt.get(k) || [])[0];
      const play = {matchId: game.matchId, seat: seatInfo[p].seatId, deck: seatInfo[p].deck, round, turn: e.t, phase: e.p, ownTurn: p === active, kind: land ? "land" : "spell",
        card: name, from, mv: g.mv, groups: [...g.roles, ...g.types], handBefore: before, handSize: before.length, landsInPlay: landsOf(p),
        roundsInHand: from === "hand" && waiting !== undefined ? round - waiting : null};
      if (land) {c.played += 1; c.playedRounds.push(round);}
      else {c.cast += 1; c.castRounds.push(round); if (from === "command") commanderCasts[p].push(round);}
      plays.push(play);
      if (row && row.player === p) row.played.push({kind: play.kind, card: name, phase: e.p, from});
      continue;
    }
    if (e.k === "GameEventSpellResolved") {
      const name = f.card && f.card.name, p = f.playerId;
      if (name && Number.isInteger(p) && p < n && f.kind === "spell") {const c = card(p, name); if (f.hasFizzled) c.countered += 1; else c.resolved += 1;}
      continue;
    }
    if (e.k === "GameEventManaPool") {
      const p = f.player && f.player.playerId, made = Object.values(f.produced || {}).reduce((a, b) => a + (Number(b) || 0), 0);
      if (Number.isInteger(p) && p < n) mana[p].set(e.t, (mana[p].get(e.t) || 0) + made);
      continue;
    }
    if (e.k === "GameEventPlayerDamaged") {
      const src = f.source, to = f.target && f.target.playerId;
      if (Number.isInteger(to) && to < n) damageTaken[to] += Number(f.amount) || 0;
      if (src && src.name && Number.isInteger(src.owner) && src.owner < n) card(src.owner, src.name).damage += Number(f.amount) || 0;
      continue;
    }
    if (e.k === "GameEventPlayerLivesChanged") {const p = f.player && f.player.playerId; if (Number.isInteger(p) && p < n) lifeEnd[p] = f.newLives;}
  }
  closeTurn(); finishOpening();
  for (let p = 0; p < n; p += 1) for (const x of hand[p]) card(p, x).inHandAtEnd += 1;
  const rounds = round;
  const ownTurns = (p) => turns.filter((t) => t.player === p);
  const landRound = (p, k) => {const t = ownTurns(p).find((r) => r.landsAtEnd >= k); return t ? t.round : null;};
  const manaBy = (p, r) => {const t = ownTurns(p).filter((x) => x.round <= r); return t.length ? Math.max(...t.map((x) => x.manaMade)) : null;};
  const seats = seatInfo.map((s) => ({
    seatId: s.seatId, name: s.name, pilot: s.pilot, level: s.level, persona: s.persona, deck: s.deck, commander: s.commander,
    won: winner === s.seatId, departed: game.departures && game.departures[s.seatId] ? game.departures[s.seatId] : null, lifeAtEnd: lifeEnd[s.index], damageTaken: damageTaken[s.index],
    mulligans: opening[s.index].mulligans, draws: draws[s.index], commanderCastRounds: commanderCasts[s.index],
    landsReachedRound: {3: landRound(s.index, 3), 4: landRound(s.index, 4), 5: landRound(s.index, 5), 6: landRound(s.index, 6)},
    mostManaByRound: {3: manaBy(s.index, 3), 5: manaBy(s.index, 5), 7: manaBy(s.index, 7)},
    spellsCast: plays.filter((x) => x.seat === s.seatId && x.kind === "spell").length,
    turnsWithCastableHeld: ownTurns(s.index).filter((t) => t.castableHeld.length > 0 && !t.played.some((x) => x.kind === "spell")).length,
    ownTurns: ownTurns(s.index).length,
  }));
  const gameRow = {matchId: game.matchId, tableId: game.tableId, endedAt: game.endedAt ?? null, playtest: !!game.playtest, turns: game.turns ?? turnNo, rounds,
    winner: winner ?? null, reason: game.result ? game.result.reason ?? null : null, endedBy: game.result ? game.result.endedBy ?? null : null,
    decisionsTaped: (game.tape || []).length, refusedAiAnswers: refusalCount(game.refusals), seats};
  const openings = seatInfo.map((s) => ({matchId: game.matchId, seat: s.seatId, deck: s.deck, pilot: s.pilot, mulligans: opening[s.index].mulligans,
    handsSeen: [...opening[s.index].seen, [...(opening[s.index].kept || []), ...opening[s.index].bottomed]], bottomed: opening[s.index].bottomed, kept: opening[s.index].kept || [],
    landsKept: (opening[s.index].kept || []).filter((x) => groupsOf(x, facts).isLand).length, won: winner === s.seatId}));
  const cards = [];
  for (const s of seatInfo) for (const c of perCard[s.index].values()) cards.push({matchId: game.matchId, seat: s.seatId, deck: s.deck, won: winner === s.seatId, ...c});
  for (const t of turns) delete t.player;
  return {game: gameRow, openings, turns, plays, cards};
}

/* The room's tally of refused AI answers: a count, wherever the room kept it. */
function refusalCount(r) {
  if (!r) return 0;
  if (Number.isInteger(r.count)) return r.count;
  if (Array.isArray(r)) return r.length;
  if (Array.isArray(r.said)) return r.said.length;
  return 0;
}

/** Every game of an export, and each card and deck over all of them. */
export function buildReport(doc, facts) {
  if (!doc || doc.schema !== "CrankGameExport@1") throw new Error("That is not a CrankMagic game export (CrankGameExport@1): save it from /api/admin/games.");
  const games = [], openings = [], turns = [], plays = [], cardGames = [];
  for (const g of doc.games || []) {
    const r = readGame(g, facts);
    games.push(r.game); openings.push(...r.openings); turns.push(...r.turns); plays.push(...r.plays); cardGames.push(...r.cards);
  }
  /* A card of a deck, over every game that deck played. */
  const byCard = new Map();
  for (const c of cardGames) {
    const k = `${c.deck}\u0000${c.name}`;
    const a = byCard.get(k) || {deck: c.deck, card: c.name, games: 0, copies: c.copies, gamesSeen: 0, timesSeen: 0, drawn: 0, cast: 0, played: 0, castRounds: [], playedRounds: [], firstSeenRounds: [],
      roundsHeld: 0, gamesStranded: 0, gamesCast: 0, winsWhenCast: 0, gamesSeenWon: 0, damage: 0, resolved: 0, countered: 0};
    a.games += 1; a.copies = Math.max(a.copies, c.copies);
    if (c.seen > 0) {a.gamesSeen += 1; a.firstSeenRounds.push(c.firstSeenRound); if (c.won) a.gamesSeenWon += 1;}
    a.timesSeen += Math.max(0, c.seen); a.drawn += c.drawn; a.cast += c.cast; a.played += c.played; a.castRounds.push(...c.castRounds); a.playedRounds.push(...c.playedRounds);
    a.roundsHeld += c.heldRounds.length; a.damage += c.damage; a.resolved += c.resolved; a.countered += c.countered;
    if (c.seen > 0 && c.cast + c.played === 0) a.gamesStranded += 1;
    if (c.cast + c.played > 0) {a.gamesCast += 1; if (c.won) a.winsWhenCast += 1;}
    byCard.set(k, a);
  }
  const cards = [...byCard.values()].map((a) => {
    const g = groupsOf(a.card, facts), used = a.gamesCast;
    const flags = [];
    if (a.gamesSeen >= 2 && rate(a.gamesStranded, a.gamesSeen) >= 0.5) flags.push("stranded: seen but rarely played");
    if (!g.isLand && a.castRounds.length && g.mv !== null && mean(a.castRounds) - g.mv >= 3) flags.push("late: cast well after its mana value");
    if (a.gamesSeen >= 1 && a.roundsHeld / Math.max(1, a.gamesSeen) >= 4 && a.cast === 0 && !g.isLand) flags.push("dead in hand: held four rounds or more, never cast");
    if (used >= 2 && rate(a.winsWhenCast, used) === 0) flags.push("never on the winning side when cast");
    if (a.countered > 0 && a.countered >= a.resolved) flags.push("countered or fizzled as often as it resolved");
    return {deck: a.deck, card: a.card, mv: g.mv, type: g.type, groups: [...g.roles, ...g.types], pilotFlags: g.flags, copies: a.copies,
      games: a.games, gamesSeen: a.gamesSeen, seenRate: rate(a.gamesSeen, a.games), drawn: a.drawn, avgFirstSeenRound: mean(a.firstSeenRounds),
      cast: a.cast, landsPlayed: a.played, avgCastRound: mean(a.castRounds), avgLandRound: mean(a.playedRounds), castRateWhenSeen: rate(a.gamesCast, a.gamesSeen),
      gamesStranded: a.gamesStranded, roundsHeldInHand: a.roundsHeld, damageToPlayers: a.damage, resolved: a.resolved, counteredOrFizzled: a.countered,
      gamesCast: used, winRateWhenCast: rate(a.winsWhenCast, used), winRateWhenSeen: rate(a.gamesSeenWon, a.gamesSeen), flags};
  }).sort((x, y) => x.deck.localeCompare(y.deck) || x.card.localeCompare(y.card));
  /* A deck over its games: record, opening, engine, and its groups. */
  const deckNames = [...new Set(games.flatMap((g) => g.seats.map((s) => s.deck)))].sort();
  const decks = deckNames.map((deck) => {
    const seats = games.flatMap((g) => g.seats.filter((s) => s.deck === deck).map((s) => ({...s, rounds: g.rounds})));
    const opens = openings.filter((o) => o.deck === deck), mine = cards.filter((c) => c.deck === deck);
    const groups = {};
    for (const name of [...ROLE_GROUPS, ...TYPE_GROUPS]) {
      const rows = mine.filter((c) => c.groups.includes(name));
      if (!rows.length) continue;
      const castRounds = plays.filter((p) => p.deck === deck && p.groups.includes(name)).map((p) => p.round);
      groups[name] = {cards: rows.length, copies: rows.reduce((a, c) => a + c.copies, 0), timesSeen: rows.reduce((a, c) => a + c.gamesSeen, 0), played: castRounds.length,
        avgRound: mean(castRounds), playRateWhenSeen: rate(rows.reduce((a, c) => a + c.gamesCast, 0), rows.reduce((a, c) => a + c.gamesSeen, 0)),
        gamesStranded: rows.reduce((a, c) => a + c.gamesStranded, 0), damageToPlayers: rows.reduce((a, c) => a + c.damageToPlayers, 0)};
    }
    const vals = (f) => seats.map(f).filter((x) => x !== null && x !== undefined);
    return {deck, commander: seats[0] ? seats[0].commander : [], games: seats.length, wins: seats.filter((s) => s.won).length, winRate: rate(seats.filter((s) => s.won).length, seats.length),
      pilots: [...new Set(seats.map((s) => (s.pilot === "person" ? "person" : `ai${s.level ? ` ${s.level}` : ""}${s.persona ? ` (${s.persona})` : ""}`)))],
      opening: {avgMulligans: mean(opens.map((o) => o.mulligans)), avgLandsKept: mean(opens.map((o) => o.landsKept))},
      engine: {
        avgRoundTo: {lands3: mean(vals((s) => s.landsReachedRound[3])), lands4: mean(vals((s) => s.landsReachedRound[4])), lands5: mean(vals((s) => s.landsReachedRound[5])), lands6: mean(vals((s) => s.landsReachedRound[6]))},
        avgMostManaBy: {round3: mean(vals((s) => s.mostManaByRound[3])), round5: mean(vals((s) => s.mostManaByRound[5])), round7: mean(vals((s) => s.mostManaByRound[7]))},
        commanderFirstCastRound: mean(vals((s) => (s.commanderCastRounds.length ? s.commanderCastRounds[0] : null))),
        commanderCastsPerGame: mean(seats.map((s) => s.commanderCastRounds.length)),
        extraCardsDrawnPerGame: mean(seats.map((s) => s.draws.extra)), spellsCastPerGame: mean(seats.map((s) => s.spellsCast)),
        turnsHoldingCastableButCastingNothing: rate(seats.reduce((a, s) => a + s.turnsWithCastableHeld, 0), seats.reduce((a, s) => a + s.ownTurns, 0)),
        damageTakenPerGame: mean(seats.map((s) => s.damageTaken)),
      },
      groups,
      worstCards: mine.filter((c) => c.flags.length).sort((a, b) => b.flags.length - a.flags.length || (b.gamesStranded - a.gamesStranded)).slice(0, 10).map((c) => ({card: c.card, flags: c.flags})),
      bestCards: mine.filter((c) => c.gamesCast >= 1 && !c.groups.includes("land")).sort((a, b) => (b.winRateWhenCast ?? 0) - (a.winRateWhenCast ?? 0) || b.damageToPlayers - a.damageToPlayers || b.gamesCast - a.gamesCast).slice(0, 10)
        .map((c) => ({card: c.card, gamesCast: c.gamesCast, winRateWhenCast: c.winRateWhenCast, damageToPlayers: c.damageToPlayers}))};
  });
  return {schema: REPORT_SCHEMA, site: doc.site || "", since: doc.since, until: doc.until, hours: doc.hours, skipped: doc.skipped || [], truncated: !!doc.truncated,
    games, openings, turns, plays, cards, decks};
}

/** The summary an evaluator reads first. */
export function summaryText(r) {
  const out = [];
  out.push(`# CrankMagic games: ${r.since || "?"} to ${r.until || "?"}`, "");
  out.push(`${r.games.length} game${r.games.length === 1 ? "" : "s"} from ${r.site || "the export"}${r.truncated ? " (more ended in this window than one file holds: export a shorter window for the rest)" : ""}.`);
  if (r.skipped.length) out.push(`${r.skipped.length} game${r.skipped.length === 1 ? "" : "s"} could not be read: ${r.skipped.map((s) => `${s.matchId} (${s.status}: ${s.reason})`).join("; ")}.`);
  out.push("", "## The files", "",
    "- `games.jsonl`: one game a line: each seat's deck, commander, pilot and result; turns and rounds; how it ended; the decisions people made (`decisionsTaped`) and the AI answers the rules refused (`refusedAiAnswers`).",
    "- `openings.jsonl`: one seat's opening a line: every seven seen (`handsSeen`), the mulligans, the cards put on the bottom, the hand kept and its lands.",
    "- `turns.jsonl`: one seat's own turn a line: the round, the hand as the turn began (`handAtStart`), what it drew and played, what it ended holding, the castable cards it held and did not cast (`castableHeld`), its lands, and the mana it made.",
    "- `plays.jsonl`: one choice a line: a land played or a spell cast, with the hand it was chosen from (`handBefore`), the round, the phase, whether it was the player's own turn, the lands in play, and how many rounds the card had waited in hand.",
    "- `cards.jsonl`: one card of one deck a line over every game: how often it was seen, drawn, cast; the average round; games it sat in hand unplayed (`gamesStranded`); damage to players; win rate when cast; its groups and the pilots' flags; and `flags` naming how it played badly.",
    "- `decks.jsonl`: one deck a line: record, mulligans, the engine (the round it reached 3-6 lands, the most mana it made by rounds 3, 5 and 7, its commander's first cast and casts a game, extra cards drawn, spells cast, how often it held a castable card and cast nothing), each group's numbers, and its worst and best cards.",
    "", "A round is one turn for every player. Card groups are the catalog's roles (ramp, draw, removal, wipe, tutor, protection, recursion, finisher, ...) and card types. Small samples mislead: read a rate beside its count.", "");
  for (const d of r.decks) {
    out.push(`## ${d.deck}`, "");
    out.push(`${d.games} game${d.games === 1 ? "" : "s"}, ${d.wins} won. Pilots: ${d.pilots.join(", ")}. Commander: ${d.commander.join(" + ") || "none"}.`);
    const e = d.engine;
    out.push(`Engine: 4 lands by round ${e.avgRoundTo.lands4 ?? "never"}, most mana by round 5: ${e.avgMostManaBy.round5 ?? "?"}; commander first cast round ${e.commanderFirstCastRound ?? "never"} (${e.commanderCastsPerGame ?? 0} casts a game); ${e.extraCardsDrawnPerGame ?? 0} extra cards drawn and ${e.spellsCastPerGame ?? 0} spells cast a game; held a castable card and cast nothing on ${Math.round((e.turnsHoldingCastableButCastingNothing ?? 0) * 100)}% of its turns. Mulligans a game: ${d.opening.avgMulligans ?? 0}; lands kept: ${d.opening.avgLandsKept ?? "?"}.`);
    const g = Object.entries(d.groups).filter(([k]) => ROLE_GROUPS.includes(k));
    if (g.length) {
      out.push("", "| Group | Cards | Played | Avg round | Played when seen | Stranded |", "| --- | ---: | ---: | ---: | ---: | ---: |");
      for (const [k, v] of g) out.push(`| ${k} | ${v.cards} | ${v.played} | ${v.avgRound ?? "-"} | ${v.playRateWhenSeen === null ? "-" : `${Math.round(v.playRateWhenSeen * 100)}%`} | ${v.gamesStranded} |`);
    }
    if (d.worstCards.length) {out.push("", "Played worst:"); for (const c of d.worstCards) out.push(`- ${c.card}: ${c.flags.join("; ")}`);}
    if (d.bestCards.length) {out.push("", "Played best:"); for (const c of d.bestCards) out.push(`- ${c.card}: cast in ${c.gamesCast} game${c.gamesCast === 1 ? "" : "s"}, won ${Math.round((c.winRateWhenCast ?? 0) * 100)}%, ${c.damageToPlayers} damage to players`);}
    out.push("");
  }
  return out.join("\n");
}

/** Writes the dataset; returns the paths written. */
export function writeReport(r, dir) {
  mkdirSync(dir, {recursive: true});
  const jsonl = (rows) => rows.map((x) => JSON.stringify(x)).join("\n") + (rows.length ? "\n" : "");
  const files = {"summary.md": summaryText(r), "games.jsonl": jsonl(r.games), "openings.jsonl": jsonl(r.openings), "turns.jsonl": jsonl(r.turns), "plays.jsonl": jsonl(r.plays), "cards.jsonl": jsonl(r.cards), "decks.jsonl": jsonl(r.decks)};
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return Object.keys(files).map((n) => join(dir, n));
}

/** The export from a site that admits this machine; the service token, if any, from the environment. */
export async function fetchExport(site, hours, {fetchImpl = fetch, env = process.env} = {}) {
  const url = new URL(`/api/admin/games?hours=${encodeURIComponent(String(hours))}`, site);
  const headers = {};
  if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {headers["CF-Access-Client-Id"] = env.CF_ACCESS_CLIENT_ID; headers["CF-Access-Client-Secret"] = env.CF_ACCESS_CLIENT_SECRET;}
  const response = await fetchImpl(url, {headers, redirect: "manual"});
  const text = await response.text();
  if (response.status !== 200) throw new Error(`${url.origin} answered ${response.status}${/^\s*\{/.test(text) ? `: ${JSON.parse(text).error || ""}` : ""}. Production exports are saved in the browser as the owner (the skill export-game-logs says how).`);
  return JSON.parse(text);
}

async function main(argv) {
  const arg = (flag) => {const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : null;};
  const site = arg("--fetch"), hours = Number(arg("--hours") || 24), file = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--")));
  if (!site && !file) {console.error("usage: node tools/game-log-report.mjs <export.json> [--out <dir>]  |  --fetch <site> [--hours 24] [--out <dir>]"); return 2;}
  const doc = site ? await fetchExport(site, hours) : JSON.parse(readFileSync(file, "utf8"));
  const stamp = String(doc.until || new Date().toISOString()).slice(0, 16).replace(/:/g, "");
  const dir = arg("--out") || (file ? join(dirname(resolve(file)), `game-logs-${stamp}Z`) : resolve(`game-logs-${stamp}Z`));
  if (site) writeFileSync(join((mkdirSync(dir, {recursive: true}), dir), "export.json"), JSON.stringify(doc));
  const report = buildReport(doc, loadFacts());
  const written = writeReport(report, dir);
  console.log(`game-log-report: ${report.games.length} games, ${report.decks.length} decks, ${report.plays.length} plays, ${report.turns.length} turns -> ${dir}`);
  for (const w of written) console.log(`  ${w}`);
  if (report.skipped.length) console.log(`  ${report.skipped.length} game(s) skipped; see summary.md`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main(process.argv.slice(2)).then((code) => {process.exitCode = code;}, (error) => {console.error(`game-log-report: ${error.message}`); process.exitCode = 1;});
