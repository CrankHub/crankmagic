/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE "TREY" PILOT (ROB-738, phase 2): the Hard scored pilot, with the habits of the person who plays these decks put in
   front of it. The habits are the plan's, checked against the fit games only, and are about kinds of card and the public
   board, never about a named card:

     a land goes down before anything, and in a main phase, not in upkeep;
     what to cast in its own main phase is chosen by a small ranking fitted to the fit games (fit.mjs; features.mjs),
     which can also choose to cast nothing; the Hard pilot still picks what a spell is aimed at, and a removal spell or a
     wipe it finds no worth in is passed over;
     on another's turn: a counterspell, removal or a fog as the Hard pilot reads it, a protection spell only when
     something of its own is being aimed at or a wipe is on the stack, and no other instant;
     who attacks is the Hard pilot's choice; they all go at the player with the most life, or at one they can kill.

   It keeps nothing between calls and reads only what the Hard pilot reads (the seat's view and public card facts), so a
   replay asks it again and gets the same answer. Everything it does not decide here, the Hard pilot does. */
import {mod} from "./lib.mjs";

const {seatPilot} = await mod("game/room/room.mjs");
const {scoredPilot} = await mod("game/engine/pilots/scored-pilot.mjs");
const {readOffer} = await mod("game/engine/pilots/windows.mjs");
const {kindOfCast, context, vectors, ranked} = await import("./features.mjs");

/* Hard, with the dials a thoughtful person plays with: answers engines and commanders that have paid off, watches a walker
   near its ultimate, leans on the seat that is ahead, wipes when well behind. No salt above Hard's cap. */
export const DIALS = {level: "hard", persona: null, saltCap: 0, risk: 0, grudge: 0.3, groupHug: 0, temperatureDelta: 0, politics: "neutral",
  walkerPressure: 0.3, ultimateWatch: 0.8, engineFocus: 0.8, wipeBehind: 0.5, leaderFocus: 0.6, openBoard: 0.5, dials: null};

const MAIN = ["MAIN1", "MAIN2"];
/* Fitted on the 12 fit games (fit.mjs, ridge 0.1; 38% agreement leaving one game out at a time, against 31% for always
   casting nothing). Weights only: nothing of any one game is in them. */
export const WEIGHTS = {commander: 1.996, ramp: 1.565, walker: 0.955, draw: -0.344, engine: 0.333, creature: 0.354, removal: -1.312, wipe: -1.255, protection: -1.217, counter: 0, combat: -1.365, other: 0.436, manaValue: 0.67, shareOfMana: -0.335, dearest: 0.361, rampLate: -1.734, wipeWhenBehind: 0.392, nothing: -0.146, nothingWithInstant: 1.189};
/* Kinds it casts even when the Hard pilot would wait for a better window: they develop its own board or hand. */
const DEVELOPS = ["commander", "ramp", "walker", "draw", "engine", "creature"];

/** Whether something of this seat's is being aimed at, or a wipe is coming. */
export function threatened(view, seat, facts) {
  const mine = new Set((view.players?.flatMap((p) => p.zones?.Battlefield?.cards ?? []) ?? []).filter((c) => c.controller === seat).map((c) => c.cardId));
  return (view.stack ?? []).some((e) => e.playerId !== seat
    && ((e.targets ?? []).flat().some((t) => t?.kind === "object" && mine.has(t.id)) || (e.name && facts(e.name)?.use?.cls === "wipe")));
}

/** The room's pilot maker with seat `treySeat` flown by this pilot and every other seat by the room's own. */
export const treyAt = (treySeat) => (given) => (given.seat === treySeat ? treyPilot(given) : seatPilot(given));
export const treyMaker = treyAt(0);

function treyPilot(given) {
  const facts = given.cards, seat = given.seat;
  const base = scoredPilot({...(given.rules ? {rules: given.rules} : {}), seat, cards: facts, deck: given.deck, setting: "hard", seed: given.seed, picks: given.picks,
    disposition: given.provocation === false ? {...DIALS, grudge: 0} : DIALS, pressured: given.pressure, ladder: given.ladder});

  const cost = (a) => (facts(a.label)?.manaValue ?? 0) + (a.x ?? 0);

  function choose(view, actions) {
    const me = view.players[seat];
    const ownMain = view.turnPlayerId === seat && MAIN.includes(view.phase) && (view.stackSize ?? 0) === 0;
    const pass = actions.find((a) => a.kind === "pass");
    const commanders = new Set((me.zones?.Command?.cards ?? []).filter((c) => c.commander).map((c) => c.cardId));
    const casts = actions.filter((a) => a.kind === "cast").map((a) => ({a, kind: kindOfCast(a, facts, commanders)}));
    /* Everything but casts and lands: what the Hard pilot needs beside the casts it is asked about (its taps are how it
       counts its mana). */
    const others = actions.filter((a) => a.kind !== "cast" && a.kind !== "play-land");
    const ask = (list) => base.choose(view, [...list, ...others]);

    if (!ownMain) {
      const danger = threatened(view, seat, facts);
      const allowed = casts.filter(({a, kind}) => ["counter", "removal", "combat"].includes(kind) || (kind === "protection" && danger)
        || (kind === "commander" && view.turnPlayerId !== seat && readOffer(a, facts)?.instant)).map(({a}) => a);
      /* A land waits for a main phase. */
      const lands = ["UPKEEP", "DRAW"].includes(view.phase) ? [] : actions.filter((a) => a.kind === "play-land");
      return base.choose(view, [...allowed, ...lands, ...others]);
    }

    const lands = actions.filter((a) => a.kind === "play-land");
    if (lands.length) return base.choose(view, [...lands, ...(pass ? [pass] : [])]);
    /* One candidate a card; its offers differ by what they are aimed at, which the Hard pilot picks. */
    const cards = [...new Set(casts.map((x) => x.a.objectId))].map((id) => {const mine = casts.filter((x) => x.a.objectId === id); return {offers: mine.map((x) => x.a), kind: mine[0].kind, manaValue: facts(mine[0].a.label)?.manaValue ?? 0};});
    if (cards.length) {
      const at = context({facts, mine: (me.zones?.Battlefield?.cards ?? []).map((x) => ({name: x.name, tapped: x.tapped === true})),
        theirs: view.players.filter((_, i) => i !== seat).map((p) => p.zones?.Battlefield?.cards?.length ?? 0), hand: (me.zones?.Hand?.cards ?? []).map((x) => x.name)});
      for (const card of ranked(WEIGHTS, vectors(cards, at)).map((i) => cards[i])) {
        const chosen = ask(card.offers);
        /* A tap is the Hard pilot starting to pay for it by hand. */
        if (card.offers.includes(chosen) || chosen.kind === "activate-mana") return chosen;
        if (DEVELOPS.includes(card.kind)) {
          const plain = card.offers.find((a) => !(a.targets ?? []).length && a.x === undefined);
          if (plain) return plain;
        }
      }
    }
    /* Nothing to cast: an ability worth taking, else pass. */
    return base.choose(view, others);
  }

  /* Attackers as the Hard pilot picks them; those it sends at players all go at one: a player these attackers can kill,
     the weakest such, else the one with the most life (then the most permanents). A planeswalker it chose to attack stays
     attacked. */
  function answer(view, choice) {
    const given = base.answer(view, choice);
    if (!String(choice.id).startsWith("declare-attackers") || !given.indices?.length) return given;
    const options = choice.options ?? [], seatOf = (label) => view.players.findIndex((p) => String(label).endsWith(` → ${p.name}`));
    const picked = given.indices.filter((i) => seatOf(options[i]?.label) >= 0);
    if (!picked.length) return given;
    const board = view.players[seat].zones?.Battlefield?.cards ?? [];
    const power = picked.reduce((n, i) => n + Math.max(0, board.find((x) => x.cardId === options[i].cardId)?.power ?? 0), 0);
    const open = [...new Set(options.map((o) => seatOf(o.label)).filter((i) => i >= 0))];
    const dead = open.filter((i) => view.players[i].life <= power).sort((x, y) => view.players[x].life - view.players[y].life);
    const size = (i) => view.players[i].zones?.Battlefield?.cards?.length ?? 0;
    const at = dead[0] ?? open.slice().sort((x, y) => view.players[y].life - view.players[x].life || size(y) - size(x) || x - y)[0];
    const indices = given.indices.map((i) => {
      if (!picked.includes(i)) return i;
      const to = options.findIndex((o) => o.cardId === options[i].cardId && seatOf(o.label) === at);
      return to < 0 ? i : to;
    });
    /* A player may charge to be attacked (CR 508.1h): the choice says each option's `mana` and what can be paid. */
    if (choice.budget && indices.reduce((n, i) => n + (options[i]?.mana ?? 0), 0) > choice.budget.most) return given;
    return {...given, indices};
  }

  return {...base, choose, answer};
}
