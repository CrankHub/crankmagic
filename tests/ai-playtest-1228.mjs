/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT THE PLAYTESTS OF DECEMBER 28 SHOWED THE AI SEATS DOING (Linear ROB-732): each finding a board, as a match from `pilotRules` 10 plays it
 * and as one from before does, since an older match replays as it was played. The plays the report asked to keep are at the end.
 */
import assert from "node:assert/strict";
import {table, moment, spell, on, cards, counted, PASS} from "./helpers/ladder-table.mjs";
import {scoredPilot} from "../game/engine/pilots/scored-pilot.mjs";
import {PLAYTEST_RULES, KEPT_RULES} from "../game/engine/pilots/ladder.mjs";
import {seatPilot} from "../game/room/room.mjs";
import {dispositionFor} from "../game/engine/pilots/roster.mjs";

const tally = counted(assert), {eq, ok} = tally;
const NEW = PLAYTEST_RULES, OLD = PLAYTEST_RULES - 1;
const seen = (t, at, rules, extra = {}) => ({...moment(t, at), pilotRules: rules, pilotDeeds: {did: {}, gained: {}}, pilotGoing: [], ...extra});
const pilot = (rules, {level = "hard", persona = null, seed = "s", ladder = true, deck = []} = {}) =>
  scoredPilot({seat: 0, cards, deck, setting: level, seed, ladder, rules, disposition: persona ? dispositionFor(level, persona) : null});
const offer = (id, label, targets = [], extra = {}) => ({kind: "cast", objectId: id, label, from: "hand", targets, ...extra});
const lands = (ids) => ids.map((objectId) => ({kind: "activate-mana", objectId}));
const says = (rules, t, at, offers, options) => {const a = pilot(rules, options).choose(seen(t, at, rules), [PASS, ...offers]); return a.kind === "pass" ? "pass" : a.label ?? a.kind;};
const both = (t, at, offers, options) => [says(OLD, t, at, offers, options), says(NEW, t, at, offers, options)];
const picked = (rules, t, choice, extra = {}, options) => pilot(rules, options).answer(seen(t, extra.at ?? {}, rules), choice).indices;
const END = {phase: "END_OF_TURN", turn: 3};
const player = (id) => ({kind: "player", id});

/* ---- 3a: a Hard seat with no persona counters, wherever a table seats one ---- */
{
  const t = table(); t.creature(1, 2, 2);
  const at = {turn: 1, stack: [spell(1, "Doubling Season")]}, offers = [offer(900, "Counterspell", on(700), {hostile: true})];
  const share = (make) => Array.from({length: 200}, (_, i) => make(`seed-${i}`).choose(seen(t, at, OLD), [PASS, ...offers])).filter((a) => a.kind === "cast").length / 200;
  const seated = share((seed) => seatPilot({seat: 0, cards, level: "hard", seed, ladder: true, rules: OLD}));
  ok(seated > 0.55 && seated < 0.75, `as a table seats it, with no persona, it counters a worthy spell about 65% of the time (${seated})`);
  /* The seat that never did is the Veteran, Hard with a model to ask, which the room answers for as Hard: the ladder had left it out. */
  const veteran = (rules) => share((seed) => {const p = seatPilot({seat: 0, cards, level: "llm", seed, ladder: true, rules}); return {choose: (v, a) => p.choose({...v, pilotRules: rules}, a)};});
  eq([veteran(OLD), veteran(NEW)], [0, seated], "the Veteran never countered, and now does as Hard does");
}

/* ---- 3b: the commander is cast ---- */
{
  /* Ashling stands in the command zone under her front's name alone. */
  const t = table(), ids = t.lands(3, "Mountain");
  const offers = [offer(900, "Ashling, Rekindled", [], {from: "command"}), offer(901, "Goblin Matron"), ...lands(ids)];
  eq(both(t, {}, offers), ["Goblin Matron", "Ashling, Rekindled"], "a double-faced commander is known by its front, and comes first");
  /* More than a dozen spells it could cast, every one of them dearer. */
  const u = table(), many = u.lands(9, "Mountain");
  const full = Array.from({length: 13}, (_, i) => offer(910 + i, "Siege-Gang Commander")), purphoros = offer(900, "Purphoros, God of the Forge", [], {from: "command"});
  eq(both(u, {}, [...full, purphoros, ...lands(many)]), ["Siege-Gang Commander", "Purphoros, God of the Forge"], "a full hand does not crowd it out");
  /* One source, two mana. */
  const v = table(), three = [...v.lands(2, "Mountain"), v.real(0, "Sol Ring")];
  eq(both(v, {}, [offer(901, "Goblin Matron"), purphoros, ...lands(three)]), ["Goblin Matron", "Purphoros, God of the Forge"], "what a Sol Ring pays for is on offer, so it can be paid for");
}

/* ---- A2: a turn is not spent on keeping mana up alone ---- */
{
  const t = table(); t.hand("Utter End"); t.real(1, "Doubling Season"); t.real(1, "Serra Angel");
  const ids = t.lands(5, "Plains"), four = offer(900, "Dictate of Erebos"), two = offer(901, "Arcane Signet");
  eq(both(t, {}, [four, ...lands(ids)]), ["pass", "Dictate of Erebos"], "with nothing it could cast beside the mana it keeps up, it builds its board");
  eq(both(t, {}, [four, two, ...lands([...ids, ...t.lands(1)])]), ["Arcane Signet", "Arcane Signet"], "with something that fits beside it, the mana is still kept");
  /* Rob's ladder keeps a counterspell's mana up for a seat clearly ahead (ROB-693), and still does. */
  const c = table({lives: [30, 40, 30, 30]}); c.hand("Counterspell"); for (let i = 0; i < 5; i += 1) c.creature(1, 1, 20); c.real(1, "Doubling Season");
  eq(both(c, {}, [offer(900, "Steel Leaf Champion"), ...lands(c.lands(4))]), ["pass", "pass"], "the mana for a counterspell is still kept for a seat clearly ahead");
  /* The land a Bauble finds. */
  const u = table(), mana = u.lands(3), bauble = u.real(0, "Wayfarer's Bauble");
  const ability = cards("Wayfarer's Bauble").activated[0].id;
  eq(both(u, {}, [{kind: "activate", objectId: bauble, label: "Wayfarer's Bauble", abilityId: ability, targets: []}, ...lands(mana)]), ["pass", "Wayfarer's Bauble"], "Wayfarer's Bauble finds its land");
}

/* ---- An answer is kept from anything smaller than the best it could take (ROB-741), from `pilotRules` 11 ---- */
{
  const t = table(); t.creature(0, 3, 3); t.creature(0, 3, 3); t.hand("Utter End");
  const wall = t.creature(1, 4, 5), small = t.creature(2, 1, 1), season = t.real(1, "Doubling Season"), pay = lands(t.lands(8, "Plains"));
  const end = (id) => offer(900, "Utter End", on(id), {hostile: true}), shots = [end(wall), end(season)], five = offer(901, "Dictate of Erebos");
  const three = (offers, at = {}) => [OLD, NEW, KEPT_RULES].map((rules) => says(rules, t, at, offers));
  eq(three([...shots, ...pay]), ["Utter End", "Utter End", "pass"], "Utter End is not shot at a blocker while it could take a Doubling Season");
  eq(pilot(NEW).choose(seen(t, {}, NEW), [PASS, ...shots, ...pay]).targets, on(wall), "as it was, at the blocker");
  eq(pilot(KEPT_RULES).choose(seen(t, END, KEPT_RULES), [PASS, ...shots]).targets, on(season), "it waits for the end of the turn before its own, and takes the Doubling Season");
  eq(says(KEPT_RULES, t, {}, [...shots, five, ...pay]), "Dictate of Erebos", "and the seat builds its board meanwhile");
  eq(pilot(KEPT_RULES).choose(seen(t, {}, KEPT_RULES), [PASS, end(wall), end(small), ...pay]).targets, on(wall), "with nothing better for it to take, a blocker is still cleared for the attack");
  /* Each card is asked for itself: a better target that only another card has on offer holds nothing back. */
  eq(says(KEPT_RULES, t, {}, [end(wall), offer(903, "Utter End", on(season), {hostile: true}), ...pay]), "Utter End", "what another card could take does not keep this one");
}

/* ---- A3: a spell that does nothing, or helps an opponent, is not cast ---- */
{
  const t = table(); t.creature(1, 4, 4); t.creature(0, 2, 2);
  eq(both(t, END, [offer(900, "Secure the Wastes", [], {x: 0})]), ["Secure the Wastes", "pass"], "no tokens for X of 0");
  eq(says(NEW, t, END, [offer(900, "Secure the Wastes", [], {x: 3}), offer(900, "Secure the Wastes", [], {x: 0})]), "Secure the Wastes", "three for 3");
  const rally = offer(900, "Rally the Ancestors", [], {x: 2});
  eq(both(t, END, [rally]), ["Rally the Ancestors", "pass"], "Rally the Ancestors with nobody in the graveyard");
  const g = table(); g.hand("Island"); const dead = g.hand("Blood Artist"); g.state.players[0].hand = g.state.players[0].hand?.filter((id) => id !== dead);
  const v = seen(g, END, NEW); v.players[0].zones.Graveyard.cards = v.players[0].zones.Hand.cards.filter((c) => c.name === "Blood Artist");
  eq(pilot(NEW).choose(v, [PASS, rally]).label, "Rally the Ancestors", "and with one there it is cast");
  eq(both(t, END, [offer(900, "Fractal Anomaly")]), ["Fractal Anomaly", "pass"], "Fractal Anomaly with no card drawn this turn");

  const journey = [offer(900, "Journey to Nowhere"), ...lands(t.lands(2, "Plains"))];
  const none = table(); none.creature(0, 5, 5);
  eq(both(none, {}, journey), ["Journey to Nowhere", "pass"], "Journey to Nowhere with nobody's creature but its own");
  const big = table(); big.creature(1, 6, 6);
  eq(says(NEW, big, {}, journey), "Journey to Nowhere", "and with a 6/6 across the table it is cast");

  const m = table(), mine = m.creature(0, 6, 6), wall = m.creature(0, 1, 4), theirs = m.creature(1, 8, 8); m.creature(2, 7, 7);
  const fell = (id) => offer(900, "Fell the Mighty", on(id)), pay = lands(m.lands(5, "Plains"));
  const aim = pilot(NEW).choose(seen(m, {}, NEW), [PASS, fell(theirs), fell(wall), fell(mine), ...pay]);
  eq(aim.targets, on(mine), "Fell the Mighty at its own largest creature, which spares it and takes both of theirs");
  const poor = table(), best = poor.creature(0, 9, 9), small = poor.creature(1, 1, 1); poor.creature(2, 2, 2);
  eq(says(NEW, poor, {}, [offer(900, "Fell the Mighty", on(small)), offer(900, "Fell the Mighty", on(best)), ...pay]), "pass", "and not at all where its own best creature is what it takes");

  const h = table(), two = h.creature(0, 2, 2), six = h.creature(1, 6, 6), pays = lands(h.lands(3, "Mountain"));
  eq(both(h, {}, [offer(900, "Hard-Hitting Question", [...on(two), ...on(six)]), ...pays]), ["Hard-Hitting Question", "pass"], "Hard-Hitting Question for 2 at a 6/6");
  const strong = h.creature(0, 7, 7);
  eq(says(NEW, h, {}, [offer(900, "Hard-Hitting Question", [...on(two), ...on(six)]), offer(900, "Hard-Hitting Question", [...on(strong), ...on(six)]), ...pays]), "Hard-Hitting Question", "for 7 it is");

  const p = table(), own = p.creature(0, 3, 3), other = p.creature(1, 5, 5), offense = (who, id) => offer(900, "Practiced Offense", [player(who), ...on(id)]), w = lands(p.lands(3, "Plains"));
  eq(says(NEW, p, {}, [offense(1, own), offense(1, other), offense(0, other), ...w]), "pass", "Practiced Offense never grows an opponent's creatures");
  eq(pilot(NEW).choose(seen(p, {}, NEW), [PASS, offense(1, other), offense(0, other), offense(0, own), ...w]).targets, [player(0), ...on(own)], "it grows its own");
}

/* ---- A3, A4: what a permanent takes as it enters, and damage by the power of what entered ---- */
const trigger = (name, targets, extra = {}) => ({id: "trigger-targets:55", title: `Choose targets for ${name}`, mode: "one", min: 1, max: 1, options: targets.map((t, index) => ({index, targets: [t], hostile: t.kind === "object", ...extra}))});
const from = (name) => ({at: {stack: [{stackId: 55, name, kind: "ability", playerId: 0, targets: []}]}});
{
  const t = table(), stone = t.real(1, "Mind Stone"), giant = t.creature(1, 39, 39, ["Indestructible"]);
  const choice = trigger("Deputy of Detention", [...on(stone), ...on(giant)]);
  eq([picked(OLD, t, choice, from("Deputy of Detention")), picked(NEW, t, choice, from("Deputy of Detention"))], [[0], [1]], "Deputy of Detention exiles the 39/39, indestructible or not, over the Mind Stone");

  const s = table(), own = s.creature(0, 3, 3), his = s.creature(1, 6, 6), quiet = trigger("Sower of Temptation", [...on(own), ...on(his)], {hostile: undefined});
  eq(picked(NEW, s, quiet, from("Sower of Temptation")), [1], "Sower of Temptation takes an opponent's creature, not its own");

  const u = table(), solemn = u.real(1, "Solemn Simulacrum"), lord = u.real(1, "Goblin Chieftain");
  for (let i = 0; i < 4; i += 1) u.real(1, "Goblin Matron");
  const j = trigger("Journey to Nowhere", [...on(solemn), ...on(lord)]);
  eq(picked(NEW, u, j, from("Journey to Nowhere")), [1], "Journey to Nowhere takes the lord of four Goblins over Solemn Simulacrum");

  const w = table({lives: [40, 40, 12, 40]}), titan = w.creature(1, 6, 6), bear = w.creature(2, 2, 2); w.creature(0, 3, 3);
  const surge = (list) => trigger("Warstorm Surge", list);
  eq(picked(NEW, w, surge([...on(titan), ...on(bear), player(1)]), from("Warstorm Surge")), [1], "Warstorm Surge for 3 kills the 2/2 it can, not the 6/6 it cannot");
  eq(picked(NEW, w, surge([...on(titan), player(1)]), from("Warstorm Surge")), [1], "and with nothing it can kill, it goes at a player");
}

/* ---- A5: blocks ---- */
const blocksOf = (rules, t, attacks) => {
  const v = seen(t, {phase: "COMBAT_DECLARE_BLOCKERS", turn: 1, combat: {attackingPlayerId: 1, attacks: attacks.map((attacker) => ({attacker, defender: 0, blockers: [], blocked: false}))}}, rules);
  const able = v.players[0].zones.Battlefield.cards.filter((c) => c.types.includes("Creature"));
  const options = able.flatMap((b) => attacks.map((attackerId) => ({cardId: b.cardId, attackerId}))).map((o, index) => ({index, ...o}));
  return pilot(rules).answer(v, {id: "declare-blockers:0", mode: "many", min: 0, max: able.length, options}).indices.map((i) => options[i].cardId).sort((a, b) => a - b);
};
{
  const t = table({lives: [5, 40, 40, 40]}), a = t.creature(0, 1, 4), b = t.creature(0, 1, 4), hit = t.creature(1, 10, 10, ["Trample"]);
  eq([blocksOf(OLD, t, [hit]).length, blocksOf(NEW, t, [hit])], [1, [a, b]], "at 5 life both creatures go in front of a 10/10 with trample, which one alone does not stop");
  const u = table({lives: [10, 40, 40, 40]}), deputy = u.real(0, "Deputy of Detention"), body = u.creature(0, 2, 3), wide = u.creature(1, 39, 39);
  ok(deputy < body, "the Deputy is the first of two alike");
  eq([blocksOf(OLD, u, [wide]), blocksOf(NEW, u, [wide])], [[deputy], [body]], "what holds a card in exile is not the one it throws away");
  const c = table({lives: [30, 40, 40, 40]}); c.creature(0, 6, 6); c.creature(0, 5, 5); const token = c.creature(0, 1, 1), cactuar = c.creature(1, 10000, 7);
  eq(blocksOf(NEW, c, [cactuar]), [token], "a token meets what kills whatever blocks it, not one of its two biggest creatures");
}

/* ---- A5: attacks ---- */
{
  const t = table({players: 2}), angel = t.creature(0, 5, 5, ["Flying", "Vigilance"]);
  for (let i = 0; i < 3; i += 1) t.creature(1, 2, 3, ["Indestructible", "Reach"]);
  const choice = {id: "declare-attackers:0", mode: "many", min: 0, max: 1, options: [{index: 0, cardId: angel, defenderId: 1}]};
  eq([picked(OLD, t, choice), picked(NEW, t, choice)], [[0], []], "a lone Angel does not fly into three indestructible blockers");
  const u = table({players: 2}), free = u.creature(0, 5, 5, ["Flying"]); u.creature(1, 2, 3, ["Indestructible"]);
  eq(picked(NEW, u, {...choice, options: [{index: 0, cardId: free, defenderId: 1}]}), [0], "and flies over those who cannot reach it");
}

/* ---- A7: cards Hard never cast ---- */
{
  const g = table(); const pay = lands(g.lands(3, "Plains")); g.hand("Blood Artist");
  const view = (rules) => {const v = seen(g, {}, rules); v.players[0].zones.Graveyard.cards = v.players[0].zones.Hand.cards; return v;};
  const back = view(NEW).players[0].zones.Graveyard.cards[0].cardId, offers = [PASS, offer(900, "Sevinne's Reclamation", on(back), {hostile: true}), ...pay];
  eq([OLD, NEW].map((rules) => pilot(rules).choose(view(rules), offers).label ?? "pass"), ["pass", "Sevinne's Reclamation"], "Sevinne's Reclamation brings a card back: a spell that copies itself turns nobody else's");
  /* Reanimate names a card in anybody's graveyard, which the engine's offers call hostile: this seat's gain all the same. */
  const y = table(), black = lands(y.lands(3, "Swamp")); y.hand("Blood Artist"); y.hand("Serra Angel");
  const graves = (rules) => {const v = seen(y, {}, rules), [small, large] = v.players[0].zones.Hand.cards; v.players[0].zones.Graveyard.cards = [small]; v.players[1].zones.Graveyard.cards = [large]; return v;};
  const [artist, angelic] = seen(y, {}, NEW).players[0].zones.Hand.cards.map((c) => c.cardId);
  const raise = [PASS, offer(900, "Reanimate", on(artist), {hostile: true}), offer(900, "Reanimate", on(angelic), {hostile: true}), ...black];
  eq([OLD, NEW].map((rules) => pilot(rules).choose(graves(rules), raise).label ?? "pass"), ["pass", "Reanimate"], "Reanimate is cast");
  eq(pilot(NEW).choose(graves(NEW), raise).targets, on(angelic), "for the better creature, though it lies in an opponent's graveyard");
  const t = table(), w = lands(t.lands(3, "Plains")), rendezvous = (id) => offer(900, "Secret Rendezvous", [player(id)], {hostile: false});
  t.creature(1, 9, 9); t.creature(1, 9, 9);
  eq(both(t, {}, [rendezvous(1), rendezvous(2), ...w]), ["pass", "Secret Rendezvous"], "Secret Rendezvous is cast");
  ok(pilot(NEW).choose(seen(t, {}, NEW), [PASS, rendezvous(1), rendezvous(2), ...w]).targets[0].id === 2, "with an opponent who is not the one to fear");
  const e = table(), axe = e.real(0, "Leyline Axe"), mine = e.creature(0, 4, 4), equip = {kind: "activate", objectId: axe, label: "Leyline Axe", abilityId: cards("Leyline Axe").activated[0].id, targets: on(mine)}, three = lands(e.lands(3, "Mountain"));
  eq(both(e, {}, [equip, ...three]), ["pass", "Leyline Axe"], "Leyline Axe goes on a creature");
  Object.assign(e.state.objects[axe], {attachedTo: mine}); e.state.objects[mine].attachments = [axe];
  eq(says(NEW, e, {}, [equip, ...three]), "pass", "and stays there");
  const r = table(), angel = r.real(0, "Serra Angel");
  const at = {turn: 1, stack: [spell(1, "Murder", on(angel))]};
  ok(Array.from({length: 50}, (_, i) => says(NEW, r, at, [offer(900, "Rebuff the Wicked", on(700))], {seed: `x${i}`})).includes("Rebuff the Wicked"), "Rebuff the Wicked saves the Angel from Murder");
}

/* ---- A6: the plays to keep ---- */
{
  const t = table(), general = t.real(1, "Teysa Karlov", {commander: true}), body = t.creature(2, 2, 2), at = {phase: "END_OF_TURN", turn: 3};
  eq(pilot(NEW).choose(seen(t, at, NEW), [PASS, offer(900, "Mortify", on(body)), offer(900, "Mortify", on(general))]).targets, on(general), "Mortify on the commander");
  const w = table(); w.creature(0, 0, 4); w.creature(0, 0, 5); w.creature(1, 5, 5); w.creature(2, 6, 6);
  eq(says(NEW, w, {}, [offer(900, "Wave of Reckoning"), ...lands(w.lands(5, "Plains"))]), "Wave of Reckoning", "Wave of Reckoning over a board of walls");
  const m = table({lives: [6, 40, 40, 40]}), a = m.creature(0, 1, 1), b = m.creature(0, 1, 1), menace = m.creature(1, 7, 7, ["Menace"]);
  eq(blocksOf(NEW, m, [menace]), [a, b], "two chump blocks for a creature with menace");
}

console.log(`ai-playtest-1228: ${tally.checks} checks passed -- a Hard seat casts its commander, builds rather than only holds mana, spends no card on nothing, and aims and blocks by what a card does.`);
