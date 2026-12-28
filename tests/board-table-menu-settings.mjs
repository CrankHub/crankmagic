/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   NO SETTING IN TABLE OR CAMERA'S MENUS BUT CAMERA'S OWN: SETTINGS IS ⚙ (ROB-724, D5; before it ROB-220, Luke's playtest of
   2026-10-28, SET-01).

   Luke could not find backgrounds, or the drawer modules, without being walked to them: both were under Camera, which is the
   view's own (seats, tilt, zoom, sizes). They went to Table, and now to the one Settings window, whose ⚙ is in the header.

     1. Table ▾ holds what you do at this table: no Play settings, no Background, and doors to Table vitals and Recommended
        actions, which the old window held.
     2. Camera ▾ holds none of them.
     3. ⚙ is in the header, and Settings holds Side drawer modules.
     4. A Background chosen in Settings is applied at once, and kept by Save.
     5. Neither menu is covered by the decision waiting on you, which lay over nearly all of Table ▾.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-table-menu-settings.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, boardSettings, saveSettings, closeSettings, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-table-menu-settings", flag: "GEOMETRY_REQUIRED"});
const views = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views;
const sample = views[8];   /* Declare attackers: a decision whose panel floats over the table */
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "tmenu001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};

async function board(mode) {
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript((m) => {localStorage.setItem("cm-board-view", m); localStorage.setItem("crankmagic-audio-muted", "true");}, mode);
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  await page.locator("#cm-board").waitFor({timeout: 20000});
  await page.waitForTimeout(600);
  return {page, context, errors};
}

try {
  for (const mode of ["full", "focus"]) {
    const {page, context, errors} = await board(mode);
    const threeD = mode === "full";

    await page.locator("[data-action=board-table-menu]").click();
    ok(await page.locator("#cm-table-menu [data-action=board-settings], #cm-table-menu :is(input, select)").count() === 0, `${mode}: Table ▾ holds no setting`);
    ok(await page.locator("#cm-table-menu [data-action=board-vitals]").count() === 1 && await page.locator("#cm-table-menu [data-action=board-coach]").count() === 1, `${mode}: and opens Table vitals and Recommended actions`);

    /* 5. An open menu is over the decision waiting on you: End game and Leave are in it. */
    const under = (menu) => page.evaluate((m) => {
      const box = document.querySelector(m), edge = box.getBoundingClientRect();
      const all = [...box.querySelectorAll("button, input")].filter((el) => {const r = el.getBoundingClientRect(); return r.top >= edge.top && r.bottom <= edge.bottom;});
      return {decision: !!document.querySelector(".cm-decision-slot #cm-board-decision"), n: all.length, covered: all.filter((el) => {const r = el.getBoundingClientRect(); return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));}).map((el) => el.textContent || el.getAttribute("aria-label"))};
    }, menu);
    const overTable = await under("#cm-table-menu");
    ok(overTable.decision && overTable.n > 5 && overTable.covered.length === 0, `${mode}: with a decision waiting, all of Table ▾ can be pressed (${JSON.stringify(overTable)})`);

    await page.locator("[data-action=board-camera]").click();
    ok(await page.locator(".cm-stage-camera :is([data-action=board-settings], select)").count() === 0, `${mode}: Camera ▾ holds neither Settings nor Background`);
    ok(await page.locator(".cm-stage-camera [data-stage-camera=zoom]").count() === 1, `${mode}: Camera keeps its own controls`);
    const overCamera = await under(".cm-stage-camera>div");
    ok(overCamera.decision && overCamera.n > 5 && overCamera.covered.length === 0, `${mode}: and all of Camera ▾ (${JSON.stringify(overCamera)})`);

    await page.locator("[data-action=board-table-menu]").click();
    await page.locator("#cm-table-menu [data-action=board-vitals]").click();
    await page.locator(".cm-table-vitals").waitFor({timeout: 5000});
    ok(await page.locator("#cm-table-menu").count() === 0, `${mode}: Table vitals opens, and the menu is shut behind it`);
    await page.keyboard.press("Escape");

    const land = () => page.evaluate(() => document.querySelector("#cm-board .cm-stage-region")?.dataset.land || null);
    await boardSettings(page, "video");
    if (threeD) {
      const was = await land();
      await page.locator("#cm-set-background").selectOption("island-land");
      await page.waitForFunction((x) => document.querySelector("#cm-board .cm-stage-region").dataset.land !== x, was, {timeout: 10000});
      ok(await page.evaluate(() => localStorage.getItem("cm-stage-background")) === null, `${mode}: a Background chosen in Settings is drawn behind it at once, before it is kept`);
      await closeSettings(page);
      await page.waitForFunction((x) => document.querySelector("#cm-board .cm-stage-region").dataset.land === x, was, {timeout: 10000});
      ok(true, `${mode}: and closing without Save puts the land back (${was})`);
      await boardSettings(page, "video");
    }
    await page.locator("#cm-set-background").selectOption("island-land");
    await saveSettings(page);
    ok(await page.evaluate(() => localStorage.getItem("cm-stage-background")) === "island-land", `${mode}: Save keeps it`);
    await boardSettings(page);
    ok(await page.locator("#cm-set-modules").count() === 1, `${mode}: Settings holds Side drawer modules`);
    ok(errors.length === 0, `${mode}: no page error (${errors[0] || "none"})`);
    await context.close();
  }
  console.log(`board-table-menu-settings: ${checks} checks passed -- no setting in the Table or Camera menus but Camera's own; ⚙ reaches Background and the drawer modules, seen at once and kept by Save.`);
} finally {
  await close();
}
