/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* AN AI SEAT USES ALL ITS MANA (Linear ROB-704; docs/ai-players/GUIDANCE-2026-12-25.md, 4.3, case 3). In Rob's games Unclaimed Territory was
 * tapped six times, all colorless, in a Wizard deck whose commander is a Wizard; Path of Ancestry never was; Talisman of Indulgence and
 * Fetid Heath made only colorless -- and commanders sat in the command zone. The casts those sources pay for (rules/hand-taps.mjs) are
 * checked here by making the taps and the cast with the rules engine, and a whole game is played with each kind of match.
 */
import assert from "node:assert/strict";
import {memoryStorage} from "../game/engine/storage.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {hashState} from "../game/engine/journal.mjs";
import {tableDefinition} from "../game/engine/cards/definitions.mjs";
import {legalActions, applyAction} from "../game/engine/rules/actions.mjs";
import {handTaps} from "../game/engine/rules/hand-taps.mjs";
import {housePilot} from "../game/engine/pilots/house-pilot.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";
import {nameFor} from "../game/engine/pilots/naming.mjs";
import {startRoom, factsFrom, PILOT_RULES} from "../game/room/room.mjs";
import {replayMatch} from "../game/room/replay.mjs";
import {table, cards, counted, LEVELS} from "./helpers/ladder-table.mjs";

const t0 = counted(assert), {eq, ok} = t0;
const KESS = "Kess, Dissident Mage", TEYSA = "Teysa Karlov", KARLOV = "Karlov of the Ghost Council", AZAMI = "Azami, Lady of Scrolls";
const pilotAt = (level) => (level ? scoredPilot({seat: 0, cards, setting: level, seed: "s", ladder: true}) : housePilot({seat: 0, cards}));

/* A turn with this spell and these sources, a [name, what it is] each. */
function turn(spells, sources, life = 40) {
  const t = table({lives: [life, 40, 40, 40]}), ids = [spells].flat().map((name) => t.hand(name));
  for (const s of sources) {const [name, more] = [s].flat(); t.real(0, name, more ?? {});}
  Object.assign(t.state, {priorityPlayer: 0, pooledTaps: true, hybridTaps: true, xTaps: true, phyrexianTaps: true, abilityTaps: true});
  return {...t, ids};
}
const found = (t) => handTaps(t.state, 0, legalActions(t.state, 0));
/* What the seat does until it casts or passes, the taps by what they made. */
function plays(t, level = "hard") {
  const did = [];
  for (let n = 0; n < 12; n += 1) {
    const offered = legalActions(t.state, 0), view = {...projectFor(t.state, 0), pilotRules: 3};
    const chosen = pilotAt(level).choose(view, [...offered, ...handTaps(t.state, 0, offered)]), action = chosen.first ?? chosen;
    if (action.kind === "pass") return [...did, "pass"];
    applyAction(t.state, 0, action, {offered});
    if (t.state.awaiting) return [...did, "asked"];
    if (action.kind === "cast") return [...did, `cast ${action.label}`];
    did.push(`${action.label}: ${Object.entries(action.mana).map(([k, v]) => k.repeat(v)).join("")}`);
  }
  return did;
}

/* ---- Each kind of source, at the floor and every level ---- */
const wizard = ["Unclaimed Territory", {chosen: "Wizard"}];
for (const [what, spell, sources, uses, lost] of [
  ["mana for a chosen creature type", AZAMI, [wizard, "Island", "Island", "Swamp", "Swamp"], "Unclaimed Territory: U", 0],
  ["a color that costs a life", KESS, ["Talisman of Indulgence", "Swamp", "Island", "Island"], "Talisman of Indulgence: R", 1],
  ["a filter land", TEYSA, ["Fetid Heath", "Swamp", "Swamp", "Swamp"], "Fetid Heath: W", 0],
  ["a Signet", TEYSA, ["Orzhov Signet", "Swamp", "Swamp", "Swamp"], "Orzhov Signet: WB", 0],
  ["a land that costs a life each time", KARLOV, ["Mana Confluence", "Swamp"], "Mana Confluence: W", 1],
]) for (const level of [null, ...LEVELS]) {
  const t = turn(spell, sources);
  ok(!legalActions(t.state, 0).some((a) => a.kind === "cast"), `${what}: the cast is not on offer`);
  const did = plays(t, level);
  ok(did.at(-1) === `cast ${spell}` && did.some((d) => d.startsWith(uses)), `${what}: ${level ?? "the floor"} taps for it and casts ${spell} (${did.join("; ")})`);
  eq(t.state.players[0].life, 40 - lost, "for what that costs and no more");
}

/* ---- What is found, and what is not ---- */
{
  const t = turn(AZAMI, [wizard, "Island", "Island", "Swamp", "Swamp"]), before = hashState(t.state), offered = legalActions(t.state, 0), [cast] = handTaps(t.state, 0, offered);
  eq([cast.kind, cast.objectId, cast.price, offered.includes(cast.first)], ["cast", t.ids[0], 0, true], "the cast as the rules would offer it, with the first tap, one of the offers");
  eq(hashState(t.state), before, "and the game is only read");
  eq(handTaps(t.state, 0, offered), [cast], "the same every time");
  const late = turn("Doom Blade", ["Talisman of Indulgence", "Island"]); late.real(1, "Llanowar Elves");
  eq(found(late).length, 1, "an instant is found in its main phase");
  late.state.phase = "UPKEEP";
  eq(found(late), [], "and nothing outside it");
}
eq(found(turn(AZAMI, [["Unclaimed Territory", {chosen: "Elf"}], "Island", "Island", "Swamp", "Swamp"])), [], "mana for Elves casts no Wizard");
eq(found(turn(KESS, [["Unclaimed Territory", {chosen: "Elf"}], "Mana Confluence", "Island", "Swamp", "Swamp"])).map((a) => a.price), [0.25], "mana it may not spend on the spell stands in no other's way");
eq(found(turn(AZAMI, [...Array(8).fill("Mana Confluence"), ...Array(5).fill(["Unclaimed Territory", {chosen: "Wizard"}])])).map((a) => a.price), [0], "of many ways, the one that costs least");
{
  const t = turn([TEYSA, "Vampire of the Dire Moon"], ["Orzhov Signet", "Swamp", "Swamp", "Swamp"]);
  eq(plays(t).at(-1), `cast ${TEYSA}`, "a filter is counted among its mana: the bigger spell, not the one it could cast without");
}
eq(found(turn("Counterspell", [wizard, "Island"])), [], "and mana for creatures no instant");
eq(found(turn(KARLOV, ["Swamp", "Swamp", "Island"])), [], "a color it does not have is not found");
eq(found(turn(AZAMI, ["Island", "Island", "Island", "Swamp", "Swamp"])), [], "a cast already on offer is not found twice");
eq(found(turn(KARLOV, ["Mana Confluence", "Swamp"], 3)), [], "at three life it pays none");
eq(found(turn(KARLOV, ["Mana Confluence", "Swamp"], 4)).length, 1, "at four, one");
eq(found(turn(KARLOV, ["Mana Confluence", "Caves of Koilos"]))[0].price, 0.5, "two painful lands cost two lives");
eq(found(turn(KESS, ["Talisman of Indulgence", "Talisman of Indulgence", "Swamp", "Island", "Island"])).map((a) => a.price), [0.25], "and only one of two Talismans is painful when one color is missing");

/* ---- The type and the color it names ---- */
{
  const t = table(), kess = t.real(0, KESS);
  t.state.objects[kess].isCommander = true;
  const view = () => {const v = projectFor(t.state, 0); for (const c of v.players[0].zones.Battlefield.cards) if (c.cardId === kess) c.commander = true; return v;};
  const facts = factsFrom(tableDefinition), ask = (labels, deck, id = "entering-choose:9") => nameFor(view(), 0, {id, options: labels.map((label, index) => ({index, label}))}, deck, facts);
  const TYPES = ["Advisor", "Elf", "Human", "Wizard"], elves = [...Array(3).fill(0)].flatMap(() => ["Llanowar Elves"]), wizards = ["Azami, Lady of Scrolls", "Naban, Dean of Iteration", "Inalla, Archmage Ritualist"];
  ok(["Human", "Wizard"].includes(TYPES[ask(TYPES, elves)]), "its commander's type before its deck's");
  eq(TYPES[ask(TYPES, ["Niv-Mizzet, Parun", ...wizards])], "Wizard", "and of the commander's, the one most of the deck shares");
  eq(TYPES[ask(TYPES, ["Niv-Mizzet, Parun", ...wizards], "chooseType:0:3")], "Wizard", "as an effect asks it too");
  const COLORS = ["White", "Blue", "Black", "Red", "Green"];
  t.real(0, "Island"); t.real(0, "Swamp");
  eq(COLORS[ask(COLORS, [])], "Red", "a color: the one its commander needs and nothing of its own makes");
  eq([ask(TYPES, wizards, "sacrifice:0:3"), ask(["Goblin"], wizards)], [null, null], "any other question, or a type it has none of, is the pilot's own to answer");
}

/* ---- Case 3, a whole game: Unclaimed Territory the only source of red ---- */
{
  ok(PILOT_RULES >= 3, "a new match's seats tap by hand");
  const kess = (land) => ({commander: [KESS], cards: [...Array(16).fill(land), ...Array(14).fill("Island"), ...Array(14).fill("Swamp"), ...Array(55).fill("Naban, Dean of Iteration")]});
  const IDLE = {commander: ["Ezuri, Renegade Leader"], cards: [...Array(98).fill("Forest"), "Llanowar Elves"]};
  const game = async (pilotRules, land = "Unclaimed Territory") => {
    const storage = memoryStorage(), args = {storage, cards: tableDefinition, matchId: "m"};
    const room = await startRoom({...args, seed: "wizards", pod: {passEmpty: true, pooledTaps: true, hybridTaps: true, pilotPicks: true, pilotLadder: true, ...(pilotRules ? {pilotRules} : {}), seats: [
      {seatId: "s0", name: "Person", pilot: "human", ...IDLE}, {seatId: "s1", name: "Rook", pilot: "house", level: "hard", ...kess(land)}]}});
    for (let n = 1; room.status !== "finished" && n < 600; n += 1) {
      const v = room.view(room.waitingOn), o = v.decision.options;
      const option = o.find((x) => /keep/i.test(x.label ?? "")) ?? o.find((x) => x.act === "pass");
      await room.act(v.seatId, {kind: "answer", actionId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, revision: v.revision, choiceId: v.decision.id,
        indices: option ? [option.index] : Array.from({length: v.decision.min ?? 0}, (_, i) => o[i].index)});
    }
    eq(room.status, "finished", "the game ends");
    return {storage, cast: room.behavior.s1.commander.cast};
  };
  const [now, before] = [await game(PILOT_RULES), await game(2)];
  ok(now.cast !== null, "the Wizard deck casts its commander");
  eq(before.cast, null, "which a match from before never did");
  eq((await game(2, "Mana Confluence")).cast, null, "nor with a land that costs a life");
  ok((await replayMatch({storage: now.storage, cards: tableDefinition, matchId: "m"})).same, "and the game replays the same");
}

console.log(`engine-hand-taps: ${t0.checks} checks passed`);
