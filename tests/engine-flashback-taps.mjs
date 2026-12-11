/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A FLASHBACK CAST IS TAPPED FOR, AS FROM THE HAND (ROB-630; rules/actions.mjs, `flashbackTaps`).
 *
 * Found on 2026-12-09 while loading Self-Reflection (ROB-629): a card with flashback in its owner's graveyard was offered as a
 * cast only once mana already floating paid its flashback cost. A person is offered casts, not "tap first, then cast", so with
 * the lands untapped and an empty pool the flashback cast was not offered at all. Rob's D6 (Faithless Looting) and D8
 * (Sevinne's Reclamation) hold two such cards. Now, in a match whose pod carries `flashbackTaps` (a table's new matches):
 *   - Faithless Looting's flashback ({2}{R}) is offered with three Mountains untapped and nothing floating, tapped for as it is
 *     cast, and resolves into exile (CR 702.34a);
 *   - Sevinne's Reclamation's ({4}{W}) is offered the same way;
 *   - the cost still counts: two Mountains cannot pay {2}{R};
 *   - a flashback cost that taps creatures (Battle Screech) is paid as before: those creatures are picked once the cast is taken;
 *   - a match without the key (every game launched before) offers what it did: nothing until mana floats.
 */
import assert from "node:assert/strict";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {legalActions} from "../game/engine/rules/actions.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const LOOT = "Faithless Looting", SEVINNE = "Sevinne's Reclamation", SCREECH = "Battle Screech";
/* A table's new match (game/room/table.mjs): the taps flags it carries, with this one or without it. */
const TABLE = {pooledTaps: true, xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true, hybridTaps: true, flashbackTaps: true};
const BEFORE = {...TABLE, flashbackTaps: false};
const play = (setup, steps = [], {flags = TABLE, library = Array(10).fill("Mountain")} = {}) =>
  runScenario({name: "flashback taps", library, setup, steps, ...flags}, index.definition).state;
const named = (s, card, zone) => s.zones[zone].flat().filter((id) => s.objects[id]?.card === card);
const backs = (s, card) => legalActions(s, 0).filter((a) => a.kind === "cast" && a.flashback === true && s.objects[a.objectId]?.card === card);
const tapped = (s, card) => named(s, card, "battlefield").filter((id) => s.objects[id].tapped).length;
const lands = (card, n) => [{seat: 0, zone: "battlefield", cards: Array(n).fill(card)}];

{
  /* Faithless Looting in the graveyard, three Mountains untapped, nothing floating. */
  const setup = [...lands("Mountain", 3), {seat: 0, zone: "graveyard", cards: [LOOT]}, {seat: 0, zone: "hand", cards: ["Island", "Island"]}];
  eq(backs(play(setup, [], {flags: BEFORE}), LOOT).length, 0, "a match without the key: the flashback cast is not offered while nothing floats (ROB-630 as found)");
  const s = play(setup);
  const [cast] = backs(s, LOOT);
  ok(cast, "with it: Faithless Looting's flashback is offered from the graveyard, three Mountains untapped and nothing floating");
  ok(cast.autoTap === true, "and the cast taps its lands as it is cast, as one from the hand does");
  const after = play(setup, [{cast: LOOT}, {resolve: true}, {answer: [0, 1]}]);
  eq([named(after, LOOT, "exile").length, named(after, LOOT, "graveyard").length, tapped(after, "Mountain")], [1, 0, 3],
    "cast and resolved: Faithless Looting exiled by its flashback (CR 702.34a), three Mountains tapped for {2}{R}");
  eq(backs(play([...lands("Mountain", 2), {seat: 0, zone: "graveyard", cards: [LOOT]}]), LOOT).length, 0, "the cost still counts: two Mountains cannot pay {2}{R}");
}
{
  /* Sevinne's Reclamation ({4}{W}) in D8: five Plains untapped, and a permanent card of mana value 3 or less for its target. */
  const s = play([...lands("Plains", 5), {seat: 0, zone: "graveyard", cards: [SEVINNE, "Soul Warden"]}]);
  ok(backs(s, SEVINNE).some((a) => a.autoTap === true), "Sevinne's Reclamation's flashback is offered from the graveyard with five Plains untapped, tapped for");
  eq(backs(play([...lands("Plains", 5), {seat: 0, zone: "graveyard", cards: [SEVINNE, "Soul Warden"]}], [], {flags: BEFORE}), SEVINNE).length, 0, "and without the key it was not");
}
{
  /* A flashback cost that taps creatures is paid as before: its creatures are picked once the cast is taken, never tapped for mana. */
  const s = play([...lands("Plains", 4), {seat: 0, zone: "battlefield", cards: ["Soul Warden", "Soul Warden", "Soul Warden"]}, {seat: 0, zone: "graveyard", cards: [SCREECH]}]);
  ok(backs(s, SCREECH).length > 0 && backs(s, SCREECH).every((a) => a.autoTap !== true), "Battle Screech (flashback: tap three white creatures): not tapped for, as before");
}
console.log(`engine-flashback-taps: ${checks} checks passed — a flashback cast is tapped for from untapped lands in a table's new matches (Faithless Looting in D6, Sevinne's Reclamation in D8); the cost still counts; a flashback cost that taps creatures is paid as before; a match launched before offers what it did.`);
