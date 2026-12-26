/* IN THE BROWSER'S FULL SCREEN IT IS THE GAME, NOT THE WEBSITE (ROB-696; Rob, 2026-12-24), in a real Chromium that is
 * put in full screen and taken out of it, on a recorded room view over a stubbed socket and on a table's lobby:
 *
 *   1. The board, in Focus and in 3D: its edges are the screen's edges, the canvas ends at the bottom left corner, the
 *      website's rail and legal footer are not drawn, and nothing scrolls. It follows the screen as the size changes.
 *   2. The page under the board never scrolls, in a window too: its scrollbar kept the board short of the right edge.
 *   3. The board's profile button still opens the account menu, whose home was the rail.
 *   4. The lobby: no rail, no footer, its table the height the screen leaves it.
 *   5. Leaving full screen brings the website back as it was; a page that is not a table's keeps it in full screen.
 *
 * The scrollbars are drawn here (Playwright hides them), since one of them was the defect.
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {findPlaywright, launchBrowser, openBrowser, ROOT} from "./uat/browser-runner.mjs";

/* openBrowser says whether there is a browser at all and serves the repository; the browser used is one with scrollbars. */
const {base, stub, close} = await openBrowser({name: "board-browser-fullscreen", flag: "GEOMETRY_REQUIRED"});
const entry = findPlaywright(), browser = await launchBrowser(await import(path.isAbsolute(entry) ? pathToFileURL(entry).href : entry), {ignoreDefaultArgs: ["--hide-scrollbars"]});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
/* Both pages the app is served as: a player's is crankmagic.html, which does not load every style index.html does. */
const PAGES = ["crankmagic.html", "index.html"], htmlOf = (name) => readFileSync(path.join(ROOT, name), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

async function open(hash, {file = PAGES[0], view = "focus", phase = "playing", width = 1440, height = 900, ready}) {
  const table = {tableId: "fullscreen01", phase, matchId: phase === "playing" ? sample.matchId : null, youAreHost: true, away: [], blockers: [], rules: {},
    seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript((v) => {localStorage.setItem("cm-board-view", v); localStorage.setItem("crankmagic-audio-muted", "true");}, view);
  const page = await context.newPage(); if (stub) await stub(page);
  const errors = []; page.on("pageerror", (x) => errors.push(x.message));
  await page.route(`${base}/${file}*`, (r) => r.fulfill({contentType: "text/html", body: htmlOf(file)}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "full@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.route(/\/assets\/environments\/[^/?]+\.webm(\?.*)?$/, (r) => r.abort());
  await page.routeWebSocket(/\/api\/tables\/fullscreen01\/connect$/, (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  await page.goto(`${base}/${file}${hash}`);
  await page.locator(ready).first().waitFor({timeout: 60000});
  await page.waitForTimeout(800);
  return {page, context, errors};
}
const full = async (page, on) => {
  await page.evaluate((v) => (v ? document.documentElement.requestFullscreen() : document.exitFullscreen()), on);
  await page.waitForFunction((v) => matchMedia("(display-mode: fullscreen)").matches === v, on, {timeout: 10000});
  await page.waitForTimeout(500);
};
const look = (page) => page.evaluate(() => {
  const box = (s) => {const el = document.querySelector(s); if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round);};
  const root = document.documentElement;
  scrollTo(0, 99999); const scrolled = scrollY; scrollTo(0, 0);
  const wheel = scrolled > 0 && getComputedStyle(root).overflowY !== "hidden";   /* a script can scroll a hidden overflow; a reader cannot */
  return {screen: [0, 0, innerWidth, innerHeight], bar: innerWidth - root.clientWidth, scrolls: wheel, board: box("#cm-board"), region: box("#cm-board .cm-stage-region"), rail: box(".cm-sidebar"), legal: box(".cm-legal"),
    skip: box(".cm-skip"), main: box("#cm-main"), frame: box(".cm-lb-frame"), mat: Math.round(document.querySelector(".cm-stage-slot .cm-mat, .cm-stage-slot.cm-stage-big")?.getBoundingClientRect().width || 0), corner: !!document.elementFromPoint(1, innerHeight - 2)?.closest("#cm-board"), far: !!document.elementFromPoint(innerWidth - 2, innerHeight - 2)?.closest("#cm-board")};
});

async function boardIn(view) {
  const {page, context, errors} = await open("#table?id=fullscreen01", {view, ready: "#cm-board .cm-stage-top"});
  const windowed = await look(page);
  eq([windowed.board, windowed.bar, windowed.scrolls], [windowed.screen, 0, false], `${view}: in a window the board is the window, and the page under it has no scrollbar`);
  await full(page, true);
  const mats = {};
  for (const [width, height] of [[1440, 900], [1920, 1080], [1280, 720], [2560, 1080]]) {
    await page.setViewportSize({width, height}); await page.waitForTimeout(500);
    const s = await look(page), at = `${view} ${width}x${height}`;
    eq(s.screen, [0, 0, width, height], `${at}: the size asked for`);
    eq(s.board, s.screen, `${at}: the board's edges are the screen's`);
    eq([s.region[0], s.region[2], s.region[3]], [0, width, height], `${at}: the canvas runs to the bottom left corner and to the right edge`);
    ok(s.corner && s.far, `${at}: the game is what is drawn at both bottom corners`);
    eq([s.rail, s.legal, s.skip], [null, null, null], `${at}: no rail, no legal footer`);
    eq([s.bar, s.scrolls], [0, false], `${at}: nothing scrolls`);
    mats[width] = s.mat;
  }
  /* ROB-697 (Rob, 2026-12-25: "the player's map should not be responsive to the screen size"): in Standard the mat looked at is the size it opened at,
     whatever the screen. The mat that follows the screen is Max's, from the Table menu (tests/board-mat-maximize.mjs). Until then this line asked the reverse. */
  if (view === "focus") ok(mats[1280] > 0 && mats[1920] === mats[1440] && mats[1440] === mats[1280] && mats[2560] === mats[1280], `${view}: in Standard the mat looked at keeps its size as the screen changes (${JSON.stringify(mats)})`);
  await page.click('[data-action="board-profile"]');
  ok(await page.evaluate(() => {const m = document.getElementById("cm-user-menu"), r = m.getBoundingClientRect(); return m.matches(":popover-open") && r.width > 100 && r.bottom <= innerHeight + 1;}), `${view}: the profile button opens the account menu in full screen`);
  await page.keyboard.press("Escape");
  await page.setViewportSize({width: 1440, height: 900});
  await full(page, false);
  const back = await look(page);
  eq([back.board, back.rail, back.legal], [windowed.board, windowed.rail, windowed.legal], `${view}: leaving full screen puts everything back`);
  eq(errors, [], `${view}: no page error`);
  await context.close();
}

async function lobby(file) {
  const {page, context, errors} = await open("#table?id=fullscreen01", {file, phase: "selecting", ready: ".cm-lb-frame"});
  const windowed = await look(page);
  ok(windowed.rail && windowed.legal, "lobby: in a window the website is around it");
  await full(page, true);
  for (const [width, height] of [[1440, 900], [1920, 1080], [1280, 720]]) {
    await page.setViewportSize({width, height}); await page.waitForTimeout(400);
    const s = await look(page), at = `lobby ${width}x${height}`;
    eq([s.rail, s.legal, s.skip], [null, null, null], `${at}: no rail, no legal footer`);
    eq(s.main, s.screen, `${at}: the lobby is the screen`);
    eq([s.bar, s.scrolls], [0, false], `${at}: nothing scrolls`);
    eq([s.frame[0], width - s.frame[2], height - s.frame[3]], [20, 20, 16], `${at}: its table runs to the screen's edges but for a hair`);
    const cut = await page.evaluate(() => [...document.querySelectorAll(".cm-lb-grid button, .cm-lb-grid a")].filter((b) => b.getClientRects().length).filter((b) => {
      const r = b.getBoundingClientRect(), q = b.closest(".cm-seat-q")?.getBoundingClientRect() || {left: 0, top: 0, right: innerWidth, bottom: innerHeight};
      return r.left < q.left - 1 || r.top < q.top - 1 || r.right > q.right + 1 || r.bottom > q.bottom + 1;}).map((b) => b.textContent.trim()));
    eq(cut, [], `${at}: every seat's controls are whole`);
  }
  await page.setViewportSize({width: 800, height: 700}); await page.waitForTimeout(400);
  const narrow = await look(page);
  eq([narrow.rail, narrow.legal], [null, null], "lobby at 800 wide: no rail, no legal footer");
  ok(narrow.frame[2] <= 800 && narrow.frame[3] - narrow.frame[1] > 1000, "lobby at 800 wide: the seats stand one under another at their own height, as in a window");
  await page.setViewportSize({width: 1440, height: 900});
  await full(page, false);
  const back = await look(page);
  eq([back.rail, back.legal, back.frame], [windowed.rail, windowed.legal, windowed.frame], "lobby: leaving full screen brings the website back");
  eq(errors, [], "lobby: no page error");
  await context.close();
}

async function otherPage() {
  const {page, context} = await open("#decks", {ready: "#cm-main h1"});
  await full(page, true);
  const s = await look(page);
  ok(s.rail && s.legal, "Decks in full screen is still the website: its rail is the way to the other pages");
  await context.close();
}

try {
  await Promise.all([boardIn("focus"), boardIn("full"), ...PAGES.map(lobby), otherPage()]);   /* pages of one browser, side by side */
} finally {
  await browser.close(); await close();
}
console.log(`board-browser-fullscreen: ${checks} checks passed`);
