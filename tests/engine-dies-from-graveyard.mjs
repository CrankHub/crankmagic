/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* A PERMANENT DOES NOT SEE WHAT LEFT THE BATTLEFIELD BEFORE IT CAME (ROB-761; deck D5's simulated games, December 28, 2026:
 * Victimize sacrificed a token and then returned Blood Artist, which triggered on the token's death).
 *
 * CR 603.10a: an ability that triggers when something leaves the battlefield looks back in time, "using the existence of those
 * abilities ... immediately prior to the event". A card in a graveyard, or one not yet a token, had none then (CR 113.6). And
 * the other way: what leaves in the same event as another was there before it, and sees it go.
 *
 * Read by a match launched with it (`leavesLookBack`, state/index.mjs); one launched before replays as it was played.
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {createMatchStore, memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, openRoom, leastAnswer} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const index = loadCardIndex();
const NOW = {leavesLookBack: true};
const ARTIST = "Blood Artist", CUTTHROAT = "Zulaport Cutthroat", TEYSA = "Teysa Karlov";
const at = (seat, zone, ...cards) => ({seat, zone, cards});
const spell = (text, effects, targets = []) => ({types: ["Sorcery"], manaCost: "{0}", colors: [], spell: {id: "s", text, targets, effects}});
const RAT = {name: "Rat", types: ["Creature"], subtypes: ["Rat"], colors: ["B"], power: 1, toughness: 1};
const DIES = {on: "GameEventCardChangeZone", from: "Battlefield", to: "Graveyard", who: "any", filter: {types: ["Creature"]}};
const RETURN_ALL = {effect: "moveZoneAll", selector: {what: "card", zone: "graveyard", types: ["Creature"], controller: "you"}, to: "battlefield"};
const CREATURE = {what: "permanent", types: ["Creature"]};
const FIX = {
  Bear: {types: ["Creature"], subtypes: ["Bear"], manaCost: "{1}{G}", colors: ["G"], power: 2, toughness: 2},
  Wall: {types: ["Creature"], subtypes: ["Wall"], manaCost: "{1}", colors: [], power: 0, toughness: 4},
  Spawn: spell("Create a Rat.", [{effect: "createToken", count: 1, token: RAT}]),
  /* Destroyed, and then every creature card back -- the one destroyed among them. */
  "Kill Then Return": spell("Destroy target creature. Then return all creature cards from your graveyard to the battlefield.",
    [{effect: "destroy", targets: {target: 0}}, RETURN_ALL], [CREATURE]),
  /* Exiled and returned: a departure that is no death. */
  Blink: spell("Exile target creature, then return it to the battlefield.",
    [{effect: "moveZone", targets: {target: 0}, to: "exile", remember: true}, {effect: "moveZone", targets: "remembered", to: "battlefield"}], [CREATURE]),
  /* The other order: returned first, and there to see the death after it. */
  "Return Then Kill": spell("Return all creature cards from your graveyard to the battlefield. Then destroy target creature.",
    [RETURN_ALL, {effect: "destroy", targets: {target: 0}}], [CREATURE]),
  /* Returned after one death, and then dying itself with the rest: it sees the second, not the first. */
  "Kill, Return, Wipe": spell("Destroy target creature. Return all creature cards from your graveyard to the battlefield. Destroy all creatures.",
    [{effect: "destroy", targets: {target: 0}}, RETURN_ALL, {effect: "destroyAll", selector: CREATURE}], [CREATURE]),
  /* A token that watches deaths, made after one. */
  "Kill Then Create": spell("Destroy target creature. Then create a Mourner.", [{effect: "destroy", targets: {target: 0}},
    {effect: "createToken", count: 1, token: {name: "Mourner", types: ["Creature"], colors: ["B"], power: 1, toughness: 1,
      abilities: [{id: "m", kind: "triggered", text: "Whenever a creature dies, you gain 1 life.", trigger: DIES, effects: [{effect: "gainLife", amount: 1}]}]}}], [CREATURE]),
  /* "Whenever one or more creatures leave the battlefield." */
  Tally: {types: ["Creature"], manaCost: "{1}", colors: [], power: 1, toughness: 1, abilities: [{id: "t", kind: "triggered", text: "Whenever one or more creatures leave the battlefield, you gain 1 life.",
    trigger: {on: "GameEventCardChangeZone", from: "Battlefield", who: "any", batch: true, filter: {types: ["Creature"]}}, effects: [{effect: "gainLife", amount: 1}]}]},
};
const play = (setup, steps, more = NOW) => runScenario({name: "dies-from-graveyard", ...more, setup, steps}, index.definition, FIX).state;
/* On the stack, or waiting on their controller for their order or their targets (CR 603.3b, 603.3d). */
const triggersFrom = (s) => [...s.stack.map((e) => e.name), ...(s.pendingTriggers ?? []).map((t) => t.source.name)].sort();
const inPlay = (s, card) => s.zones.battlefield.filter((id) => s.objects[id].card === card).length;
const times = (n, name) => Array(n).fill(name);

/* ---- Victimize, as it was played ---- */
const SWAMPS = ["Swamp", "Swamp", "Swamp"], TAP = SWAMPS.map((tap) => ({tap}));
const victimize = (back, field = [], more = NOW) => play([at(0, "battlefield", ...SWAMPS, ...field), at(0, "hand", "Spawn", "Victimize"), at(0, "graveyard", ...back)],
  [{cast: "Spawn"}, {resolve: true}, ...TAP, {cast: "Victimize", targets: [back.map((card) => ({card}))]}, {resolve: true}, {choose: ["Rat"]}], more);
for (const [back, field, want, why] of [
  [[ARTIST, TEYSA], [], [], "the Rat sacrificed, Blood Artist and Teysa Karlov returned after it: neither was there, nothing triggers"],
  [[CUTTHROAT, TEYSA], [], [], "Zulaport Cutthroat and Teysa Karlov the same (the second game)"],
  [["Bear", "Wall"], [ARTIST], [ARTIST], "Blood Artist on the battlefield as the Rat dies: it triggers, once"],
  [[TEYSA, "Bear"], [ARTIST], [ARTIST], "Blood Artist there and Teysa returned after the death: her ability was not there to double it"],
  [[ARTIST, "Bear"], [TEYSA, CUTTHROAT], times(2, CUTTHROAT), "Teysa and the Cutthroat there: twice; the Blood Artist returned, not at all"],
]) {
  const s = victimize(back, field);
  eq([back.map((card) => inPlay(s, card)), inPlay(s, "Rat"), triggersFrom(s)], [[1, 1], 0, want], `Victimize: ${why}`);
}

/* ---- any effect that does the one and then the other ---- */
{
  /* Living Death: Rob's Bear and Maya's Wall sacrificed; Blood Artist and the Cutthroat, exiled from the graveyard first, put
     onto the battlefield after. Blood Artist on Maya's side dies with them, and sees all three deaths. */
  const five = ["Swamp", "Swamp", "Swamp", "Swamp", "Swamp"];
  const cast = (mayas) => play([at(0, "battlefield", ...five, "Bear"), at(0, "hand", "Living Death"), at(0, "graveyard", ARTIST, CUTTHROAT), at(1, "battlefield", ...mayas)],
    [...five.map((tap) => ({tap})), {cast: "Living Death"}, {resolve: true}]);
  const s = cast(["Wall"]);
  eq([inPlay(s, ARTIST), inPlay(s, CUTTHROAT), triggersFrom(s)], [1, 1, []], "Living Death: what it puts onto the battlefield did not see what it sacrificed");
  eq(triggersFrom(cast(["Wall", ARTIST])), times(3, ARTIST), "and a Blood Artist sacrificed with the rest sees each of the three die, itself among them");
}
{
  const kill = (name, target, field, back, more = NOW) => play([at(0, "battlefield", ...field), at(0, "hand", name), at(0, "graveyard", ...back)],
    [{cast: name, targets: [{card: target}]}, {resolve: true}], more);
  eq(triggersFrom(kill("Kill Then Return", "Bear", ["Bear"], [ARTIST])), [], "destroyed, then returned: Blood Artist did not see the Bear die");
  /* Blood Artist itself destroyed and returned: it saw its own death as it was; the new object it became did not (CR 400.7). */
  eq(triggersFrom(kill("Kill Then Return", ARTIST, [ARTIST], [])), [ARTIST], "Blood Artist destroyed and returned: its own death once, looking back, and not again");
  eq(triggersFrom(kill("Return Then Kill", "Bear", ["Bear"], [ARTIST])), [ARTIST], "returned first, and the Bear destroyed after it: Blood Artist was there, and triggers");
  /* The Bear dies; it and Blood Artist return; both die in the wipe. Two deaths Blood Artist saw, not three. */
  eq(triggersFrom(kill("Kill, Return, Wipe", "Bear", ["Bear"], [ARTIST])), times(2, ARTIST), "returned between two deaths and dead by the end: it sees the wipe's two, not the one before it came");
  eq(triggersFrom(kill("Kill Then Create", "Bear", ["Bear"], [])), [], "a token made after the death did not see it");
  eq(triggersFrom(kill("Blink", "Bear", ["Bear", "Tally"], [])), ["Tally"], "the Bear exiled and returned: Tally, there throughout, sees it leave");
  eq(triggersFrom(kill("Blink", "Tally", ["Tally"], [])), ["Tally"], "Tally itself exiled and returned: it sees itself leave as it was, once, and not again as what it became");
}

/* ---- the other way: what leaves in the same event sees the rest go ---- */
{
  /* Damnation, over two that watch: each sees all three die (603.10a). */
  const four = ["Swamp", "Swamp", "Swamp", "Swamp"];
  const s = play([at(0, "battlefield", ...four, ARTIST, CUTTHROAT, "Bear"), at(0, "hand", "Damnation")], [...four.map((tap) => ({tap})), {cast: "Damnation"}, {resolve: true}]);
  eq(triggersFrom(s), [...times(3, ARTIST), ...times(3, CUTTHROAT)], "Damnation: Blood Artist, the Cutthroat and the Bear at once -- each of the two sees every one of the three die");
}

/* ---- a match launched before ---- */
eq(triggersFrom(victimize([ARTIST, TEYSA], [], {})), times(2, ARTIST), "a match without the key goes on as it was played: Blood Artist triggers, doubled by Teysa");
{
  /* At the table: the key saved with the match, and the game reopened and replayed. Rite, for nothing: ten cards milled, a Rat
     made and every creature sacrificed, and the creature cards returned -- Mourners, each gaining a life for a death it saw. */
  const defs = {
    Rite: spell("Mill ten cards. Create a Rat, then sacrifice all creatures you control. Return all creature cards from your graveyard to the battlefield.",
      [{effect: "mill", count: 10}, {effect: "createToken", count: 1, token: RAT}, {effect: "sacrificeAll", who: "you", selector: {types: ["Creature"]}}, RETURN_ALL]),
    Mourner: {types: ["Creature"], manaCost: "{9}", colors: [], power: 1, toughness: 1,
      abilities: [{id: "m", kind: "triggered", text: "Whenever a creature dies, you gain 1 life.", trigger: DIES, effects: [{effect: "gainLife", amount: 1}]}]},
  };
  const cards = (name) => (defs[name] ? structuredClone(defs[name]) : index.definition(name));
  const deck = Array.from({length: 60}, (_, i) => (i % 2 ? "Rite" : "Mourner"));
  for (const [name, more] of [["new", NOW], ["older", {}]]) {
    const storage = memoryStorage();
    const pod = {...more, passEmpty: true, seats: [{seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: deck}, {seatId: "maya", name: "Maya", pilot: "human", commander: [], cards: deck}]};
    const room = await startRoom({storage, matchId: name, cards, pod, seed: "rite-1"});
    const mourners = () => room.view("rob").state.players[0].zones.Battlefield.cards.filter((c) => c.name === "Mourner").length;
    let cast = false;
    for (let n = 0; n < 200; n += 1) {
      const seat = ["rob", "maya"].find((id) => room.view(id).decision);
      if (!seat) break;
      const v = room.view(seat), d = v.decision;
      if (cast && mourners() > 0 && d.kind === "priority" && v.state.stack.length === 0) break;
      const rite = d.kind === "priority" && seat === "rob" && !cast ? d.options.find((o) => o.act === "cast" && o.label.startsWith("Rite")) : undefined;
      if (rite) cast = true;
      const pass = d.kind === "priority" ? d.options.find((o) => o.act === "pass") : undefined;
      const answer = rite ? {indices: [rite.index]} : pass ? {indices: [pass.index]} : leastAnswer(d);
      await room.act(seat, {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: d.id, ...answer});
    }
    const back = mourners(), life = room.view("rob").state.players[0].life;
    ok(cast && back > 0, `${name}: Rite cast at the table, and Mourners returned`);
    eq(life, more.leavesLookBack ? 40 : 40 + back, `${name}: ${more.leavesLookBack ? "no Mourner saw the Rat die" : "each did, as it was"}`);
    eq((await createMatchStore(storage, name).loadMatch()).pod.leavesLookBack, more.leavesLookBack, `${name}: its saved pod says which rule it plays by`);
    eq((await openRoom({storage, matchId: name, cards})).fingerprint(), room.fingerprint(), `${name}: opened again, the same game`);
    ok((await replayMatch({storage, matchId: name, cards})).same, `${name}: and it replays to the same game`);
  }
  ok(/^ {6}leavesLookBack: true,$/m.test(readFileSync(new URL("../game/room/table.mjs", import.meta.url), "utf8")), "a table's new match carries the key");
}

console.log(`engine-dies-from-graveyard: ${checks} checks passed -- what came after a departure did not see it (Victimize, Living Death, a return, a token), nor doubled it; what was there did; what left in the same event sees the rest go; a match launched before plays on as it did.`);
