/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* DEATHTOUCH DAMAGE IS ASKED ABOUT ONCE (ROB-753; CR 704.5h, 702.2b; rules/sba.mjs). A creature is destroyed when it "has been
 * dealt damage by a source with deathtouch since the last time state-based actions were checked". The mark stayed on a creature
 * that lived through that check, so one that was indestructible until end of turn died in the cleanup step (playtest December
 * 28, 2026: a Human token and Rosie Cotton under Frontline Medic's battalion, both dealt damage by Atraxa).
 *
 *   Lives     indestructible until end of turn, past the cleanup step; printed indestructible, lost on a later turn;
 *   Dies      a creature without it, in the first check: combat and noncombat damage, several creatures at once, one creature
 *             dealt damage by several sources in either order; an indestructible one dealt it again once it has lost that;
 *   At once   what the check found is what it acts on: Avacyn put into the graveyard by the same check, one phased out;
 *   Asked     a creature whose controller is choosing what replaces its destruction keeps the mark until the check is made;
 *   Before    a match without the key plays as it did, and replays to the same game; a table's new match carries it.
 */
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {play, happen, idOf, at, creature, drive, checks, index} from "./helpers/x11-keywords.mjs";
import {checkStateBasedActions} from "../game/engine/rules/sba.mjs";
import {keywordsOf} from "../game/engine/rules/layers.mjs";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {startRoom, openRoom, basicCards, leastAnswer, PILOT_RULES} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";

const {eq, ok, done} = checks("engine-deathtouch-mark");
const NOW = {deathtouchOnce: true}, ATRAXA = "Atraxa, Praetors' Voice", MEDIC = "Frontline Medic", AVACYN = "Avacyn, Angel of Hope";
const FIX = {
  Golem: creature(["Golem"], 4, 4, {keywords: ["Indestructible"]}),
  Husk: creature(["Spirit"], 0, 5),
  Asp: creature(["Snake"], 1, 1, {keywords: ["Deathtouch"]}),
};
const there = (s, id) => s.objects[id]?.zone === "battlefield";
const main = (turn) => (s) => s.turn === turn && s.phase === "MAIN1" && s.priorityPlayer !== null;
/* These creatures deal their power to each other, as one effect -- noncombat damage from a source with deathtouch. */
const fight = (s, one, other) => happen(s, {effect: "fight", from: [one], targets: [other]});
const unmake = (s, id) => happen(s, {effect: "effectUntil", targets: [id], layer: 6, apply: {removeAllAbilities: true}, until: "ever"});

/* ---- Lives: indestructible until end of turn ---- */
/* Rob attacks with the Medic, a Bear and the Big Bear (5/5); Atraxa (4/4) blocks the Big Bear, so only deathtouch could destroy it. */
const battalion = (more) => play([at(0, "battlefield", MEDIC, "Bear", "Big Bear"), at(1, "battlefield", ATRAXA)],
  [{attack: [MEDIC, "Bear", "Big Bear"]}, {resolve: true}, {block: [[ATRAXA, "Big Bear"]]}], more, FIX);
{
  const s = battalion(NOW), id = idOf(s, "Big Bear");
  drive(s, (x) => x.phase === "COMBAT_DAMAGE" || x.phase === "COMBAT_END" || x.phase === "MAIN2");
  eq([there(s, id), s.objects[id]?.damage, keywordsOf(s, id).includes("Indestructible")], [true, 4, true], "Atraxa's 4 to the Big Bear, indestructible this turn: it stays, damage and all");
  drive(s, main(2));
  eq([there(s, id), s.objects[id]?.damage, s.zones.graveyard[0].length], [true, 0, 0], "the turn ends, the damage wears off, and it lives past the cleanup step");
}

/* ---- Lives: printed indestructible, lost on a later turn ---- */
const golem = (more) => {
  const s = play([at(0, "battlefield", "Golem"), at(1, "battlefield", "Asp")], [], more, FIX), id = idOf(s, "Golem");
  fight(s, id, idOf(s, "Asp"));
  drive(s, main(3));
  return {s, id};
};
{
  const {s, id} = golem(NOW);
  eq([there(s, id), s.objects[id].damage], [true, 0], "the Golem dealt 1 by the Asp stays, two turns on");
  unmake(s, id);
  checkStateBasedActions(s);
  eq([there(s, id), there(s, id) && keywordsOf(s, id)], [true, []], "it loses all abilities: the Asp's damage was asked about long ago, so it lives");
}
{
  const {s, id} = golem(NOW);
  unmake(s, id);
  Object.assign(s.objects[id], {damage: 1, deathtouched: true});
  checkStateBasedActions(s);
  eq(there(s, id), false, "dealt deathtouch damage again without indestructible, it dies");
}

/* ---- Dies: a plain creature, in the first check ---- */
for (const more of [NOW, {}]) {
  const which = more === NOW ? "new" : "before";
  {
    const s = play([at(0, "battlefield", "Big Bear"), at(1, "battlefield", ATRAXA)], [{attack: ["Big Bear"]}, {block: [[ATRAXA, "Big Bear"]]}], more, FIX), id = idOf(s, "Big Bear");
    drive(s, (x) => x.phase === "COMBAT_DAMAGE" || x.phase === "COMBAT_END" || x.phase === "MAIN2");
    eq([there(s, id), s.zones.graveyard[0].length], [false, 1], `${which}: combat: the Big Bear dealt 4 by Atraxa dies`);
  }
  {
    const s = play([at(0, "battlefield", "Big Bear"), at(1, "battlefield", "Asp")], [], more, FIX), id = idOf(s, "Big Bear");
    fight(s, id, idOf(s, "Asp"));
    checkStateBasedActions(s);
    eq(there(s, id), false, `${which}: noncombat: dealt 1 by the Asp, it dies`);
  }
  /* Several parts of one event: the Asp and a Squirrel block a 0/5 together, in either order. */
  for (const pair of [["Asp", "Squirrel"], ["Squirrel", "Asp"]]) {
    const s = play([at(0, "battlefield", "Husk"), at(1, "battlefield", ...pair)], [{attack: ["Husk"]}, {block: pair.map((b) => [b, "Husk"])}], more, FIX), id = idOf(s, "Husk");
    drive(s, (x) => x.phase === "COMBAT_DAMAGE" || x.phase === "COMBAT_END" || x.phase === "MAIN2");
    eq([there(s, id), s.zones.graveyard[0].length], [false, 1], `${which}: dealt 1 each by the ${pair.join(" and the ")} at once, the Husk dies`);
  }
  /* Several creatures at once: the plain ones die, the indestructible one does not. */
  {
    const s = play([at(0, "battlefield", "Big Bear", "Golem", "Spider"), at(1, "battlefield", "Asp")], [], more, FIX);
    const [bear, gol, spider] = ["Big Bear", "Golem", "Spider"].map((n) => idOf(s, n)), asp = idOf(s, "Asp");
    happen(s, {effect: "dealDamage", amount: 1, targets: [bear, gol, spider]}, {controller: 1, source: asp});
    checkStateBasedActions(s);
    eq([bear, gol, spider].map((id) => there(s, id)), [false, true, false], `${which}: 1 from the Asp to each of three: the Big Bear and the Spider die, the Golem stays`);
  }
}

/* ---- At once ---- */
{
  /* Avacyn gives the Big Bear indestructible, and is put into the graveyard at 0 toughness by the check that asks about it: when
     that check was made it was indestructible (CR 704.3), and by the next the damage has been asked about. */
  for (const order of [[AVACYN, "Big Bear"], ["Big Bear", AVACYN]]) {
    const s = play([at(0, "battlefield", ...order), at(1, "battlefield", "Asp")], [], NOW, FIX), id = idOf(s, "Big Bear"), avacyn = idOf(s, AVACYN);
    fight(s, id, idOf(s, "Asp"));
    happen(s, {effect: "pump", targets: [avacyn], power: -8, toughness: -8, until: "end-of-turn"});
    checkStateBasedActions(s);
    eq([there(s, avacyn), there(s, id)], [false, true], `${order.join(", then ")}: she is gone, and it lives`);
  }
}
{
  /* Phased out before the check (CR 702.26b): the check is made without it, and it phases in with nothing to answer for. */
  const s = play([at(0, "battlefield", "Big Bear"), at(1, "battlefield", "Asp")], [], NOW, FIX), id = idOf(s, "Big Bear");
  fight(s, id, idOf(s, "Asp"));
  happen(s, {effect: "phaseOut", targets: [id]});
  drive(s, main(3));
  eq(there(s, id), true, "phased out as it was dealt the damage, it phases in and lives");
}

/* ---- Asked ---- */
{
  const s = play([at(0, "battlefield", "Big Bear")], [], NOW, FIX), id = idOf(s, "Big Bear");
  for (let n = 0; n < 2; n += 1) (s.effects ??= []).push({rule: "regeneration", affects: {ids: [id]}, until: "end-of-turn"});
  Object.assign(s.objects[id], {damage: 1, deathtouched: true});
  checkStateBasedActions(s);
  eq([there(s, id), s.objects[id].tapped, s.effects.filter((e) => e.rule === "regeneration").length], [true, true, 1], "regenerated once: one shield used, and the next pass does not ask again");
}
{
  const hyena = "Hyena Umbra";
  const s = play([at(0, "battlefield", "Plains", "Big Bear"), at(0, "hand", hyena)], [{tap: "Plains"}, {cast: hyena, targets: [{card: "Big Bear"}]}, {resolve: true}], NOW, FIX), id = idOf(s, "Big Bear");
  (s.effects ??= []).push({rule: "regeneration", affects: {ids: [id]}, until: "end-of-turn"});
  Object.assign(s.objects[id], {damage: 1, deathtouched: true});
  /* Something else is being asked: the check leaves it for the next one. */
  const waiting = s.awaiting = {kind: "elsewhere", player: 1};
  checkStateBasedActions(s);
  eq([s.awaiting === waiting, there(s, id), s.objects[id].deathtouched], [true, true, true], "another question first: its destruction still waits to be answered");
  s.awaiting = null;
  checkStateBasedActions(s);
  eq([s.awaiting?.kind, s.objects[id].deathtouched], ["destruction-replacement", true], "then Rob is asked what replaces it, umbra armor or regeneration");
}

/* ---- Before ---- */
{
  const s = battalion({}), id = idOf(s, "Big Bear");
  drive(s, main(2));
  eq(there(s, id), false, "before: the Big Bear died in the cleanup step");
  const old = golem({});
  unmake(old.s, old.id);
  checkStateBasedActions(old.s);
  eq(there(old.s, old.id), false, "before: the Golem died as it lost its abilities");
}
/* The room: the key saved with the match, the game replayed; a match without it plays and replays as it did. Rob's Golem fights his
   own Asp, and once that has resolved the Golem loses all abilities. */
{
  const instant = (text, targets, effects) => ({types: ["Instant"], manaCost: "{G}", colors: ["G"], spell: {id: "s", text, targets, effects}});
  const the = (subtype) => ({what: "permanent", types: ["Creature"], subtypes: [subtype]});
  const HAND = {
    Golem: {...FIX.Golem, manaCost: "{G}"}, Asp: {...FIX.Asp, manaCost: "{G}"},
    Scuffle: instant("Target Golem fights target Snake.", [the("Golem"), the("Snake")], [{effect: "fight", from: {target: 0}, targets: {target: 1}}]),
    Unmaking: instant("Target Golem loses all abilities.", [the("Golem")], [{effect: "effectUntil", targets: {target: 0}, layer: 6, apply: {removeAllAbilities: true}, until: "ever"}]),
  };
  const cards = (name) => (HAND[name] ? structuredClone(HAND[name]) : index.definition(name) ?? basicCards(name));
  const deck = (names) => Array.from({length: 60}, (_, i) => names[i % names.length]);
  const pod = (more) => ({...more, passEmpty: true, endAsks: true, pilotRules: PILOT_RULES, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: deck(["Forest", "Golem", "Forest", "Asp", "Scuffle", "Unmaking"])},
    {seatId: "maya", name: "Maya", pilot: "house", commander: [], cards: deck(["Island"])}]});
  for (const [name, more, lives] of [["new", NOW, true], ["older", {}, false]]) {
    const storage = memoryStorage();
    const room = await startRoom({storage, matchId: name, cards, pod: pod(more), seed: "asp-1"});
    const zone = (z) => room.view("rob").state.players[0].zones[z].cards;
    const has = (z, n) => zone(z).some((c) => c.name === n);
    /* One of each on the battlefield, then the fight, then the Unmaking. */
    const next = () => (!has("Battlefield", "Golem") ? "Golem" : has("Graveyard", "Scuffle") ? "Unmaking" : !has("Battlefield", "Asp") ? "Asp" : "Scuffle");
    for (let n = 0; n < 600 && !has("Graveyard", "Unmaking"); n += 1) {
      const v = room.view("rob"), d = v.decision;
      let answer = leastAnswer(d);
      if (d.kind === "priority") {
        const want = next(), stack = (v.state.stack ?? []).length;
        const o = d.options.find((x) => x.act === "play-land") ?? (stack ? null : d.options.find((x) => x.act === "cast" && x.label.startsWith(want))) ?? d.options.find((x) => x.act === "pass");
        answer = {indices: [o.index]};
      }
      await room.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: d.id, ...answer});
    }
    eq([has("Graveyard", "Scuffle"), has("Graveyard", "Asp"), has("Graveyard", "Unmaking")], [true, true, true], `${name}: the Golem fought the Asp at the table, and then lost its abilities`);
    eq(has("Battlefield", "Golem"), lives, `${name}: and the Golem ${lives ? "lives" : "died, as it did"}`);
    eq((await createMatchStore(storage, name).loadMatch()).pod.deathtouchOnce, more.deathtouchOnce, `${name}: its saved pod says which rule it plays by`);
    eq((await openRoom({storage, matchId: name, cards})).fingerprint(), room.fingerprint(), `${name}: opened again, the same game`);
    ok((await replayMatch({storage, matchId: name, cards})).same, `${name}: and it replays to the same game`);
  }
}
ok(/^ {6}deathtouchOnce: true,$/m.test(readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8")), "a table's new match carries the key");

done("deathtouch damage is asked about by one check of state-based actions: a creature that lived through it is not destroyed later, one that is not indestructible dies at once; an older match plays as it did");
