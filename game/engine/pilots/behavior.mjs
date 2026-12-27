/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT AN AI SEAT DID WITH WHAT IT HELD (Linear ROB-693; Rob's instructions of 2026-12-24, B6 and B7).
 *
 * "F2 and F6 had to be inferred from zones": whether a counterspell was held with its mana up, whether a blocker stood by. `noticed` reads
 * one decision as it is made -- the view the pilot was shown, what it was offered, what it answered -- into plain notes; `tally` adds them
 * to a seat's running counts, which the room keeps for a finished game's record (room.mjs) and tools/pressure-calibration.mjs adds up over
 * many games. It reads every pilot the same way, at any level and in a match from before the ladder, and changes nothing.
 *
 * ROB-704 (docs/ai-players/GUIDANCE-2026-12-25.md, section 7) adds what the next six games could not say: the hand it opened on and the
 * mulligans before it, each turn's land drop and the lands it still held, the attackers it had against those it sent, each removal spell and
 * counterspell with what it was aimed at, why, and the better thing it passed over, and who led as each of its turns ended.
 *
 * Pure. The notes go in a finished game's record only: some of them (a hand) are the seat's own.
 */
import {readOffer, windowFor, doesSomething, inOwnMain, takesIt} from "./windows.mjs";
import {counterChances, WORTHY, aimedAtEntry} from "./counters.mjs";
import {engineRead, leaderOf} from "./pressure.mjs";
import {threatTable} from "./threat.mjs";
import {withinBudget} from "./house-pilot.mjs";
import {dealt} from "./combat-read.mjs";
import {reads, leaderRead} from "./deeds.mjs";

const isCreature = (card) => (card?.types ?? []).includes("Creature");
const isLand = (card) => (card?.types ?? []).includes("Land");
const boardOf = (view) => (view.players ?? []).flatMap((p) => p.zones?.Battlefield?.cards ?? []);
const round = (n) => Math.round(n * 100) / 100;
const targetsOf = (a) => (a?.targets ?? []).flat().filter(Boolean);
/** Which of its own turns this is: the first, the second ... */
export const roundOf = (view) => Math.floor((view.turn - 1) / view.players.length) + 1;

/**
 * One decision, read: `{actions, action}` for priority, `{choice, answer}` for a question. `tools` is the pilot's own `worth`, `fight` and
 * `defend`. Returns notes, each `{note, ...}`.
 */
export function noticed(view, seat, {actions = null, action = null, choice = null, answer = null}, facts, {worth, fight, defend, aim = null}) {
  const out = [], where = new Map(boardOf(view).map((c) => [c.cardId, c]));
  if (action) {
    for (const c of counterChances(view, seat, actions ?? [], facts, worth, readOffer))
      if (c.value >= WORTHY) out.push({note: "chance", stack: c.entry.stackId, top: c.value >= 1});
    const mine = (view.players[seat].zones?.Command?.cards ?? []).filter((c) => c.commander);
    if (mine.length && inOwnMain(view, seat)) {
      const offered = (actions ?? []).some((a) => a.kind === "cast" && a.from === "command");
      if (offered) out.push({note: "commander", round: roundOf(view), cast: action.kind === "cast" && action.from === "command", manaValue: facts(mine[0].name)?.manaValue ?? 0});
    }
    const r = readOffer(action, facts);
    if (action.kind === "cast" && r?.cls) {
      const does = doesSomething(view, seat, action, facts, {fight}).ok;
      if (r.cls === "counter") {
        const on = counterChances(view, seat, actions ?? [], facts, worth, readOffer), it = on.find((c) => aimedAtEntry(action, c.entry));
        const over = it && on.find((c) => c !== it && c.value > it.value);
        if (it) out.push({note: "answer", turn: view.turn, card: action.label, target: it.entry.name, seat: it.entry.playerId, worth: round(it.value), why: it.why || "nothing a person would counter",
          over: over ? {target: over.entry.name, seat: over.entry.playerId, worth: round(over.value)} : null});
      }
      if (r.instant) out.push({note: "instant", cls: r.cls, window: does && windowFor(view, seat, action, facts, {fight}).ok});
      if (!does) out.push({note: "dead", card: action.label, turn: view.turn, phase: view.phase});
      if (r.cls === "counter") for (const e of view.stack ?? []) if (e.kind === "spell" && e.playerId !== seat && aimedAtEntry(action, e)) out.push({note: "counter", stack: e.stackId});
      if (r.cls === "removal") {
        const card = targetsOf(action).map((t) => (t.kind === "object" ? where.get(t.id) : null)).find((c) => c && c.controller !== seat);
        if (card) {
          const theirs = [...where.values()].filter((c) => c.controller !== seat && !isLand(c) && takesIt(r, c, action.x ?? null)
            && (actions ?? []).some((a) => a.objectId === action.objectId && targetsOf(a).some((t) => t.kind === "object" && t.id === c.cardId)));
          const read = aim?.(view) ?? ((c) => ({worth: worth(c), why: "its size"})), it = read(card);
          const over = theirs.filter((c) => c !== card).map((c) => ({c, ...read(c)})).sort((a, b) => b.worth - a.worth || a.c.cardId - b.c.cardId).find((o) => o.worth > it.worth);
          out.push({note: "answer", turn: view.turn, card: action.label, target: card.name, seat: card.controller, worth: round(it.worth), why: it.why, over: over ? {target: over.c.name, seat: over.c.controller, worth: round(over.worth)} : null});
          const engine = (c) => engineRead(view, c, facts) > 0, big = Math.max(0, ...theirs.filter(isCreature).map(worth));
          const top = threatTable(view, {seat, cards: facts, setting: "normal"}).top;
          out.push({note: "aimed", engine: engine(card), engines: theirs.some(engine), top: card.controller === top, tops: theirs.some((c) => c.controller === top), biggest: isCreature(card) && worth(card) >= big, value: Math.round(worth(card) * 10) / 10});
        }
      }
    }
    return out;
  }
  const id = String(choice?.id ?? ""), options = choice?.options ?? [];
  const picked = (answer?.indices ?? []).map((i) => options.find((o, at) => (o.index ?? at) === i)).filter(Boolean);
  if (id.startsWith("mulligan:")) {
    const hand = (view.players[seat].zones?.Hand?.cards ?? []).map((c) => c.name), took = Number(id.split(":")[2] ?? 0);
    if ((answer?.indices ?? [])[0] === 0) out.push({note: "opening", hand, mulligans: took});
  }
  if (id.startsWith("declare-attackers:")) {
    const able = new Set(options.map((o) => o.cardId)).size;
    if (able) out.push({note: "swing", turn: view.turn, able, sent: new Set(picked.map((o) => o.cardId)).size});
  }
  if (id.startsWith("declare-blockers:")) {
    const able = new Set(options.map((o) => o.cardId)).size;
    if (able) out.push({note: "block", able, blocked: new Set(picked.map((o) => o.cardId)).size});
  }
  if (id.startsWith("declare-attackers:") && options.length) {
    const table = threatTable(view, {seat, cards: facts, setting: "normal"}), leader = leaderOf(table);
    const reach = new Set(options.map((o) => o.defenderId));
    if (leader !== null && picked.length && reach.has(leader)) out.push({note: "leader", sent: picked.length, at: picked.filter((o) => o.defenderId === leader).length, foes: reach.size});
    /* No more attackers than it can pay for (an attack tax): the strongest first, as a plan keeps them. */
    const paid = (list) => (choice.budget === undefined ? list : list.slice().sort((a, b) => dealt(where.get(b.cardId)) - dealt(where.get(a.cardId))).reduce((kept, o) => (withinBudget(choice, [...kept, o].map((x) => x.index ?? options.indexOf(x))) ? [...kept, o] : kept), []));
    const kills = (all, foe) => {
      const list = paid(all.filter((o) => o.defenderId === foe.playerId && o.planeswalkerId === undefined));
      const going = [...new Set(list.map((o) => o.cardId))].map((c) => where.get(c)).filter((c) => c && dealt(c) > 0);
      return going.length > 0 && defend({attackers: going, blockers: boardOf(view).filter((c) => c.controller === foe.playerId && isCreature(c) && !c.tapped), life: foe.life, worth}).through >= foe.life;
    };
    const foes = view.players.filter((p) => p.playerId !== seat && p.health?.status === "active"), could = foes.filter((f) => kills(options, f));
    if (could.length) out.push({note: "lethal", taken: foes.some((f) => kills(picked, f))});
  }
  return out;
}

/** A seat's counts before anything is noticed. */
export const emptyTally = () => ({
  turns: [], held: [],
  counters: {held: 0, chances: 0, used: 0, top: 0, topUsed: 0}, blocks: {asked: 0, able: 0, blocked: 0},
  instants: {cast: 0, inWindow: 0}, dead: [], commander: {offered: null, cast: null, manaValue: null},
  aimed: {n: 0, engine: 0, engines: 0, top: 0, tops: 0, biggest: 0, worth: 0}, attacks: {atLeader: 0, whileLed: 0}, lethal: {could: 0, taken: 0},
  opening: null, lands: [], swings: [], answers: [], leaders: [],
});
const SEEN = 40;

/** Notes added to a seat's counts, in place. A counterspell's chance is one a spell, however many times the seat was asked about it. */
export function tally(t, notes) {
  for (const n of notes) {
    if (n.note === "chance") {
      t.seen ??= [];
      if (t.seen.includes(n.stack)) continue;
      t.seen = [...t.seen, n.stack].slice(-SEEN);
      t.counters.chances += 1; if (n.top) {t.counters.top += 1; t.lastTop = n.stack;}
    } else if (n.note === "counter") {if ((t.seen ?? []).includes(n.stack)) {t.counters.used += 1; if (t.lastTop === n.stack) t.counters.topUsed += 1;}}
    else if (n.note === "instant") {t.instants.cast += 1; if (n.window) t.instants.inWindow += 1;}
    else if (n.note === "dead") {if (t.dead.length < SEEN) t.dead.push({card: n.card, turn: n.turn, phase: n.phase});}
    else if (n.note === "commander") {t.commander.offered ??= n.round; t.commander.manaValue ??= n.manaValue; if (n.cast) t.commander.cast ??= n.round;}
    else if (n.note === "aimed") {t.aimed.n += 1; for (const k of ["engine", "engines", "top", "tops", "biggest"]) if (n[k]) t.aimed[k] += 1; t.aimed.worth += n.value;}
    else if (n.note === "block") {t.blocks.asked += 1; t.blocks.able += n.able; t.blocks.blocked += n.blocked;}
    else if (n.note === "leader") {t.attacks.whileLed += n.sent; t.attacks.atLeader += n.at;}
    else if (n.note === "opening") t.opening = {hand: n.hand, mulligans: n.mulligans};
    else if (n.note === "swing") (t.swings ??= []).push({turn: n.turn, able: n.able, sent: n.sent});
    else if (n.note === "answer") {const {note, ...said} = n; void note; t.answers ??= []; if (t.answers.length < SEEN) t.answers.push(said);}
    else if (n.note === "lethal") {t.lethal.could += 1; if (n.taken) t.lethal.taken += 1;}
  }
  return t;
}

/**
 * The seat's own turn as it stands, off its own view: the cards in its hand and the mana it has not spent (its pool and its untapped lands
 * and mana permanents). Taken again through the turn, the last one is how the turn ended.
 */
export function standing(view, seat, facts) {
  const self = view.players[seat], hand = (self.zones?.Hand?.cards ?? []).map((c) => c.name);
  const unspent = (self.mana ?? []).reduce((n, m) => n + m.amount, 0)
    + boardOf(view).filter((c) => c.controller === seat && !c.tapped && (isLand(c) || (facts(c.name)?.makes ?? []).length > 0)).length;
  const mine = boardOf(view).filter((c) => c.controller === seat && isLand(c)).length, held = (self.zones?.Hand?.cards ?? []).filter(isLand).length;
  return {lands: {played: self.landsPlayed ?? 0, held, out: mine}, ...(reads(view) ? {leads: leaderRead(view, facts)} : {}), turn: view.turn, hand, unspent, counters: hand.filter((n) => facts(n)?.use?.cls === "counter").length};
}

/** A turn that is over, added to a seat's counts: once, though a play taken back has it end twice. */
export function closeTurn(t, stood) {
  t.turns = t.turns.filter((x) => x.turn < stood.turn);
  t.turns.push({turn: stood.turn, hand: stood.hand.length, unspent: stood.unspent});
  /* Each turn's land drop, and the lands it still held: none played with one in hand is a drop missed, none played with none a bad draw. */
  if (stood.lands) t.lands = [...(t.lands ?? []).filter((x) => x.turn < stood.turn), {turn: stood.turn, ...stood.lands}];
  if (stood.leads) t.leaders = [...(t.leaders ?? []).filter((x) => x.turn < stood.turn), {turn: stood.turn, ...stood.leads}];
  /* What it held as THIS turn of its own ended (`heldOn`): it may have cast some of it since. The hand at the game's end is `atEnd` (room.mjs). */
  t.held = stood.hand; t.heldOn = stood.turn;
  t.counters.held = Math.max(t.counters.held, stood.counters);
  return t;
}

/** A seat's counts as the record gives them: the running notes of what was already seen left out. */
export const recorded = ({seen, lastTop, ...t}) => {void seen; void lastTop; return structuredClone(t);};
