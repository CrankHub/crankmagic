/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE HOUSE PILOT'S L1: ITS CHOICES SCORED (docs/plan-to-done-2026-09-30.md, AI-2, "The house pilot's levels of decision").
 *
 * Rob, 2026-10-10: L1 "considers some probabilistic outcome or other statistically/mathematically derived result for a
 * good choice out of those provided." L0 (house-pilot.mjs) plays what is legal by rules of thumb; L1 scores the choices
 * that decide games and leaves every other one to L0, which is the floor:
 *
 *   - WHICH SPELLS, with the mana it has: the set of castable spells that spends the most of it (a knapsack), the
 *     largest of them first, where L0 casts the dearest and strands the rest.
 *   - WHERE A SPELL IS AIMED: at the opposing permanent worth the most (or, for its own, its own worth the most).
 *   - WHICH CREATURES ATTACK: each plan scored on the damage it deals, the trades it makes against the defender's likely
 *     blocks (exact combat for the creatures on the board: first strike, double strike, deathtouch, indestructible,
 *     trample, damage already marked), and the swing back it leaves open -- an attack that would let an opponent kill it
 *     next turn is scored down, unless the attack wins the game.
 *   - WHICH CREATURES BLOCK: blocks that kill and survive, trades that favor it, blockers that survive and stop the
 *     damage, and chump blocks only as many as keep it alive -- where L0, facing lethal, throws everything in.
 *   - WHICH ABILITIES IT ACTIVATES, which L0 never does: in its own main phase, once no spell fits, the one whose effects
 *     (as the card says them: cards drawn, tokens made, a land fetched, a threat destroyed) are worth most over what it
 *     costs (mana, tapping a creature, what it sacrifices or discards). An ability that costs nothing is never taken, so
 *     it cannot go round a loop.
 *   - WHETHER TO KEEP AN OPENING HAND: the hypergeometric chance of its third land by its third turn (odds.mjs), from its
 *     own deck list less what it holds -- what its player knows; never the library's order.
 *
 * IT SEES WHAT L0 SEES: the seat's projection, the offers, the question, public card facts (`cards`), and its own deck
 * list (`deck`), which its player knows. Difficulty changes effort, never information.
 *
 * THE SETTINGS (Rob, 2026-10-10, "I agree with your recommendations"): "normal" takes the best score. "easy" chooses by
 * weighted chance among the plans near the best (a softmax at temperature `TEMPERATURE.easy`, never a plan more than
 * `BAND` temperatures below the best), so it is usually right, sometimes second-best, and never absurd.
 *
 * NO STREAM, SO A REPLAY AGREES. The room does not tape a house pilot's answers: a replay asks the pilot again
 * (game/room/room.mjs, the decision tape). So this pilot keeps nothing between calls, and easy's chance is drawn from the
 * match's seed, the seat and the question (`chance`), not from a stream: the same view gives the same answer, in a
 * replay and in a room woken mid-game alike.
 */

import {housePilot, meetRequirements, withinBudget, keptWithin} from "./house-pilot.mjs";
import {threatTable, absurd} from "./threat.mjs";
import {WIPE_RULES, wipePays, castsSomething, HAND} from "./deaths.mjs";
import {reads, leaving, deedWorth, dangerOf} from "./deeds.mjs";
import {reserveFor, RISK} from "./reserve.mjs";
import {threatsOnTable, netOf, holdFor, URGENCY} from "./urgency.mjs";
import {has as hasFlag, isLink, wholeNameOf} from "./roles.mjs";
import {bonus as chainBonus, linksIn, keepEdge} from "./chains.mjs";
import {atLeast} from "./odds.mjs";
import {WATCHES_STRONG, dialsOf, isWalker, walkerRead, watched, pressing, engineRead, leaderOf, openRead, boardsRead} from "./pressure.mjs";
import {readOffer, meantForThem, windowFor, doesSomething, savedBy, takesIt, attacksOn, comingAt, inOwnMain, endBeforeMine, reachOf, takenOver} from "./windows.mjs";
import {LADDER, CHEAP, PERSONA_RULES, WALKER_RULES, GRUDGE_RULES, PLAYED, POLICES, playedDials, EASY_RULES, EASIER, PLAYTEST_RULES, KEPT_RULES} from "./ladder.mjs";
import {counterChances} from "./counters.mjs";
import {noticed} from "./behavior.mjs";
import {dealt, staysHome, pumped} from "./combat-read.mjs";
import {createRng} from "../rng.mjs";

export const SCORED_PILOT_ID = "house-pilot-l1";
export const SETTINGS = ["easy", "normal", "hard"];
/* The setting the threat table reads for each (threat.mjs THREAT_WEIGHTS): Easy's rank, Normal's weighted mean. */

/* WHAT THINGS ARE WORTH, in one table, so the weights are tuned in one place (the bench: tools/pilot-bench.mjs). A
   creature's worth is its power and half its toughness, plus its keywords; another permanent's is its mana value; a
   land's is small; a commander's is more. Damage is worth its share of the defender's life, ten for all of it. */
export const WEIGHTS = {
  power: 1, toughness: 0.5, land: 0.5, unknown: 2, commander: 2,
  keyword: {"Flying": 1, "Deathtouch": 1.5, "First Strike": 1, "Double Strike": 2, "Lifelink": 0.5, "Trample": 0.5, "Indestructible": 2,
    "Hexproof": 1, "Vigilance": 0.5, "Menace": 0.5, "Reach": 0.25},
  damage: 10,         // for dealing a defender's whole life
  lethal: 100,        // for an attack that kills
  trade: 1,           // for each point of worth taken from the defender, or lost
  exposure: 3,        // for letting through, next turn, a whole life of its own more than holding back would
  crackback: 60,      // for an attack that leaves it dead to the swing back when holding back would not
  others: 0.5,        // each opponent but the most dangerous, in the swing back: not all of them come at once
  aimed: 0.25,        // a spell's target's worth, beside the mana it spends
  /* WHO IT GOES AT (threat.mjs; docs/ai-players/PLAN-2026-10-26.html §4): threat × effect. `threat` is worth, for dealing a
     seat's whole life, when that seat's threat score is one above the table's mean (beside `damage`, which every seat's
     life is worth); `threatAim` raises a hostile target's worth by its controller's score over the mean. With one opponent
     both are nothing: the table says where, never whether. */
  threat: 6,
  threatAim: 0.5,
  /* WHAT AN ANSWER NETS (urgency.mjs): the urgency it removes less its cost, in worth, times this and the difficulty's weight
     (URGENCY: Easy 0, Normal 0.4, Hard 1), beside the mana a plan spends. */
  urgency: 0.5,
  /* What a group-hug persona pays, in worth, to attack a seat that is not the table's top threat, times how much of a hug it is
     (roster.mjs `groupHug`); a kill is not charged. A hit has to be worth it to someone who would rather give a card. */
  hugCost: 1,
  /* THE PRESSURE A PERSONA APPLIES (pressure.mjs; ROB-687), each times its dial, 0 to 1. `walker`: for taking a planeswalker's whole
     loyalty, for each point it is worth; `watch`: more for one whose ultimate is close; `watchAim`: for an answer aimed at one;
     `engineAim`: for an answer aimed at an engine; `leader`, `open`: for a whole life of the seat clearly ahead, or left open;
     `leaderAim`: for an answer aimed at the leader's things; `wipe`: for a wipe cast when behind, beside the mana it spends. */
  pressure: {walker: 0.8, watch: 16, watchAim: 24, engineAim: 20, leader: 36, leaderAim: 6, open: 15, wipe: 12, grudge: 90},
  /* What a level that splits its attacks (ladder.mjs `split`) adds for a whole life of the seat it fancies this turn. */
  whim: 14,
  /* An activated ability, by what the card says it does, against what it costs; used when it clears `activate`. */
  ability: {draw: 1.5, ramp: 2, tutor: 1.5, look: 0.3, proliferate: 1, counter: 1, life: 0.1, discard: 1, treasure: 1,
    mana: 0.25, tapCreature: 0.5, attach: 1.6, counterCost: 0.5, tapOther: 0.5, exile: 0.2, lifeCost: 0.2},
  activate: 0.75,
  /* Where going round again stops being worth it, read off the board, since it keeps no count: tokens past `tokensUpTo`
     permanents of its own (Krenko, Mob Boss with Intruder Alarm untapping it as each Goblin enters doubles them every
     time), cards past `handUpTo` in hand or with `libraryLeast` left, and any ability at all past `boardUpTo` on the
     battlefield. */
  tokensUpTo: 60, handUpTo: 8, libraryLeast: 5, boardUpTo: 150,
  keep: 0.6,          // the least chance of its third land by turn three that it keeps a hand for
};
export const TEMPERATURE = {easy: 4, normal: 0, hard: 0};
/* What it scores; the rest is L0's. The bench turns them off one at a time, to measure each. */
export const PARTS = ["cast", "ability", "attack", "block", "keep"];
export const BAND = 3;
/* The most creature pairs it works combat out for; beyond it (a board of hundreds of Goblins) L0 answers. */
const MOST_PAIRS = 4000;

const MAIN = ["MAIN1", "MAIN2"];
/* What a permanent that kills this seat next turn is worth taking, in worth: as much as a kill of its own. */
const DANGER = 100;
/* ...and one that would pay its owner for the wipe in this hand. */
const PAYER = 14;
/* How far past the target of the moment another has to be before the card is kept for it. */
const PATIENCE = 1.3;
/* What a creature that gives back what it exiled is worth keeping for, beside its body. */
const RETURNS = 4;
/* What an attack that does nothing costs, so that a tie between it and holding back goes to holding back. */
const IDLE = 0.5;
/* What a whole life of an open seat is worth from `pilotRules` 6 (`pressure.open` before it). */
const OPEN_SEAT = 30;
const isLand = (card) => (card?.types ?? []).includes("Land");
const isCreature = (card) => (card?.types ?? []).includes("Creature");
const has = (card, keyword) => (card?.keywords ?? []).includes(keyword);
const power = dealt;
const hits = (card) => power(card) * (has(card, "Double Strike") ? 2 : 1);

/**
 * ONE ATTACKER AGAINST ONE BLOCKER, exactly, as the damage steps deal it (CR 510): a first-strike step when either has
 * first strike or double strike (CR 510.4), then the regular step for the rest and the double strikers still alive;
 * damage is lethal at the toughness left after damage already marked, or at any amount from deathtouch (CR 702.2b),
 * and never to an indestructible creature (CR 702.12b).
 */
export function fight(attacker, blocker) {
  const side = (c) => ({power: power(c), left: (c.toughness ?? 0) - (c.damage ?? 0), touch: has(c, "Deathtouch"), sturdy: has(c, "Indestructible"),
    first: has(c, "First Strike") || has(c, "Double Strike"), twice: has(c, "Double Strike"), dead: false, dying: false});
  const A = side(attacker), B = side(blocker);
  const strike = (from, to) => {
    if (from.power <= 0) return;
    to.left -= from.power;
    if (!to.sturdy && (from.touch || to.left <= 0)) to.dying = true;
  };
  for (const step of ["first", "regular"]) {
    const aStrikes = !A.dead && (step === "first" ? A.first : !A.first || A.twice);
    const bStrikes = !B.dead && (step === "first" ? B.first : !B.first || B.twice);
    if (aStrikes) strike(A, B);
    if (bStrikes) strike(B, A);
    A.dead = A.dying; B.dead = B.dying;
  }
  return {attackerDies: A.dead, blockerDies: B.dead};
}

/* What a blocked trampler still deals the player: all but lethal damage to its blocker, one for deathtouch (CR 702.19c). */
const trampleOver = (attacker, blocker) => (!has(attacker, "Trample") ? 0
  : Math.max(0, hits(attacker) - [blocker].flat().reduce((n, b) => n + (has(attacker, "Deathtouch") ? 1 : Math.max(0, (b.toughness ?? 0) - (b.damage ?? 0))), 0)));

/* Who may block whom when the rules are not asking (a plan, or the swing back): flying needs flying or reach (CR 702.9b),
   and menace two blockers (CR 702.111b), which one alone never is. */
const reaches = (blocker, attacker) => !has(attacker, "Flying") || has(blocker, "Flying") || has(blocker, "Reach");
export const mayBlock = (blocker, attacker) => !has(attacker, "Menace") && reaches(blocker, attacker);
/* And who may be one of the two on an attacker with menace (ROB-704): in a match whose seats read that much of the rules (room.mjs,
   `pilotRules` 2), null in one from before, which never blocked such an attacker and replays so. */
const mayPair = (blocker, attacker) => has(attacker, "Menace") && reaches(blocker, attacker);
export const pairing = (view) => ((view?.pilotRules ?? 0) >= 2 ? mayPair : null);

/** One attacker against two blockers at once: who dies, the attacker putting its damage where it kills the most. */
export function fightTwo(attacker, pair, worth) {
  const left = (c) => (c.toughness ?? 0) - (c.damage ?? 0), quick = (c) => has(c, "First Strike") || has(c, "Double Strike");
  const kills = (from) => power(attacker) > 0 && !has(attacker, "Indestructible") && (from.some((b) => power(b) > 0 && has(b, "Deathtouch")) || from.reduce((n, b) => n + hits(b), 0) >= left(attacker));
  /* First strikers that kill it before it strikes lose nothing. */
  if (!quick(attacker) && kills(pair.filter(quick))) return {attackerDies: true, lost: []};
  const needs = (b) => (has(attacker, "Deathtouch") ? 1 : left(b)), can = pair.filter((b) => !has(b, "Indestructible") && power(attacker) > 0);
  const both = can.length === 2 && can.reduce((n, b) => n + needs(b), 0) <= hits(attacker);
  const lost = both ? can : can.filter((b) => needs(b) <= hits(attacker)).sort((x, y) => worth(y) - worth(x) || x.cardId - y.cardId).slice(0, 1);
  return {attackerDies: kills(quick(attacker) ? pair.filter((b) => quick(b) || !lost.includes(b)) : pair), lost};
}
/* Every two of these, no more than PAIR_MOST of them. */
const PAIR_MOST = 12;
const pairsOf = (list) => list.slice(0, PAIR_MOST).flatMap((x, i) => list.slice(i + 1, PAIR_MOST).map((y) => [x, y]));

/**
 * HOW A SENSIBLE DEFENDER MEETS AN ATTACK, one blocker to an attacker: first the blocks that kill and survive, then the
 * trades that cost it no more than they take, then blockers that survive and stop the damage, and then, only while what
 * gets through would kill it, chump blocks -- the cheapest blocker before the biggest attacker. The worthiest attacker is
 * answered first throughout. `canBlock(blocker, attacker)` says what the rules allow; `toPlayer(attacker)` whether its
 * damage is at the player (an attack on a planeswalker is not). `canPair(blocker, attacker)`, where given: which may be one of two on an
 * attacker one cannot block (menace, CR 702.111b); its block is then the two of them. When all that still leaves it dead, every
 * blocker is put where it stops the most instead (`soak`), if that saves it. Returns the blocks, the damage through, and who dies.
 */
export function defend({attackers, blockers, life, canBlock = mayBlock, canPair = null, worth, toPlayer = () => true}) {
  const free = [...blockers];
  let blocks = new Map();
  const assign = (a, b) => {blocks.set(a.cardId, b); for (const one of [b].flat()) free.splice(free.indexOf(one), 1);};
  const cost = (pair) => worth(pair[0]) + worth(pair[1]);
  /* The two it may put on this attacker, the least of its creatures first. */
  const twos = (a) => (canPair ? pairsOf(free.filter((b) => canPair(b, a)).sort((x, y) => worth(x) - worth(y) || x.cardId - y.cardId)).sort((x, y) => cost(x) - cost(y)) : []);
  const byWorth = [...attackers].sort((x, y) => worth(y) - worth(x) || x.cardId - y.cardId);
  const cheapest = (list) => list.sort((x, y) => worth(x) - worth(y) || x.cardId - y.cardId)[0];
  for (const want of ["free", "trade", "wall"]) {
    for (const a of byWorth) {
      if (blocks.has(a.cardId)) continue;
      if (want === "wall" && (has(a, "Trample") || !toPlayer(a))) continue;
      const fits = free.filter((b) => canBlock(b, a) && (() => {
        const r = fight(a, b);
        if (want === "free") return r.attackerDies && !r.blockerDies;
        if (want === "trade") return r.attackerDies && r.blockerDies && worth(b) <= worth(a);
        return !r.blockerDies;
      })());
      if (fits.length) {assign(a, cheapest(fits)); continue;}
      const two = twos(a).find((pair) => {
        const r = fightTwo(a, pair, worth);
        if (want === "free") return r.attackerDies && !r.lost.length;
        if (want === "trade") return r.attackerDies && r.lost.reduce((n, b) => n + worth(b), 0) <= worth(a);
        return !r.lost.length;
      });
      if (two) assign(a, two);
    }
  }
  const through = () => attackers.filter((a) => toPlayer(a)).reduce((n, a) => n + (blocks.has(a.cardId) ? trampleOver(a, blocks.get(a.cardId)) : hits(a)), 0);
  /* Chump blocks, the biggest attacker first, only while the rest would kill. */
  const biggest = [...attackers].filter((a) => toPlayer(a)).sort((x, y) => hits(y) - hits(x) || x.cardId - y.cardId);
  for (const a of biggest) {
    if (through() < life) break;
    if (blocks.has(a.cardId)) continue;
    const able = free.filter((b) => canBlock(b, a));
    if (able.length) {assign(a, cheapest(able)); continue;}
    const [two] = twos(a);
    if (two) assign(a, two);
  }
  if (canPair && through() >= life) {
    const wall = soak(attackers.filter((a) => toPlayer(a)), blockers, canBlock, canPair);
    if (wall.through < life) blocks = wall.blocks;
  }
  const attackersLost = [], blockersLost = [];
  for (const a of attackers) {
    const b = blocks.get(a.cardId);
    if (!b) continue;
    if (Array.isArray(b)) {
      const r = fightTwo(a, b, worth);
      if (r.attackerDies) attackersLost.push(a);
      blockersLost.push(...r.lost);
      continue;
    }
    const r = fight(a, b);
    if (r.attackerDies) attackersLost.push(a);
    if (r.blockerDies) blockersLost.push(b);
  }
  return {blocks, through: through(), attackersLost, blockersLost};
}

/**
 * WHAT GETS THROUGH A DEFENDER THAT BLOCKS TO ABSORB: the planning model behind the reserve (reserve.mjs), where `defend` above is
 * the model of a sensible defender, one that never chumps until it must. Here every blocker is put where it cuts the most damage
 * -- a blocked attacker deals none, a trampler all but what its blocker soaks (CR 702.19), a flyer is met only by a flyer or reach --
 * one blocker to an attacker -- two to one with menace, where `canPair` says who may be one of them -- the biggest cut first. Returns
 * the damage through; the creatures' fates are not its business.
 */
export function absorb(attackers, blockers, canBlock = mayBlock, canPair = null) {return soak(attackers, blockers, canBlock, canPair).through;}
function soak(attackers, blockers, canBlock, canPair) {
  const ways = [];
  for (const a of attackers) {
    for (const b of blockers) if (canBlock(b, a)) ways.push({a, b, n: 1, cut: hits(a) - trampleOver(a, b)});
    if (canPair) for (const b of pairsOf(blockers.filter((x) => canPair(x, a)))) ways.push({a, b, n: 2, cut: hits(a) - trampleOver(a, b)});
  }
  const first = (w) => (w.n === 1 ? w.b : w.b[0]).cardId, total = attackers.reduce((n, a) => n + hits(a), 0);
  /* The biggest cut first; and, where two may go on one, the biggest for each blocker spent: whichever stops more. */
  const tried = (by) => {
    const blocks = new Map(), used = new Set();
    let cut = 0;
    for (const w of [...ways].sort((x, y) => by(y) - by(x) || x.a.cardId - y.a.cardId || first(x) - first(y))) {
      if (w.cut <= 0 || blocks.has(w.a.cardId) || [w.b].flat().some((b) => used.has(b.cardId))) continue;
      blocks.set(w.a.cardId, w.b); for (const b of [w.b].flat()) used.add(b.cardId); cut += w.cut;
    }
    return {blocks, through: total - cut};
  };
  const most = tried((w) => w.cut);
  if (!canPair) return most;
  const each = tried((w) => w.cut / w.n);
  return each.through < most.through ? each : most;
}

/* A chance in [0, 1) from the match's seed, the seat and the question: the same every time it is asked. */
const chance = (...parts) => createRng(parts.join("|")).unit();

/**
 * THE CHOSEN PLAN among scored ones: the best at "normal"; at "easy", by weighted chance among those within BAND
 * temperatures of the best. Ties go to the earlier plan, so the order plans are made in is the tie-break.
 */
export function pick(plans, setting, roll, temperature = TEMPERATURE) {
  if (!plans.length) return null;
  const best = plans.reduce((top, p) => (p.value > top.value ? p : top));
  const t = temperature[setting] ?? 0;
  if (!(t > 0)) return best;
  const near = plans.filter((p) => p.value >= best.value - BAND * t);
  const weights = near.map((p) => Math.exp((p.value - best.value) / t));
  let r = roll() * weights.reduce((n, w) => n + w, 0);
  for (let i = 0; i < near.length; i += 1) {r -= weights[i]; if (r < 0) return near[i];}
  return near[near.length - 1];
}

/**
 * @param {{seat: number, cards?: Function, deck?: string[], setting?: string, seed?: string, picks?: boolean}} options
 *   `deck`: the seat's own deck list by name, which its player knows; `setting`: "easy" or "normal"; `seed`: the match's,
 *   for easy's chance; `picks`: its floor takes what a choice it may answer with none is for (house-pilot.mjs); `pressured`:
 *   it plays its persona's pressure (pressure.mjs) and finishes a second seat it can kill (false for a match from before either);
 *   `ladder`: it casts in a spell's window, never for nothing, and by its level's numbers (windows.mjs, ladder.mjs; the match's `pilotLadder`).
 */
export function scoredPilot({seat, cards = () => null, deck = [], setting = "normal", seed = "", parts = PARTS, weights = WEIGHTS, temperature: baseTemperature = TEMPERATURE, picks = false, disposition = null, off = [], pressured = true, ladder = false, rules = 0} = {}) {
  if (!SETTINGS.includes(setting)) throw new Error(`The house pilot plays at ${SETTINGS.slice(0, -1).join(", ")} or ${SETTINGS.at(-1)}, not ${setting}`);
  const on = new Set(parts);
  /* WHAT THE BENCH TURNS OFF, one at a time, to measure each (tools/pilot-bench.mjs --off): "reserve", "assign", "urgency", "hold", "chains". */
  const without = new Set(off);
  /* A PERSONA'S OVERRIDES (roster.mjs `dispositionFor`): the temperature of its chance moved by up to one, and the reserve's risk
     appetite by up to a third. Salty also weighs recent public damage in its attack plans. */
  const own = ladder ? {...baseTemperature, [setting]: LADDER[setting].temperature} : baseTemperature;
  const temperature = disposition?.temperatureDelta ? {...own, [setting]: Math.max(0, (own[setting] ?? 0) + disposition.temperatureDelta)} : own;
  /* From `pilotRules` 10 (ladder.mjs, PLAYTEST_RULES) it reads each card more closely (windows.mjs, `now`), and a double-faced card by the
     front that is on the table: without that, a commander such as Ashling had no cost it could read, and no plan of spells held it. */
  const close = ladder && rules >= PLAYTEST_RULES, told = new Map();
  const fronts = close ? new Map(deck.filter((n) => String(n).includes(" // ")).map((n) => [String(n).split(" // ")[0], n])) : null;
  const facts = (name) => {
    const f = cards(name) ?? (close ? cards(fronts.get(name) ?? wholeNameOf(name) ?? "") : null) ?? null;
    if (!f?.use?.now) return f;
    if (close) return {...f, use: f.use.now.cls ? f.use.now : {...f.use, ...f.use.now}};
    return f.use.cls || f.use.uncounterable ? f : {...f, use: undefined};
  };
  const known = (name) => {
    if (!name) return null;
    if (!told.has(name)) told.set(name, facts(name));
    return told.get(name);
  };
  const floor = housePilot({seat, cards: close ? known : cards, picks});
  const manaValue = (name) => known(name)?.manaValue ?? Infinity;
  const W = weights;
  /* The persona's pressure dials (roster.mjs; pressure.mjs), all 0 without one; and, at Normal and above, every seat it can kill. */
  const D = dialsOf(pressured ? disposition : null), finishes = pressured && setting !== "easy";
  /* On the ladder a level leans of its own accord (ladder.mjs `lean`), and a persona's dial moves it only up. */
  if (ladder) for (const [k, v] of Object.entries(LADDER[setting].lean)) if (v > D[k]) {D[k] = v; D.any = true;}
  /* From `pilotRules` 6 it plays a share of its persona's dials instead, over a low floor (ladder.mjs, playedDials). */
  if (ladder && rules >= PERSONA_RULES) Object.assign(D, playedDials(dialsOf(pressured ? disposition : null), setting, WATCHES_STRONG, rules));
  /* Who hunts the card looks less at whose it is: what an answer is worth more at the top seat shrinks by its `engineFocus`. */
  /* From `pilotRules` 9 Easy makes its mistakes more often (ladder.mjs, EASIER). */
  const L = !ladder ? null : setting === "easy" && rules >= EASY_RULES ? {...LADDER.easy, ...EASIER}
    : rules >= PERSONA_RULES && LADDER[setting].topAim ? {...LADDER[setting], topAim: LADDER[setting].topAim * (1 - D.engineFocus)} : LADDER[setting];
  const P = {...WEIGHTS.pressure, ...(W.pressure ?? {})};
  /* An open seat outweighs the floor every Hard seat leans at the leader with, for the one persona who looks for it. */
  if (rules >= PERSONA_RULES) P.open = Math.max(P.open, OPEN_SEAT);
  /* Its own deck's engine (chains.mjs): how many cards of its list are links, which its player knows. */
  const deckLinks = linksIn(deck, known);

  const me = (view) => {
    if (!view || view.viewerSeatId !== seat) throw new Error(`The house pilot for seat ${seat} was handed seat ${view?.viewerSeatId}'s view`);
    return view.players[seat];
  };
  const zone = (player, name) => player?.zones?.[name]?.cards ?? [];
  const battlefield = (view) => (view.players ?? []).flatMap((p) => zone(p, "Battlefield"));
  const creaturesOf = (view, playerId) => battlefield(view).filter((c) => isCreature(c) && c.controller === playerId);
  const opponents = (view) => view.players.filter((p) => p.playerId !== seat && p.health.status === "active");
  const roll = (view, key) => () => chance(seed, seat, view.turn, view.phase, key);

  function worth(card) {
    if (!card) return 0;
    let v;
    if (isCreature(card)) {
      v = power(card) * W.power + Math.max(0, card.toughness ?? 0) * W.toughness;
      for (const k of card.keywords ?? []) v += W.keyword[k] ?? 0;
    } else if (isLand(card)) v = W.land;
    else {const mv = known(card.name)?.manaValue; v = Number.isFinite(mv) ? mv : W.unknown;}
    return v + (card.commander ? W.commander : 0);
  }

  /* An offer's targets: how many are on the side its effect is meant for (as L0 counts them), and what they are worth. */
  /* What taking that permanent off the table is worth to its pressure, beside its body: a planeswalker about to use its ultimate, an
     engine or a commander that has paid off, and whatever the seat clearly ahead has. */
  /* What taking that permanent is worth for what it has done and is about to do (deeds.mjs; ROB-704, guidance 4.4), in worth, 0 in a match
     from before: above all what kills this seat next turn, at any level; then, but for Easy, its deeds; and between equals the leader's. */
  let read = {view: null, danger: null};
  const dangers = (view) => {
    if (read.view !== view) {
      const mine = creaturesOf(view, seat).filter((c) => !c.tapped);
      read = {view, danger: reads(view) ? dangerOf(view, seat, (list) => absorb(list, mine, mayBlock, pairing(view))) : new Map()};
    }
    return read.danger;
  };
  const moreOn = (view, card, threats) => (!reads(view) || !card || isLand(card) || card.controller === seat ? 0
    : DANGER * (dangers(view).get(card.cardId) ?? 0) + (setting === "easy" ? 0 : deedWorth(view, card)) + (leaderOf(threats) === card.controller ? 0.5 : 0));
  const gone = (view, card) => reads(view) && !!card && leaving(view, card, known);
  const pressOn = (view, card, threats) => {
    const topped = L?.topAim && card && !isLand(card) && card.controller === threats.top ? L.topAim : 0;
    const more = moreOn(view, card, threats);
    if (!(D.any || topped || more) || !card || card.controller === seat) return 0;
    /* Enough of its own on the stack is aimed there already: one for anything, and for a planeswalker one for each point of loyalty. */
    const coming = (view.stack ?? []).filter((e) => e.playerId === seat && (e.targets ?? []).flat().some((t) => t?.kind === "object" && t.id === card.cardId)).length;
    if (coming >= (isWalker(card) ? Math.max(1, card.counters?.loyalty ?? 1) : 1)) return 0;
    let v = topped + more;
    if (D.engineFocus > 0) v += P.engineAim * D.engineFocus * engineRead(view, card, known);
    if (D.leaderFocus > 0 && !isLand(card) && leaderOf(threats) === card.controller) v += P.leaderAim * D.leaderFocus;
    if (D.ultimateWatch > 0 && isWalker(card)) {const w = walkerRead(view, card, known); if (watched(w, D.ultimateWatch)) v += P.watchAim * D.ultimateWatch * pressing(w);}
    return v;
  };
  /* Whether an offer is meant for an opponent's things: the engine's word, or, on the ladder, what the card says (windows.mjs). */
  const hostile = (action) => (L ? meantForThem(action, known) : action.hostile === true);
  const zoneOf = (view, name) => (view.players ?? []).flatMap((p) => zone(p, name));
  /* What a wipe that spares the weak takes from the table, less what it takes from this seat. */
  const overNet = (view, action, r) => takenOver(view, action, r).reduce((n, c) => n + (c.controller === seat ? -1 : 1) * worth(c), 0);
  const threatsOf = (view) => threatTable(view, {seat, cards: known, setting});
  function aimOf(view, action, threats = threatsOf(view)) {
    const where = new Map(battlefield(view).map((c) => [c.cardId, c]));
    let on = 0, value = 0, press = 0;
    const against = hostile(action), r = close ? readOffer(action, known) : null;
    if (r?.over !== undefined) {const net = overNet(view, action, r); return {on: net > 0 ? 1 : 0, value: net, press: 0};}
    for (const t of action.targets ?? []) {
      if (Array.isArray(t)) {on += 1; continue;}
      if (t?.kind === "choose") {on += (t.of ?? 1) > 0 ? 1 : 0; continue;}
      const card = t.kind === "object" ? where.get(t.id) : null;
      /* A SPELL ON THE STACK a counterspell may name (the stack is public): under the engine dial, an opponent's engine, commander or
         wipe is worth the counter, and nothing else is. Without the dial it is read as it always was, and never countered. */
      const spell = D.engineFocus > 0 && !card && t.kind !== "player" ? (view.stack ?? []).find((e) => e.kind === "spell" && e.name && (e.cardId === t.id || e.stackId === t.id)) : null;
      if (spell && against) {
        const f = known(spell.name) ?? {}, theirCommander = (view.players[spell.playerId]?.zones?.Command?.cards ?? []).concat(battlefield(view)).some((c) => c.commander && c.name === spell.name);
        const v = spell.playerId === seat ? 0 : isLink(f.flags) || theirCommander || (f.commanderClass ?? 0) >= 0.8 ? 0.6 : hasFlag(f.flags, "K") ? 0.6 : 0;
        if (v > 0) {on += 1; press += P.engineAim * D.engineFocus * v;}
        continue;
      }
      /* An ability on the stack (Bolt Bend): its controller, as the stack shows it -- its stack id names no card. */
      const theirs = t.kind === "player" ? t.id !== seat : t.kind === "ability" ? ((view.stack ?? []).find((e) => e.stackId === t.id)?.playerId ?? seat) !== seat
        : (card?.controller ?? seat) !== seat;
      if (theirs !== against) continue;
      if (r?.shares && t.kind === "player") press -= threats.over(t.id);
      if (r?.regrows && t.kind === "object") {const back = zoneOf(view, "Graveyard").find((c) => c.cardId === t.id); value += back ? worth(back) : 0;}
      /* Nothing is spent on what is leaving anyway: a Saga on its last chapter. */
      if (theirs && gone(view, card)) continue;
      on += 1;
      /* A hostile target is worth more on a bigger threat's board: the engine it feeds, not only the body. */
      const holder = t.kind === "player" ? t.id : card ? card.controller : null;
      value += card ? worth(card) * (theirs && holder !== null ? 1 + W.threatAim * threats.over(holder) : 1) : 0;
      if (theirs) press += pressOn(view, card, threats);
    }
    return {on, value: value + press, press};
  }

  /* A WIPE IN HAND (B4): with the dial up it is cast when an opponent's board is well ahead of its own, and kept until then. */
  const isWipe = (name) => hasFlag(known(name)?.flags, "K");
  const boards = (view) => boardsRead(view, seat, worth);
  const withoutKept = (view, actions) => {
    if (!(D.wipeBehind > 0) || !actions.some((a) => a.kind === "cast" && isWipe(a.label))) return actions;
    /* An X wipe too small to be one is kept as well: it is the wipe in hand, not a few tokens. */
    const behind = boards(view).behind > 0;
    return actions.filter((a) => !(a.kind === "cast" && isWipe(a.label)) || (behind && !(a.x < (known(a.label)?.wipeAt ?? 0))));
  };
  /* A WIPE THAT PAYS ITS TARGET (deaths.mjs; guidance 4.6): never one that kills this seat or hands that player the game. Normal and Hard keep
     one that pays more than it takes too, unless this seat dies next turn anyway; and go for what pays first (`paying`). */
  const paysOf = (view, name) => wipePays(view, seat, known(name)?.use, known, worth);
  const spared = (view, offers) => offers.filter((a) => {
    if (a.kind !== "cast" || !(isWipe(a.label) || known(a.label)?.use?.wipe)) return true;
    const pays = paysOf(view, a.label);
    return !pays || (!pays.fatal && (setting === "easy" || pays.net <= 0 || dangers(view).size > 0));
  });
  const paying = (view) => {
    if (rules < WIPE_RULES || setting === "easy") return new Set();
    const mine = zone(me(view), "Hand").filter((c) => isWipe(c.name)).map((c) => paysOf(view, c.name)).filter((p) => p && (p.fatal || p.net > 0));
    return new Set(mine.flatMap((p) => p.from));
  };
  /* ...and one with {X} in its cost, which no plan of whole spells weighs, once the mana reaches: its lands first, as L0 taps for X. */
  function xWipe(view, offered) {
    if (!(D.wipeBehind > 0) || view.turnPlayerId !== seat || !MAIN.includes(view.phase) || view.stackSize !== 0) return null;
    const mine = offered.filter((a) => a.kind === "cast" && a.x !== undefined && !a.convoke && isWipe(a.label) && known(a.label)?.wipeAt);
    if (!mine.length || !(boards(view).behind > 0)) return null;
    const ready = mine.filter((a) => a.x >= known(a.label).wipeAt).reduce((top, a) => (!top || a.x > top.x ? a : top), null);
    if (ready) return ready;
    const taps = offered.filter((a) => a.kind === "activate-mana" && !a.costChoice);
    const mana = new Set(taps.map((a) => a.objectId)).size + (me(view).mana ?? []).reduce((n, m) => n + m.amount, 0);
    return taps.length && mine.some((a) => manaValue(a.label) + known(a.label).wipeAt <= mana) ? taps[0] : null;
  }

  /* ---- When a spell is cast, and whether it does anything (windows.mjs; ROB-693) ---- */
  /* What taking a permanent off the table is worth to this level: its body for Easy, which goes for the biggest creature; for the others
     what it threatens as well (urgency.mjs), and at Hard how much of an engine it is. */
  function preyOf(view) {
    const stops = paying(view);
    /* A planeswalker about to use an ultimate it watches for is worth the card (ladder.mjs, WALKER_RULES), whoever's turn it is to wait for. */
    const ultimate = (c) => {if (rules < WALKER_RULES || setting === "easy" || !isWalker(c)) return 0; const w = walkerRead(view, c, known); return watched(w, D.ultimateWatch) ? P.watchAim * D.ultimateWatch * pressing(w) : 0;};
    const table = threatsOnTable(view, {seat, facts: known}), rows = L?.topAim || reads(view) ? threatsOf(view) : null, first = L?.topAim ? rows.top : null;
    return (card) => (!card || card.controller === seat || isLand(card) || gone(view, card) ? 0 : (stops.has(card.cardId) ? PAYER : 0) + ultimate(card) + worth(card) + moreOn(view, card, rows) + (setting === "easy" ? 0 : 4 * (table.items.get(card.cardId)?.urgency ?? 0))
      + (setting === "hard" ? 6 * engineRead(view, card, known) : 0) + (card.controller === first && worth(card) >= L.floor ? L.topAim : 0) + ledBy(view, card));
  }
  /* What a lord adds to the rest of its controller's board, which goes with it. */
  const ledBy = (view, card) => {
    const lord = close && setting !== "easy" ? known(card.name)?.use?.lord : null;
    if (!lord) return 0;
    return Math.min(8, lord.power * creaturesOf(view, card.controller).filter((c) => c !== card && (!lord.subtypes || lord.subtypes.some((t) => c.name === t || (c.subtypes ?? known(c.name)?.subtypes ?? []).includes(t)))).length);
  };
  /* The same worth with its reason, for the game's record (behavior.mjs): the first that holds, in the order they count. */
  const whyOf = (view) => {
    const prey = preyOf(view), leads = leaderOf(threatsOf(view));
    return (card) => {
      const kills = dangers(view).get(card.cardId) ?? 0, d = reads(view) ? view.pilotDeeds?.did?.[card.cardId] : null;
      return {worth: prey(card), why: gone(view, card) ? "it was leaving anyway" : kills >= 1 ? "it kills this seat next turn" : kills > 0 ? "it is part of what kills this seat next turn"
        : d ? `it has ${[d.damage ? `dealt ${d.damage}` : "", d.cards ? `drawn ${d.cards}` : "", d.tokens ? `made ${d.tokens} tokens` : ""].filter(Boolean).join(", ")}`
        : engineRead(view, card, known) > 0 ? (card.commander ? "a commander that has paid off" : "an engine") : leads === card.controller ? "its seat is clearly ahead" : "its size"};
    };
  };
  const premium = (r) => r.destroy || r.takes;
  const floorOf = (r) => L.floor * (premium(r) ? 1 : CHEAP);
  /* All the mana it could spend now: its pool and its untapped sources. */
  const manaNow = (view, offers = []) => {
    const pool = (me(view).mana ?? []).reduce((n, m) => n + m.amount, 0);
    const taps = new Set(offers.filter((a) => a.kind === "activate-mana" && !a.costChoice).map((a) => a.objectId)).size;
    return pool + (taps || battlefield(view).filter((c) => c.controller === seat && !c.tapped && (isLand(c) || (known(c.name)?.makes ?? []).length > 0)).length);
  };
  /* Where a spell whose targets are picked later (Comet Storm's) would be aimed with this much X: the best thing it takes, or a player it
     kills. The offer and the question that follows it both ask here, so they agree. */
  function laterAim(view, r, x, prey = preyOf(view)) {
    if (r.face && (r.damage === "X" ? x : r.damage) !== null) {
      const dead = opponents(view).filter((p) => p.life <= (r.damage === "X" ? x : r.damage)).sort((a, b) => b.life - a.life)[0];
      if (dead) return {player: dead.playerId, needs: dead.life, value: W.lethal};
    }
    const best = battlefield(view).filter((c) => c.controller !== seat && takesIt(r, c, x) && prey(c) >= floorOf(r)).sort((a, b) => prey(b) - prey(a) || a.cardId - b.cardId)[0];
    return best ? {card: best, needs: r.damage === "X" ? Math.max(1, (best.types.includes("Creature") ? (best.toughness ?? 0) - (best.damage ?? 0) : best.counters?.loyalty ?? 1)) : null, value: prey(best)} : null;
  }
  /* A removal spell's worth where it is aimed, 0 when it is not worth the card: below the floor, or killing nobody at a player's face. */
  function removalWorth(view, a, r, prey) {
    const aimed = (a.targets ?? []).flat().filter(Boolean);
    if (aimed.some((t) => t.kind === "choose")) {
      if (r.damage !== "X") return battlefield(view).some((c) => c.controller !== seat && takesIt(r, c) && prey(c) >= floorOf(r)) ? floorOf(r) : 0;
      const at = laterAim(view, r, manaNow(view) - manaValue(a.label), prey);
      return at && a.x === at.needs ? at.value : 0;
    }
    const where = new Map(battlefield(view).map((c) => [c.cardId, c]));
    const objects = aimed.filter((t) => t.kind === "object").map((t) => where.get(t.id)).filter(Boolean), players = aimed.filter((t) => t.kind === "player" && t.id !== seat);
    if (!aimed.length) return r.edict ? floorOf(r) : 0;
    if (players.length) {
      const n = r.damage === "X" ? a.x ?? 0 : r.damage ?? 0, p = view.players[players[0].id];
      if (n > 0 && n >= p.life) return W.lethal;
      if (r.edict) {const least = Math.min(Infinity, ...creaturesOf(view, p.playerId).map(prey)); return Number.isFinite(least) && least >= floorOf(r) ? least : 0;}
      return setting === "easy" && n > 0 ? n : 0;
    }
    /* Aimed at anything of its own by mistake, it is not cast at all. */
    if (objects.some((c) => c.controller === seat) && !objects.some((c) => c.controller !== seat)) return 0;
    const best = Math.max(0, ...objects.filter((c) => takesIt(r, c, reachOf(view, a, r))).map(prey));
    /* An X no larger than it has to be. */
    if (r.damage === "X" && objects.some((c) => isCreature(c) && a.x > (c.toughness ?? 0) - (c.damage ?? 0))) return 0;
    return best >= floorOf(r) ? best : 0;
  }
  /* The attacker or the spell of the moment is not worth the card when the same card could take something well past it: Normal and Hard keep it
     for that, at the end of the turn before their own. What kills this seat next turn is past anything (`dangers`). */
  function betterLater(view, offered, a, v, prey) {
    if (rules < WIPE_RULES || setting === "easy" || endBeforeMine(view, seat)) return false;
    return offered.some((o) => o.kind === "cast" && o.objectId === a.objectId && o !== a && readOffer(o, known)?.cls === "removal" && doesSomething(view, seat, o, known, tools).ok
      && removalWorth(view, o, readOffer(o, known), prey) >= PATIENCE * v);
  }
  /* A ritual's mana, and a spell in hand (or its commander) that only the ritual's mana reaches: never mana that empties unspent. */
  function ritualPays(view, a, r, offered) {
    const made = Object.values(r.mana ?? {}).reduce((n, v) => n + Math.max(0, countOf(view, typeof v === "number" ? v : v)), 0), colors = Object.keys(r.mana ?? {});
    const before = manaNow(view, offered), after = before - manaValue(a.label) + made;
    const sources = new Set(battlefield(view).filter((c) => c.controller === seat && !c.tapped).flatMap((c) => known(c.name)?.makes ?? []));
    return [...zone(me(view), "Hand"), ...zone(me(view), "Command").filter((c) => c.commander)].some((c) => {
      const f = known(c.name);
      return c.cardId !== a.objectId && f && !isLand(c) && !(f.types ?? []).includes("Instant") && f.manaValue > before && f.manaValue <= after && (f.colors ?? []).every((k) => colors.includes(k) || sources.has(k));
    });
  }
  const tools = {fight};
  /* The casts a sensible player would consider now: in the spell's window, doing something, at something worth it. */
  function sensible(view, offered) {
    let prey = null;
    const main = inOwnMain(view, seat) && view.stackSize === 0, slow = L.ownTurn >= 1 || (L.ownTurn > 0 && roll(view, "own-turn")() < L.ownTurn);
    const verdict = (a) => {
      const r = readOffer(a, known);
      if (givesUpCommander(view, a)) return false;
      /* Cards are not worth a creature that is worth more than they are. */
      if (r?.cls === "value" && sacrificed(view, a).some((c) => worth(c) > 3.5)) return false;
      if (!r) {
        /* A permanent that is its removal as it enters waits for something to take; one with a body of its own does not, unless what it
           would have to take is this seat's. */
        const enters = known(a.label)?.use?.enters;
        if (enters && !(known(a.label).types ?? []).includes("Creature") && !battlefield(view).some((c) => c.controller !== seat && takesIt(enters, c) && (prey ??= preyOf(view))(c) >= floorOf(enters))) return false;
        if (enters?.anyones && !battlefield(view).some((c) => c.controller !== seat && isCreature(c))) return false;
        return windowFor(view, seat, a, known, tools).ok;
      }
      if (!doesSomething(view, seat, a, known, tools).ok) return false;
      if (r.cls === "removal") {
        if (r.instant && !windowFor(view, seat, a, known, tools).ok && !(main && slow)) {
          /* The one other reason to hurry: it kills somebody. */
          if (!(r.face && removalWorth(view, a, r, prey ??= preyOf(view)) >= W.lethal)) return false;
        }
        const net = removalWorth(view, a, r, prey ??= preyOf(view));
        /* THE ANSWER IS KEPT FROM ANYTHING SMALLER, as its mana is (ladder.mjs, KEPT_RULES): a blocker in the way is shot in its own main
           phase only when this card has nothing better to take. What goes at a player's face is weighed as it was. */
        if (rules >= KEPT_RULES && L.waits && main && r.instant && !r.face && offered.some((o) => {
          const other = o !== a && o.objectId === a.objectId ? readOffer(o, known) : null;
          return other?.cls === "removal" && removalWorth(view, o, other, prey) > net;
        })) return false;
        return net > 0;
      }
      if (!windowFor(view, seat, a, known, tools).ok) return false;
      if (r.over !== undefined) return overNet(view, a, r) > 0;
      if (r.cls === "wipe") return boardWorth(view, false) > boardWorth(view, true);
      if (r.cls === "ritual") return ritualPays(view, a, r, offered);
      if (main && r.instant && r.cls === "value" && L.waits && !r.drawn) return false;
      return true;
    };
    return offered.filter((a) => a.kind !== "cast" || verdict(a));
  }
  const sacrificed = (view, a) => {const list = [a.costChoice?.sacrifice ?? []].flat(); return list.length ? battlefield(view).filter((c) => list.includes(c.cardId)) : [];};
  /* ITS OWN COMMANDER IS THE LAST THING IT GIVES UP (B4): never to a cost it has a choice about paying. */
  const givesUpCommander = (view, a) => sacrificed(view, a).some((c) => c.commander && c.controller === seat);
  const boardWorth = (view, mine) => battlefield(view).filter((c) => (c.controller === seat) === mine && !isLand(c)).reduce((n, c) => n + worth(c), 0);

  /* A pump that changes a fight, or gets the last damage in. */
  function trickWorth(view, a, r) {
    if (!r.pumpBy) return 0;
    const where = new Map(battlefield(view).map((c) => [c.cardId, c])), aimed = new Set((a.targets ?? []).flat().filter((t) => t?.kind === "object").map((t) => t.id));
    const grown = (c) => (c.controller === seat && (r.pumpBy.all || aimed.has(c.cardId)) ? pumped(c, r.pumpBy) : c);
    let gain = 0;
    const through = new Map();
    for (const x of view.combat?.attacks ?? []) {
      const at = where.get(x.attacker);
      if (!at) continue;
      if (!x.blocked) {if (at.controller === seat && x.planeswalker === undefined) through.set(x.defender, (through.get(x.defender) ?? 0) + hits(grown(at))); continue;}
      for (const id of x.blockers ?? []) {
        const b = where.get(id);
        if (!b || (at.controller !== seat && b.controller !== seat)) continue;
        const was = fight(at, b), now = fight(grown(at), grown(b)), value = (o) => (o.attackerDies ? (at.controller === seat ? -1 : 1) * worth(at) : 0) + (o.blockerDies ? (b.controller === seat ? -1 : 1) * worth(b) : 0);
        gain += value(now) - value(was);
      }
    }
    for (const [id, n] of through) if (n >= view.players[id].life) gain += W.lethal;
    return gain;
  }
  /* What a fog or a mass answer to attackers is worth now: the attackers it takes, or the damage it stops when that matters. */
  function reactionWorth(view, a, r) {
    const attacks = attacksOn(view, seat), where = new Map(battlefield(view).map((c) => [c.cardId, c]));
    const coming = attacks.map((x) => where.get(x.attacker)).filter(Boolean);
    if (!coming.length) return 0;
    const target = (a.targets ?? []).flat().find((t) => t?.kind === "player");
    if (target && target.id !== view.combat.attackingPlayerId) return 0;
    const open = attacks.filter((x) => !x.blocked && x.planeswalker === undefined).map((x) => where.get(x.attacker)).filter(Boolean).reduce((n, c) => n + hits(c), 0);
    const guards = view.phase === "COMBAT_DECLARE_ATTACKERS" ? absorb(coming, creaturesOf(view, seat).filter((c) => !c.tapped), mayBlock, pairing(view)) : open;
    const life = me(view).life;
    if (guards >= life) return W.lethal;
    if (r.reaction === "attackers") {const taken = coming.reduce((n, c) => n + worth(c), 0); return taken >= 2 * L.floor ? taken : 0;}
    return guards >= life / 3 ? guards : 0;
  }

  /**
   * WHAT IT DOES WITH PRIORITY OUTSIDE ITS OWN EMPTY MAIN PHASE: the answer that is worth most among the spells whose window this is, or a
   * pass. Never a land's mana with nothing to spend it on, and nothing at all in an upkeep or a draw step unless something is on the stack.
   */
  function respond(view, offered) {
    const pass = offered.find((a) => a.kind === "pass") ?? offered[0];
    const counter = counterspell(view, offered);
    if (counter) return counter;
    const casts = sensible(view, offered.filter((a) => a.kind === "cast" && !a.convoke && !(a.payLifeX === true && a.x >= me(view).life)));
    if (!casts.length) return pass;
    const threats = threatsOf(view), prey = preyOf(view), end = endBeforeMine(view, seat);
    let best = null;
    const consider = (a, value) => {
      const cost = manaValue(a.label) + (a.x ?? 0), v = value - 0.01 * (Number.isFinite(cost) ? cost : 0) - spentOn(view, a);
      if (value > 0 && v > 0 && (!best || v > best.v)) best = {a, v};
    };
    for (const a of casts) {
      const r = readOffer(a, known), cls = r?.instant ? r.cls : "value";
      if (cls === "protection") {
        const saved = savedBy(view, seat, a, known, tools), most = Math.max(0, ...saved.map(worth));
        if (saved.some((c) => c.commander) || most >= L.save) consider(a, 10 + saved.reduce((n, c) => n + worth(c), 0));
      } else if (cls === "reaction") consider(a, reactionWorth(view, a, r));
      else if (cls === "removal") {const v = removalWorth(view, a, r, prey); if (v > 0 && !betterLater(view, offered, a, v, prey)) consider(a, v + aimOf(view, a, threats).press);}
      else if (cls === "trick") consider(a, trickWorth(view, a, r));
      else if (cls === "redirect") consider(a, redirectWorth(view, a, r));
      else if (cls === "wipe") consider(a, boardWorth(view, false) - boardWorth(view, true) - 6);
      else if (cls === "value" && end && setting !== "easy") {
        const aim = aimOf(view, a, threats);
        if (!(a.targets ?? []).length || aim.on > 0) consider(a, 1 + 0.1 * (manaValue(a.label) + (a.x ?? 0)));
      }
    }
    return best ? best.a : pass;
  }
  /* A COUNTERSPELL, for the spell most worth it (counters.mjs): at Normal only what wins the game or wipes its board, at Hard whatever is
     worthy, and there, short of the top, not every time -- drawn once a spell, so being asked again about it changes nothing. */
  function counterspell(view, offered) {
    if (!L.counter) return null;
    /* The one who polices the table keeps it for the leader's spell, and always takes that one (guidance 6.2). */
    const leads = rules >= PERSONA_RULES && D.leaderFocus >= POLICES ? leaderOf(threatsOf(view)) : null, ahead = leads === seat ? null : leads;
    for (const c of counterChances(view, seat, offered, known, worth, readOffer)) {
      if (c.value < L.counter.least) break;
      if (ahead !== null && c.entry.playerId !== ahead && c.value < 1) continue;
      if (ahead === null || c.entry.playerId !== ahead)
      if (c.value < 1 && chance(seed, seat, view.turn, "counter", c.entry.stackId) >= L.counter.often) continue;
      const price = (a) => (Number.isFinite(manaValue(a.label)) ? manaValue(a.label) : 9) + 4 * spentOn(view, a) + (known(a.label)?.use?.counterAll ? 3 : 0);
      const cheapest = c.offers.filter((a) => !givesUpCommander(view, a)).sort((a, b) => price(a) - price(b) || a.objectId - b.objectId)[0];
      if (cheapest) return cheapest;
    }
    return null;
  }
  /* A copy of its own spell worth copying, or an opponent's spell turned away from its things. */
  function redirectWorth(view, a, r) {
    const ids = (a.targets ?? []).flat().map((t) => t?.id), e = (view.stack ?? []).find((x) => ids.includes(x.stackId) || ids.includes(x.cardId));
    if (!e || e.kind !== "spell") return 0;
    if (r.redirect === "copySpell") return e.playerId === seat && manaValue(e.name) >= 3 ? manaValue(e.name) : 0;
    return e.playerId === seat ? 0 : Math.max(0, ...comingAt(view, seat, known).filter((x) => x.entry.stackId === e.stackId).flatMap((x) => x.at).map(worth));
  }
  /* The mana of the cheapest instant in hand that would take something worth it now, 0 for none. */
  function removalWaiting(view) {
    const prey = preyOf(view), things = battlefield(view).filter((c) => c.controller !== seat && !isLand(c));
    const costs = zone(me(view), "Hand").map((c) => ({r: known(c.name)?.use, cost: manaValue(c.name)})).filter(({r, cost}) => r?.instant && r.cls === "removal" && Number.isFinite(cost) && r.damage !== "X"
      && things.some((c) => takesIt(r, c) && prey(c) >= floorOf(r))).map((x) => x.cost);
    return costs.length ? Math.min(...costs) : 0;
  }
  /* What a cast gives up beside its mana: the permanents it sacrifices, the cards it discards or exiles. */
  function spentOn(view, a) {
    const where = new Map(battlefield(view).map((c) => [c.cardId, c])), ids = (v) => (v === undefined || v === null ? [] : [].concat(v)), c = a.costChoice ?? {};
    return ids(c.sacrifice).reduce((n, id) => n + 0.5 * worth(where.get(id)), 0) + 0.5 * (ids(c.discard).length + ids(c.exile).length);
  }

  /* Damage equal to the power of the creature that just entered, its newest: at the best thing that dies to it, else at a player. */
  function struckBy(view, choice, prey) {
    const newest = creaturesOf(view, seat).reduce((top, c) => (!top || c.cardId > top.cardId ? c : top), null), n = Math.max(0, newest?.power ?? 0);
    const where = new Map(battlefield(view).map((c) => [c.cardId, c])), threats = threatsOf(view), hit = {damage: n, body: true, face: true};
    const best = (choice.options ?? []).map((o, i) => {
      const t = (o.targets ?? []).flat()[0], c = t?.kind === "object" ? where.get(t.id) : null, p = t?.kind === "player" ? view.players[t.id] : null;
      const v = p ? (p.playerId === seat ? 0 : p.life <= n ? 2 * W.lethal : 1 + 0.1 * Math.max(0, 1 + threats.over(p.playerId))) : c && c.controller !== seat && takesIt(hit, c) ? prey(c) : 0;
      return {index: o.index ?? i, v};
    }).reduce((top, o) => (o.v > (top?.v ?? 0) ? o : top), null);
    return best ? {indices: [best.index]} : null;
  }

  /* The answer to targets picked later: for a spell read as removal, where `laterAim` meant it; for any other hostile pick, the opposing
     things worth most, an indestructible one last. Null leaves it to L0. */
  function laterAnswer(view, choice, id) {
    const options = choice.options ?? [];
    const source = close && id.startsWith("trigger-targets:") ? known((view.stack ?? []).find((e) => e.stackId === Number(id.split(":")[1]))?.name)?.use ?? null : null;
    if (!options.length || !(source?.enters || source?.strikes || options.some((o) => o.hostile === true || choice.hostile === true))) return null;
    const where = new Map(battlefield(view).map((c) => [c.cardId, c])), prey = preyOf(view);
    const card = id.startsWith("choose-targets:") ? (view.players ?? []).flatMap((p) => Object.values(p.zones ?? {}).flatMap((z) => z.cards ?? [])).find((c) => c.cardId === Number(id.split(":")[1])) : null;
    /* A trigger of a permanent of its own, from `pilotRules` 10: what it does as it enters, or damage by the power of what just did. */
    if (source?.strikes) return struckBy(view, choice, prey);
    const r = source?.enters ?? known(card?.name)?.use ?? null, removal = r?.cls === "removal" ? r : null, x = card ? manaNow(view) - manaValue(card.name) : null;
    if (r && !r.cls) return null;
    if (r && !removal) return null;
    const later = removal ? laterAim(view, removal, x, prey) : null;
    const score = (o) => {
      const t = (o.targets ?? []).flat()[0];
      if (!t) return 0;
      if (t.kind === "player") return later?.player === t.id ? W.lethal * 2 : 0;
      const c = where.get(t.id);
      if (!c || c.controller === seat) return 0;
      if (later?.card?.cardId === c.cardId) return W.lethal * 2;
      return (removal ? takesIt(removal, c, x) : !has(c, "Indestructible")) ? 0.01 + prey(c) : 0;
    };
    const order = options.map((o, i) => ({index: o.index ?? i, v: score(o)})).filter((o) => o.v > 0).sort((a, b) => b.v - a.v || a.index - b.index);
    const min = choice.min ?? 1, max = choice.max ?? 1;
    if (order.length < Math.max(1, min) || choice.exclusiveBy !== undefined || choice.capped) return null;
    return {indices: order.slice(0, Math.max(min, Math.min(max, order.length))).map((o) => o.index)};
  }

  /* ---- Which spells, with the mana it has ---- */
  function castPlan(view, actions, scores = null, collect = null) {
    const self = me(view);
    const offers = actions.filter((a) => a.kind === "cast" && a.x === undefined && !a.convoke);
    if (!offers.length) return null;
    const behind = D.wipeBehind > 0 && offers.some((a) => isWipe(a.label)) ? boards(view).behind : 0;
    /* RESPONSE URGENCY (urgency.mjs): what an answer is worth against what is on the table, and what it costs its caster. */
    const U = without.has("urgency") ? 0 : URGENCY[setting] ?? 0, table = U > 0 ? threatsOnTable(view, {seat, facts: known}) : null;
    const mineWorth = table ? battlefield(view).filter((c) => c.controller === seat && !isLand(c)).reduce((n, c) => n + worth(c), 0) : 0;
    /* One offer per spell: the one aimed best (and, where urgency is read, the one that answers the most). */
    const bySpell = new Map(), threats = threatsOf(view), declined = new Set();
    const boardLinks = battlefield(view).filter((c) => c.controller === seat && isLink(known(c.name)?.flags)).length;
    for (const a of offers) {
      let aim = aimOf(view, a, threats);
      if ((a.targets ?? []).length && aim.on === 0) continue;
      const cost = manaValue(a.label) + (a.tax ?? 0);
      if (!Number.isFinite(cost)) continue;
      let gain = 0;
      if (table) {
        const wipe = hasFlag(known(a.label)?.flags, "K"), onPlayer = (a.targets ?? []).some((t) => t?.kind === "player");
        const over = close ? readOffer(a, known)?.over : undefined, falls = over === undefined ? null : takenOver(view, a, {over});
        if ((wipe || hostile(a)) && !onPlayer) {
          const taken = falls ? falls.map((c) => table.items.get(c.cardId)).filter(Boolean) : wipe ? [...table.items.values()] : (a.targets ?? []).map((t) => (t?.kind === "object" ? table.items.get(t.id) : null)).filter(Boolean);
          const removed = wipe && !falls ? table.total : taken.reduce((n, i) => n + i.urgency, 0);
          const net = netOf({removed, boardWorth: taken.filter((i) => !isLand(i.card)).reduce((n, i) => n + worth(i.card), 0), cost, collateral: falls ? falls.filter((c) => c.controller === seat).reduce((n, c) => n + worth(c), 0) : wipe ? mineWorth : 0});
          /* THE PROPORTION RULE: at Hard a wipe that is not worth what it costs is not cast, so one seed of a loop draws no wipe. A single
             answer that nets nothing is still cast: the mana is otherwise unused, and a pass there is a tempo lost (the bench measured it). */
          if (U >= 1 && wipe && net <= 0 && !behind) {declined.add(a.objectId); continue;}
          gain = Math.max(0, net);
          /* ...but it is filler: the body it kills adds nothing to the choice of target, so the answer that removes urgency is the one cast. */
          if (U >= 1 && net <= 0) aim = {on: aim.on, value: aim.press, press: aim.press};
        }
      }
      const key = W.aimed * aim.value + U * W.urgency * gain - (L ? spentOn(view, a) : 0) - (a.price ?? 0), prev = bySpell.get(a.objectId);
      /* ITS OWN CHAIN (chains.mjs): a cast that is an engine link is worth more than the mana it spends. */
      const chain = (without.has("chains") ? 0 : chainBonus({setting, flags: known(a.label)?.flags, boardLinks, deckLinks}))
        + (behind && isWipe(a.label) ? P.wipe * D.wipeBehind * (0.5 + 0.5 * behind) : 0) - (a.price ?? 0);
      if (!prev || key > prev.key) bySpell.set(a.objectId, {a, aim, cost, gain, key, chain});
    }
    /* Its commander is among the twelve it weighs, however many cost more. */
    const leading = (x) => (close && x.a.from === "command" ? 1 : 0);
    const spells = [...bySpell.values()].sort((x, y) => leading(y) - leading(x) || y.cost - x.cost || x.a.objectId - y.a.objectId).slice(0, 12).sort((x, y) => y.cost - x.cost || x.a.objectId - y.a.objectId);
    if (!spells.length) {
      /* Every spell it could cast it has judged not worth its cost: that is an answer (pass), not a question for L0. */
      if (declined.size && !scores && actions.filter((a) => a.kind === "cast").every((a) => declined.has(a.objectId))) return {declined: true};
      return null;
    }
    /* With the filters a cast paid for by hand goes through (`taps`, rules/hand-taps.mjs): each is one more mana, and on offer only once paid. */
    const sources = new Set([...actions.filter((a) => a.kind === "activate-mana" && !a.costChoice).map((a) => a.objectId), ...actions.flatMap((a) => a.taps ?? [])]).size;
    /* HARD LEAVES MANA UP for an instant answer, on its own turn, when the table holds a seed worth answering. */
    const holds = L ? L.hold === "worry" || (L.hold === "leader" && leaderOf(threats) !== null) : U >= 1;
    const worry = holds && !without.has("hold") && view.turnPlayerId === seat && MAIN.includes(view.phase) && view.turn > view.players.length * 2
      ? holdFor({hand: zone(self, "Hand"), facts: known, threats: L?.hold === "leader" ? {rows: [{signals: {}, score: 1}]} : threats,
        ...(L ? {answers: L.hold === "leader" ? (f) => f.use?.cls === "counter" : (f) => f.use?.cls === "counter" || f.use?.cls === "removal"} : {})}) : 0;
    /* ...AND FOR THE REMOVAL IT IS WAITING TO CAST (ladder.mjs `waits`): with something out there worth the card, its mana is not spent on
       anything smaller. */
    const waiting = L?.waits && !without.has("hold") && view.turnPlayerId === seat ? removalWaiting(view) : 0;
    /* What is on offer can be paid for, whatever its sources make (a Sol Ring is one source and two mana). */
    const have = Math.max(sources + (self.mana ?? []).reduce((n, m) => n + m.amount, 0), close ? Math.max(...spells.map((s) => s.cost)) : 0);
    /* A TURN IS NOT SPENT ON KEEPING MANA UP ALONE: with no spell it could cast beside what it keeps, it builds its board and answers later --
       unless something out there kills it next turn, or it is a counterspell kept for a seat clearly ahead, as the ladder has it. */
    const keeps = Math.max(worry, waiting), police = () => worry > 0 && leaderOf(threats) !== null && leaderOf(threats) !== seat && zone(self, "Hand").some((c) => known(c.name)?.use?.cls === "counter");
    const held = close && keeps > 0 && !police() && !spells.some((s) => s.cost <= have - keeps) && dangers(view).size === 0 ? 0 : keeps;
    const mana = have - held;
    /* Every set that fits, scored by the mana it spends and then by what its spells aim at. */
    const plans = [];
    for (let mask = 1; mask < 1 << spells.length; mask += 1) {
      const set = spells.filter((_, i) => mask & (1 << i));
      const spent = set.reduce((n, s) => n + s.cost, 0);
      /* Its commander comes before the mana it would keep up (B4). */
      const leads = L !== null && set.some((s) => s.a.from === "command");
      if (spent > mana + (leads ? held : 0)) continue;
      /* The largest first -- but a wipe before anything it would take. */
      const first = (behind ? set.find((s) => isWipe(s.a.label)) : null) ?? set[0];
      plans.push({value: spent + W.aimed * set.reduce((n, s) => n + s.aim.value, 0) + U * W.urgency * set.reduce((n, s) => n + s.gain, 0) + set.reduce((n, s) => n + s.chain, 0) + (leads ? L.commander : 0), first: (leads ? set.find((s) => s.a.from === "command") : first).a,
        why: `cast ${set.map((s) => s.a.label).join(", ")}: spends ${spent} of ${mana}${set.some((s) => s.gain > 0) ? `, answers a threat (net ${set.reduce((n, s) => n + s.gain, 0).toFixed(1)})` : ""}${behind && set.some((s) => isWipe(s.a.label)) ? ", clears a board well ahead of its own" : set.some((s) => s.chain > 0) ? ", toward its engine" : ""}`});
    }
    /* The largest spell of the plan is cast first; the same first spell is one choice, at its best plan's score. */
    const firsts = new Map();
    for (const p of plans) if (!firsts.has(p.first.objectId) || p.value > firsts.get(p.first.objectId).value) firsts.set(p.first.objectId, p);
    if (scores) {scores.push(...[...firsts.values()].map((p) => p.value)); return null;}
    if (collect) {collect.push(...firsts.values()); collect.held = held; return null;}
    /* What it keeps up for an instant leaves no spell it can afford: that is a pass, not a question for L0, which would cast it anyway. */
    if (!firsts.size) return held > 0 ? {declined: true} : null;
    const chosen = pick([...firsts.values()], setting, roll(view, `cast:${view.stackSize}:${spells.map((s) => s.a.objectId).join(",")}`), temperature);
    return chosen ? chosen.first : null;
  }

  /* ---- Which abilities it activates ---- */
  const costMana = (cost) => (String(cost || "").match(/\{([^}]+)\}/g) || []).reduce((n, t) => {const x = t.slice(1, -1); return n + (/^\d+$/.test(x) ? Number(x) : x === "X" ? 0 : 1);}, 0);
  const abilityOf = (action) => (known(action.label)?.activated ?? []).find((a) => a.id === action.abilityId) ?? null;
  /* It pays something -- a tap, mana, a sacrifice, counters, a card, life -- or it is never taken: a free ability is a loop. */
  const paysSomething = (ability) => (ability.cost ?? []).length > 0;
  const tokenWorth = (token) => (!token || token.predefined ? W.ability.treasure
    : (isCreature(token) ? power(token) * W.power + Math.max(0, token.toughness ?? 0) * W.toughness + (token.keywords ?? []).reduce((n, k) => n + (W.keyword[k] ?? 0), 0) : W.ability.treasure));
  /* How many: a number, or "the number of Goblins you control", counted on its own battlefield (a token is its name). */
  function countOf(view, count) {
    if (typeof count === "number") return count;
    const sel = count?.count;
    if (view && sel && (sel.controller === "you" || sel.controller === undefined)) {
      return battlefield(view).filter((c) => c.controller === seat && (!sel.subtypes || sel.subtypes.some((t) => (known(c.name)?.subtypes ?? []).includes(t) || c.name === t))
        && (!sel.types || sel.types.some((t) => (c.types ?? []).includes(t)))).length;
    }
    return 1;
  }
  /* What the card says it does, scored; a view of null is the quick pass's guess (one of each, any target worth 2). */
  function effectsWorth(view, ability, aim) {
    let v = 0;
    const foes = view ? opponents(view) : [];
    const self = view ? view.players[seat] : null;
    const enoughTokens = !!view && battlefield(view).filter((c) => c.controller === seat).length >= W.tokensUpTo;
    const enoughCards = !!self && ((self.zones?.Hand?.cards ?? []).length >= W.handUpTo || (self.zones?.Library?.count ?? Infinity) <= W.libraryLeast);
    for (const e of ability.effects ?? []) {
      const n = Math.max(0, countOf(view, e.count ?? 1)), half = e.condition ? 0.5 : 1;
      const amount = typeof e.amount === "number" ? e.amount : 1;
      if (e.effect === "draw") v += enoughCards ? 0 : W.ability.draw * n * half;
      else if (e.effect === "createToken") v += enoughTokens ? 0 : tokenWorth(e.token) * n * half;
      else if (e.effect === "chooseCard" && e.zone === "library") v += (e.to === "battlefield" ? W.ability.ramp : W.ability.tutor) * half;
      else if (e.effect === "proliferate") v += W.ability.proliferate * half;
      else if (e.effect === "putCounter") v += W.ability.counter * half;
      else if (e.effect === "scry" || e.effect === "surveil") v += W.ability.look * n * half;
      else if (e.effect === "gainLife") v += W.ability.life * amount * half;
      else if (e.effect === "discard") v -= W.ability.discard * n;
      else if (e.effect === "attach" && close) v += !view ? 2 : W.ability.attach + 0.1 * (aim?.value ?? 0);
      else if (e.effect === "destroy" || e.effect === "dealDamage" || e.effect === "loseLife") {
        if (aim && aim.value > 0) v += aim.value * half;
        else if (!view) v += 2 * half;
        else if (e.effect !== "destroy") v += half * foes.reduce((m, o) => Math.max(m, W.damage * Math.min(amount, o.life) / Math.max(1, o.life)), 0);
      }
    }
    return v;
  }
  /* What it costs: mana, tapping a creature, what it sacrifices (itself, or the permanents the offer names), counters,
     a card discarded, life. */
  function costWorth(view, ability, action) {
    const source = view ? battlefield(view).find((c) => c.cardId === action.objectId) : null;
    const where = view ? new Map(battlefield(view).map((c) => [c.cardId, c])) : new Map();
    let c = 0;
    for (const k of ability.cost ?? []) {
      if (k.atom === "mana") c += W.ability.mana * costMana(k.cost);
      else if (k.atom === "{T}") c += (source ? isCreature(source) : isCreature(known(action.label))) ? W.ability.tapCreature : 0;
      /* A Bauble is for nothing but the land it finds: half its worth is no more than what is left of it. */
      else if (k.atom === "sacrifice" && k.self) c += (source ? worth(source) : 2) * (close && !isCreature(known(action.label)) && (known(action.label)?.activated ?? []).length === 1 && !(known(action.label)?.makes ?? []).length ? 0.5 : 1);
      else if (k.atom === "sacrifice" && !action.costChoice) c += 2 * (k.count ?? 1);
      else if (k.atom === "removeCounters" || k.atom === "removeAnyCounter") c += W.ability.counterCost * (k.count ?? 1);
      else if (k.atom === "payLife") c += W.ability.lifeCost * (k.amount ?? 1);
      else if (k.atom === "exileFromGraveyard" || k.atom === "exile") c += W.ability.exile;
    }
    const choice = action.costChoice ?? {};
    /* One permanent or a set of them, as the offer names it. */
    const ids = (v) => (v === undefined || v === null ? [] : [].concat(v));
    for (const id of ids(choice.sacrifice)) if (id !== action.objectId) c += worth(where.get(id)) || 2;
    c += ids(choice.discard).length * W.ability.discard;
    c += ids(choice.returnToHand).length + (ids(choice.tapAll).length + ids(choice.tap).length + ids(choice.crew).length) * W.ability.tapOther;
    if (action.sacrificeLater) c += 2 * action.sacrificeLater;
    return c;
  }
  const abilityOffers = (actions) => actions.filter((a) => a.kind === "activate" && a.loyalty === undefined && a.x === undefined);
  /* The quick pass's question: might one of these be worth it? Read off the card alone, no view. */
  const promising = (actions) => abilityOffers(actions).some((a) => {
    const ability = abilityOf(a);
    return ability && paysSomething(ability) && effectsWorth(null, ability, null) - costWorth(null, ability, a) > W.activate;
  });
  function abilityPlan(view, actions) {
    if (!(view.turnPlayerId === seat && MAIN.includes(view.phase) && view.stackSize === 0)) return null;
    if (battlefield(view).length >= W.boardUpTo) return null;
    let best = null;
    const threats = threatsOf(view);
    for (const a of abilityOffers(actions)) {
      const ability = abilityOf(a);
      if (!ability || !paysSomething(ability)) continue;
      if (L && (givesUpCommander(view, a) || (ability.cost.some((k) => k.atom === "sacrifice" && k.self) && battlefield(view).some((c) => c.cardId === a.objectId && c.commander)))) continue;
      const aim = aimOf(view, a, threats);
      if ((a.targets ?? []).length && aim.on === 0) continue;
      /* Equipment goes on a creature that fights, once: not from one of its own to another and back. */
      if (close && ability.effects.some((e) => e.effect === "attach")) {
        const on = battlefield(view).find((c) => (c.attachments ?? []).includes(a.objectId)), to = battlefield(view).find((c) => c.cardId === (a.targets ?? []).flat()[0]?.id);
        if ((on && on.controller === seat) || !to || staysHome(to)) continue;
      }
      const value = effectsWorth(view, ability, aim) - costWorth(view, ability, a);
      if (value > W.activate && (!best || value > best.value)) best = {a, value};
    }
    return best ? best.a : null;
  }

  /* ---- Which creatures attack ---- */
  function attackPlan(view, choice, scores = null, collect = null) {
    const self = me(view);
    const mine = new Map(creaturesOf(view, seat).map((c) => [c.cardId, c]));
    const foes = opponents(view);
    const plans = [], canPair = pairing(view);
    if (mine.size * foes.reduce((n, o) => n + creaturesOf(view, o.playerId).length, 0) > MOST_PAIRS) return null;
    /* What every opponent could swing back with, at the creatures it would have untapped. */
    const swingBack = (lost, blockersLostOf, going) => {
      const goingIds = new Set(going.map((c) => c.cardId));
      const lostIds = new Set(lost.map((c) => c.cardId));
      const guards = [...mine.values()].filter((c) => !c.tapped && !lostIds.has(c.cardId) && (!goingIds.has(c.cardId) || has(c, "Vigilance")));
      const each = foes.map((o) => {
        const gone = new Set((blockersLostOf(o.playerId) ?? []).map((c) => c.cardId));
        const theirs = creaturesOf(view, o.playerId).filter((c) => !gone.has(c.cardId) && !staysHome(c) && power(c) > 0);
        return defend({canPair, attackers: theirs, blockers: guards, life: self.life, worth}).through;
      }).sort((a, b) => b - a);
      return (each[0] ?? 0) + W.others * each.slice(1).reduce((n, x) => n + x, 0);
    };
    const held = swingBack([], () => [], []);
    const threats = threatsOf(view);
    /* THE LADDER'S SAY (ladder.mjs): whether it sees a kill that is there, and, for a level that splits its attacks, whose turn it is. */
    const KILL = L && L.finish < 1 && chance(seed, seat, view.turn, "finish") >= L.finish ? 0 : W.lethal, PULL = L?.split ? 0 : W.threat;
    const whim = L?.split && foes.length ? foes[Math.floor(chance(seed, seat, view.turn, "whim") * foes.length)].playerId : null;
    /* Whom it leans toward (B5, B6), in worth for a whole life of damage: the seat clearly ahead, and one left open. */
    const ahead = D.leaderFocus > 0 ? leaderOf(threats) : null;
    const lean = new Map(foes.map((f) => [f.playerId, (ahead === f.playerId ? P.leader * D.leaderFocus : 0) + (D.openBoard > 0 ? P.open * D.openBoard * openRead(view, f.playerId, known) : 0) + (whim === f.playerId ? W.whim : 0)]));
    /* THE PLANESWALKERS IT WOULD GO AT (pressure.mjs), each with what taking all of its loyalty is worth: none without the dials. */
    const walkers = !(D.walkerPressure > 0 || D.ultimateWatch > 0) ? [] : [...new Set(choice.options.map((o) => o.planeswalkerId).filter((id) => id !== undefined))]
      .map((id) => battlefield(view).find((c) => c.cardId === id)).filter((c) => c && isWalker(c)).map((c) => {
        const w = walkerRead(view, c, known), on = watched(w, D.ultimateWatch);
        return {...w, watched: on, value: P.walker * D.walkerPressure * w.worth * (1 + W.threatAim * threats.over(c.controller)) + (on ? P.watch * D.ultimateWatch * pressing(w) : 0)};
      }).filter((w) => w.loyalty > 0 && w.value > 0).sort((a, b) => b.value - a.value || a.card.cardId - b.card.cardId).slice(0, 4);
    /* A grudge follows actual public damage, not low life by itself. Compare nonlethal damage on one table-wide
       scale, so an unprovoked weak seat is not always worth more than every other seat. Recent pressure already
       applied lowers that incentive; hits received raise it. The kill bonus and defensive losses still decide tactics. */
    const grudge = Math.max(0, Math.min(1, disposition?.grudge ?? 0));
    const referenceLife = Math.max(1, ...foes.map(p => p.life));
    const damageEffect = (amount, life) => Math.min(amount, life) / (grudge > 0 ? referenceLife : Math.max(1, life));
    const pressure = (id) => foes.length < 2 ? 0
      : Math.min(1, Math.max(0, view.pilotCombat?.taken?.[id] ?? 0) / 10) - Math.min(1, Math.max(0, view.pilotCombat?.dealt?.[id] ?? 0) / 10);
    /* ONE WHO HOLDS A GRUDGE HITS BACK (ROB-704, guidance 6.2), from `pilotRules` 8: at the weight above it never showed beside a level's
       own chance, so being hit changed nothing Sable did at Normal. A share of it by level, as of every dial -- and none while another
       seat is clearly ahead: who has to be stopped comes before who hit it. */
    if (L && rules >= GRUDGE_RULES && grudge > 0) {
      const first = leaderOf(threats);
      for (const f of foes) if (first === null || first === f.playerId) lean.set(f.playerId, lean.get(f.playerId) + P.grudge * grudge * PLAYED[setting].share * Math.max(0, pressure(f.playerId)));
    }
    /* Hard gives each creature its own defender (below); the creatures it holds home for the swing back are not in the attack. */
    const assign = setting === "hard" && !without.has("assign"), keepHome = new Set();
    /* A GROUP-HUG PERSONA (roster.mjs `groupHug`): damage to a seat that is not the table's top threat is worth that much less to it,
       so it hits what has to be stopped; a kill is worth what it was. */
    const hug = disposition?.groupHug ?? 0;
    const soft = (id) => (id === threats.top ? 1 : 1 - hug);
    /* THE RESERVE (reserve.mjs): the creatures held home for the swing back, by the difficulty's risk appetite; Easy keeps none
       beyond L1's own exposure terms. Not when the one opponent can be killed outright. */
    const risk = RISK[setting] === undefined || without.has("reserve") ? null : Math.max(0.05, Math.min(0.9, RISK[setting] + (disposition?.risk ?? 0)));
    if (risk !== null && foes.length) {
      const canAttack = new Set(choice.options.filter((o) => o.planeswalkerId === undefined).map((o) => o.cardId));
      const awake = [...mine.values()].filter((c) => !c.tapped);
      const guards = awake.filter((c) => staysHome(c) || power(c) <= 0 || has(c, "Vigilance"));
      const candidates = awake.filter((c) => canAttack.has(c.cardId) && power(c) > 0 && !staysHome(c) && !has(c, "Vigilance"));
      const sole = foes.length === 1 ? foes[0] : null;
      const wins = sole && defend({canPair, attackers: awake.filter((c) => canAttack.has(c.cardId) && power(c) > 0), blockers: creaturesOf(view, sole.playerId).filter((c) => !c.tapped), life: sole.life, worth}).through >= sole.life;
      if (!wins) {
        const theirsOf = (id) => creaturesOf(view, id).filter((c) => !staysHome(c) && power(c) > 0);
        for (const id of reserveFor({candidates, guards, foes: foes.map((f) => ({playerId: f.playerId, life: f.life})), myLife: self.life, theirs: theirsOf,
          blockersOf: (id2) => creaturesOf(view, id2).filter((c) => !c.tapped), threatOf: (id2) => threats.of(id2), through: (at, by) => absorb(at, by, mayBlock, canPair), pairs: canPair !== null, worth, risk})) keepHome.add(id);
      }
    }
    for (const p of foes) {
      const ready = choice.options.filter((o) => o.defenderId === p.playerId && o.planeswalkerId === undefined && power(mine.get(o.cardId)) > 0 && !keepHome.has(o.cardId))
        .map((o) => ({o, c: mine.get(o.cardId)}));
      if (!ready.length) continue;
      const walls = creaturesOf(view, p.playerId).filter((c) => !c.tapped);
      const score = (set) => {
        const going = set.map((r) => r.c);
        const out = defend({canPair, attackers: going, blockers: walls, life: p.life, worth});
        const lethal = going.length > 0 && out.through >= p.life;
        /* The damage, and the same damage again by the seat's threat (threat × effect): it goes where it does the most. */
        const effect = damageEffect(out.through, p.life);
        let value = W.damage * effect * soft(p.playerId) + PULL * threats.over(p.playerId) * effect + (lethal ? KILL : 0)
          + W.damage * grudge * effect * pressure(p.playerId) + lean.get(p.playerId) * effect
          + W.trade * (out.blockersLost.reduce((n, c) => n + worth(c), 0) - out.attackersLost.reduce((n, c) => n + worth(c), 0))
          - (going.length > 0 && !lethal && p.playerId !== threats.top ? hug * W.hugCost : 0);
        /* An attack that a wall stops, for no damage and no kill, is worth less than staying home. */
        if (close && going.length && !out.through && !out.blockersLost.length) value -= IDLE;
        if (!(lethal && foes.length === 1)) {
          const back = swingBack(out.attackersLost, (id) => (id === p.playerId ? out.blockersLost : []), going);
          value -= W.exposure * Math.max(0, back - held) / Math.max(1, self.life);
          if (back >= self.life && held < self.life) value -= W.crackback;
        }
        return {value, set, p, lethal, absurd: absurd(going, out), why: attackWhy(p, out, lethal, going.length)};
      };
      /* The plans, the most aggressive first: a tie goes to the attack, as L0 would make it. */
      /* Each no more than it can pay for (an attack tax, CR 508.1h; the record's `budget`): the strongest kept first. */
      const paid = (set) => (r) => withinBudget(choice, [...set, r].map((x) => x.o.index));
      const affordable = (set) => set.slice().sort((a, b) => power(b.c) - power(a.c) || a.o.index - b.o.index).reduce((kept, r) => (paid(kept)(r) ? [...kept, r] : kept), [])
        .sort((a, b) => a.o.index - b.o.index);
      const candidates = [ready, ready.filter((r) => !walls.some((b) => mayBlock(b, r.c) && fight(r.c, b).attackerDies && !fight(r.c, b).blockerDies))].map(affordable);
      /* Greedily, one creature at a time while the plan improves: on a board of a few creatures only. */
      if (ready.length <= 10) {
        let set = [], now = score(set).value;
        for (;;) {
          const next = ready.filter((r) => !set.includes(r) && paid(set)(r)).map((r) => ({r, v: score([...set, r]).value})).sort((a, b) => b.v - a.v)[0];
          if (!next || next.v <= now) break;
          set = [...set, next.r]; now = next.v;
        }
        candidates.push(set);
      }
      candidates.push([]);
      const seen = new Set();
      for (const set of candidates) {
        const key = set.map((r) => r.o.index).sort((a, b) => a - b).join(",");
        if (seen.has(key)) continue;
        seen.add(key);
        const plan = score(set);
        /* THE FLOOR (threat.mjs `absurd`): a plan whose every attacker dies for nothing is not a plan, at any setting. */
        if (!plan.absurd) plans.push(plan);
      }
    }
    /* AN ATTACK SPREAD OVER THE TABLE, scored as one: what it does to each seat, and the swing back counted once for all of it.
       `beyond` weighs what only the plans below ask: the loyalty it takes from a planeswalker (pressure.mjs), and that a seat killed
       swings back at nobody. */
    const wallsOf = new Map(foes.map((f) => [f.playerId, creaturesOf(view, f.playerId).filter((c) => !c.tapped)]));
    const evaluate = (set, beyond = false) => {
      const going = set.map((r) => r.c), lost = [], gone = new Map(), kills = [], hit = [];
      let value = 0, through = 0;
      for (const f of foes) {
        const here = set.filter((r) => r.o.defenderId === f.playerId);
        if (!here.length) continue;
        const aimed = new Map(here.filter((r) => r.o.planeswalkerId !== undefined).map((r) => [r.o.cardId, r.o.planeswalkerId]));
        const out = defend({canPair, attackers: here.map((r) => r.c), blockers: wallsOf.get(f.playerId), life: f.life, worth, toPlayer: (c) => !aimed.has(c.cardId)});
        const kill = out.through >= f.life, effect = damageEffect(out.through, f.life);
        value += W.damage * effect * soft(f.playerId) + PULL * threats.over(f.playerId) * effect + (kill ? KILL : 0)
          + W.damage * grudge * effect * pressure(f.playerId) + lean.get(f.playerId) * effect
          + W.trade * (out.blockersLost.reduce((n, c) => n + worth(c), 0) - out.attackersLost.reduce((n, c) => n + worth(c), 0))
          - (!kill && f.playerId !== threats.top && here.length > aimed.size ? hug * W.hugCost : 0);
        /* A seat that dies takes its planeswalkers with it: nothing more is owed for hitting one. */
        for (const w of walkers) {
          const loyalty = here.filter((r) => r.o.planeswalkerId === w.card.cardId).reduce((n, r) => n + (out.blocks.has(r.o.cardId) ? trampleOver(r.c, out.blocks.get(r.o.cardId)) : hits(r.c)), 0);
          if (!loyalty) continue;
          through += loyalty;
          const gets = Math.min(1, loyalty / Math.max(1, w.loyalty));
          if (!kill) value += w.value * gets;
          hit.push(`${Math.min(loyalty, w.loyalty)} of ${w.loyalty} loyalty off ${w.card.name}`);
        }
        lost.push(...out.attackersLost); gone.set(f.playerId, out.blockersLost); through += out.through; if (kill) kills.push(f.playerId);
      }
      const back = swingBack(lost, (id) => (beyond && kills.includes(id) ? creaturesOf(view, id) : gone.get(id) ?? []), going);
      value -= W.exposure * Math.max(0, back - held) / Math.max(1, self.life);
      if (back >= self.life && held < self.life) value -= W.crackback;
      return {value, lethal: kills.length > 0, kills, hit, absurd: absurd(going, {through, attackersLost: lost})};
    };
    const setKey = (list) => list.map((r) => r.o.index).sort((a, b) => a - b).join(",");
    /* HARD: A PREFERRED DEFENDER FOR EACH CREATURE (Rob, 2026-10-26: "they will compute a preferred target for each of the
       creatures they are going to declare to attack"). Where the plans above send every attacker at one seat, this one lets
       each creature choose the seat where it does the most (damage and the seat's threat, the trades it makes against that
       seat's blockers), one creature at a time while the whole plan improves, the swing back counted once for all of it. */
    if (assign && foes.length > 1) {
      const byCard = new Map();
      for (const o of choice.options) {
        const c = mine.get(o.cardId);
        if (o.planeswalkerId !== undefined || !c || power(c) <= 0 || !foes.some((f) => f.playerId === o.defenderId) || keepHome.has(o.cardId)) continue;
        if (!byCard.has(o.cardId)) byCard.set(o.cardId, []);
        byCard.get(o.cardId).push({o, c});
      }
      if (byCard.size > 0 && byCard.size <= 10) {
        let set = [], now = evaluate(set).value;
        for (;;) {
          let best = null;
          for (const [cardId, options] of byCard) {
            if (set.some((r) => r.o.cardId === cardId)) continue;
            for (const r of options) {
              if (!withinBudget(choice, [...set, r].map((x) => x.o.index))) continue;
              const v = evaluate([...set, r]).value;
              if (!best || v > best.v) best = {r, v};
            }
          }
          if (!best || best.v <= now) break;
          set = [...set, best.r]; now = best.v;
        }
        const joint = evaluate(set);
        if (set.length && !joint.absurd && !plans.some((pl) => setKey(pl.set) === setKey(set))) {
          const lead = set.reduce((top, r) => (power(r.c) > power(top.c) ? r : top));
          plans.push({value: joint.value, set, p: foes.find((f) => f.playerId === lead.o.defenderId), lethal: joint.lethal, absurd: false,
            why: `each creature at the seat where it does the most: ${[...new Set(set.map((r) => r.o.defenderId))].map((id) => `${set.filter((r) => r.o.defenderId === id).length} at seat ${id}`).join(", ")}${joint.lethal ? ", a kill" : ""}`});
        }
      }
    }
    /* Every attack a creature could make, by creature, and whether one more fits: once each, within the tax, within a planeswalker's cap. */
    const every = choice.options.map((o) => ({o, c: mine.get(o.cardId)})).filter((r) => r.c && power(r.c) > 0 && foes.some((f) => f.playerId === r.o.defenderId)
      && (r.o.planeswalkerId === undefined || walkers.some((w) => w.card.cardId === r.o.planeswalkerId)));
    const capKey = choice.capped?.by ?? "planeswalkerId";
    const fits = (set, r) => !set.some((x) => x.o.cardId === r.o.cardId) && withinBudget(choice, [...set, r].map((x) => x.o.index))
      && (choice.capped?.most?.[r.o[capKey]] === undefined || set.filter((x) => x.o[capKey] === r.o[capKey]).length < choice.capped.most[r.o[capKey]]);
    const lead = (set) => set.reduce((top, r) => (power(r.c) > power(top.c) ? r : top)).o.defenderId;
    const addJoint = (set, out, why) => {
      if (!set.length || out.absurd || plans.some((pl) => setKey(pl.set) === setKey(set))) return;
      plans.push({value: out.value, set, p: foes.find((f) => f.playerId === lead(set)), lethal: out.lethal, watched: set.some((r) => walkers.some((w) => w.watched && w.card.cardId === r.o.planeswalkerId)), absurd: false, why});
    };
    /* AT A PLANESWALKER (B1, B2): from its best attack so far, and from none, a creature at a time sent at a planeswalker while the whole
       plan improves; and from everything that could go at one, for blockers one attacker cannot get past, a creature at a time brought
       home. So a kill still beats it, and an attack that dies for nothing is still not a plan. A creature the reserve holds home goes only
       at one whose ultimate is close, and the swing back is still weighed. */
    if (walkers.length) {
      const close = new Set(walkers.filter((w) => w.watched).map((w) => w.card.cardId));
      const free = every.filter((r) => r.o.planeswalkerId !== undefined && (!keepHome.has(r.o.cardId) || close.has(r.o.planeswalkerId))).sort((a, b) => hits(b.c) - hits(a.c) || a.o.index - b.o.index);
      const pool = new Set([...new Set(free.map((r) => r.o.cardId))].slice(0, 10));
      const best = plans.reduce((top, pl) => (!top || pl.value > top.value ? pl : top), null);
      const force = walkers.slice(0, 2).map((w) => {
        let set = free.filter((r) => r.o.planeswalkerId === w.card.cardId && pool.has(r.o.cardId)).reduce((list, r) => (fits(list, r) ? [...list, r] : list), []);
        for (let now = evaluate(set).value; set.length > 1;) {
          const less = set.map((r) => {const rest = set.filter((x) => x !== r); return {rest, v: evaluate(rest).value};}).sort((a, b) => b.v - a.v)[0];
          if (less.v < now) break;
          set = less.rest; now = less.v;
        }
        return set;
      }).filter((set) => set.length > 1);
      for (const start of [...(best?.set.length ? [best.set] : []), [], ...force]) {
        let set = start, out = evaluate(set);
        for (;;) {
          let next = null;
          for (const r of free) {
            if (!pool.has(r.o.cardId) || set.includes(r)) continue;
            const without = set.filter((x) => x.o.cardId !== r.o.cardId);
            if (!fits(without, r)) continue;
            const tried = evaluate([...without, r]);
            if (!next || tried.value > next.out.value) next = {set: [...without, r], out: tried};
          }
          if (!next || next.out.value <= out.value) break;
          ({set, out} = next);
        }
        if (set.some((r) => r.o.planeswalkerId !== undefined)) addJoint(set, out, `${set.filter((r) => r.o.planeswalkerId !== undefined).length} at a planeswalker: ${out.hit.join(", ") || "blocked"}${out.lethal ? ", and a kill" : ""}`);
      }
    }
    /* FINISH WHAT CAN BE FINISHED (B7): the fewest attackers that kill each seat, strongest first, and with those left another seat too;
       those still left join where the plan improves. Only a plan that kills two seats or more: one kill is the plans above. */
    if (finishes && foes.length > (L ? 0 : 1)) {
      const at = every.filter((r) => r.o.planeswalkerId === undefined).sort((a, b) => hits(b.c) - hits(a.c) || a.o.index - b.o.index);
      const killing = (f, set) => {
        let mineAt = [];
        for (const r of at) {
          if (r.o.defenderId !== f.playerId || !fits([...set, ...mineAt], r)) continue;
          mineAt = [...mineAt, r];
          if (mineAt.reduce((n, x) => n + hits(x.c), 0) >= f.life && defend({canPair, attackers: mineAt.map((x) => x.c), blockers: wallsOf.get(f.playerId), life: f.life, worth}).through >= f.life) return mineAt;
        }
        return null;
      };
      const reachable = foes.filter((f) => killing(f, []));
      /* On the ladder one kill is reason enough to bring everything, the creatures kept home too. */
      if (L) for (const f of reachable) {const set = killing(f, []); addJoint(set, evaluate(set, true), `a kill at seat ${f.playerId}`);}
      const orders = reachable.length < 2 ? [] : reachable.flatMap((a) => reachable.filter((b) => b !== a).map((b) => [a, b, ...reachable.filter((c) => c !== a && c !== b)]));
      let most = null;
      for (const order of orders) {
        let set = [], dead = 0;
        for (const f of order) {const more = killing(f, set); if (more) {set = [...set, ...more]; dead += 1;}}
        if (dead < 2) continue;
        const out = evaluate(set, true);
        if (!most || out.value > most.out.value) most = {set, out};
      }
      if (most) {
        let {set, out} = most;
        for (const r of at.filter((x) => !keepHome.has(x.o.cardId)).slice(0, 60)) if (fits(set, r)) {const tried = evaluate([...set, r], true); if (tried.value > out.value) {set = [...set, r]; out = tried;}}
        addJoint(set, out, `a kill at seats ${out.kills.join(" and ")}`);
      }
    }
    /* EASY'S RANK (threat.mjs): its attacks go at the top of the rank and nowhere else, while there is an attack to make at
       that seat, unless another seat is lethal; its chance (pick, below) then draws among plans at that seat, and holding
       back. When the top seat offers no attack worth the name (walled, or out of reach), the rest of the table is open. */
    if (setting === "easy" && !L?.split && plans.some((pl) => pl.set.length && pl.p.playerId === threats.top)) {
      for (let i = plans.length - 1; i >= 0; i -= 1) if (plans[i].set.length && threats.over(plans[i].p.playerId) < 0 && !plans[i].lethal && !plans[i].watched) plans.splice(i, 1);
    }
    /* What the pilot's explanation (`explain`) reads: every plan it weighed, and the creatures the reserve kept home. */
    if (collect) {collect.push(...plans); collect.keepHome = [...keepHome].map((id) => mine.get(id)?.name).filter(Boolean); collect.risk = risk;}
    /* Every creature that could attack is held home for the swing back: that is an answer (attack with none, as the rules allow),
       not a decision to leave to L0, which would send them all. */
    if (!plans.length && keepHome.size) {
      if (scores || collect) return null;
      return {indices: meetRequirements(choice, [], null)};
    }
    if (!plans.length) return null;
    /* Holding back is one plan, however many opponents there are. */
    if (scores) {scores.push(...plans.filter((p, i) => p.set.length || plans.findIndex((q) => !q.set.length) === i).map((p) => p.value)); return null;}
    if (collect) return null;
    const chosen = pick(plans, setting, roll(view, `attack:${choice.id}`), temperature);
    return {indices: meetRequirements(choice, chosen.set.map((r) => r.o.index), chosen.p.playerId)};
  }
  /* One line on an attack plan: what gets through, what is killed, what is lost. */
  const attackWhy = (p, out, lethal, n) => (n === 0 ? "hold everything back"
    : `${n} at seat ${p.playerId}: ${lethal ? "a kill" : `${Math.round(out.through)} through`}${out.blockersLost.length ? `, kills ${out.blockersLost.length} blocker${out.blockersLost.length > 1 ? "s" : ""}` : ""}${out.attackersLost.length ? `, loses ${out.attackersLost.length}` : ""}`);

  /* ---- Which creatures block ---- */
  /* A trampler is stopped by all the toughness in its way: with the blocks so far leaving this seat dead, whoever is left joins in where
     another blocker takes the most off, if that saves it. */
  function gang(out, attackers, blockers, life, offered, choice) {
    const blocks = new Map(out.blocks), used = new Set([...blocks.values()].flat().map((b) => b.cardId));
    const most = (a) => (choice.capped?.by === "attackerId" ? choice.capped.most?.[a.cardId] ?? Infinity : Infinity);
    const left = (a, list) => (list.length < (has(a, "Menace") ? 2 : 1) ? hits(a) : trampleOver(a, list));
    const at = (a) => [blocks.get(a.cardId) ?? []].flat();
    const through = () => attackers.reduce((n, a) => n + left(a, at(a)), 0);
    while (through() >= life) {
      let best = null;
      for (const b of blockers) if (!used.has(b.cardId)) for (const a of attackers) {
        if (!offered(b, a) || at(a).length >= most(a)) continue;
        const cut = left(a, at(a)) - left(a, [...at(a), b]);
        if (cut > 0 && (!best || cut > best.cut)) best = {a, b, cut};
      }
      if (!best) return;
      const list = [...at(best.a), best.b];
      blocks.set(best.a.cardId, list.length > 1 ? list : best.b); used.add(best.b.cardId);
    }
    out.blocks = blocks;
  }
  function blockPlan(view, choice) {
    const self = me(view);
    const onBoard = new Map(battlefield(view).map((c) => [c.cardId, c]));
    const attacks = (view.combat?.attacks ?? []).filter((a) => a.defender === seat);
    const attackers = attacks.map((a) => onBoard.get(a.attacker)).filter(Boolean);
    const atMe = new Set(attacks.filter((a) => a.planeswalker === undefined).map((a) => a.attacker));
    const blockers = [...new Set(choice.options.map((o) => o.cardId))].map((id) => onBoard.get(id)).filter(Boolean);
    if (attackers.length * blockers.length > MOST_PAIRS) return null;
    const allowed = new Map(choice.options.map((o) => [`${o.cardId}:${o.attackerId}`, o.index]));
    /* One blocker each, two for a creature with menace (CR 702.111b), unless only one may block it (`capped`). */
    const offered = (b, a) => allowed.has(`${b.cardId}:${a.cardId}`);
    const canBlock = (b, a) => !has(a, "Menace") && offered(b, a);
    const single = (a) => choice.capped?.by === "attackerId" && choice.capped.most?.[a.cardId] < 2;
    const canPair = pairing(view) ? (b, a) => has(a, "Menace") && offered(b, a) && !single(a) : null;
    /* A level that misses blocks (ladder.mjs `block`) takes the damage, when it can afford to: no more than half its life. */
    if (L && L.block < 1 && !(choice.min > 0) && !(choice.requires ?? []).length && chance(seed, seat, view.turn, "block") >= L.block
      && 2 * attackers.filter((a) => atMe.has(a.cardId)).reduce((n, a) => n + hits(a), 0) <= self.life) return {indices: []};
    /* A creature that holds something exiled gives it back as it dies. */
    const cost = (c) => worth(c) + (close && known(c.name)?.use?.enters?.until ? RETURNS : 0);
    const out = defend({attackers, blockers, life: self.life, canBlock, canPair, worth: cost, toPlayer: (a) => atMe.has(a.cardId)});
    if (close && out.through >= self.life) gang(out, attackers.filter((a) => atMe.has(a.cardId)), blockers, self.life, offered, choice);
    const indices = [...out.blocks].flatMap(([attackerId, b]) => [b].flat().map((one) => allowed.get(`${one.cardId}:${attackerId}`)));
    /* Kept, in order, to what it can pay to block with (a block tax, Archangel of Tithes; CR 509.1d). */
    const paid = keptWithin(choice, indices.slice(0, Math.max(choice.min ?? 0, Math.min(choice.max ?? indices.length, indices.length))));
    /* Half of a pair it could not pay for is no block at all. */
    const at = (i) => choice.options.find((o) => o.index === i).attackerId, kept = paid.filter((i) => !Array.isArray(out.blocks.get(at(i))) || paid.filter((j) => at(j) === at(i)).length > 1);
    /* And what the record requires ("must be blocked if able", CR 509.1c): those blocks added to its plan. */
    return {indices: Array.isArray(choice.requires) && choice.requires.length ? meetRequirements(choice, kept) : kept};
  }

  /* ---- Whether to keep the opening hand ---- */
  /* The opening hand's odds: the chance of its third land by its third turn, and the odds it keeps at (`W.keep`, lower at Hard for a
     hand with a link). Null where the hand is not its to judge: past two mulligans, or a deck it cannot read. */
  function keepEval(view, choice) {
    const self = me(view);
    const taken = Number(String(choice.id).split(":")[2] ?? 0);
    const facts = deck.map((name) => known(name));
    if (taken >= 2 || !deck.length || facts.some((f) => !f)) return null;
    const hand = zone(self, "Hand"), lands = hand.filter(isLand).length;
    const size = self.zones?.Library?.count ?? 0;
    const left = Math.max(0, facts.filter((f) => isLand(f)).length - lands);
    const draws = view.turnPlayerId === seat ? 2 : 3;
    const third = atLeast(size, Math.min(left, size), Math.min(draws, size), 3 - lands);
    const need = W.keep - keepEdge({setting, handFlags: hand.map((c) => known(c.name)?.flags), lands});
    return {third, need, lands, keep: lands <= 5 && third >= need, offered: (choice.options ?? []).map((o, i) => o.index ?? i)};
  }
  function keepOrNot(view, choice) {
    const e = keepEval(view, choice);
    return e ? {indices: [e.offered[e.keep ? 0 : 1] ?? e.offered[0]]} : null;
  }

  return {
    id: SCORED_PILOT_ID,
    seat,
    setting,
    /** The persona's overrides this pilot plays with (roster.mjs `dispositionFor`), or null for the plain difficulty. */
    disposition,
    /* Its quick pass is L0's, unless, in its own main phase with the stack empty, an ability on offer might be worth it. */
    passes(actions, stackSize, when = {}) {
      if (!floor.passes(actions, stackSize)) return false;
      return !(on.has("ability") && stackSize === 0 && when.ownTurn && MAIN.includes(when.phase) && promising(actions));
    },

    choose(view, offered) {
      me(view);
      if (!Array.isArray(offered) || offered.length === 0) throw new Error("There are no legal actions to choose from");
      if (rules >= WIPE_RULES) offered = spared(view, offered);
      /* ON THE LADDER, anything but its own main phase with the stack empty is a moment to answer in or to pass; and in that phase only the
         casts whose window it is, that do something, are plans (windows.mjs). */
      if (L && !(inOwnMain(view, seat) && view.stackSize === 0)) return respond(view, offered);
      /* Mana floating is a spell it is paying for by hand (rules/hand-taps.mjs), not one it has cast: it goes on. */
      const paying = (view.pilotRules ?? 0) >= 3 && (me(view).mana ?? []).some((m) => m.amount > 0);
      const done = L && L.oneSpell > 0 && !paying && battlefield(view).some((c) => c.controller === seat && isLand(c) && c.tapped) && chance(seed, seat, view.turn, "one-spell") < L.oneSpell;
      const allowed = L ? sensible(view, done ? offered.filter((a) => a.kind !== "cast" || a.from === "command") : offered) : offered;
      const actions = withoutKept(view, allowed);
      /* A land, and a planeswalker's ability, first, as L0 plays them; then the spells it plans; the rest is L0's. */
      if (actions.some((a) => a.kind === "play-land")) return floor.choose(view, actions);
      if (actions.some((a) => a.kind === "activate" && a.loyalty !== undefined)) {
        const l0 = floor.choose(view, actions);
        if (l0.kind === "activate") return l0;
      }
      const wipes = xWipe(view, allowed);
      if (wipes) return wipes;
      /* A ritual that pays for a spell is cast before the spell it pays for. */
      const ritual = L ? actions.find((a) => a.kind === "cast" && readOffer(a, known)?.cls === "ritual") : null;
      if (ritual) return ritual;
      const cast = on.has("cast") ? castPlan(view, actions) : null;
      /* It judged every spell not worth its cost: an ability worth taking, else pass -- never L0's most expensive spell. */
      if (cast?.declined) return (on.has("ability") ? abilityPlan(view, actions) : null) ?? actions.find((a) => a.kind === "pass") ?? floor.choose(view, actions);
      const planned = cast ?? (on.has("ability") ? abilityPlan(view, actions) : null);
      /* What L0 is left with: on the ladder, no mana for a spell that is waiting for its window. Every cast on offer taps for itself. */
      return planned ?? floor.choose(view, L ? actions.filter((a) => a.kind !== "activate-mana") : actions);
    },

    /**
     * THE PRESSURE A DECISION APPLIED (pressure.mjs), for the game's record: what was offered (`{choice}` with the answer given, or
     * `{action}` with the action taken), read again from the same view. One entry per target, `{kind, target, cardId, card, why}`, in
     * public facts only; none where no dial of this persona's had a say. Pure.
     */
    pressureOf(view, {choice = null, answer = null, action = null}) {
      if (!D.any) return [];
      const out = [], say = (kind, target, card, why) => out.push({kind, target, cardId: card?.cardId ?? null, card: card?.name ?? null, why});
      const threats = threatsOf(view), leader = D.leaderFocus > 0 ? leaderOf(threats) : null;
      const where = new Map(battlefield(view).map((c) => [c.cardId, c]));
      const turnsAway = (w) => (w.turns <= 1 ? "next turn" : `${w.turns} turns away`);
      const picked = choice ? (answer?.indices ?? []).map((i) => (choice.options ?? []).find((o, at) => (o.index ?? at) === i)).filter(Boolean) : [];
      if (choice && String(choice.id ?? "").startsWith("declare-attackers:")) {
        for (const id of [...new Set(picked.map((o) => o.planeswalkerId).filter((x) => x !== undefined))]) {
          const card = where.get(id), w = walkerRead(view, card, known), n = picked.filter((o) => o.planeswalkerId === id).length;
          const on = watched(w, D.ultimateWatch);
          say(on ? "ultimateWatch" : "walkerAttack", card.controller, card, `${n} at ${card.name}, loyalty ${w.loyalty}${on ? `: its ultimate at ${w.ultimate} is ${turnsAway(w)}` : ""}`);
        }
        for (const id of [...new Set(picked.filter((o) => o.planeswalkerId === undefined).map((o) => o.defenderId))]) {
          const n = picked.filter((o) => o.defenderId === id && o.planeswalkerId === undefined).length;
          const open = D.openBoard > 0 ? openRead(view, id, known) : 0;
          if (open > 0) say("openBoard", id, null, `${n} at seat ${id}: ${open >= 1 ? "nobody untapped to block" : "tapped out with an engine out"}`);
          if (leader === id) say("leaderFocus", id, null, `${n} at seat ${id}, clearly ahead of the table`);
        }
        return out;
      }
      const took = action ? [action] : choice && String(choice.id ?? "").startsWith("trigger-targets:") ? picked : [];
      for (const a of took) {
        const what = action?.label ?? null;
        if (a.kind === "cast" && isWipe(a.label) && D.wipeBehind > 0) {
          const b = boards(view);
          if (b.behind > 0) say("wipeBehind", b.top, null, `${a.label}: seat ${b.top}'s board is well ahead of its own`);
          continue;
        }
        if (a.hostile !== true) continue;
        for (const t of (a.targets ?? []).flat()) {
          if (t?.kind === "player" || t?.id === undefined) continue;
          const card = where.get(t.id), by = what ? `${what} at` : "a trigger at";
          const spell = card ? null : (view.stack ?? []).find((e) => e.kind === "spell" && e.name && e.playerId !== seat && (e.cardId === t.id || e.stackId === t.id));
          if (spell && D.engineFocus > 0) {say("engineRemoval", spell.playerId, spell, `${by} ${spell.name} on the stack`); continue;}
          if (!card || card.controller === seat) continue;
          const w = isWalker(card) ? walkerRead(view, card, known) : null;
          if (w && watched(w, D.ultimateWatch)) say("ultimateWatch", card.controller, card, `${by} ${card.name}, loyalty ${w.loyalty}: its ultimate at ${w.ultimate} is ${turnsAway(w)}`);
          else if ((D.engineFocus > 0 || reads(view)) && engineRead(view, card, known) > 0) say("engineRemoval", card.controller, card, `${by} ${card.name}, ${card.commander ? "a commander that has paid off" : "an engine"}`);
          else if (leader === card.controller) say("leaderFocus", card.controller, card, `${by} ${card.name}: its seat is clearly ahead`);
        }
      }
      return out;
    },

    /** WHAT THIS DECISION WAS, for the game's record and the calibration (behavior.mjs): read again from the same view. Pure. */
    behaviorOf(view, what) {return noticed(view, seat, what, known, {worth, fight, defend: (w) => defend({canPair: pairing(view), ...w}), aim: whyOf});},

    /** How close its two best plans are -- the best's score less the second's, Infinity with fewer than two -- for the
        spells it would cast (`{actions}`) or an attack (`{choice}`): where a seat that may ask a model (the LLM seat, AI-2)
        finds its close calls. */
    margin(view, offer = {}) {
      me(view);
      const scores = [];
      if (offer.actions && on.has("cast")) castPlan(view, withoutKept(view, offer.actions), scores);
      else if (offer.choice && String(offer.choice.id ?? "").startsWith("declare-attackers:") && on.has("attack")) attackPlan(view, offer.choice, scores);
      const sorted = scores.sort((a, b) => b - a);
      return sorted.length < 2 ? Infinity : sorted[0] - sorted[1];
    },

    /**
     * WHAT THE FORMULAS WORKED OUT, for the Veteran's model to read (agent-pilot.mjs; cloud/ai.mjs): the table's threats, the most
     * urgent things on the table, the creatures kept home, and the top plans as indices of the decision's options, each with its value
     * and a line on why. `offer` is {actions} for a priority decision (an option each, in order) or {choice} for a question. Pure.
     */
    explain(view, offer = {}) {
      me(view);
      const threats = threatsOf(view), table = threatsOnTable(view, {seat, facts: known});
      const out = {
        threats: threats.rows.map((r) => ({playerId: r.playerId, score: r.score, signals: r.signals, life: view.players[r.playerId]?.life})).sort((a, b) => b.score - a.score),
        top: threats.top,
        urgency: [...table.items.values()].sort((a, b) => b.urgency - a.urgency).slice(0, 6).map((i) => ({playerId: i.controller, card: i.card.name, urgency: i.urgency})),
        stack: table.stack,
        alternatives: [],
      };
      const top = (list) => list.sort((a, b) => b.value - a.value).slice(0, 4);
      if (offer.actions && on.has("cast")) {
        const collected = [];
        castPlan(view, withoutKept(view, offer.actions), null, collected);
        out.alternatives = top(collected.map((p) => ({indices: [offer.actions.indexOf(p.first)], value: p.value, why: p.why}))).filter((a) => a.indices[0] >= 0);
        const pass = offer.actions.findIndex((a) => a.kind === "pass");
        if (pass >= 0) out.alternatives.push({indices: [pass], value: 0, why: collected.held ? `pass, keeping ${collected.held} mana up for an instant` : "pass"});
        if (collected.held) out.held = collected.held;
      } else if (offer.choice && String(offer.choice.id ?? "").startsWith("mulligan:") && on.has("keep")) {
        const e = keepEval(view, offer.choice);
        if (e && e.offered.length >= 2) {
          out.alternatives = [{indices: [e.offered[0]], value: e.third, why: `keep: ${Math.round(100 * e.third)}% to have a third land by turn three, ${e.lands} lands in hand`},
            {indices: [e.offered[1]], value: e.need, why: `mulligan: this hand keeps at ${Math.round(100 * e.need)}% or better`}];
          out.close = Math.abs(e.third - e.need);
        }
      } else if (offer.choice && String(offer.choice.id ?? "").startsWith("declare-attackers:") && on.has("attack")) {
        const collected = [];
        attackPlan(view, offer.choice, null, collected);
        const seen = new Set();
        out.alternatives = top(collected.map((p) => ({indices: meetRequirements(offer.choice, p.set.map((r) => r.o.index), p.p?.playerId ?? null), value: p.value, why: p.why})))
          .filter((a) => {const k = a.indices.join(","); if (seen.has(k)) return false; seen.add(k); return true;});
        if (collected.keepHome?.length) {out.reserve = {holdHome: collected.keepHome, risk: collected.risk};}
      }
      return out;
    },

    answer(view, choice) {
      me(view);
      const id = String(choice.id ?? "");
      /* A spell's targets picked after it is cast, and a trigger's: what it takes that is worth most, never what it cannot touch. */
      if (L && (id.startsWith("choose-targets:") || id.startsWith("trigger-targets:"))) {
        const aimed = laterAnswer(view, choice, id);
        if (aimed) return aimed;
      }
      /* What it sacrifices when it must: the least of its things, a token before a card and a land after a small creature, its commander
         last of all; and what it keeps when the rest is sacrificed: the most of them, its commander first. */
      const gives = id.startsWith("sacrifice:") || id.startsWith("unless-sacrifice:"), keeps = id.startsWith("sacrifice-keep:");
      if (L && (gives || keeps) && !choice.budget && choice.exclusiveBy === undefined && !choice.capped && (choice.options ?? []).every((o) => o.cardId !== undefined)) {
        const where = new Map(battlefield(view).map((c) => [c.cardId, c]));
        const least = (o) => {const c = where.get(o.cardId); return (isLand(c) ? 3 : worth(c)) - (o.token ? 1.5 : 0) + (c?.commander ? 1000 : 0);};
        const order = choice.options.map((o, i) => ({index: o.index ?? i, v: least(o)})).sort((a, b) => (keeps ? b.v - a.v : a.v - b.v) || a.index - b.index);
        return {indices: order.slice(0, keeps ? choice.max ?? order.length : choice.min ?? 0).map((o) => o.index)};
      }
      /* A trigger's target, where its pressure has something to say of one it may take: that one. The rest is L0's. */
      if (D.any && id.startsWith("trigger-targets:")) {
        const threats = threatsOf(view);
        const best = (choice.options ?? []).map((o) => ({o, press: aimOf(view, o, threats).press})).reduce((top, x) => (x.press > (top?.press ?? 0) ? x : top), null);
        if (best) return {indices: [best.o.index]};
      }
      const scored = id.startsWith("mulligan:") && on.has("keep") ? keepOrNot(view, choice)
        : id.startsWith("declare-attackers:") && on.has("attack") ? attackPlan(view, choice)
        : id.startsWith("declare-blockers:") && on.has("block") ? blockPlan(view, choice)
        : null;
      const said = scored ?? floor.answer(view, choice);
      /* A hand that can cast nothing off its own lands is not kept (guidance 4.7), but by Easy; after two mulligans it is. */
      if (rules >= WIPE_RULES && setting !== "easy" && id.startsWith("mulligan:") && Number(id.split(":")[2] ?? 0) < 2 && (choice.options ?? []).length > 1) {
        const [keep, back] = choice.options.map((o, i) => o.index ?? i);
        if (said.indices?.[0] === keep && !castsSomething(zone(me(view), "Hand"), known, {...HAND[setting], commander: zone(me(view), "Command")})) return {indices: [back]};
      }
      return said;
    },
  };
}
