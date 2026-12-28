/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE DIFFICULTY LADDER: WHAT EACH LEVEL DOES THAT CAN BE COUNTED (Linear ROB-693; Rob's instructions of 2026-12-24, B5).
 *
 * "The difficulty Rob selects changes how hard the game is. Today Hard is not measurably harder than Normal." So each level's numbers for
 * what a table can count are here, in one place, and tools/pressure-calibration.mjs counts them. The rule under all of it: an Easy seat
 * makes plausible mistakes, the wrong target or a slow line; no seat at any level makes a play no person would make (windows.mjs).
 *
 *   floor       the least a removal spell's target is worth, in worth (scored-pilot.mjs), before it is spent on; `cheap` of it for a spell
 *               that only takes small things (damage, -X/-X)
 *   ownTurn     how often removal goes off in its own main phase when it could have waited: a slow line, never a dead one
 *   waits       whether cards and tokens at instant speed wait for the end of the turn before its own
 *   save        the least a permanent of its own is worth before protection is spent on it
 *   counter     the least a spell is worth stopping before it is countered (counters.mjs, 0 to 1), and how often one short of the top is
 *   hold        when it leaves mana up on its own turn: "never"; "leader", with a counterspell in hand and a seat clearly ahead; or
 *               "worry", for any instant answer when the table holds something worth answering (urgency.mjs, holdFor)
 *   commander   what casting its commander adds to a plan, in mana spent
 *   oneSpell    how often, a turn, it plays one spell and does not see that it could pay for another; its commander it always sees
 *   finish      how often it sees that an attack would kill a seat; what it sees it takes, whatever it was keeping home
 *   temperature how far below the best a plan may score and still be the one it picks (scored-pilot.mjs `pick`); 0 always takes the best
 *   block       how often it sees a good block when the attack would not kill it; one that would is always met
 *   split       true: whom it attacks is a fresh whim each turn, not the table's threat read
 *   topAim      what an answer is worth more, in worth, at the seat its threat read puts first
 *   lean        the least of each pressure dial it plays with, whatever its persona (pressure.mjs)
 */
export const LADDER = Object.freeze({
  easy: Object.freeze({floor: 2.5, ownTurn: 1, waits: false, save: 2, counter: null, hold: "never", commander: 3, oneSpell: 0.6, finish: 0.5, temperature: 5, block: 0.4, split: true, lean: Object.freeze({})}),
  normal: Object.freeze({floor: 4, ownTurn: 0.25, waits: false, save: 3, counter: Object.freeze({least: 1, often: 1}), hold: "leader", commander: 8, oneSpell: 0.25, finish: 1, temperature: 2, block: 0.75, split: false, topAim: 6, lean: Object.freeze({})}),
  hard: Object.freeze({floor: 5, ownTurn: 0, waits: true, save: 3.5, counter: Object.freeze({least: 0.5, often: 0.65}), hold: "worry", commander: 12, oneSpell: 0, finish: 1, temperature: 0, block: 1, split: false, lean: Object.freeze({leaderFocus: 0.8, engineFocus: 0.4})}),
});
export const CHEAP = 0.6;

/* EASY, GENTLER (ROB-704; Rob's ranges of 2026-12-26: his deck wins 45 to 65% at Easy), from `pilotRules` 9. Over 120 seeded games a deck
   against his salty, friendly and normal AI decks, Purphoros won 42.9% and Teysa 43.3%. The same three mistakes, each made more often: a
   second spell it could have paid for, a good block, a kill it did not see. One that would kill it is still always blocked. */
export const EASY_RULES = 9;
export const EASIER = Object.freeze({oneSpell: 0.85, block: 0.25, finish: 0.35});

/* A PERSONA AT EACH LEVEL (ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 6.1), from `pilotRules` 6. `lean` raised every seat at Hard to
   Dane's own 0.8 at the leader, so Vera, Rook and Dane played alike. Now the level plays a share of a persona's dials, and only Hard sets a
   floor, low enough that whoever a persona is known for still is: the order between two personas is the same at every level. */
export const PERSONA_RULES = 6;
export const PLAYED = Object.freeze({
  easy: Object.freeze({share: 0.5, floor: Object.freeze({})}),
  normal: Object.freeze({share: 0.8, floor: Object.freeze({})}),
  hard: Object.freeze({share: 1, floor: Object.freeze({leaderFocus: 0.5, engineFocus: 0.3})}),
});
/** The dials a seat plays with, from its persona's (`dials`, pressure.mjs dialsOf). Which ultimates it watches for at all is who it is, not
    how well it plays: a share never takes `ultimateWatch` under the line between them (`strong`). */
export function playedDials(dials, setting, strong = 0, rules = 0) {
  const {share, floor: least} = PLAYED[setting], floor = setting === "hard" && rules >= WALKER_RULES ? {...least, ...WALKERS} : least, out = {...dials, any: false};
  for (const k of Object.keys(dials)) {
    if (k === "any") continue;
    out[k] = Math.max(dials[k] * share, floor[k] ?? 0);
    if (k === "ultimateWatch" && dials[k] >= strong) out[k] = Math.max(out[k], strong);
    if (out[k] > 0) out.any = true;
  }
  return out;
}
/* PLANESWALKERS AT HARD (ROB-704, guidance 6.3), from `pilotRules` 8: with a planeswalker deck at the table Hard went at walkers less than
   Normal did, and half of those close to an ultimate got there. Every Hard seat sees one coming, short of what the personas known for it do. */
export const WALKER_RULES = 8;
/* And a grudge that shows (scored-pilot.mjs, the attack), from the same rules. */
export const GRUDGE_RULES = 8;
/* WHAT THE PLAYTESTS OF DECEMBER 28 SHOWED (ROB-732), from `pilotRules` 10: a card read more closely (windows.mjs, `now`), a double-faced card
   known by its front, a commander and a board that come before mana kept up for later, and a trampler met by all it takes. */
export const PLAYTEST_RULES = 10;
/* THE ANSWER IS KEPT FROM ANYTHING SMALLER TOO (ROB-741), from `pilotRules` 11. `waits` keeps an instant removal's mana from anything smaller
   than what it waits for, but not the card itself, which its own main phase let go at a blocker in the way. From 10 a seat builds its board
   rather than hold mana alone, so it came to that main phase with its answer in hand far more often, and shot the blocker. */
export const KEPT_RULES = 11;
const WALKERS = Object.freeze({walkerPressure: 0.6, ultimateWatch: 0.6});
/** From this much `leaderFocus` as played, a seat polices the table: its counterspells are the leader's, short of what ends the game. */
export const POLICES = 0.6;
