/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   NO SETTING IN TABLE OR CAMERA'S MENUS BUT CAMERA'S OWN: SETTINGS IS ⚙ (ROB-724, D5; before it ROB-220, Luke's playtest of
   2026-10-28, SET-01).

   Luke could not find backgrounds, or the drawer modules, without being walked to them: both were under Camera, which is the
   view's own (seats, tilt, zoom, sizes). They went to Table, and now to the one Settings window, whose ⚙ is in the header.

     1. Battlefield ▾ holds what you do at this table: no Play settings, no Background, and doors to Vitals and Recommended
        actions, which the old window held.
     2. Camera ▾ holds none of them.
     3. ⚙ is in the header, and Settings holds Side drawer modules.
     4. A Background chosen in Settings is applied at once, and kept by Save.
     5. Neither menu is covered by the decision waiting on you, which lay over nearly all of Battlefield ▾.
     6. Both are groups under small headings, one level deep: View, This game, Leave; and View, Camera, Sizes, Layout with
        every slider. End game for everyone asks in place, with the keyboard on the safe answer.
     7. The app's four pages are in the account menu at the table, and not in it anywhere else.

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

async function board(mode, viewport = {width: 1440, height: 900}) {
  const context = await browser.newContext({viewport, reducedMotion: "reduce", serviceWorkers: "block"});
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
    ok(await page.locator("#cm-table-menu [data-action=board-settings], #cm-table-menu :is(input, select)").count() === 0, `${mode}: Battlefield ▾ holds no setting`);
    ok(await page.locator("#cm-table-menu [data-action=board-vitals]").count() === 1 && await page.locator("#cm-table-menu [data-action=board-coach]").count() === 1, `${mode}: and opens Vitals and Recommended actions`);

    /* 6. The groups, read from the screen. */
    const parts = (menu, row) => page.evaluate(([m, q]) => [...document.querySelectorAll(`${m} .cm-menu-part`)].map((p) => [p.getAttribute("aria-label"), p.querySelector("p").textContent, [...p.querySelectorAll(q)].map((x) => x.textContent.trim())]), [menu, row]);
    const same = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
    same(await parts("#cm-table-menu", ".cm-menu-row>span:last-child"), [["View", "View", ["Maximize my board", "History"]], ["This game", "This game", ["Game rules", "Vitals", "Recommended actions", "Keys and help"]],
      ["Leave", "Leave", ["Concede", "Leave game", "End game for everyone"]]], `${mode}: Battlefield ▾ is View, This game and Leave`);
    ok(await page.locator("#cm-table-menu [aria-haspopup], #cm-table-menu [aria-expanded], #cm-table-menu [data-action=board-menu]").count() === 0, `${mode}: and nothing in it opens a further menu`);
    await page.locator("#cm-table-menu [data-action=board-end]").click();
    ok(await page.evaluate(() => document.activeElement?.dataset.action === "board-end-cancel" && !!document.activeElement.closest("#cm-table-menu .cm-menu-ask")), `${mode}: End game for everyone asks in place, the keyboard on Keep playing`);
    ok(/The record is kept/.test(await page.locator("#cm-table-menu .cm-menu-ask").innerText()), `${mode}: saying the record is kept`);
    await page.keyboard.press("Enter");
    ok(await page.evaluate(() => document.activeElement?.dataset.action === "board-end" && !document.querySelector(".cm-menu-ask")), `${mode}: and Keep playing puts the row back, the keyboard on it`);

    /* 5. An open menu is over the decision waiting on you: End game and Leave are in it. */
    const under = (menu) => page.evaluate((m) => {
      const box = document.querySelector(m), edge = box.getBoundingClientRect();
      const all = [...box.querySelectorAll("button, input")].filter((el) => {const r = el.getBoundingClientRect(); return r.top >= edge.top && r.bottom <= edge.bottom;});
      return {decision: !!document.querySelector(".cm-decision-slot #cm-board-decision"), n: all.length, covered: all.filter((el) => {const r = el.getBoundingClientRect(); return !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));}).map((el) => el.textContent || el.getAttribute("aria-label"))};
    }, menu);
    const overTable = await under("#cm-table-menu");
    ok(overTable.decision && overTable.n > 5 && overTable.covered.length === 0, `${mode}: with a decision waiting, all of Battlefield ▾ can be pressed (${JSON.stringify(overTable)})`);

    await page.locator("[data-action=board-camera]").click();
    ok(await page.locator(".cm-stage-camera :is([data-action=board-settings], select)").count() === 0, `${mode}: Camera ▾ holds neither Settings nor Background`);
    ok(await page.locator(".cm-stage-camera [data-stage-camera=zoom]").count() === 1, `${mode}: Camera keeps its own controls`);
    same(await parts(".cm-stage-camera", ".cm-camera-row>span:nth-child(2), .cm-camera-seats>span"), [["View", "View", ["View seats"]], ["Camera", "Camera", threeD ? ["Tilt", "Zoom"] : ["Zoom"]], ["Sizes", "Sizes", ["Board cards", "Opponent boards", "Opponent cards", "Hand cards", "HUD text"]],
      ["Layout", "Layout", threeD ? ["My side", "Playable area", "Spacing", "Snap to grid"] : ["Mat width", "Mat height", "Spacing", "Snap to grid"]]], `${mode}: Camera ▾ is View, Camera, Sizes and Layout, with every slider`);
    ok(await page.locator(".cm-stage-camera [data-action=board-view]").count() === 2, `${mode}: its View switches Focus and 3D`);
    const foot = (await page.locator(".cm-camera-foot").innerText()).replace(/\s+/g, " ");
    ok(foot === "Live · this device Reset camera", `${mode}: and its foot says what is true of all of them (${foot})`);
    const zoomed = page.locator(".cm-stage-camera [data-stage-camera=zoom]");
    await zoomed.fill("120"); await page.locator("[data-action=board-camera-reset]").click();
    ok(await zoomed.inputValue() === "100", `${mode}: Reset camera puts a slider back`);
    ok(await page.evaluate(() => [...document.querySelectorAll(".cm-camera-row")].every((r) => {const [g, n, i, o] = [...r.children].map((c) => c.getBoundingClientRect()); return g.right <= n.left && n.right <= i.left && i.right <= o.left && o.right <= r.getBoundingClientRect().right + 1;})), `${mode}: each row reads glyph, name, slider, value, none over another`);
    const overCamera = await under(".cm-stage-camera>div");
    ok(overCamera.decision && overCamera.n > 5 && overCamera.covered.length === 0, `${mode}: and all of Camera ▾ (${JSON.stringify(overCamera)})`);

    await page.locator("[data-action=board-table-menu]").click();
    await page.locator("#cm-table-menu [data-action=board-vitals]").click();
    await page.locator(".cm-table-vitals").waitFor({timeout: 5000});
    ok(await page.locator("#cm-table-menu").count() === 0, `${mode}: Vitals opens, and the menu is shut behind it`);
    await page.keyboard.press("Escape");

    /* 7. */
    await page.locator("#cm-board [data-action=board-profile]").click();
    await page.locator("#cm-user-menu:popover-open .cm-menu-pages").waitFor({timeout: 5000});
    same(await page.locator("#cm-user-menu .cm-menu-pages a").evaluateAll((els) => els.map((a) => [a.textContent, a.getAttribute("href")])), [["Decks", "#decks"], ["Library", "#cards"], ["Explore", "#discover"], ["Play lobby", "#game"]], `${mode}: the account menu has the app's four pages`);
    ok(await page.evaluate(() => {const m = document.getElementById("cm-user-menu"), r = m.getBoundingClientRect(); return m.scrollHeight <= m.clientHeight + 1 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;}), `${mode}: and fits the window with them`);
    await page.keyboard.press("Escape");
    ok(await page.locator(".cm-menu-pages").count() === 0, `${mode}: they go as it shuts`);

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
    if (await page.locator("#cm-dialog[open]").count()) await closeSettings(page);
    await page.locator("#cm-board [data-action=board-profile]").click();
    await page.locator("#cm-user-menu .cm-menu-pages a", {hasText: "Library"}).click();
    await page.waitForFunction(() => location.hash === "#cards" && !document.querySelector("#cm-user-menu:popover-open"), null, {timeout: 10000});
    await page.locator("#cm-user-functions").click();
    await page.locator("#cm-user-menu:popover-open").waitFor({timeout: 5000});
    ok(await page.locator("#cm-user-menu .cm-menu-pages").count() === 0, `${mode}: a page opens from there, and off the table the menu has no pages`);
    ok(errors.length === 0, `${mode}: no page error (${errors[0] || "none"})`);
    await context.close();
  }
  /* Maximized, the same row is the way back. */
  {
    const {page, context, errors} = await board("focus"), row = page.locator("#cm-table-menu [data-action=board-max]"), open = () => page.locator("#cm-board [data-action=board-table-menu]").click();
    await open(); await row.click(); await page.locator("#cm-board[data-max]").waitFor();
    await open(); const said = (await row.innerText()).trim();
    await row.click(); await page.locator("#cm-board:not([data-max])").waitFor();
    ok(/Restore my board$/.test(said) && !errors.length, `focus, maximized: the row says Restore my board, and puts it back (${said.replace(/\s+/g, " ")})`);
    await context.close();
  }
  /* 7. A phone has one board on the screen already, so its Table menu offers no Maximize. */
  {
    const {page, context, errors} = await board("focus", {width: 390, height: 844});
    await page.locator("#cm-board [data-action=board-table-menu]").first().click();
    const rows = await page.locator("#cm-table-menu .cm-menu-row>span:last-child").allInnerTexts();
    ok(rows[0] === "History" && !rows.some((r) => /my board/.test(r)) && !errors.length, `390: the Table menu starts at History, with no Maximize (${rows.join(", ")})`);
    await context.close();
  }
  console.log(`board-table-menu-settings: ${checks} checks passed -- no setting in the Table or Camera menus but Camera's own; ⚙ reaches Background and the drawer modules, seen at once and kept by Save.`);
} finally {
  await close();
}
