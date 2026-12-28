/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* ONE GAME OF A BATCH, AND THE ONE LINE IT LEAVES (ROB-738). The table comes from the deck slot and the seed alone --
   which three of the other decks sit down, which personas fly them, and the turn order -- so two deck files run on the
   same seeds face the same tables. The game is played in slices (game/room/room.mjs, `slice`), which is the same game as
   one played straight through, so that a time limit can stop it between slices and keep what it had reached. */
import {createHash, randomUUID} from "node:crypto";
import {mod} from "./lib.mjs";
import {tableFlags} from "./play.mjs";

const {tableCards, tableCandidates} = await mod("cloud/game-room.mjs");
const {startRoom, PILOT_RULES} = await mod("game/room/room.mjs");
const {memoryStorage, createMatchStore} = await mod("game/engine/storage.mjs");
const {tableDefinition} = await mod("game/engine/cards/definitions.mjs");
const {CARD_NAMES} = await mod("game/engine/cards/card-names.mjs");
const {PERSONAS} = await mod("game/engine/pilots/roster.mjs");

export {PILOT_RULES};

const front = new Map(Object.values(CARD_NAMES).flat().filter((n) => n.includes(" // ")).map((n) => [n.split(" // ")[0], n]));
/** A deck file's card name as the table knows it (a two-faced card is asked for by both faces). */
export const resolveName = (n) => (tableCards(n) ? n : front.has(n) && tableCards(front.get(n)) ? front.get(n) : null);

/** A deck of the file, ready to seat: its commander, its 99, and how the journal's face names map back to the file's. */
export function deckOf(decks, slot) {
  const d = decks[slot];
  if (!d) throw new Error(`There is no deck ${slot} in the deck file`);
  const names = d.cards.map((n) => {const full = resolveName(n); if (!full) throw new Error(`${slot}: the table cannot play ${n}`); return full;});
  const commander = resolveName(d.commander);
  if (!commander || !names.includes(commander)) throw new Error(`${slot}: the commander ${d.commander} is not in the list`);
  const library = names.slice();
  library.splice(library.indexOf(commander), 1);
  const asListed = new Map();
  d.cards.forEach((listed, i) => {for (const n of [listed, names[i], ...names[i].split(" // ")]) asListed.set(n, listed);});
  return {slot, title: d.title, commander, library, asListed};
}

/* A small seeded stream of its own, so the table depends on the slot and the seed and on nothing in a deck. */
function stream(text) {
  let k = 0, block = null;
  return () => {
    if (!block || k >= 8) {block = createHash("sha256").update(`${text}:${block ? block.toString("hex") : ""}`).digest(); k = 0;}
    const x = block.readUInt32BE(k * 4) / 4294967296;
    k += 1;
    return x;
  };
}
const shuffled = (list, next) => {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]];}
  return out;
};

/** Who sits down, in turn order: `{seat, slot, persona}`; the deck under test has no persona. */
export function tableFor(decks, slot, seed) {
  const next = stream(`table:${slot}:${seed}`);
  const others = shuffled(Object.keys(decks).filter((s) => s !== slot), next).slice(0, 3);
  const personas = shuffled(PERSONAS.map((p) => p.id), next).slice(0, 3);
  const seated = shuffled([{slot, persona: null, tested: true}, ...others.map((s, i) => ({slot: s, persona: personas[i], tested: false}))], next);
  return seated.map((s, seat) => ({...s, seat}));
}

/* --- What could pay for a commander --------------------------------------------------------------------------------
   A rough reading of the battlefield, the same for every seat: one unit of mana for each thing a permanent's best mana
   ability makes, with the colors it could be. It does not know a land that entered tapped, mana from an Aura on a land,
   a cost reducer, or a restriction on what mana may be spent on. "Castable" is this reading; "cast" is the engine's. */
const ALL = ["W", "U", "B", "R", "G"];
const sourceCache = new Map();
function sourceOf(name) {
  if (!sourceCache.has(name)) {
    const d = tableDefinition(name);
    let units = null, toll = 0;
    for (const a of d?.abilities ?? []) {
      if (a.kind !== "mana" || a.zone === "hand") continue;
      const lists = [].concat(a.produces ?? []);
      const colors = new Set(), pieces = [];
      if (a.anyColor || a.anyCombination || a.reflect) for (const c of ALL) colors.add(c);
      for (const m of lists) for (const [c, n] of Object.entries(m)) if (typeof n === "number") colors.add(c);
      /* One map of several symbols is all of them at once (a Signet, Sol Ring); several maps are a choice of one. */
      if (lists.length === 1) for (const [c, n] of Object.entries(lists[0])) for (let i = 0; i < (typeof n === "number" ? n : 0); i += 1) pieces.push(new Set([c]));
      else {
        const size = typeof a.count === "number" ? a.count : 1;
        for (let i = 0; i < size; i += 1) pieces.push(colors);
      }
      if (!units || pieces.length > units.length) {units = pieces; toll = a.cost ? (String(a.cost).match(/\{(\d+)\}/) ? Number(String(a.cost).match(/\{(\d+)\}/)[1]) : 1) : 0;}
      else if (pieces.length === units.length) units = units.map((u, i) => new Set([...u, ...pieces[i]]));
    }
    if (name === "Treasure") units = [new Set(ALL)];
    sourceCache.set(name, {units: units ?? [], toll, creature: Boolean(d?.types?.includes("Creature"))});
  }
  return sourceCache.get(name);
}

function costOf(name) {
  const text = tableDefinition(name)?.manaCost ?? "", pips = [];
  let generic = 0;
  for (const [, s] of String(text).matchAll(/\{([^}]+)\}/g)) {
    if (/^\d+$/.test(s)) generic += Number(s);
    else if (s !== "X") pips.push(s.split("/").filter((c) => c !== "P"));
  }
  return {pips, value: generic + pips.length};
}

/** `null` when the seat could pay for `commander` with these permanents; otherwise what it lacked. */
export function lacking(permanents, commander) {
  const {pips, value} = costOf(commander);
  const units = [];
  let toll = 0;
  for (const p of permanents) {const s = sourceOf(p.name); units.push(...s.units); toll += s.toll;}
  /* Each colored symbol takes a unit of its own that could be that color (a small bipartite match). */
  const taken = new Array(units.length).fill(-1);
  const place = (pip, seen) => units.some((u, i) => {
    if (seen.has(i) || !pips[pip].some((c) => u.has(c))) return false;
    seen.add(i);
    if (taken[i] < 0 || place(taken[i], seen)) {taken[i] = pip; return true;}
    return false;
  });
  const missing = [];
  pips.forEach((pip, i) => {if (!place(i, new Set())) missing.push(pip.join("/"));});
  const short = Math.max(0, value + toll - units.length);
  return missing.length || short ? {colors: missing.sort(), short} : null;
}

/**
 * Plays slot `slot` on seed `seed`. Returns the line; `full` is the whole record, for the games that are kept. `limitMs`
 * stops the game between slices; `onProgress` hears where it stands each time a turn begins.
 */
export async function playOne({decks, slot, seed, limitMs = Infinity, onProgress = () => {}, makePilot, pilotName = "hard", turnLimit = 120, slice = 20}) {
  const table = tableFor(decks, slot, seed), seated = table.map((s) => deckOf(decks, s.slot)), me = table.findIndex((s) => s.tested);
  const names = table.map((s) => (s.tested ? "Trey" : PERSONAS.find((p) => p.id === s.persona).name));
  const pod = {...tableFlags(), seats: table.map((s, i) => ({seatId: `s${i}`, name: names[i], pilot: "house", level: "hard", ...(s.persona ? {persona: s.persona} : {}), commander: [seated[i].commander], cards: seated[i].library}))};
  const storage = memoryStorage(), matchId = `b-${slot}-${seed}`, started = Date.now();
  const line = {slot, seed, pilot: pilotName, rules: PILOT_RULES, seat: me, table: table.map((s) => ({slot: s.slot, persona: s.persona})), finished: false, stopped: null, error: null};
  /* Turn by turn: who was active, what every seat had, and what could have paid for each commander. */
  const boards = [], seatsTurns = [0, 0, 0, 0], castable = [null, null, null, null], missingAt = [];
  let room = null, state = null, last = null, present = [new Set(), new Set(), new Set(), new Set()];
  const readState = () => room.view(`s${me}`).state;
  const closeTurn = (now) => {
    const seat = last.active;
    seatsTurns[seat] += 1;
    const fields = now.players.map((p) => p.zones.Battlefield.cards.filter((c) => !c.faceDown));
    const usable = fields[seat].filter((c) => !sourceOf(c.name).creature || present[seat].has(c.cardId));
    const lack = lacking(usable, seated[seat].commander);
    if (!lack && castable[seat] === null) castable[seat] = seatsTurns[seat];
    if (seat === me) missingAt.push(lack);
    boards.push({turn: last.turn, active: seat, lost: now.players.map((p) => Boolean(p.lost)),
      power: fields.map((f) => f.reduce((n, c) => n + (c.types?.includes("Creature") ? Math.max(0, c.power ?? 0) : 0), 0)),
      walkers: fields.map((f) => f.filter((c) => c.types?.includes("Planeswalker")).length),
      mine: fields[me].map((c) => c.name), hand: now.players[me].zones.Hand.count});
  };
  const look = () => {
    state = readState();
    if (!state.turn) return;
    if (!last) {last = {turn: state.turn, active: state.turnPlayerId}; return;}
    if (state.turn !== last.turn) {
      closeTurn(state);
      present = state.players.map((p) => new Set(p.zones.Battlefield.cards.map((c) => c.cardId)));
      last = {turn: state.turn, active: state.turnPlayerId};
      onProgress({turns: state.turn, meTurns: seatsTurns[me], life: state.players.map((p) => p.life), lost: state.players.map((p) => Boolean(p.lost)), ms: Date.now() - started});
    }
  };
  try {
    room = await startRoom({storage, matchId, cards: tableCards, candidates: tableCandidates, pod, seed: `base-${slot}-${seed}`, slice, ...(makePilot ? {pilot: makePilot} : {})});
    look();
    while (room.continuing) {
      if (Date.now() - started > limitMs) {line.stopped = "time limit"; break;}
      if (state.turn > turnLimit) {line.stopped = "turn limit"; break;}
      await room.resume();
      look();
    }
    if (!line.stopped && room.status !== "finished") line.stopped = `nobody to ask and the game is ${room.status}`;
  } catch (e) {line.error = String(e?.stack ?? e).split("\n").slice(0, 6).join(" | ");}
  if (!room) {line.ms = Date.now() - started; return {line, full: {error: line.error, pod, seed: `base-${slot}-${seed}`}};}
  state = readState();
  if (!line.stopped && !line.error && last) closeTurn(state);
  const view = room.view(`s${me}`), journal = await createMatchStore(storage, matchId).readJournal();
  Object.assign(line, {finished: room.status === "finished" && !line.error && !line.stopped, turns: state.turn, life: state.players.map((p) => p.life)});
  const winner = view.result?.winner;
  line.winner = line.finished && winner !== null && winner !== undefined ? Number(String(winner).replace(/^s/, "")) : null;
  line.reason = view.result?.reason ?? null;
  Object.assign(line, readJournal(journal, {me, seated, boards, state, ending: view.result?.ending ?? null}));
  line.commanderCastable = castable;
  line.missingAt = missingAt.slice(0, 8);
  line.refusals = room.refusals.total;
  if (room.refusals.total) line.refused = room.refusals.first;
  line.ms = Date.now() - started;
  const full = {schema: "CrankGameRecord@1", kind: "sim", matchId, seed: `base-${slot}-${seed}`, pod, seats: room.seats, result: view.result ?? null, refusals: room.refusals, history: room.history, journal};
  return {line, full};
}

/* Everything the line says that the journal holds. A seat's turn N is its own Nth turn; 0 is the opening. */
function readJournal(journal, {me, seated, boards, state, ending}) {
  const mine = seated[me], listed = (n) => mine.asListed.get(n) ?? null;
  const own = [0, 0, 0, 0], commanderTurn = [null, null, null, null], out = [null, null, null, null];
  const cards = new Map(), opening = new Map(), dealt = new Map(), taken = [0, 0, 0, 0], lastHit = [null, null, null, null];
  const byTurn = [], field = new Map();
  let shuffles = 0, active = null, turn = null, firstAttacked = null, casts = [0, 0, 0, 0];
  const attacks = {declared: 0, atLeader: 0, fairShare: 0, leaderChances: 0, walkerChances: 0, walkerHit: 0};
  const card = (name) => {if (!cards.has(name)) cards.set(name, {drawn: null, cast: null}); return cards.get(name);};
  const close = () => {
    if (!turn) return;
    let avail = 0, lands = 0;
    for (const c of field.values()) {
      const s = sourceOf(c.name);
      if (!(s.creature && c.since === turn.n)) avail += Math.max(0, s.units.length - s.toll);
      if (tableDefinition(c.name)?.types?.includes("Land")) lands += 1;
    }
    byTurn.push({lands, available: Math.max(avail, turn.spent), spent: turn.spent, casts: turn.casts, land: turn.land});
    turn = null;
  };
  for (const event of journal) {
    const f = event.data?.fields ?? {}, at = own[me];
    switch (event.kind) {
      case "GameEventShuffle":
        if (active === null && f.player?.playerId === me) {shuffles += 1; opening.clear();}
        break;
      case "GameEventTurnPhase": {
        if (f.phase !== "UNTAP") break;
        close();
        active = f.playerTurn?.playerId;
        own[active] += 1;
        if (active === me) turn = {n: own[me], spent: 0, casts: 0, land: false};
        break;
      }
      case "GameEventCardChangeZone": {
        const c = f.card;
        if (!c) break;
        if (c.owner === me) {
          const name = listed(c.name);
          if (active === null && name) {
            if (f.from?.zoneType === "Library" && f.to?.zoneType === "Hand") opening.set(name, (opening.get(name) ?? 0) + 1);
            if (f.from?.zoneType === "Hand") opening.set(name, (opening.get(name) ?? 1) - 1);
          } else if (name && f.from?.zoneType === "Library" && f.to?.zoneType === "Hand") {const e = card(name); if (e.drawn === null) e.drawn = at;}
        }
        if (f.to?.zoneType === "Battlefield" && (c.controller ?? c.owner) === me) field.set(c.cardId, {name: c.name, since: active === me ? own[me] : null});
        else if (f.from?.zoneType === "Battlefield") field.delete(c.cardId);
        break;
      }
      case "GameEventManaPool":
        if (f.player?.playerId === me && turn && f.produced) turn.spent += Object.values(f.produced).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
        break;
      case "GameEventLandPlayed": {
        if (f.player?.playerId !== me) break;
        if (turn) turn.land = true;
        const name = listed(f.land?.name);
        if (name) {const e = card(name); if (e.cast === null) e.cast = at;}
        break;
      }
      case "GameEventSpellAbilityCast": {
        if (f.sa?.isSpell !== true) break;
        const who = f.si?.actor?.playerId;
        casts[who] += 1;
        if (who === me && turn) turn.casts += 1;
        if (f.castFrom === "command" && seated[who].asListed.get(f.card?.name) === seated[who].asListed.get(seated[who].commander) && commanderTurn[who] === null) commanderTurn[who] = own[who];
        if (who === me && f.card?.owner === me) {const name = listed(f.card?.name); if (name) {const e = card(name); if (e.cast === null) e.cast = at;}}
        break;
      }
      case "GameEventAttackersDeclared": {
        const by = f.player?.playerId, list = f.attackers ?? [];
        if (by === undefined || !list.length) break;
        const board = boards.length ? boards[boards.length - 1] : null;
        if (by !== me && firstAttacked === null && list.some((a) => a.defender?.playerId === me)) firstAttacked = own[me];
        if (!board) break;
        const others = [0, 1, 2, 3].filter((s) => s !== by && !board.lost[s]);
        attacks.declared += list.length;
        const ranked = others.slice().sort((a, b) => board.power[b] - board.power[a]);
        /* "Clearly ahead": at least 6 power of creatures, and half again as much as the next seat that could be attacked. */
        if (ranked.length > 1 && board.power[ranked[0]] >= 6 && board.power[ranked[0]] >= 1.5 * board.power[ranked[1]]) {
          attacks.leaderChances += list.length;
          attacks.atLeader += list.filter((a) => a.defender?.playerId === ranked[0]).length;
          attacks.fairShare += list.length / others.length;
        }
        if (others.some((s) => board.walkers[s])) {
          attacks.walkerChances += 1;
          if (list.some((a) => a.defender && a.defender.playerId === undefined)) attacks.walkerHit += 1;
        }
        break;
      }
      case "GameEventPlayerDamaged": {
        const target = f.target?.playerId, by = f.source?.controller ?? f.source?.owner;
        if (target === undefined) break;
        taken[target] += f.amount ?? 0;
        lastHit[target] = {by, name: f.source?.name ?? null, combat: Boolean(f.combat), turn: event.data.turn, sequence: event.sequence};
        if (by === me && target !== me) dealt.set(f.source.name, (dealt.get(f.source.name) ?? 0) + (f.amount ?? 0));
        break;
      }
      case "GameEventPlayerLivesChanged": {
        const who = f.player?.playerId;
        if (who !== undefined && f.newLives <= 0 && !out[who]) {
          const hit = lastHit[who];
          out[who] = {seat: who, turn: event.data.turn, ownTurn: own[who],
            ...(hit && hit.turn === event.data.turn && event.sequence - hit.sequence <= 3 ? {by: hit.by, source: hit.name, how: hit.combat ? "combat" : "damage"} : {by: active, source: null, how: "life loss"})};
        }
        break;
      }
      default:
    }
  }
  close();
  /* A seat out some other way (commander damage, poison, an empty library): the last source that hurt it, and the turn
     the table first showed it gone. */
  state.players.forEach((p, i) => {
    if (!p.lost || out[i]) return;
    const seen = boards.find((b) => b.lost[i]);
    const reason = ending?.seats?.find((s) => s.seatId === `s${i}`)?.reason ?? "other";
    out[i] = {seat: i, turn: seen?.turn ?? state.turn, ownTurn: own[i], by: lastHit[i]?.by ?? null, source: lastHit[i]?.name ?? null, how: reason};
  });
  const hands = boards.filter((b) => b.active === me).map((b) => b.hand);
  for (const [name, n] of opening) if (n > 0) {const e = card(name); e.drawn = 0;}
  return {meTurns: own[me], mulligans: Math.max(0, shuffles - 1), opening: [...opening].flatMap(([n, k]) => Array(Math.max(0, k)).fill(n)),
    commanderTurn, seatTurns: own, casts, eliminated: out.filter(Boolean).sort((a, b) => a.turn - b.turn),
    lands: byTurn.map((t) => t.lands), available: byTurn.map((t) => t.available), spent: byTurn.map((t) => t.spent),
    spells: byTurn.map((t) => t.casts), idle: byTurn.filter((t) => !t.casts && !t.land).length, noCast: byTurn.filter((t) => !t.casts).length, hand: hands,
    cards: Object.fromEntries([...cards].map(([n, e]) => [n, [e.drawn, e.cast]])), damageBy: Object.fromEntries(dealt), damageTaken: taken,
    firstAttacked, attacks: {...attacks, fairShare: Math.round(attacks.fairShare * 100) / 100},
    fields: boards.filter((b) => b.active === me).map((b) => b.mine)};
}
