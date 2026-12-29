/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE NEW GAME SCREEN'S DECKS AND MARKER COLORS, ON THE SERVER (Linear ROB-769), through the Worker's front door.
 *
 * Rob, 2026-12-28: "I want to be able to select the deck that each AI player and that I am going to play from the game creation
 * screen. As well as any human seats that I've added. I can essentially pre-assign them a deck. They can change it in the lobby."
 *
 *   set out   the host alone gives an invited person's empty seat a deck; it waits for them, they are not ready, and they may change it
 *   private   the guest sees the deck's name, commander, bracket and card count; never which deck of whose library it was, nor its list
 *   theirs    once they sit it is theirs alone; a seat nobody is invited to takes none; a withdrawn guest's deck goes with them
 *   colors    each seat's marker color is checked, never shared, settled when the table is made, and seen by everyone alike
 *   before    a table with no colors, or made before there were any, reads as it always did
 *
 * Faked Cloudflare Access and Resend; nothing here has touched either. */
import {ROB, MAYA, SAM, EVE, ok, eq, count, world, deckFor, everyString} from "./helpers/lounge-harness.mjs";
import {fakeAccess, accessVars, NAMES} from "./helpers/fake-access.mjs";
import {MARKERS} from "../game/room/markers.mjs";

const APPS = [{id: "aaaaaaaa-0000-0000-0000-000000000001", name: "CrankMagic", domain: "crankmagic.com", policy: "bbbbbbbb-0000-0000-0000-000000000001"}];
const access = fakeAccess({apps: APPS, groups: {[NAMES.admin]: [ROB], [NAMES.insiders]: ["seed@example.com"], [NAMES.invitees]: ["seed@example.com"]}});
const mail = [];
const w = await world({db: true, envExtra: {SHARING_ENABLED: "on", RESEND_API_KEY: "test-only", ...accessVars(APPS), INVITE_LINK_ORIGIN: "https://crankmagic.com"},
  fetch: async (url, args) => (url === "https://api.resend.com/emails" ? mail.push(args) && Response.json({id: crypto.randomUUID()}) : await access.fetch(url, args)),
  migrations: ["0001_accounts.sql", "0002_ai.sql", "0003_sharing.sql", "0004_mail_retries.sql", "0005_access_invites.sql", "0010_match_results.sql", "0011_invitations.sql"]});
const T = (id, path = "") => `/api/tables/${id}${path}`;
const post = (id, path, as, body) => w.call("POST", T(id, path), {as, body});
const deck = (id, as, seatId, d) => post(id, "/deck", as, {seatId, deck: d});
const view = async (id, as) => (await w.call("GET", T(id), {as})).json.table;
const stored = (id) => JSON.parse(w.contexts.get(id).map.get("table"));
const own = (tag, over = {}) => ({...deckFor(tag), source: {deckId: `deck:${tag}`, deckVersion: 7}, ...over});
const maya = {kind: "human", name: "Maya Cole", email: MAYA};

/* 1. A DECK SET OUT FOR AN INVITED PERSON. */
const made = await w.make(ROB, {hostName: "Rob", seats: [maya, {kind: "ai", name: "Sable"}]}), id = made.id;
eq([made.status, made.json.table.seats[1].invited, made.json.table.seats[1].occupied], [201, true, false], "Maya is invited and has not arrived");
const set = await deck(id, ROB, 1, own("gift"));
eq([set.status, set.json.table.seats[1].deck.name, set.json.table.seats[1].ready], [200, "gift deck", false], "the host sets a deck out on her empty seat, and the seat is not ready for it");
ok(!("cards" in set.json.table.seats[1]) && !("source" in set.json.table.seats[1]), "the host is told no more of her seat than of anyone's");
ok(!JSON.stringify(stored(id).decks[1]).includes("deck:gift"), "which deck of the host's library it was is not even kept");
eq((await deck(id, ROB, 1, own("second"))).json.table.seats[1].deck.name, "second deck", "the host may change their mind while she is away");
eq((await deck(id, SAM, 1, own("sam"))).status, 403, "someone with no seat cannot set one out");
eq((await deck(id, ROB, 0, own("mine"))).json.table.seats[0].source, {deckId: "deck:mine", deckVersion: 7}, "the host's own deck keeps its place in their library, for the host's results");
eq((await deck(id, ROB, 2, own("robot"))).json.table.seats[2].ready, true, "an AI seat with a deck is ready, as before");

const came = (await post(id, "/join", MAYA, {})).json.table, hers = came.seats[1];
eq([came.yourSeat, hers.deck, hers.ready], [1, {name: "second deck", commander: ["General second"], bracket: null}, false], "she arrives to the deck waiting on her seat, and must press Ready herself");
eq([hers.cards, hers.source], [100 - 1, null], "she sees how many cards it has and no source");
for (const as of [MAYA, ROB]) {
  const seen = [...everyString(await view(id, as))];
  ok(!seen.some((s) => /^(Bear|Grove) /.test(s)), "no card of any deck's list reaches a lobby's page");
  if (as === MAYA) ok(!seen.some((s) => /deck:/.test(s)), "and nothing of the host's library reaches hers");
}
eq((await deck(id, ROB, 1, own("again"))).status, 403, "once she sits, the seat's deck is hers alone to change");
const changed = await deck(id, MAYA, 1, own("hers"));
eq([changed.status, changed.json.table.seats[1].deck.name, changed.json.table.seats[1].source], [200, "hers deck", {deckId: "deck:hers", deckVersion: 7}], "and she changes it for one of her own");

/* She can also play it as it was set out. */
const keep = (await w.make(ROB, {hostName: "Rob", hostColor: "pink", seats: [{...maya, color: "green"}]})).id;
await deck(keep, ROB, 0, own("a")); await deck(keep, ROB, 1, own("b")); await post(keep, "/join", MAYA, {});
for (const as of [ROB, MAYA]) eq((await post(keep, "/ready", as, {ready: true})).status, 200, "each says Ready");
eq((await post(keep, "/start", ROB, {})).json.table.phase, "countdown", "and the game starts with the deck that was set out");
w.clock.t += 10000; await w.objects.get(keep).alarm();
eq([(await view(keep, MAYA)).phase, (await view(keep, MAYA)).seats.slice(0, 2).map((s) => s.color)], ["playing", ["pink", "green"]], "the colors stay with the seats in the game");

/* 2. WHERE A DECK CANNOT BE SET OUT, AND WHAT TAKES IT AWAY. */
const open = (await w.make(ROB, {hostName: "Rob", seats: [{kind: "human", name: "Someone"}, {kind: "ai"}]})).id;
const nobody = await deck(open, ROB, 1, own("x"));
eq([nobody.status, /Nobody is invited to that seat yet/.test(nobody.json.error), /Invite a player to it first/.test(nobody.json.error)], [409, true, true], "a seat nobody is invited to takes no deck, and the answer says what to do");
const gone = (await w.make(ROB, {hostName: "Rob", seats: [maya, {kind: "ai"}, {kind: "ai"}]})).id;
await deck(gone, ROB, 1, own("left"));
eq((await post(gone, "/seat", ROB, {op: "remove", seatId: 1})).status, 200, "the host removes the guest before they arrive");
eq([(await view(gone, ROB)).seats[1].deck, stored(gone).decks[1], stored(gone).lifecycle.seats[1].deckVersion], [null, undefined, null], "and the deck set out for them goes too");
const link = (await w.make(ROB, {hostName: "Rob", seats: [{kind: "human", name: "Link"}, {kind: "ai"}]})).id;
await post(link, "/invite", ROB, {seatId: 1});
eq((await deck(link, ROB, 1, own("coded"))).status, 200, "a seat invited by a link takes one as well");
eq((await post(link, "/uninvite", ROB, {seatId: 1})).json.table.seats[1].deck, null, "and loses it when the link is withdrawn");
const strict = (await w.make(ROB, {hostName: "Rob", seats: [maya]})).id;
await post(strict, "/rules", ROB, {bracketLimit: 2});
const high = await deck(strict, ROB, 1, own("high", {bracket: 4}));
eq([high.status, /above this table's limit of 2/.test(high.json.error)], [409, true], "the table's bracket limit holds for a deck set out, in the lobby's own words");
eq((await deck(strict, ROB, 1, {name: "Bad", commander: ["No Such Card Anywhere"], cards: ["Forest"]})).status >= 400, true, "and so does what the table can play");

/* 3. MARKER COLORS. */
const four = await w.make(ROB, {hostName: "Rob", hostColor: "white", seats: [{...maya, color: "orange"}, {kind: "ai"}, {kind: "ai"}]});
const colors = four.json.table.seats.map((s) => s.color);
eq([colors.slice(0, 2), new Set(colors).size, colors.every((c) => MARKERS.includes(c))], [["white", "orange"], 4, true], "the colors chosen are kept, and the AI seats get their own from those left");
await post(four.id, "/join", MAYA, {});
eq((await view(four.id, MAYA)).seats.map((s) => s.color), colors, "everyone at the table sees the same colors");
await post(four.id, "/seat", ROB, {op: "remove", seatId: 3});
eq((await view(four.id, ROB)).seats.map((s) => s.color).slice(0, 3), colors.slice(0, 3), "removing a seat changes nobody else's");
const sent = mail.length;
for (const [body, status, says] of [
  [{hostColor: "red", seats: [{...maya, color: "red"}]}, 409, /Seats 1 and 2 have the same marker color\. Pick a different one/],
  [{hostColor: "teal", seats: [{kind: "ai"}]}, 400, /no such marker color/],
  [{hostColor: 5, seats: [{kind: "ai"}]}, 400, /no such marker color/],
  [{seats: [{...maya, color: "blue;--x:url(//evil)"}]}, 400, /no such marker color/],
]) {
  const r = await w.make(ROB, {hostName: "Rob", ...body});
  eq([r.status, says.test(r.json.error)], [status, true], `refused with ${status}: ${r.json.error}`);
}
ok(sent > 0 && mail.length === sent, "and nobody was emailed about a table that was refused");

/* 4. NOBODY CHOSE, OR A TABLE FROM BEFORE. */
const plain = await w.make(ROB, {hostName: "Rob", seats: [{kind: "ai"}]});
ok(plain.json.table.seats.every((s) => !("color" in s)) && !("colors" in stored(plain.id)), "with no color chosen the table keeps and sends none");
const old = stored(four.id); delete old.colors;
w.contexts.get(four.id).map.set("table", JSON.stringify(old)); w.objects.delete(four.id);
const {GameTable} = await import("../cloud/game-room.mjs");
w.objects.set(four.id, new GameTable(w.contexts.get(four.id), w.env, {now: () => w.clock.t}));
const reread = await view(four.id, ROB);
eq([reread.seats.length, reread.seats.every((s) => !("color" in s))], [4, true], "a table stored before there were colors still opens, with none");
ok((await view(id, EVE)) === undefined || !(await view(id, EVE)), "someone with no seat still sees nothing of a private table");

console.log(`new-game-seats: ${count()} checks passed — a deck set out for an invited person waits for them and is theirs once they sit, nothing of the host's library goes with it, and marker colors are checked, distinct and steady`);
