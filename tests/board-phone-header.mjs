/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE PHONE BOARD'S HEADER AND MENUS CAN BE TAPPED (ROB-724; found on staging, 2026-12-28).
 *
 *   1. At 390, 375 and 360 wide every button of the header is there -- your hand with its count, History, Coach, Send feedback,
 *      your account, Table and Camera -- and each takes a tap all over: none under another, none past the screen, no word cut off.
 *      Once with this machine's fonts, and once with ✉ and ▾ drawn wider, as other phones draw them. That is what hid the fault:
 *      the buttons were as wide as their text, and this machine's ✉ is a narrow one.
 *      At 359, 344 and 320 the same holds of six: Send feedback is not in the header there, and opens from Settings, About.
 *   2. With the opening hand waiting on you, every row of Table ▾, End game's own question, and Camera ▾ can be tapped at
 *      390 x 844; and with the menu shut, Keep answers.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {openBrowser} from "./uat/browser-runner.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const {browser, base, stub, close} = await openBrowser({name: "board-phone-header", flag: "GEOMETRY_REQUIRED"});
if (!browser) process.exit(0);
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "phonehead1";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
const opening = {...sample, decision: {id: "mulligan:0:0", kind: "mulligan", mode: "one", min: 1, max: 1, title: "Your opening hand", options: [{index: 0, label: "Keep"}, {index: 1, label: "Mulligan"}]}};
const WIDE = "#cm-board .cm-feedback-glyph::after{content:'';display:inline-block;width:7px}#cm-board :is([data-action=board-table-menu],[data-action=board-camera])::after{content:'';display:inline-block;width:3px}";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

async function phone(width, view, css = "") {
  const context = await browser.newContext({viewport: {width, height: 844}, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(() => localStorage.setItem("crankmagic-audio-muted", "true"));
  const page = await context.newPage(), errors = [], sent = [];
  if (stub) await stub(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "player@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {ws.onMessage((m) => sent.push(JSON.parse(m))); ws.send(JSON.stringify({type: "view", view}));});
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  await page.locator("#cm-board [data-action=board-table-menu]").waitFor({timeout: 30000});
  if (css) await page.addStyleTag({content: css});
  await page.waitForTimeout(500);
  return {page, context, errors, sent};
}
/* Each control: the share of it a tap reaches (a grid of points, the corners of its two ends left out, for they are round), its size, and any word cut off. A row that has to be scrolled to is scrolled to first. */
const taps = (page, selector) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((el) => el.getClientRects().length).map((el) => {
  el.scrollIntoView({block: "nearest"});
  const r = el.getBoundingClientRect(), missed = new Set();
  for (let i = 0; i <= 10; i += 1) for (const y of i % 10 ? [0.3, 0.5, 0.7] : [0.5]) {
    const at = document.elementFromPoint(r.left + 1.5 + (r.width - 3) * i / 10, r.top + r.height * y);
    if (!at || !(el === at || el.contains(at))) missed.add(at?.closest("[data-action],[id]")?.dataset.action || at?.closest("[id]")?.id || "nothing");
  }
  return {what: el.dataset.action || el.dataset.stageCamera || el.type || el.textContent.trim(), missed: [...missed], w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth, cut: /▾/.test(el.textContent) && el.scrollWidth > el.clientWidth + 1};
}), selector);
const HEADER = "#cm-board .cm-phone-rail button, #cm-board .cm-table-menu>button, #cm-board .cm-stage-camera>button";

try {
  /* 1. */
  for (const [fonts, css] of [["this machine's fonts", ""], ["wider symbols", WIDE]]) for (const width of [390, 375, 360]) {
    const {page, context, errors} = await phone(width, sample, css), head = await taps(page, HEADER), said = `${width} wide, ${fonts}`;
    eq(head.map((x) => x.what), ["board-show-hand", "board-history", "board-coach", "send-feedback", "board-profile", "board-table-menu", "board-camera"], `${said}: the header's seven buttons`);
    eq(await page.locator("#cm-board [data-action=board-table-menu]").evaluate((el) => [el.textContent.trim(), el.getAttribute("aria-label")]), ["Field ▾", "Battlefield"], `${said}: Battlefield is written short, and named whole (ROB-725)`);
    ok(await page.locator("#cm-board .cm-phone-badge").isVisible(), `${said}: with the count on your hand`);
    eq(head.filter((x) => x.missed.length || !x.inside).map((x) => [x.what, x.missed]), [], `${said}: each takes a tap all over, and is on the screen`);
    eq(head.filter((x) => x.cut).map((x) => x.what), [], `${said}: no word is cut off`);
    eq(head.filter((x) => x.h < 40 || x.w < (x.what === "send-feedback" ? 34 : 40)).map((x) => [x.what, x.w, x.h]), [], `${said}: none is small`);
    await page.locator("#cm-board [data-action=board-profile]").click();
    await page.locator("#cm-user-menu [data-action=open-settings]").click();
    ok(await page.locator("#cm-dialog.cm-set-dialog[open]").count() === 1, `${said}: the account button leads to Settings`);
    eq(errors, [], `${said}: no page error`);
    await context.close();
  }
  /* 1b. Narrower than 360: Send feedback is not in the header, and is still a press away in Settings, About. */
  for (const [fonts, css] of [["this machine's fonts", ""], ["wider symbols", WIDE]]) for (const width of [359, 344, 320]) {
    const {page, context, errors} = await phone(width, sample, css), head = await taps(page, HEADER), said = `${width} wide, ${fonts}`;
    eq(head.map((x) => x.what), ["board-show-hand", "board-history", "board-coach", "board-profile", "board-table-menu", "board-camera"], `${said}: the header's six buttons, without Send feedback`);
    ok(await page.locator("#cm-board .cm-phone-badge").isVisible(), `${said}: with the count on your hand`);
    eq(head.filter((x) => x.missed.length || !x.inside).map((x) => [x.what, x.missed]), [], `${said}: each takes a tap all over, and is on the screen`);
    eq(head.filter((x) => x.cut).map((x) => x.what), [], `${said}: no word is cut off`);
    eq(head.filter((x) => x.h < 40 || x.w < 40).map((x) => [x.what, x.w, x.h]), [], `${said}: none is small`);
    for (const [action, menu] of [["board-table-menu", "#cm-table-menu"], ["board-camera", "#cm-board .cm-stage-camera>div"]]) {
      await page.locator(`#cm-board [data-action=${action}]`).click();
      const at = await page.locator(menu).evaluate((el) => {const r = el.getBoundingClientRect(); return {left: r.left, right: innerWidth - r.right};});
      ok(at.left >= 0 && at.right >= 0, `${said}: the open menu is all on the screen (${action}, ${JSON.stringify(at)})`);
      await page.locator(`#cm-board [data-action=${action}]`).click();
    }
    await page.locator("#cm-board [data-action=board-profile]").click();
    await page.locator("#cm-user-menu [data-action=open-settings]").click();
    const about = page.locator("#cm-dialog.cm-set-dialog[open]");
    await about.getByRole("tab", {name: "About"}).or(about.getByRole("button", {name: "About", exact: true})).first().click();
    await about.locator("[data-action=send-feedback]").click();
    ok(await page.locator("dialog[open] form.cm-feedback textarea").waitFor({timeout: 10000}).then(() => true, () => false), `${said}: Send feedback opens from Settings, About, during a game`);
    eq(errors, [], `${said}: no page error`);
    await context.close();
  }
  /* 2. */
  const {page, context, errors, sent} = await phone(390, opening);
  const keep = page.locator("#cm-decision-slot button", {hasText: "Keep"});
  ok(await keep.isVisible(), "the opening hand is asked");
  const T = page.locator("#cm-board [data-action=board-table-menu]"), CAM = page.locator("#cm-board [data-action=board-camera]");
  const clear = async (selector, least, what) => {const rows = await taps(page, selector); ok(rows.length >= least, `${what}: ${rows.length} controls`); eq(rows.filter((x) => x.missed.length || !x.inside).map((x) => [x.what, x.missed]), [], `${what}: every one takes a tap, over the opening hand`);};
  await T.click();
  await clear("#cm-table-menu button", 6, "Table ▾");
  await page.locator("#cm-table-menu button", {hasText: "End game"}).first().click();
  await page.waitForTimeout(300);
  await clear("#cm-table-menu button", 6, "Table ▾ with End game asking");
  await page.keyboard.press("Escape");
  if (await page.locator("#cm-table-menu").count()) await T.click();
  eq(await page.locator("#cm-table-menu").count(), 0, "Table ▾ shuts");
  await CAM.click();
  await clear("#cm-board .cm-stage-camera>div :is(button,input)", 5, "Camera ▾");
  await CAM.click();
  eq(await page.locator("#cm-board .cm-stage-camera>div").count(), 0, "Camera ▾ shuts");
  sent.length = 0;
  await keep.click();
  await page.waitForTimeout(300);
  ok(sent.some((m) => JSON.stringify(m).includes('"indices":[0]')), `and Keep answers (${JSON.stringify(sent)})`);
  eq(errors, [], "no page error");
  await context.close();
} finally {await close();}
console.log(`board-phone-header: ${checks} checks passed -- the phone's header from 390 to 320, and both menus over the opening hand`);
