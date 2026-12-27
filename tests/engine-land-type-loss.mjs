/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A PERMANENT MADE A BASIC LAND TYPE LOSES ITS OWN ABILITIES AS ITS TYPE CHANGES (ROB-192; CR 305.7, 613.1d, 613.8a;
 * rules/layers.mjs, withLandTypes and chaptersOf; Song of the Dryads, in Rob's decks: "Enchanted permanent is a colorless
 * Forest land").
 *
 * The loss is part of the type change, in layer 4. It was applied in layer 6, as "loses all abilities" is, which took what other
 * effects had given the permanent too, and let its own type-changing abilities go on.
 *
 *   Kept      what another effect gives it, older or newer than the Song: Chromatic Lantern's mana ability, hexproof, a counter's
 *             indestructible;
 *   Stopped   its own abilities that change land types: Dryad of the Ilysian Grove, Urborg, Yavimaya, and the Song's own when it
 *             is itself enchanted;
 *   Mana      {T}: Add {G} once, on a land that is a Forest already too; none where Oko took all abilities;
 *   Sagas     no chapters, so no lore counters and no sacrifice; the same for an Urza's Saga whose abilities Ultima took;
 *   Before    a match without the key plays as it did, and replays to the same game; a table's new match carries it.
 */
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {play, happen, idOf, at, creature, drive, checks, index} from "./helpers/x11-keywords.mjs";
import {abilitiesOf, abilitiesLostTo, chaptersOf, colorsOf, keywordsOf, subtypesOf, typesOf} from "../game/engine/rules/layers.mjs";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {startRoom, openRoom, basicCards, leastAnswer, PILOT_RULES} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";

const {eq, ok, done} = checks("engine-land-type-loss");
const SONG = "Song of the Dryads", NOW = {landTypeLoss: true};
const FIX = {
  Brute: creature(["Bear"], 5, 5, {keywords: ["Trample"]}),
  "Free Song": {types: ["Enchantment"], subtypes: ["Aura"], manaCost: "{0}", colors: ["G"]},
};
const L = ["Forest", "Wastes", "Wastes"];
/* Rob enchants Maya's `target` with the Song. */
const song = (target, {mine = [], theirs = [], steps = [], more = NOW} = {}) => play(
  [at(0, "battlefield", ...L, ...mine), at(0, "hand", SONG), at(1, "battlefield", target, ...theirs)],
  [...L.map((tap) => ({tap})), {cast: SONG, targets: [{card: target, seat: 1}]}, {resolve: true}, ...steps], more, FIX);
const mana = (s, name) => abilitiesOf(s, idOf(s, name, 1)).filter((a) => a.kind === "mana").map((a) => a.text);
const lands = (s, name) => subtypesOf(s, idOf(s, name, 1));
const G = "{T}: Add {G}.", ANY = "{T}: Add one mana of any color.";

/* ---- Kept ---- */
{
  const s = song("Island", {theirs: ["Chromatic Lantern"]});
  eq([lands(s, "Island"), mana(s, "Island").sort()], [["Forest"], [G, ANY].sort()], "Maya's Island, her Lantern out first: a Forest that taps for {G}, or any color by the Lantern");
  eq(mana(song("Island", {theirs: ["Chromatic Lantern"], more: {}}), "Island"), [G], "before: the Lantern's was taken away");
}
{
  const s = song("Chromatic Lantern", {theirs: ["Island"]});
  eq([mana(s, "Chromatic Lantern"), mana(s, "Island").length], [[G], 1], "the Lantern itself enchanted: a Forest only, and it gives her Island nothing");
}
for (const [more, kept] of [[NOW, ["Indestructible"]], [{}, []]]) {
  const s = play([at(0, "battlefield", ...L), at(0, "hand", SONG), at(1, "battlefield", "Brute")], [...L.map((tap) => ({tap})), {cast: SONG, targets: [{card: "Brute"}]}], more, FIX);
  const id = idOf(s, "Brute");
  happen(s, {effect: "putCounter", targets: [id], counter: "indestructible", count: 1});
  drive(s, (x) => x.stack.length === 0);
  eq([typesOf(s, id), colorsOf(s, id), keywordsOf(s, id)], [["Land"], [], kept], more === NOW ? "Brute with an indestructible counter: a colorless land, its own trample gone, the counter's indestructible kept" : "before: that went too");
}
{
  const s = song("Brute"), id = idOf(s, "Brute"), aura = idOf(s, SONG);
  eq([keywordsOf(s, id), abilitiesOf(s, id).map((a) => a.text)], [[], [G]], "Brute alone: no trample, and {T}: Add {G}");
  eq(abilitiesLostTo(s, id).length > 0, true, `what took its abilities is known (the Song, object ${aura})`);
  happen(s, {effect: "effectUntil", targets: [id], layer: 6, apply: {addKeywords: ["Hexproof"]}, until: "end of turn"});
  eq(keywordsOf(s, id), ["Hexproof"], "hexproof given after it: had");
}

/* ---- Stopped ---- */
for (const [name, was] of [["Dryad of the Ilysian Grove", ["Island", "Plains", "Swamp", "Mountain", "Forest"]], ["Urborg, Tomb of Yawgmoth", ["Island", "Swamp"]], ["Yavimaya, Cradle of Growth", ["Island", "Forest"]]]) {
  const s = song(name, {theirs: ["Island"]});
  eq([lands(s, name), lands(s, "Island"), mana(s, "Island").length], [["Forest"], ["Island"], 1], `${name} under the Song: a Forest, and Maya's Island an Island only`);
  eq(lands(song(name, {theirs: ["Island"], more: {}}), "Island"), was, "before: her Island was still changed");
}
{
  /* A second Song on the first: the first is a Forest and enchants nothing's type, so Maya's Brute is itself again. */
  const s = play([at(0, "battlefield", ...L, ...L), at(0, "hand", SONG), at(1, "battlefield", "Brute")],
    [...L.map((tap) => ({tap})), {cast: SONG, targets: [{card: "Brute"}]}, {resolve: true}], NOW, FIX);
  const brute = idOf(s, "Brute"), first = idOf(s, SONG);
  eq(typesOf(s, brute), ["Land"], "the first Song on the Brute");
  const two = structuredClone(s), next = Math.max(...Object.keys(two.objects).map(Number)) + 1;
  two.objects[next] = {...structuredClone(two.objects[first]), id: next, objectId: next, attachedTo: first, timestamp: (two.objects[first].timestamp ?? 0) + 100};
  two.zones.battlefield.push(next);
  eq([typesOf(two, first), typesOf(two, brute), keywordsOf(two, brute)], [["Land"], ["Creature"], ["Trample"]], "a second on the first: the first is a land, the Brute itself again");
  /* And on a permanent whose own ability changes lands: Urborg, freed, makes Maya's Island a Swamp again. */
  const u = song("Urborg, Tomb of Yawgmoth", {theirs: ["Island"]}), one = idOf(u, SONG), over = Math.max(...Object.keys(u.objects).map(Number)) + 1;
  u.objects[over] = {...structuredClone(u.objects[one]), id: over, objectId: over, attachedTo: one, timestamp: (u.objects[one].timestamp ?? 0) + 100};
  u.zones.battlefield.push(over);
  eq([lands(u, "Urborg, Tomb of Yawgmoth"), lands(u, "Island")], [["Swamp"], ["Island", "Swamp"]], "a second on the Song on Urborg: Urborg works again");
  two.objects[first].attachedTo = next;
  ok(Array.isArray(typesOf(two, first)), "and two on each other are not asked about forever");
}

/* ---- Mana ---- */
for (const name of ["Forest", "Dryad Arbor"]) {
  const s = song(name);
  eq([s.objects[idOf(s, SONG)].attachedTo, typesOf(s, idOf(s, name, 1)), lands(s, name), mana(s, name)], [idOf(s, name, 1), ["Land"], ["Forest"], [G]], `${name} made a Forest: {G} once`);
}
eq(mana(song("Savage Lands"), "Savage Lands"), [G], "a land of three colors: {G} only");
{
  /* "Loses all abilities" is layer 6's, and takes the Forest's too, whichever is newer: Oko's +1, before the Song or after. */
  for (const older of [true, false]) {
    const s = song("Brute"), id = idOf(s, "Brute");
    happen(s, {effect: "effectUntil", targets: [id], layer: 6, apply: {removeAllAbilities: true}, until: "ever"});
    if (older) s.effects.at(-1).timestamp = 0;
    eq([typesOf(s, id), lands(s, "Brute"), mana(s, "Brute")], [["Land"], ["Forest"], []], `the Song with ${older ? "an older" : "a newer"} "loses all abilities": a Forest land with no mana ability`);
  }
  /* Darksteel Mutation enchants a creature: once the Brute is a land it is put into the graveyard (CR 704.5m), and the Forest taps for {G}. */
  const s = play([at(0, "battlefield", ...L, "Plains", "Wastes"), at(0, "hand", SONG, "Darksteel Mutation"), at(1, "battlefield", "Brute")],
    [{tap: "Plains"}, {tap: "Wastes"}, {cast: "Darksteel Mutation", targets: [{card: "Brute"}]}, {resolve: true},
      {tap: "Forest"}, {tap: "Wastes"}, {tap: "Wastes"}, {cast: SONG, targets: [{card: "Brute"}]}, {resolve: true}], NOW, FIX);
  eq([typesOf(s, idOf(s, "Brute")), mana(s, "Brute"), idOf(s, "Darksteel Mutation")], [["Land"], [G], undefined], "Darksteel Mutation, then the Song: the Mutation falls off, a Forest with {G}");
}

/* ---- Sagas ---- */
const LEAST = {answer: (state, c) => (c.min === 0 ? [] : c.options.slice(0, c.min).map((o) => o.index))};
const onTurn = (s, turn) => drive(s, (x) => x.turn === turn && x.phase === "MAIN1" && x.priorityPlayer !== null, LEAST);
{
  const s = song("The Eldest Reborn"), id = idOf(s, "The Eldest Reborn"), at0 = s.objects[id].counters.lore ?? 0;
  eq(chaptersOf(s, id), [], "a Saga under the Song has no chapters");
  for (const turn of [2, 4, 6, 8]) { onTurn(s, turn); eq([s.objects[id].zone, s.objects[id].counters.lore ?? 0], ["battlefield", at0], `Maya's turn ${turn}: no lore counter, not sacrificed`); }
  happen(s, {effect: "putCounter", targets: [id], counter: "lore", count: 5});
  onTurn(s, 10);
  eq(s.objects[id].zone, "battlefield", "nor with more lore counters than it had chapters (CR 715.4)");
  const old = song("The Eldest Reborn", {more: {}}), was = idOf(old, "The Eldest Reborn");
  onTurn(old, 6);
  ok(old.objects[was]?.zone !== "battlefield", "before: it counted on, and was sacrificed");
}
{
  const s = play([at(1, "battlefield", "The Eldest Reborn")], [], NOW, FIX), id = idOf(s, "The Eldest Reborn");
  const start = s.objects[id].counters.lore ?? 0;
  eq(chaptersOf(s, id).length, 3, "a Saga nothing took from has its three");
  onTurn(s, 2);
  eq(s.objects[id].counters.lore, start + 1, "and gains its counter");
  onTurn(s, 8);
  ok(s.objects[id]?.zone !== "battlefield", "and is sacrificed after its last");
}
for (const [more, stays] of [[NOW, true], [{}, false]]) {
  const s = play([at(0, "battlefield", "Ultima, Origin of Oblivion"), at(1, "battlefield", "Urza's Saga")],
    [{attack: ["Ultima, Origin of Oblivion"]}, {choose: ["Urza's Saga"]}, {resolve: true}], more, FIX);
  const id = idOf(s, "Urza's Saga");
  onTurn(s, 8);
  eq(s.objects[id]?.zone === "battlefield", stays, stays ? "Urza's Saga, its abilities taken by Ultima: stays, three turns on" : "before: sacrificed");
}

/* ---- Before: the room ----
   A pod of two on real definitions: the key saved with the match, the game replayed; a match without it derives and replays as
   it did. */
{
  const cards = (name) => index.definition(name) ?? basicCards(name);
  const deck = (names) => Array.from({length: 60}, (_, i) => names[i % names.length]);
  const pod = (more) => ({...more, passEmpty: true, endAsks: true, pilotRules: PILOT_RULES, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: deck(["Forest", SONG])},
    {seatId: "maya", name: "Maya", pilot: "house", commander: [], cards: deck(["Island", "Forest", "Chromatic Lantern"])}]});
  for (const [name, more] of [["new", NOW], ["older", {}]]) {
    const storage = memoryStorage();
    const room = await startRoom({storage, matchId: name, cards, pod: pod(more), seed: "song-1"});
    const field = (n) => room.view("rob").state.players[n].zones.Battlefield.cards;
    const sung = () => field(0).some((c) => c.name === SONG);
    for (let n = 0; n < 400 && !sung(); n += 1) {
      const v = room.view("rob"), d = v.decision, find = (test) => d.options.find(test);
      let answer = leastAnswer(d);
      if (d.kind === "priority") answer = {indices: [(find((o) => o.act === "play-land") ?? (field(1).some((c) => c.name === "Chromatic Lantern") ? find((o) => o.act === "cast" && o.label.startsWith(SONG)) : null) ?? find((o) => o.act === "pass")).index]};
      else {
        const island = d.options.find((o) => field(1).some((c) => c.cardId === o.cardId && c.name === "Island"));
        if (island && d.min <= 1) answer = {indices: [island.index]};
      }
      await room.act("rob", {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: d.id, ...answer});
    }
    ok(sung(), `${name}: Rob casts the Song on Maya's Island at the table`);
    eq((await createMatchStore(storage, name).loadMatch()).pod.landTypeLoss, more.landTypeLoss, `${name}: its saved pod says which rule it plays by`);
    eq((await openRoom({storage, matchId: name, cards})).fingerprint(), room.fingerprint(), `${name}: opened again, the same game`);
    ok((await replayMatch({storage, matchId: name, cards})).same, `${name}: and it replays to the same game`);
  }
}
ok(/^ {6}landTypeLoss: true,$/m.test(readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8")), "a table's new match carries the key");

done("made a Forest, a permanent loses its own abilities as its type changes and keeps what others give it; its own type changes stop; a Saga without chapters stays; an older match plays as it did");
