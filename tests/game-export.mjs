/* THE OWNER'S GAME EXPORT AND ITS REPORT (Rob, 2026-12-21, ROB-668: "export game logs from the prior 24 hours for all games
 * played on Crank Magic ... the detail that an AI system would need to evaluate and fine-tune the decks").
 * cloud/game-export.mjs (GET /api/admin/games), game/room/table.mjs exportGame, cloud/game-room.mjs GET /table/export,
 * tools/game-log-report.mjs.
 *
 *   Route    the owner gets every game that ended in the window as one file to save: each seat's deck list, the seed,
 *            the engine's journal (shortened envelope, nothing dropped), the tape, the result -- and no address
 *   Who      a person who is not the owner is refused at the Worker; the table refuses anyone but the owner itself,
 *            seated or not, and has nothing while a game goes on
 *   Window   hours is a whole number from 1 to 168; a game outside the window is not in it; more than one file holds says so
 *   Skipped  a game the table will not give is listed with why, never left out silently
 *   Report   a real Commander game (three precons, a person at seat 1) read off its journal: the sevens seen and the
 *            mulligans, the hand each land and spell was chosen from and its round, each own turn's hand, lands and mana,
 *            every card of every deck with its groups, and each deck's engine -- counts that agree with the journal
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ROB, MAYA, world, running, everyString} from "./helpers/lounge-harness.mjs";
import {exportGames, compactEvent, hoursOf, gameExportResponse, MAX_GAMES, EXPORT_SCHEMA} from "../cloud/game-export.mjs";
import {buildReport, readGame, loadFacts, summaryText, groupsOf} from "../tools/game-log-report.mjs";
import {playGame} from "../tools/fuzz-live.mjs";
import {memoryStorage, createMatchStore} from "../game/engine/storage.mjs";
import {tableCards} from "../cloud/game-room.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

/* 1. THE ROUTE, THROUGH THE WORKER, A TABLE AND THE RESULTS DATABASE. */
const w = await world({db: true, start: Date.now() - 60 * 60 * 1000});
const T = (id, path = "") => `/api/tables/${id}${path}`;
const game = await running(w, ROB, {people: [{name: "Maya", email: MAYA}], ai: 1});
await game.start();
const playing = (await w.call("GET", T(game.id), {as: ROB})).json.table;
const matchId = playing.matchId;
ok(/^[a-z0-9]+g1$/.test(matchId || ""), `a game is being played (${matchId})`);
const object = w.objects.get(game.id);
const direct = async (as, path) => {const r = await object.fetch(new Request(`https://table.internal${path}`, {headers: {"x-crankmagic-email": as}})); return {status: r.status, json: await r.json()};};
eq((await direct(ROB, `/table/export?match=${matchId}`)).status, 409, "the table gives the owner nothing while the game goes on");
await w.call("POST", T(game.id, "/end"), {as: ROB, body: {}});
await w.call("GET", T(game.id), {as: ROB});
const rows = w.db.raw.prepare("SELECT match_id FROM match_results").all();
ok(rows.some((r) => r.match_id === matchId), "the ended game is in the results (match_results), as the leaderboard reads it");
eq((await direct(MAYA, `/table/export?match=${matchId}`)).status, 403, "the table refuses a seated person who is not the owner");
eq((await direct(ROB, `/table/export?match=${game.id}g9`)).status, 404, "and a game it did not play");
eq((await direct(ROB, "/table/export")).status, 404, "and no game named");
eq((await direct(ROB, `/table/export?match=${"a".repeat(600)}g1`)).status, 404, "or a name no game could have");

const got = await w.call("GET", "/api/admin/games?hours=24", {as: ROB});
eq(got.status, 200, "the owner's GET /api/admin/games answers");
const doc = got.json;
eq([doc.schema, doc.hours, doc.truncated, doc.skipped], [EXPORT_SCHEMA, 24, false, []], "a CrankGameExport@1 of the last 24 hours, nothing skipped, nothing cut");
eq(doc.games.map((g) => g.matchId), [matchId], "with the game that ended in the window");
const g = doc.games[0];
eq(g.pod.seats.map((s) => [s.seatId, s.cards.length + s.commander.length]), [["s0", 100], ["s1", 100], ["s2", 100]], "each seat's whole deck list");
ok(typeof g.seed === "string" && g.tape.length > 0 && g.journal.length > 20, "the seed, the decision tape and the journal");
ok(g.journal.every((e) => Number.isInteger(e.s) && typeof e.k === "string" && "t" in e && "p" in e && e.f && typeof e.f === "object"), "every event shortened to {s, k, t, p, f}");
const stored = await createMatchStore(object.storage, matchId).readJournal();
eq(g.journal, stored.map(compactEvent), "and the journal is the table's stored journal, event for event, nothing dropped");
eq(g.result.endedBy, "s0", "the result says how it ended");
ok(g.journal.some((e) => e.k === "GameEventCardChangeZone" && e.f.to?.zoneType === "Hand" && e.f.from?.player?.playerId === 1),
  "what was hidden during the game is in it -- Maya's draws -- which is why it is the owner's alone");
const strings = everyString(doc);
const EMAIL = /[^\s@"]+@[^\s@"]+\.[a-z]{2,}/i;
ok(![...strings].some((s) => s.includes(ROB) || s.includes(MAYA) || EMAIL.test(s)), "and no one's address is anywhere in it");
{
  const res = await gameExportResponse(w.env, {email: ROB, url: new URL("https://crankmagic.test/api/admin/games?hours=6"), now: Date.now()});
  eq([res.status, /^attachment; filename="crankmagic-games-crankmagic\.test-\d{4}-\d{2}-\d{2}T\d{4}Z-6h\.json"$/.test(res.headers.get("content-disposition"))], [200, true], "it comes as a file to save, named for the site, the hour and the window");
  eq((await gameExportResponse({DB: w.env.DB}, {email: ROB, url: new URL("https://crankmagic.test/api/admin/games"), now: Date.now()})).status, 503, "where Play is not switched on there is nothing to export");
  eq((await gameExportResponse({TABLES: w.env.TABLES}, {email: ROB, url: new URL("https://crankmagic.test/api/admin/games"), now: Date.now()})).status, 503, "and without the results database there is nothing to list");
}
eq((await w.call("GET", "/api/admin/games?hours=24", {as: MAYA})).status, 403, "a person who is not the owner is refused at the Worker");
for (const bad of ["0", "169", "abc", "1.5", "-2"]) eq((await w.call("GET", `/api/admin/games?hours=${bad}`, {as: ROB})).status, 400, `hours=${bad} is refused: a whole number from 1 to 168`);
ok([403, 405].includes((await w.call("POST", "/api/admin/games", {as: ROB, body: {}})).status), "the export is read with a GET: a POST is refused");
eq((await w.call("GET", "/api/admin/games?hours=1", {as: ROB})).json.games.length, 1, "a game that ended within the hour is in a one-hour export");
w.db.raw.prepare("UPDATE match_results SET ended_at = ? WHERE match_id = ?").run(new Date(Date.now() - 30 * 3600 * 1000).toISOString(), matchId);
eq((await w.call("GET", "/api/admin/games?hours=24", {as: ROB})).json.games, [], "a game that ended before the window is not in it");
eq((await w.call("GET", "/api/admin/games?hours=48", {as: ROB})).json.games.length, 1, "and a longer window takes it");
eq([hoursOf(null), hoursOf(""), hoursOf("168"), hoursOf("1000")], [24, 24, 168, null], "no hours given is 24; at most 168");

/* 2. SKIPPED AND TRUNCATED, WITH THE TABLES STOOD IN FOR. */
{
  const ids = Array.from({length: MAX_GAMES + 2}, (_, i) => `faketable${String(i).padStart(3, "0")}g1`);
  const db = {prepare: (sql) => ({bind: (...a) => ({all: async () => {ok(!/email/i.test(sql), "the results are read without their email column"); eq(a[2], MAX_GAMES + 1, "one more than a file holds is asked for, to know there are more"); return {results: ids.slice(0, a[2]).map((id) => ({match_id: id, ended_at: "2026-12-21T00:00:00.000Z", turns: 5, humans: 1, ai: 2}))};}})})};
  const asked = [];
  const TABLES = {idFromName: (n) => n, get: (n) => ({fetch: async (r) => {asked.push([n, new URL(r.url).pathname + new URL(r.url).search, r.headers.get("x-crankmagic-email")]);
    return n === "faketable001" ? new Response(JSON.stringify({error: "Only CrankMagic's owner exports games."}), {status: 403}) : new Response(JSON.stringify({game: {matchId: `${n}g1`, tableId: n, seed: "x", pod: {seats: []}, tape: [], journal: [{sequence: 1, kind: "K", data: {turn: 0, phase: null, fields: {a: 1}}}]}}));}})};
  const out = await exportGames({DB: db, TABLES}, {email: "owner@example.com", hours: 24, now: Date.parse("2026-12-21T12:00:00Z")});
  eq([out.truncated, out.games.length + out.skipped.length], [true, MAX_GAMES], `more than ${MAX_GAMES} games: one file holds ${MAX_GAMES} and says there were more`);
  eq(out.skipped, [{matchId: "faketable001g1", status: 403, reason: "Only CrankMagic's owner exports games."}], "a game the table refuses is listed with why");
  eq(asked[0].slice(1), ["/table/export?match=faketable000g1", "owner@example.com"], "each table is asked for its game as the owner");
  eq(out.games[0].journal, [{s: 1, k: "K", t: 0, p: null, f: {a: 1}}], "the envelope shortened");
  eq([out.since, out.until], ["2026-12-20T12:00:00.000Z", "2026-12-21T12:00:00.000Z"], "the window is the hours before now");
  const streamed = JSON.parse(await (await gameExportResponse({DB: db, TABLES}, {email: "owner@example.com", url: new URL("https://crankmagic.test/api/admin/games?hours=24"), now: Date.parse("2026-12-21T12:00:00Z")})).text());
  eq(streamed, JSON.parse(JSON.stringify({...out, site: "https://crankmagic.test"})), "the file the route writes game by game is the same export, games in the order they ended");
  const empty = await exportGames({DB: {prepare: () => ({bind: () => ({all: async () => {throw new Error("D1_ERROR: no such table: match_results");}})})}, TABLES}, {email: "o@example.com", now: 0});
  eq(empty.games, [], "a database without the results table has no games yet");
}

/* 3. THE REPORT, ON A REAL COMMANDER GAME. */
const facts = loadFacts();
/* Three precons the table plays every card of (data/precons.json): the decks AI seats are dealt. */
const PRECONS = JSON.parse(readFileSync(new URL("../data/precons.json", import.meta.url), "utf8")).decks;
const pod = {decks: ["CallingAllAngels_FDC", "KeenEngineering_FDC", "TramplesaurusRex_FDC"].map((id) => PRECONS.find((d) => d.id === id))};
const listOf = (d) => {const c = d.commander.map((x) => x.name); return {commander: c, cards: d.cards.filter(([n]) => !c.includes(n)).flatMap(([n, q]) => Array(q).fill(n))};};
const storage = memoryStorage();
const played = await playGame({decks: pod.decks.slice(0, 3).map(listOf), seed: 6688, cards: tableCards, storage, matchId: "report1", humans: [0]});
eq(played.status, "finished", `a seeded game of three precons, a person at seat 1, plays to its end (${played.turns} turns)`);
const store = createMatchStore(storage, "report1"), meta = await store.loadMatch(), journal = await store.readJournal(), tape = await store.readTape();
const exported = {schema: EXPORT_SCHEMA, site: "test", since: "2026-12-20T00:00:00.000Z", until: "2026-12-21T00:00:00.000Z", hours: 24, truncated: false, skipped: [],
  games: [{matchId: "report1", tableId: "t", endedAt: "2026-12-21T00:00:00.000Z", playtest: false, seed: meta.seed, result: played.result, departures: {},
    seats: meta.pod.seats.map((s) => ({seatId: s.seatId, name: s.name, pilot: s.pilot})), deckNames: {s1: "Seat two, named"}, refusals: played.refusals, pod: meta.pod, tape, journal: journal.map(compactEvent)}]};
const report = buildReport(exported, facts);
const count = (k, pred = () => true) => journal.filter((e) => e.kind === k && pred(e.data.fields)).length;
eq(report.games.length, 1, "one game");
eq(report.games[0].seats.map((s) => s.deck), [pod.decks[0].commander.map((c) => c.name).join(" + "), "Seat two, named", pod.decks[2].commander.map((c) => c.name).join(" + ")], "a deck is its name where the table knew it, else its commanders");
eq(report.games[0].winner, played.result.winner, "the winner");
eq(report.plays.filter((p) => p.kind === "land").length, count("GameEventLandPlayed"), "every land played is a choice in plays.jsonl");
eq(report.plays.filter((p) => p.kind === "spell").length, count("GameEventSpellAbilityCast", (f) => f.sa?.isSpell), "and every spell cast");
ok(report.plays.every((p) => p.from !== "hand" || p.handBefore.includes(p.card)), "a card played from hand is in the hand it was chosen from");
ok(report.plays.every((p) => Number.isInteger(p.round) && p.round >= 1 && typeof p.phase === "string"), "each with its round and phase");
const mulliganed = tape.filter((t) => t.seat === "s0" && /^mulligan:0:/.test(t.answer?.choiceId || "") && t.answer.indices?.[0] === 1).length;
const o = report.openings.find((x) => x.seat === "s0");
eq(o.mulligans, mulliganed, `the person's mulligans are the ones they took (${mulliganed})`);
ok(mulliganed >= 2, `the seed is one where the person mulligans twice, so the opening is tested (${mulliganed})`);
eq(o.handsSeen.length, mulliganed + 1, "every seven they saw");
const bottomed = journal.filter((e) => e.data.turn === 0 && e.kind === "GameEventCardChangeZone" && e.data.fields.toBottom && e.data.fields.from?.zoneType === "Hand" && e.data.fields.from.player.playerId === 0).map((e) => e.data.fields.card.name);
ok(bottomed.length >= 1, "past the free mulligan a card goes to the bottom");
eq(o.bottomed, bottomed, "and the opening names the cards put on the bottom");
eq(o.kept.length, 7 - bottomed.length, "the kept hand is seven less those");
ok(report.openings.every((x) => x.handsSeen.every((h) => h.length === 7) && x.kept.length === 7 - x.bottomed.length), "each seven is seven cards, and the kept hand is the last seven less what went to the bottom");
const opening = (p) => journal.filter((e) => e.data.turn === 0 && e.kind === "GameEventCardChangeZone" && e.data.fields.to?.zoneType === "Hand" && e.data.fields.to.player.playerId === p).map((e) => e.data.fields.card.name);
eq(report.openings.find((x) => x.seat === "s1").handsSeen.at(-1).slice().sort(), opening(1).slice(-7).sort(), "an AI seat's seven are the seven cards the journal dealt it");
const turns1 = report.turns.filter((t) => t.seat === "s1");
ok(turns1.length > 3 && turns1.every((t, i) => i === 0 || t.round > turns1[i - 1].round), "a seat's own turns, one a round");
ok(turns1.every((t) => Array.isArray(t.handAtStart) && Array.isArray(t.castableHeld) && Number.isInteger(t.landsAtEnd) && Number.isInteger(t.manaMade)), "each with its hand, the castable cards held, its lands and its mana");
eq(turns1[0].handAtStart.slice().sort(), report.openings.find((x) => x.seat === "s1").kept.slice().sort(), "its first turn begins with the hand it kept");
const decks = new Set(report.cards.map((c) => c.deck));
eq(decks.size, 3, "three decks");
for (const d of decks) eq(report.cards.filter((c) => c.deck === d).reduce((a, c) => a + c.copies, 0), 100, `every card of ${d}: a hundred`);
eq(report.cards.reduce((a, c) => a + c.cast, 0), count("GameEventSpellAbilityCast", (f) => f.sa?.isSpell), "the cards' casts add up to the journal's");
eq(report.cards.reduce((a, c) => a + c.drawn, 0), count("GameEventCardChangeZone", (f) => f.from?.zoneType === "Library" && f.to?.zoneType === "Hand"), "and their draws, the opening sevens included");
ok(report.plays.some((p) => p.groups.includes("ramp")) && report.plays.some((p) => p.groups.includes("draw")), "a play carries its card's roles: ramp and draw were cast");
ok(report.cards.every((c) => Array.isArray(c.groups) && Array.isArray(c.flags)), "each card with its groups and its flags");
eq(groupsOf("Sol Ring", facts).roles.includes("ramp"), true, "Sol Ring is ramp");
eq(groupsOf("Rhystic Study", facts).roles.includes("draw"), true, "Rhystic Study is draw");
eq(groupsOf("Swords to Plowshares", facts).roles.includes("removal"), true, "Swords to Plowshares is removal");
eq(groupsOf("Plains", facts).types, ["land"], "a Plains is a land");
ok(report.decks.every((d) => d.engine && "commanderFirstCastRound" in d.engine && d.engine.avgRoundTo && Object.keys(d.groups).length > 3), "each deck's engine and groups");
const summary = summaryText(report);
ok([...decks].every((d) => summary.includes(`## ${d}`)) && summary.includes("plays.jsonl"), "the summary names every deck and every file");
ok(!EMAIL.test(JSON.stringify(report)), "no address in the report");
eq(readGame(exported.games[0], facts).plays.length, report.plays.length, "a game reads the same alone");

console.log(`game-export: ${checks} checks passed -- the owner's export of every game that ended in the window (deck lists, seed, journal, tape, result; no address), refused to anyone else, and the report: sevens and mulligans, the hand behind every choice by round, each turn's hand, lands and mana, every card's numbers and groups, each deck's engine.`);
