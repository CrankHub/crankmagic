/* THE APP AND THE TABLE DRAW THE SAME PLAY ROWS (ROB-724, phase 3; crankmagic-settings-play.js).
 *
 * Rob, 2026-12-27: "streamline the settings and options in Play and in Crank Magic and mirror them, except where there are
 * distinct differences." Settings is opened twice, from a page of the app and from a game's header, and Gameplay, Video and
 * Audio are read from the screen, drilled-in panes too: each row's name, words, control, choices, value and where it is kept.
 *
 *   1. They are the same, row for row and in order, but for the two differences approved: Callouts has a Try button at a
 *      table, and Play mat says when your choice is seen.
 *   2. A setting saved in the app is the one the table shows, and the other way about.
 *   3. No control of the old four-tab Play settings window is left on the board.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, openSettings, boardSettings, saveSettings, closeSettings, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {checks++; assert.ok(c, m);}, eq = (a, b, m) => {checks++; assert.deepEqual(a, b, m);};
const {browser, base, stub, close} = await openBrowser({name: "settings-play-rows", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "samerows01";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
const TABS = ["gameplay", "video", "audio"];

const context = await browser.newContext({viewport: {width: 1400, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
await context.addInitScript(() => {if (location.protocol === "about:") return; if (!localStorage.getItem("cm-board-view")) localStorage.setItem("cm-board-view", "focus"); if (!localStorage.getItem("crankmagic-audio-muted")) localStorage.setItem("crankmagic-audio-muted", "true");});
const page = await context.newPage(), errors = [];
page.on("pageerror", (x) => errors.push(x.message));
if (stub) await stub(page);
await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rows@example.com"}}));
await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => ws.send(JSON.stringify({type: "view", view: sample})));
const app = async () => {await page.goto("about:blank"); await page.goto(`${base}/index.html#decks`); await page.locator("#cm-main h1").first().waitFor({timeout: 60000});};
const game = async () => {await page.goto("about:blank"); await page.goto(`${base}/index.html#table?id=${TABLE}`); await page.locator("#cm-board [data-action=board-settings]").waitFor({timeout: 60000});};

/* What a person sees of the rows on screen. */
const rows = () => page.evaluate(() => {
  const words = (el) => el?.textContent.replace(/\s+/g, " ").trim() ?? null;
  return [...document.querySelectorAll("#cm-dialog .cm-tabbed-panel:not([hidden]) .cm-set-group, #cm-dialog .cm-set-nested .cm-set-group")].filter((g) => g.getClientRects().length).map((g) => ({group: words(g.querySelector("h3,.cm-set-title")) || g.getAttribute("aria-label"), note: words(g.querySelector(".cm-set-note")),
    rows: [...g.querySelectorAll(".cm-set-row")].map((r) => ({name: words(r.querySelector(".cm-set-name")), help: words(r.querySelector("small")), device: /This device/.test(r.textContent),
      control: [...r.querySelectorAll("[data-set]")].map((c) => [c.id, c.tagName, c.type || "", c.getAttribute("role") || "", c.min || "", c.max || "", c.step || "", c.value ?? "", c.getAttribute("aria-checked") || c.getAttribute("aria-pressed") || "", c.tagName === "SELECT" ? [...c.options].map((o) => [o.value, o.textContent, o.disabled]) : ""]),
      value: words(r.querySelector("output,.cm-set-value")), buttons: [...r.querySelectorAll(".cm-set-ctl button:not([data-set])")].map(words)}))}));
});
const read = async (open) => {
  const all = {};
  for (const tab of TABS) {
    await open(tab); all[tab] = await rows();
    for (const pane of await page.locator("#cm-dialog .cm-tabbed-panel:not([hidden]) [data-action=settings-drill]").evaluateAll((bs) => bs.map((x) => x.id))) {
      await page.locator(`#${pane}`).click(); await page.locator("#cm-dialog .cm-set-nested .cm-set-row").first().waitFor();
      all[`${tab} ${pane}`] = await rows();
      await page.locator("#cm-dialog .cm-set-pane .cm-set-crumb button").click();
    }
  }
  return all;
};
const count = (all) => Object.values(all).flat().reduce((n, g) => n + g.rows.length, 0);

try {
  /* 1. */
  await app(); const inApp = await read((tab) => openSettings(page, tab)); await closeSettings(page);
  await game(); const atTable = await read((tab) => boardSettings(page, tab)); await closeSettings(page);
  eq(Object.keys(inApp), ["gameplay", "gameplay cm-set-modules", "gameplay cm-set-confirmations", "video", "audio"], "the three sections and the two panes were read in the app");
  ok(count(inApp) >= 28, `with every row in them (${count(inApp)})`);
  const at = (all, id) => all.gameplay.flatMap((g) => g.rows).find((r) => r.control[0]?.[0] === id);
  eq([at(inApp, "cm-set-callouts").buttons, at(atTable, "cm-set-callouts").buttons], [[], ["Try"]], "Callouts has Try at a table, where there is a table to play it over, and not in the app");
  eq([at(inApp, "cm-set-mat").help, at(atTable, "cm-set-mat").help], ["Everyone at the table sees it. Goes on your seat at your next table.", "Everyone at the table sees it. Saved for this table and your next ones."], "Play mat says when your choice is seen");
  const plain = (all) => {const copy = structuredClone(all); at(copy, "cm-set-callouts").buttons = []; at(copy, "cm-set-mat").help = ""; return copy;};
  eq(plain(atTable), plain(inApp), "and every other word, control, choice and value is the same in the app and at the table");
  const other = structuredClone(inApp); other.video[0].rows.pop();
  assert.notDeepEqual(plain(other), plain(inApp)); checks++;   /* a row missing on one side is a difference */

  /* 2. */
  await boardSettings(page); await page.locator("#cm-set-step-by-step").click(); await page.locator("#cm-set-callouts").fill("35");
  await boardSettings(page, "audio"); await page.locator("#cm-set-bgm").fill("44"); await saveSettings(page);
  await app(); await openSettings(page, "gameplay");
  eq([await page.locator("#cm-set-step-by-step").getAttribute("aria-checked"), await page.locator("#cm-set-callouts").inputValue()], ["true", "35"], "saved at the table, shown in the app");
  await openSettings(page, "audio");
  eq(await page.locator("#cm-set-bgm").inputValue(), "44", "the sound too");
  await page.locator("#cm-set-bgm").fill("12"); await openSettings(page, "video"); await page.locator("#cm-set-effects").fill("5"); await saveSettings(page);
  await game(); await boardSettings(page, "video");
  eq(await page.locator("#cm-set-effects").inputValue(), "5", "saved in the app, shown at the table");
  await boardSettings(page, "audio");
  eq(await page.locator("#cm-set-bgm").inputValue(), "12", "the sound too");
  await closeSettings(page);

  /* 3. */
  await page.locator("#cm-board [data-action=board-table-menu]").click();
  eq(await page.locator("#cm-board-tools, #cm-drawer-settings, #cm-board :is([data-action=board-tools],[data-stage-style],[data-board-hold],[data-board-skip-empty],[data-board-sound],[data-board-mat],[data-stage-resolution],[data-stage-land-motion])").count(), 0, "nothing of the old Play settings window is left on the board");
  eq(errors, [], "no page error");
} finally {
  await context.close(); await close();
}
console.log(`settings-play-rows: ${checks} checks passed -- the app and the table draw the same Gameplay, Video and Audio rows, and a setting saved in one is the one the other shows.`);
