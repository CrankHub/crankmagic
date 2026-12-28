/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHAT THE BOARD SAYS A FIGHT WOULD DO (ROB-736, playtest findings B10 and B11).
 *
 * Each case of the playtest is set on an engine table, shown to the real board as the room would show it (the seat's view
 * with `assigns` and the options' `hints`), and the line the board says is read back: first strike, double strike, an attack
 * trigger it cannot know, damage by toughness, a player's row, the block panel's warning with trample, the keywords a
 * creature has now, and a plain 2/2 against a plain 2/2, which says what it always said. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";
import {projectFor} from "../game/engine/projection.mjs";
import {combatHints} from "../game/room/combat-hints.mjs";
import {table, DANITHA, BEAR, SPIRIT, OGRE, CACTUAR, TORTOISE, BIRD, HULK} from "./uat/combat-scenes.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-combat-forecast", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks = 0, revision = 100;
const ok = (c, m) => {assert.ok(c, m); checks++;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks++;};
const seats = [{seatId: "s0", name: "Rob", kind: "human", you: true, occupied: true}, {seatId: "s1", name: "AI 2", kind: "ai", you: false, occupied: true}];
const viewOf = (t) => {
  const state = projectFor(t.s, 0, {combat: true});
  return {...structuredClone(sample), matchId: "forecast", seatId: "s0", seat: 0, seats, revision: ++revision, status: "playing", waitingOn: "s0", state,
    decision: combatHints(t.s, structuredClone(t.choice)), manaSources: [], history: [], events: []};
};
const room = {tableId: "forecastfix01", phase: "playing", matchId: "forecast", away: [], blockers: [], rules: {}, seats: seats.map((s, i) => ({...s, seatId: i}))};
const context = await browser.newContext({viewport: {width: 1600, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
await context.addInitScript(() => {localStorage.setItem("cm-board-view", "focus"); localStorage.setItem("crankmagic-audio-muted", "true");});
const page = await context.newPage(); if (stub) await stub(page);
const errors = []; let sock, first = viewOf(table([BEAR], [BEAR]));
page.on("pageerror", (x) => errors.push(x.message));
await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "forecast@example.com"}}));
await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table: room, now: Date.now()}}));
await page.routeWebSocket(/\/api\/tables\/forecastfix01\/connect$/, (ws) => {sock = ws; ws.onMessage(() => {}); ws.send(JSON.stringify({type: "view", view: first}));});
await page.goto(`${base}/index.html#table?id=forecastfix01`); await page.locator("#cm-board .cm-stage-top").waitFor();
const show = async (t, sel) => {sock.send(JSON.stringify({type: "view", view: viewOf(t)})); await page.waitForTimeout(300); await page.locator(sel).first().waitFor();};
/* Rob's attacker against AI 2: the words of its mark ("" when the board says nothing) and of the player's row. */
const attack = async (mine, theirs) => {
  const t = table(mine, theirs);
  await show(t, "#cm-board-decision.is-attacking");
  const words = async (loc) => (await loc.locator("[data-outlook]").evaluateAll((ms) => ms.map((m) => m.getAttribute("title").replace(/ \(as the battlefield stands[^)]*\)$/, "")))).join(" | ");
  const tiles = [];
  for (const id of t.mine) tiles.push(await words(page.locator(`.cm-attack-tray [data-action=board-attack-send][data-card="${id}"]`)));
  return {tiles, row: await words(page.locator('[data-action=board-attack-target][data-target="1:"]')), t};
};
try {
  eq((await attack([BEAR], [BEAR])).tiles, ["Could trade with: Bear 2/2"], "a plain 2/2 into a plain 2/2 says what it said");
  eq((await attack([DANITHA], [BEAR])).tiles, ["Safe: no single blocker can kill it"], "Danitha (first strike) does not trade with a 2/2");
  eq((await attack([SPIRIT], [OGRE])).tiles, ["Could trade with: Ogre 3/3"], "a double striking 2/2 kills a 3/3: a trade, and no 'kills no blocker'");
  eq((await attack([CACTUAR], [OGRE])).tiles, [""], "Jumbo Cactuar, whose attack trigger changes it: the board says nothing");
  eq((await attack([TORTOISE], [BEAR])).tiles, ["Safe: no single blocker can kill it"], "Bedrock Tortoise (0/6, assigns 6) kills a 2/2: no 'kills no blocker'");
  ok((await page.locator(".cm-attack-tray .cm-assigns").innerText()).includes("⚔6"), "and its tile says it assigns 6");
  const both = await attack([BIRD, BEAR], [BEAR]);
  eq(both.row, "Bird: Safe: nothing untapped can block it", "a player's row says whose 'nothing can block it' it is, not the player's");
  ok((await page.locator('.cm-attack-tray [data-action=board-attack-send]').first().getAttribute("aria-label")).includes("Flying"), "and a tile's name says the keywords it has now (B11)");
  eq(await page.locator(".cm-attack-tray .cm-kw [aria-hidden]").allInnerTexts(), ["Fly"], "shorthand on the tile");

  /* B11: a keyword granted, not printed, is on the battlefield tile. */
  const granted = table([["Soldier", 2, 2, ["Vigilance", "First Strike"]]], []);
  granted.s.priorityPlayer = 0;
  await show({...granted, choice: {id: "priority:5", kind: "priority", title: "Priority", mode: "one", min: 1, max: 1, options: [{index: 0, act: "pass", label: "Pass priority"}]}}, "#cm-board .cm-bcard .is-kw");
  eq(await page.locator("#cm-board .cm-mat .cm-bcard .is-kw").first().innerText(), "Vig 1st", "the tile shows the keywords it has now");
  ok((await page.locator("#cm-board .cm-mat button.cm-bcard:has(.is-kw)").first().getAttribute("aria-label")).includes("First Strike"), "and its accessible name says them in words");

  /* The block panel: AI 2 attacks. */
  const tile = async (mine, theirs) => {
    await show(table(mine, theirs, {blocking: true}), ".cm-block-tile");
    return (await page.locator(".cm-block-tile [data-outlook]").evaluateAll((ms) => ms.map((m) => m.getAttribute("title").replace(/ \(as the battlefield stands[^)]*\)$/, "")))).join(" | ");
  };
  eq(await tile([BEAR], [HULK]), "Your creature dies | 4 tramples over", "blocking a 6/6 trampler with a 2/2: it dies, and 4 gets through");
  eq(await tile([BEAR], [TORTOISE]), "Your creature dies", "blocking the Tortoise warns");
  eq(await tile([DANITHA], [BEAR]), "Kills the attacker and survives", "a first striker blocking a 2/2");
  eq(await tile([BEAR], [BEAR]), "Both die", "2/2 into 2/2");
  /* B14: the turn player's own turn beside the game's, and a run of reveals folded to its count, the cards one press away. */
  const v = viewOf(table([BEAR], [BEAR]));
  v.yourTurn = 9; v.state.turn = 33; v.decision = {id: "priority:9", kind: "priority", title: "Priority", mode: "one", min: 1, max: 1, options: [{index: 0, act: "pass", label: "Pass priority"}]};
  v.history = [{seq: 0, turn: 33, actor: 1, revealed: 3, text: "AI 2 revealed 3 cards: Goblin Chieftain, Goblin King, Siege-Gang Commander",
    cards: ["Goblin Chieftain", "Goblin King", "Siege-Gang Commander"].map((name) => ({name, ref: null}))}];
  sock.send(JSON.stringify({type: "view", view: v})); await page.waitForTimeout(300);
  eq(await page.locator("#cm-board .cm-board-turn").first().getAttribute("title"), "Turn 33 of the game, counting every player's; your 9th turn", "the turn box's words say your own 9th turn beside the game's 33rd");
  eq((await page.locator("#cm-board").innerText()).includes("is yours, your 9th."), true, "and the turns-gone-by panel shows it");
  const line = page.locator("#cm-board .cm-history-whole li").filter({hasText: "revealed"}).first();
  eq((await line.innerText()).includes("Goblin King"), false, "a run of reveals is one short line with its count");
  await line.locator("[data-action=board-history-cards]").click(); await page.waitForTimeout(200);
  eq(await line.locator(".cm-card-ref").allInnerTexts(), ["Goblin Chieftain", "Goblin King", "Siege-Gang Commander"], "and a press shows each card, each one press from reading it");
  /* B13: a card opened to be read over a question is put away by a press beside it, and the question is as it was. */
  const d = viewOf(table([BEAR], [BEAR]));
  d.decision = {id: "cleanup-discard:5", kind: "discard-to-hand-size", title: "Discard 1 card", mode: "many", min: 1, max: 1,
    options: d.state.players[0].zones.Battlefield.cards.map((c, i) => ({index: i, cardId: c.cardId, label: c.name}))};
  sock.send(JSON.stringify({type: "view", view: d})); await page.waitForTimeout(400);
  await page.locator(`#cm-board .cm-stage-region button.cm-bcard[data-card="${d.decision.options[0].cardId}"]`).first().click();
  eq(await page.locator("#cm-dialog[open] .cm-board-zoom").count(), 1, "a press on a card during a question opens it to be read");
  await page.mouse.click(1500, 450); await page.waitForTimeout(200);
  eq([await page.locator("#cm-dialog[open]").count(), await page.locator(".cm-required-popup").count()], [0, 1], "a press beside it puts it away, and the question is still open");
  /* B15: the status region says a question that ends with its own mark without a second one. */
  const q = viewOf(table([BEAR], [BEAR]));
  q.decision = {id: "shock:5", kind: "may", title: "Sacred Foundry: pay 2 life?", mode: "one", min: 1, max: 1, options: [{index: 0, label: "Pay 2 life"}, {index: 1, label: "Search, then shuffle."}]};
  sock.send(JSON.stringify({type: "view", view: q})); await page.waitForTimeout(500);
  const said = (await page.locator("[aria-live], [role=status]").allInnerTexts()).join(" ");
  eq([said.includes("pay 2 life?"), /[?.]\./.test(said)], [true, false], "one end mark each: " + said.slice(0, 200));
  /* B15: a take-back says what it is and what it gives back, set apart. */
  const u = viewOf(table([BEAR], [BEAR]));
  u.decision = {id: "priority:12", kind: "priority", title: "Your priority", mode: "one", min: 1, max: 1,
    options: [{index: 0, act: "pass", label: "Pass priority"}, {index: 1, act: "undo-play", label: "Undo Mountain", detail: "the play and its mana back", cardId: u.state.players[0].zones.Battlefield.cards[0].cardId}]};
  sock.send(JSON.stringify({type: "view", view: u})); await page.waitForTimeout(500);
  const undo = (await page.locator('#cm-board [data-act="undo-play"], #cm-board [data-action="board-option"][data-index="1"]').first().evaluate((el) => el.getAttribute("aria-label") || el.innerText)).replace(/\s+/g, " ");
  eq(/Undo Mountain the play/.test(undo), false, "set apart: " + undo);
  eq(errors, [], "no page errors");
  console.log(`board-combat-forecast: ${checks} checks passed -- the playtest's combat cases say what the rules give, or say nothing; keywords a creature has now on its tile; the block panel warns, with trample`);
} finally {await context.close(); await close();}
