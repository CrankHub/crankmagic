/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* PHASE 0, CHECK 3 (ROB-738): do the AI seats share the board's blind spot -- mana from a source with a choice not
   counted when deciding what is castable? Five sources from the round 2 playtests, each set up as a player meets it
   (untapped, an empty pool, the match flags a real table sets), and asked three things: is the cast on the list of
   offers a seat is given (rules/actions.mjs, legalActions); is it on the list an AI seat adds by tapping by hand
   (rules/hand-taps.mjs); and does the Hard pilot then cast it. Run it again after a mana fix to see the difference.

   Usage: node tools/sim/table/mana-check.mjs */
import {mod} from "./lib.mjs";

const {createState, addObject} = await mod("game/engine/state/index.mjs");
const {projectFor} = await mod("game/engine/projection.mjs");
const {tableDefinition} = await mod("game/engine/cards/definitions.mjs");
const {legalActions, applyAction} = await mod("game/engine/rules/actions.mjs");
const {handTaps} = await mod("game/engine/rules/hand-taps.mjs");
const {scoredPilot} = await mod("game/engine/pilots/scored-pilot.mjs");
const {factsFrom, PILOT_RULES} = await mod("game/room/room.mjs");

const FLAGS = {pooledTaps: true, preparedTaps: true, xTaps: true, phyrexianTaps: true, permittedTaps: true, abilityTaps: true,
  abilityManaTaps: true, manaSplits: true, countedTaps: true, landTypeLoss: true, hybridTaps: true, flashbackTaps: true};
const facts = factsFrom((name) => tableDefinition(name));
const TREASURE = {card: "Treasure", types: ["Artifact"], subtypes: ["Treasure"], token: true,
  abilities: [{id: "treasure", kind: "mana", tapSelf: true, anyColor: true, sacrificeSelf: true}]};

function setup({hand, mine, theirs = ["Gigantosaurus"], ownTurn = true}) {
  const state = createState({matchId: "mana", seed: "mana", players: ["Me", "Other"].map((name) => ({name}))});
  Object.assign(state, {turn: 9, activePlayer: ownTurn ? 0 : 1, priorityPlayer: 0, phase: "MAIN1", ...FLAGS});
  const put = (owner, name, zone = "battlefield") => {
    const spec = name === "Treasure" ? TREASURE : {...tableDefinition(name), card: name};
    if (name !== "Treasure" && !tableDefinition(name)) throw new Error(`no definition for ${name}`);
    const id = addObject(state, {owner, controller: owner, ...spec}, zone, zone === "battlefield" ? undefined : owner);
    Object.assign(state.objects[id], {controlledSinceTurn: 0});
    return id;
  };
  for (const name of mine) put(0, name);
  for (const name of theirs) put(1, name);
  const id = put(0, hand, "hand");
  return {state, id};
}

/* What the Hard pilot does with these offers until it casts or passes. */
function pilotPlays(state, id) {
  const copy = structuredClone(state), did = [];
  for (let n = 0; n < 14; n += 1) {
    const offered = legalActions(copy, 0);
    const view = {...projectFor(copy, 0, {combat: true}), pilotRules: PILOT_RULES};
    const action = scoredPilot({rules: PILOT_RULES, seat: 0, cards: facts, setting: "hard", seed: "s", ladder: true}).choose(view, [...offered, ...handTaps(copy, 0, offered)]);
    const chosen = action.first ?? action;
    if (chosen.kind === "pass") return {cast: false, did: [...did, "pass"]};
    applyAction(copy, 0, chosen, {offered});
    did.push(`${chosen.kind} ${chosen.label ?? ""}`.trim());
    if (chosen.kind === "cast") return {cast: chosen.objectId === id, did};
    if (copy.awaiting) return {cast: false, did: [...did, "asked"]};
  }
  return {cast: false, did};
}

const CASES = [
  {what: "control: plain lands for {B}", hand: "Teysa Karlov", mine: ["Swamp", "Plains", "Island", "Island"]},
  {what: "Caves of Koilos for {B}", hand: "Teysa Karlov", mine: ["Caves of Koilos", "Plains", "Island", "Island"]},
  {what: "Talisman of Creativity for {R}", hand: "Goblin Chieftain", mine: ["Talisman of Creativity", "Mountain", "Island"]},
  {what: "a Treasure for {R}", hand: "Faithless Looting", mine: ["Treasure"]},
  {what: "Selvala's {G},{T}: X mana", hand: "Rampaging Baloths", mine: ["Selvala, Heart of the Wilds", "Forest", "Gigantosaurus"]},
  {what: "Interplanar Beacon for a planeswalker", hand: "The Eternal Wanderer", mine: ["Interplanar Beacon", "Plains", "Plains", "Plains", "Plains", "Plains"]},
  {what: "control: plain lands, instant on another turn", hand: "Doom Blade", mine: ["Swamp", "Plains"], ownTurn: false},
  {what: "Caves of Koilos for {B}, instant on another turn", hand: "Doom Blade", mine: ["Caves of Koilos", "Plains"], ownTurn: false},
  {what: "a Talisman of Indulgence for {B}, instant on another turn", hand: "Doom Blade", mine: ["Talisman of Indulgence", "Island"], ownTurn: false},
];

for (const c of CASES) {
  try {
    const {state, id} = setup(c);
    const offered = legalActions(state, 0);
    const listed = offered.some((a) => a.kind === "cast" && a.objectId === id);
    const byHand = handTaps(state, 0, offered).some((a) => a.kind === "cast" && a.objectId === id);
    const pilot = pilotPlays(state, id);
    console.log(JSON.stringify({case: c.what, card: c.hand, offered: listed, offeredByHandTaps: byHand, hardPilotCasts: pilot.cast, did: pilot.did.join(" > ")}));
  } catch (error) {console.log(JSON.stringify({case: c.what, error: String(error.message).slice(0, 200)}));}
}
