/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A SEAT'S OWN COMMANDER (Linear ROB-693, B4): cast when it can be paid for and nothing scores better, and the last thing given up to any
 * cost (F5: never cast in four of eleven games at Hard; Teysa Karlov cast and sacrificed to Village Rites in one turn).
 */
import assert from "node:assert/strict";
import {table, moment, cast, mana, does, at, often, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";

const t0 = counted(assert), {eq, ok} = t0;

/* ---- Cast when affordable ---- */
{
  const t = table(); t.lands(4);
  const general = {...cast("Teysa Karlov"), from: "command", objectId: 950}, spell = {...cast("Siege-Gang Commander"), objectId: 951};
  eq(["normal", "hard"].map((l) => does(l, moment(t), [spell, general, ...mana(5)]).label), ["Teysa Karlov", "Teysa Karlov"], "before a dearer spell, at Normal and Hard");
  ok(often("easy", moment(t), [spell, general, ...mana(5)], (a) => a.from === "command") > 0.5, "and usually at Easy");
  const worry = table(); worry.lands(4); worry.hand("Counterspell"); for (let i = 0; i < 5; i += 1) worry.creature(1, 6, 6); worry.real(1, "Doubling Season");
  eq(does("hard", moment(worry), [general, ...mana(4)]).label, "Teysa Karlov", "the mana it would keep up for an answer does not stop it");
  eq(does("hard", moment(worry), [{...cast("Krenko, Mob Boss"), objectId: 952}, ...mana(4)]).kind, "pass", "where it stops another spell");
}

/* ---- F5: Village Rites and the commander ---- */
{
  const t = table(), general = t.real(0, "Teysa Karlov", {commander: true});
  const rites = (id) => ({...cast("Village Rites"), costChoice: {sacrifice: id}});
  eq(at(moment(t), [rites(general), ...mana(1)]), ["pass", "pass", "pass"], "with only its commander to give up, Village Rites is not cast");
  const s = table(), tiny = s.creature(0, 1, 1, [], {commander: true});
  eq(at(moment(s), [rites(tiny), ...mana(1)]), ["pass", "pass", "pass"], "however small its commander is");
  const token = t.creature(0, 1, 1);
  eq(LEVELS.map((l) => does(l, moment(t), [rites(general), rites(token), ...mana(1)]).costChoice?.sacrifice ?? null).every((id) => id === token || id === null), true, "with a token beside it, never the commander");
  eq(does("easy", moment(t), [rites(general), rites(token), ...mana(1)]).costChoice?.sacrifice, token, "but the token");
}

/* ---- What it must sacrifice ---- */
{
  const t = table(), general = t.real(0, "Teysa Karlov", {commander: true}), big = t.creature(0, 8, 8), small = t.creature(0, 1, 1);
  const choice = (ids, min) => ({id: "sacrifice:0:17", min, max: min, options: ids.map((cardId, index) => ({index, cardId}))});
  const gives = (ids, min, ladder = true) => scoredPilot({seat: 0, cards, setting: "hard", seed: "s", ladder}).answer(moment(t), choice(ids, min)).indices.map((i) => ids[i]);
  eq([gives([general, big, small], 1), gives([general, big, small], 2)], [[small], [small, big]], "told to sacrifice, the least first and its commander last, even after an 8/8");
  eq(gives([general], 1), [general], "with nothing else, there is no choice");
  const [land] = t.lands(1), token = t.creature(0, 1, 1), ask = (id, ids, min, max) => scoredPilot({seat: 0, cards, setting: "hard", seed: "s", ladder: true})
    .answer(moment(t), {id: `${id}:0:17`, min, max, options: ids.map((cardId, index) => ({index, cardId, ...(cardId === token ? {token: true} : {})}))}).indices.map((i) => ids[i]);
  eq(ask("sacrifice", [land, token, big], 1, 1), [token], "a token before a land");
  eq(ask("sacrifice", [land, big], 1, 1), [land], "and a land before an 8/8");
  eq(ask("unless-sacrifice", [general, big, small], 2, 2), [small, big], "the same when it chose to pay by sacrificing");
  eq([ask("sacrifice-keep", [small, big, general], 1, 1), ask("sacrifice-keep", [small, big, general], 0, 2)], [[general], [general, big]], "and told what to keep, its commander first, and as many as it may");
}

console.log(`engine-commander-rules: ${t0.checks} checks passed`);
