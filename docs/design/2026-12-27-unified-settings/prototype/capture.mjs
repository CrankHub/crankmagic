/* UNIFIED SETTINGS: THE MOCKUPS, taken from the running app (design for approval, 2026-12-27; not a suite).
 *
 *   node docs/design/2026-12-27-unified-settings/prototype/capture.mjs <out-folder>
 *
 * Opens the workshop and a recorded table (docs/reference/replit-sample-views.json, as tests/board-flat-views.mjs
 * does), draws the proposal over them with proposal.js and proposal.css, and writes one PNG per menu and state.
 * Needs Playwright and Chromium. Every account, address and figure in a picture is a made-up sample. */
import {readFileSync, mkdirSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "../../../../tests/uat/browser-runner.mjs";

const OUT = path.resolve(process.argv[2] || "mockups");
mkdirSync(OUT, {recursive: true});
const HERE = "docs/design/2026-12-27-unified-settings/prototype";
const {browser, base, stub, close} = await openBrowser({name: "unified-settings-mockups", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[5];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table = {tableId: "r5fixture01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {}, youAreHost: true,
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
const log = (...a) => console.log(...a);

async function open(width, height, {mode = null, owner = true} = {}) {
  const context = await browser.newContext({viewport: {width, height}, deviceScaleFactor: 2, reducedMotion: "reduce", serviceWorkers: "block", bypassCSP: true});
  await context.addInitScript((m) => {
    localStorage.setItem("crankmagic-audio-muted", "true");
    if (m) localStorage.setItem("cm-board-view", m);
    (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__C = C;});
  }, mode);
  const page = await context.newPage(); if (stub) await stub(page);
  page.on("pageerror", (x) => log("pageerror:", x.message.slice(0, 160)));
  await page.route("**/index.html*", (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route("**/api/me", (r) => r.fulfill({json: {email: "owner@example.test", head: null, admin: owner, group: owner ? "owner" : "general"}}));
  await page.route("**/api/library**", (r) => r.fulfill({json: {head: null}}));
  await page.route("**/api/social/me", (r) => r.fulfill({json: {name: "Sample Owner", email: "owner@example.test", canInvite: true, isAdmin: owner}}));
  await page.route("**/api/admin**", (r) => r.fulfill({json: {readOnly: true, features: [], invitationsEnabled: true}}));
  await page.route("**/api/tables**", (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(/\/api\/tables\/r5fixture01\/connect$/, (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  return {context, page};
}
const arm = async (page) => {
  await page.addStyleTag({url: `${base}/${HERE}/proposal.css`});
  await page.addScriptTag({url: `${base}/${HERE}/proposal.js`});
};
const shot = async (page, name) => {await page.waitForTimeout(450); await page.screenshot({path: path.join(OUT, name + ".png")}); log("shot", name);};
const click = async (page, sel) => {const ok = await page.evaluate((s) => {const el = document.querySelector(s); if (!el) return false; el.click(); return true;}, sel); if (!ok) log("MISSING", sel); await page.waitForTimeout(500); return ok;};
const settings = async (page, name, opts) => {await page.evaluate((o) => globalThis.SU.settings(o), opts); await shot(page, name); await page.evaluate(() => globalThis.SU.close());};
const step = async (name, fn) => {try {await fn();} catch (error) {log("FAILED", name, String(error.message).split("\n")[0]);}};

/* ---------- the workshop, a desk ---------- */
async function workshop(owner) {
  const {context, page} = await open(1440, 900, {owner});
  await page.goto(`${base}/index.html#decks`);
  await page.locator("#cm-user-functions").waitFor({timeout: 60000});
  await page.waitForTimeout(2500);
  await arm(page);
  await page.evaluate(() => globalThis.SU.rail());
  return {context, page};
}
{
  const {context, page} = await workshop(true);
  await step("app menu", async () => {
    await page.locator("#cm-user-functions").click();
    await page.waitForTimeout(400);
    await page.evaluate(() => globalThis.SU.accountMenu({play: false, owner: true}));
    await shot(page, "app-10-rail-and-account-menu");
    await page.keyboard.press("Escape");
  });
  for (const [name, opts] of [
    ["app-11-settings-account", {tab: "account"}],
    ["app-12-settings-appearance", {tab: "appearance"}],
    ["app-13-settings-gameplay", {tab: "gameplay"}],
    ["app-14-settings-gameplay-drill-modules", {tab: "gameplay", drill: "gameplay/modules", dirty: "1 change not saved"}],
    ["app-15-settings-gameplay-drill-confirmations", {tab: "gameplay", drill: "gameplay/confirmations"}],
    ["app-16-settings-video", {tab: "video"}],
    ["app-17-settings-audio", {tab: "audio"}],
    ["app-18-settings-ai-coach-unsaved", {tab: "ai", dirty: "2 changes not saved"}],
    ["app-19-settings-library-data", {tab: "data"}],
    ["app-20-settings-about", {tab: "about"}],
    ["app-21-settings-admin", {tab: "admin"}],
    ["app-22-settings-admin-drill-ai-model", {tab: "admin", drill: "admin/model"}],
    ["app-23-settings-admin-drill-people", {tab: "admin", drill: "admin/people"}],
  ]) await step(name, () => settings(page, name, {play: false, owner: true, ...opts}));
  await context.close();
}
{
  const {context, page} = await workshop(false);
  await step("non-owner", async () => {
    await settings(page, "app-24-settings-non-owner-no-admin-tab", {play: false, owner: false, tab: "account"});
    await page.locator("#cm-user-functions").click();
    await page.waitForTimeout(400);
    await page.evaluate(() => globalThis.SU.accountMenu({play: false, owner: false}));
    await shot(page, "app-25-account-menu-non-owner");
  });
  await context.close();
}

/* ---------- Play, a desk ---------- */
async function board(width, height, mode) {
  const {context, page} = await open(width, height, {mode});
  await page.goto(`${base}/index.html#table?id=r5fixture01`);
  await page.locator("#cm-board").first().waitFor({timeout: 60000});
  await page.waitForTimeout(3500);
  await arm(page);
  return {context, page};
}
{
  const {context, page} = await board(1440, 900, "3d");
  const gear = (openNow = false) => page.evaluate((o) => globalThis.SU.gear(o), openNow);
  await step("play header", async () => {await gear(); await shot(page, "play-10-header");});
  await step("table menu", async () => {
    await click(page, '#cm-board [data-action="board-table-menu"]'); await gear();
    await page.evaluate(() => globalThis.SU.tableMenu({host: true}));
    await shot(page, "play-11-battlefield-menu");
    await page.evaluate(() => globalThis.SU.tableMenu({host: true, confirm: true}));
    await shot(page, "play-12-battlefield-menu-end-game-asks-in-place");
    await click(page, '#cm-board [data-action="board-table-menu"]');
  });
  await step("camera 3d", async () => {
    await click(page, '#cm-board [data-action="board-camera"]'); await gear();
    await page.evaluate(() => globalThis.SU.cameraMenu({mode: "3d"}));
    await shot(page, "play-13-camera-realm");
    await click(page, '#cm-board [data-action="board-camera"]');
  });
  await step("account menu", async () => {
    await gear();
    await click(page, '#cm-board [data-action="board-profile"]');
    await page.evaluate(() => globalThis.SU.accountMenu({play: true, owner: true}));
    await shot(page, "play-18-account-menu");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  });
  for (const [name, opts] of [
    ["play-15-settings-gameplay", {tab: "gameplay"}],
    ["play-16-settings-video", {tab: "video", dirty: "1 change not saved"}],
    ["play-17-settings-admin", {tab: "admin"}],
  ]) await step(name, async () => {await gear(true); await settings(page, name, {play: true, owner: true, ...opts});});
  await context.close();
}
{
  const {context, page} = await board(1440, 900, "focus");
  await step("camera focus", async () => {
    await page.evaluate(() => globalThis.SU.gear());
    await click(page, '#cm-board [data-action="board-camera"]');
    await page.evaluate(() => globalThis.SU.gear());
    await page.evaluate(() => globalThis.SU.cameraMenu({mode: "focus"}));
    await shot(page, "play-14-camera-playmat");
  });
  await context.close();
}

/* ---------- a phone ---------- */
{
  const {context, page} = await open(390, 844, {owner: true});
  await page.goto(`${base}/index.html#decks`);
  await page.waitForTimeout(4000);
  await arm(page);
  for (const [name, opts] of [
    ["phone-10-settings-list", {tab: "account", phone: "list"}],
    ["phone-11-settings-gameplay", {tab: "gameplay", phone: "pane"}],
    ["phone-12-settings-gameplay-drill-modules", {tab: "gameplay", drill: "gameplay/modules", phone: "pane"}],
    ["phone-13-settings-admin", {tab: "admin", phone: "pane"}],
  ]) await step(name, () => settings(page, name, {play: false, owner: true, ...opts}));
  await context.close();
}
await close();
log("done");
