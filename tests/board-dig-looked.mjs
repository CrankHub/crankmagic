/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE BOARD SHOWS EVERY CARD A DIG LOOKS AT (ROB-707). Rob, 2026-12-27: Carth the Lion entered the battlefield, and he was not
 * shown the top seven cards of his library to choose a planeswalker card from.
 *
 * The engine now says every card a dig looks at (game/engine/script/effects/asking.mjs; tests/engine-carth-top-seven.mjs):
 *   - with something to take, the question's options are what may be taken and `looked` is all seven, each marked `offered`
 *     or not -- drawn here above the choices, in order, those that cannot be taken dimmed, each one a press from Card zoom;
 *   - with nothing to take, the question is an acknowledgment (`ack`) whose options are the seven -- drawn as cards, with OK.
 * Seat-projected room frames, in Focus and 3D; no rules are simulated here. CM_SHOTS=<folder> saves a screenshot of each.
 */
import assert from "node:assert/strict";
import {readFileSync, mkdirSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-dig-looked", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table = {tableId: "digfixture01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
const shots = process.env.CM_SHOTS || "";
if (shots) mkdirSync(shots, {recursive: true});
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

const TOP = ["Llanowar Elves", "Forest", "Lightning Bolt", "Elspeth, Sun's Champion", "Sol Ring", "Island", "Counterspell"];
const ids = TOP.map((_, i) => 990001 + i);
/* As the engine says it, Carth's enters trigger with Elspeth fourth from the top. */
const choosing = {id: `dig:${ids.join(",")}`, kind: "choice", mode: "many", min: 0, max: 1, title: "Choose up to 1 to put into your hand",
  options: [{index: 0, cardId: ids[3], label: TOP[3]}],
  looked: TOP.map((label, i) => ({cardId: ids[i], label, offered: i === 3}))};
/* And the same seven with no planeswalker among them. */
const NONE = ["Llanowar Elves", "Forest", "Lightning Bolt", "Grizzly Bears", "Sol Ring", "Island", "Counterspell"];
const seeing = {id: `dig-look:${ids.join(",")}`, kind: "choice", mode: "ack", min: 0, max: 0, title: "Top 7 of your library: no planeswalker card to take",
  options: NONE.map((label, i) => ({index: i, cardId: ids[i], label}))};

async function setup() {
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(() => localStorage.setItem("crankmagic-audio-muted", "true"));
  const page = await context.newPage(); if (stub) await stub(page);
  const sent = [], errors = []; let sock, current = structuredClone(sample);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "dig@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(/\/api\/tables\/digfixture01\/connect$/, (ws) => { sock = ws; ws.onMessage((m) => sent.push(JSON.parse(m))); ws.send(JSON.stringify({type: "view", view: current})); });
  await page.goto(`${base}/index.html#table?id=digfixture01`); await page.locator("#cm-board .cm-stage-top").waitFor();
  return {page, context, sent, errors, show: async (v) => { current = v; sock.send(JSON.stringify({type: "view", view: v})); await page.waitForTimeout(200); }};
}
async function change(page, mode) {
  await page.locator('[data-action="board-camera"]').click(); await page.locator(`[data-action="board-view"][data-view="${mode}"]`).click(); await page.waitForTimeout(100);
}

try {
  const {page, context, sent, errors, show} = await setup();
  let revision = sample.revision;
  for (const mode of ["focus", "full"]) {
    await change(page, mode);
    /* ---- something to take: all seven drawn, Elspeth the one choice ---- */
    const v = structuredClone(sample); v.revision = ++revision; v.decision = structuredClone(choosing);
    await show(v);
    const row = page.locator("#cm-board-decision .cm-board-looked");
    eq(await row.count(), 1, `${mode}: the cards looked at are drawn in the question`);
    eq(await row.locator(".cm-board-looked-card").count(), 7, `${mode}: all seven of them`);
    eq(await row.locator(".cm-board-looked-card").evaluateAll((els) => els.map((el) => el.getAttribute("title"))),
      TOP.map((n, i) => (i === 3 ? n : `${n} (cannot be taken)`)), `${mode}: in the order looked at, those that cannot be taken said so`);
    eq(await row.locator(".cm-board-looked-card.is-offered").count(), 1, `${mode}: only Elspeth marked as one to take`);
    const dim = await row.locator(".cm-board-looked-card").evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).opacity)));
    ok(dim[3] === 1 && dim.every((o, i) => i === 3 || o < 1), `${mode}: the six that cannot be taken are dimmed, Elspeth is not`);
    eq(await page.locator('#cm-board-decision [data-action="board-option"]').evaluateAll((els) => els.map((el) => el.textContent.trim())), [TOP[3]],
      `${mode}: the one choice is Elspeth`);
    const box = await row.boundingBox(), pane = await page.locator("#cm-board-decision").boundingBox();
    ok(box && pane && box.x >= pane.x - 1 && box.x + box.width <= pane.x + pane.width + 1, `${mode}: the seven fit inside the question's pane`);
    const tops = await row.locator(".cm-board-looked-card").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    ok(new Set(tops).size === 1, `${mode}: on one line, in the order looked at (${tops.join(", ")})`);
    if (shots) await page.screenshot({path: path.join(shots, `dig-looked-choose-${mode}.png`)});
    await row.locator('[data-action="board-zoom-open"]').first().click();
    ok((await page.locator("#cm-card-inspector").innerText()).includes(TOP[0]), `${mode}: a card that cannot be taken still opens to read`);
    await page.locator('[data-action="board-inspect-close"]').click();
    eq(sent.filter((x) => x.type === "act").length, 0, `${mode}: looking acts on nothing`);

    /* ---- nothing to take: the seven drawn, and OK ---- */
    const w = structuredClone(sample); w.revision = ++revision; w.decision = structuredClone(seeing);
    await show(w);
    eq(await page.locator("#cm-board-decision .cm-board-shown .cm-bcard").count(), 7, `${mode}: no planeswalker -- the seven still drawn`);
    ok((await page.locator("#cm-board-decision").innerText()).includes("no planeswalker card to take"), `${mode}: and the question says why`);
    eq(await page.locator('#cm-board-decision [data-action="board-confirm"]').count(), 1, `${mode}: OK answers it`);
    if (shots) await page.screenshot({path: path.join(shots, `dig-looked-none-${mode}.png`)});
  }
  eq(errors, [], "no page errors");
  await context.close();
  console.log(`board-dig-looked: ${checks} checks passed -- every card a dig looks at is drawn in its question, with a card to take or none.`);
} finally { await close(); }
