/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A WIPE THAT PAYS THE PLAYER IT IS AIMED AT, AND A HAND THAT CASTS NOTHING (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.6 and
 * 4.7, case 8). A seat wiped a board with a death drain, a doubler and a Treasure maker, and lost to what the deaths paid. Here the payout is
 * counted off the cards; Normal and Hard keep that wipe and go for what pays; a seat that dies next turn may still take the chance, but not
 * when the payout kills it or wins that player the game (Rob, December 26, 2026). A card is kept for the better target (4.4). And no hand is kept that can cast none of its spells.
 */
import assert from "node:assert/strict";
import {deathFacts, payoutTo, dyingTo, wipePays, castsSomething, HAND, WIPE_RULES} from "../game/engine/pilots/deaths.mjs";
import {seatPilot, PILOT_RULES} from "../game/room/room.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {calibrationGame} from "../tools/pressure-calibration.mjs";
import {table, moment, cast, on, mana, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const seen = (t, when = {}) => ({...moment(t, when), pilotRules: PILOT_RULES, pilotDeeds: {did: {}, gained: {}}, pilotGoing: []});
const pilot = (level, rules = PILOT_RULES, persona = "dane") => seatPilot({seat: 0, cards, level, persona, seed: "s", ladder: true, rules});
const worth = (c) => (c.power ?? 0) + (c.toughness ?? 0) / 2, use = (name) => cards(name).use;
/* The board of that game: a drain, a doubler, a Treasure maker and bodies, all seat 3's. */
const board = (bodies = 3, lives = [40, 40, 40, 40]) => {
  const t = table({lives}), drain = t.real(3, "Zulaport Cutthroat"), again = t.real(3, "Teysa Karlov"), rich = t.real(3, "Pitiless Plunderer");
  const rest = Array.from({length: bodies}, () => t.creature(3, 1, 1, [], {token: true}));
  return {t, drain, again, rich, rest};
};

/* ---- What the cards say ---- */
{
  const of = (name) => deathFacts(tableDefinition(name));
  eq([of("Zulaport Cutthroat").deaths[0].drain, of("Blood Artist").deaths[0].aimed, of("Pitiless Plunderer").deaths[0].treasure, of("Teysa Karlov")], [1, 1, 1, {deathsAgain: true}], "a drain of each, a drain of one, a Treasure, and once more");
  eq([of("Mirkwood Bats"), of("Forest")], [{}, {}], "nothing for a card that is paid by something else");
}

/* ---- What the deaths pay ---- */
{
  const {t, drain, again, rich} = board(), v = seen(t), pays = (id, dying = dyingTo(v, use("Wrath of God"))) => payoutTo(v, id, dying, cards);
  eq(pays(3), {drain: 12, aimed: 0, gain: 12, treasure: 10, cards: 0, from: [drain, rich, again]}, "six die, each counted twice; the Treasure maker does not count itself: twelve life from each, and ten Treasures, as in that game");
  eq(pays(1).from, [], "and nothing for a player with no such card");
  eq(dyingTo(v, {wipe: "move"}), [], "a wipe that exiles or returns them kills nobody");
  t.creature(3, 5, 5, ["Indestructible"]);
  eq([dyingTo(seen(t), {wipe: "destroy"}).length, dyingTo(seen(t), {wipe: "shrink"}).length], [6, 7], "what can't be destroyed dies only to a wipe that shrinks it");
  const other = table(), reaper = other.real(2, "Midnight Reaper"); other.creature(2, 1, 1, [], {token: true}); other.creature(1, 2, 2);
  eq(payoutTo(seen(other), 2, dyingTo(seen(other), use("Wrath of God")), cards), {drain: 0, aimed: 0, gain: 0, treasure: 0, cards: 1, from: [reaper]}, "tokens and other players' creatures left out where the card leaves them out");
}

/* ---- Whether to wipe ---- */
{
  const wrath = cast("Wrath of God"), wipes = (t, level, rules) => {const a = pilot(level, rules).choose(seen(t), [{kind: "pass"}, wrath, ...mana(6)]); return a.kind === "cast";};
  const judged = (t) => {const p = wipePays(seen(t), 0, use("Wrath of God"), cards, worth); return p && [p.fatal, p.net > 0];};
  const paid = board(); paid.t.hand("Wrath of God");
  eq(judged(paid.t), [false, true], "it pays more than it costs");
  eq(LEVELS.slice(1).map((level) => wipes(paid.t, level)), [false, false], "Normal and Hard keep it");
  eq(wipes(paid.t, "hard", WIPE_RULES - 1), true, "where a match from before cast it");
  const plain = table(); for (let i = 0; i < 5; i += 1) plain.creature(3, 5, 5); plain.hand("Wrath of God");
  eq([judged(plain), wipes(plain, "normal"), wipes(plain, "hard")], [null, true, true], "a board that pays nothing is wiped as before");
  const small = table(); small.real(3, "Zulaport Cutthroat"); for (let i = 0; i < 4; i += 1) small.creature(3, 4, 8, ["Defender"]); small.hand("Wrath of God");
  eq([judged(small), wipes(small, "normal"), wipes(small, "hard")], [[false, false], true, true], "one that costs its target more than it pays is cast");
  /* Dead next turn without it. */
  const last = board(0, [40, 40, 40, 40]); for (let i = 0; i < 8; i += 1) last.t.creature(3, 1, 1, ["Flying"], {token: true}); last.t.hand("Wrath of God"); last.t.state.players[0].life = 13;
  const doomed = board(4, [30, 40, 40, 40]); doomed.t.creature(2, 30, 30); doomed.t.hand("Wrath of God");
  eq([judged(doomed.t), wipes(doomed.t, "normal"), wipes(doomed.t, "hard")], [[false, true], true, true], "a seat that dies next turn takes the chance");
  eq([judged(last.t), ...LEVELS.map((level) => wipes(last.t, level))], [[true, true], false, false, false], "but never when what it pays kills this seat, at any level");
  const won = board(4, [30, 16, 18, 40]); won.t.state.players[0].life = 19; won.t.hand("Wrath of God");
  eq([judged(won.t)[0], ...LEVELS.map((level) => wipes(won.t, level))], [true, false, false, false], "nor when it leaves everyone else all but dead");
}

/* ---- What pays goes first ---- */
{
  const {t, drain, again, rich} = board(); const big = t.creature(3, 9, 9);
  const at = (level) => {const ids = [drain, again, rich, big], a = pilot(level).choose(seen(t, {phase: "END_OF_TURN", turn: 3}), [{kind: "pass"}, ...ids.map((id) => cast("Mortify", on(id), {hostile: true}))]); return a.kind === "cast" ? a.targets[0].id : null;};
  eq(at("normal"), big, "Normal, with no wipe in hand, takes the big creature");
  t.hand("Wrath of God");
  eq(LEVELS.slice(1).map((level) => [drain, again, rich].includes(at(level))), [true, true], "with one kept in hand, a card that would pay for it goes first");
}

/* ---- A card kept for the better target ---- */
{
  /* Seat 3's body attacks; the best thing on the table is somebody else's, and sits there. */
  const shoots = (level, small, best, {life = 40, phase = "COMBAT_DECLARE_ATTACKERS", rules = PILOT_RULES, attacks = true, offers = 2, holder = 2} = {}) => {
    const t = table({lives: [life, 40, 40, 40]}), at = t.creature(3, ...small), big = t.creature(holder, ...best);
    const v = seen(t, {phase, turn: 3, combat: attacks ? {attacks: [{attacker: at, defender: 0}], blocks: []} : null});
    const a = pilot(level, rules).choose(v, [{kind: "pass"}, ...[at, big].slice(0, offers).map((id) => cast("Mortify", on(id), {hostile: true}))]);
    return a.kind !== "cast" ? "waits" : a.targets[0].id === at ? "attacker" : "best";
  };
  eq(LEVELS.map((level) => shoots(level, [5, 5], [12, 12])), ["attacker", "waits", "waits"], "an attacker is let through when the card could take something far past it: not by Easy");
  eq(LEVELS.slice(1).map((level) => shoots(level, [5, 5], [12, 12], {phase: "END_OF_TURN", attacks: false})), ["best", "best"], "which it then takes, at the end of the turn before its own");
  eq(LEVELS.slice(1).map((level) => shoots(level, [8, 8], [8, 9], {holder: 3})), ["attacker", "attacker"], "one about as good is not waited for");
  eq(LEVELS.slice(1).map((level) => shoots(level, [5, 5], [12, 12], {offers: 1})), ["attacker", "attacker"], "nor one this card cannot take");
  eq(LEVELS.slice(1).map((level) => shoots(level, [5, 5], [12, 12], {life: 5})), ["attacker", "attacker"], "nor anything when the attacker kills this seat");
  eq(shoots("hard", [5, 5], [12, 12], {rules: WIPE_RULES - 1}), "attacker", "and a match from before shoots the attacker");
}

/* ---- The opening hand ---- */
{
  const keeps = (level, hand, taken = 0, rules = PILOT_RULES) => {
    const t = table(); hand.forEach((name) => t.hand(name));
    return pilot(level, rules).answer(seen(t), {id: `mulligan:0:${taken}`, options: [{index: 0, label: "Keep"}, {index: 1, label: "Mulligan"}], min: 1, max: 1}).indices[0] === 0;
  };
  const wrong = ["Forest", "Forest", "Forest", "Wrath of God", "Murder", "Counterspell", "Mortify"], right = [...wrong.slice(0, 6), "Beast Within"];
  eq(LEVELS.map((level) => keeps(level, wrong)), [true, false, false], "three Forests and no green spell: Easy keeps it, Normal and Hard send it back");
  eq(LEVELS.map((level) => keeps(level, right)), [true, true, true], "with one spell it can cast, it is kept");
  eq(keeps("hard", wrong, 2), true, "after two mulligans it is kept");
  eq(keeps("hard", wrong, 0, WIPE_RULES - 1), true, "and a match from before kept it");
  const late = ["Forest", "Forest", "Forest", "Murder", "Counterspell", "Mortify", "Craterhoof Behemoth"];
  eq(LEVELS.map((level) => keeps(level, late)), [true, false, false], "a play that only comes at eight mana is none by turn three");
  const asks = (commander, more, ...names) => castsSomething(names.map((name) => ({name, types: cards(name)?.types ?? []})), cards, {...more, commander: [{name: commander}]});
  eq([asks("Atraxa, Praetors' Voice", HAND.hard, "Forest", "Beast Within"), asks("Atraxa, Praetors' Voice", HAND.normal, "Forest", "Beast Within"), asks("Atraxa, Praetors' Voice", HAND.hard, "Forest", "Island", "Swamp", "Beast Within")], [false, true, true], "Hard wants all but one of its commander's colors; Normal only a play");
  eq(asks("Atraxa, Praetors' Voice", HAND.hard, "Forest", "Island", "Beast Within", "Arcane Signet"), true, "a cheap mana rock counts toward them");
  eq(asks("Ayara, First of Locthwain", HAND.normal, "Swamp", "Craterhoof Behemoth"), true, "and its commander is a play");
  const could = (...names) => castsSomething(names.map((name) => ({name, types: cards(name)?.types ?? []})), cards);
  eq([could("Evolving Wilds", "Murder"), could("Forest", "Sol Ring"), could("Forest", "Mortify"), could("Forest", "A card nobody knows", "Murder")], [true, true, false, true], "a land that fetches is any color, a colorless spell is any land's, and a card it cannot read decides nothing");
}

/* ---- A whole game ---- */
{
  const deck = (commander, land, spells, body) => ({commander: [commander], cards: [...Array(38).fill(land), ...spells.flatMap((name) => Array(6).fill(name)), ...Array(60).fill(body)].slice(0, 99)});
  const WHITE = deck("Elesh Norn, Grand Cenobite", "Plains", ["Wrath of God", "Swords to Plowshares"], "Serra Angel"), BLACK = deck("Ayara, First of Locthwain", "Swamp", ["Zulaport Cutthroat", "Pitiless Plunderer", "Damnation"], "Vampire Nighthawk");
  const g = await calibrationGame({decks: [BLACK, WHITE, BLACK], personas: ["dane", "vera"], level: "hard", testLevel: "normal", seed: 3, cards: tableDefinition});
  eq([g.status, g.refused], ["finished", 0], "a whole game of wipes and payoffs, no answer refused");
}

console.log(`ai-wipes-and-hands: ${t0.checks} checks passed`);
