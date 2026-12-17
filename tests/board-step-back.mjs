/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   GO BACK A STEP, ON THE BOARD (Rob, 2026-12-16: "make it possible for a player to go back a step when in their turn, when
   they have not taken the first action in the next step"; game/room/room.mjs `decision.stepBack`, crankmagic-board.js
   `stepBackButton`).

     1. Holding priority with the way back offered: "Back to Main 1" stands beside the pass, where a person presses it (hit-tested
        at its center, in every view and on a phone), and a press sends {type: "step-back", choiceId} and nothing else.
     2. Declare attackers asked with it offered: the button is in the pop-up's foot, beside Cancel, and sends the same.
     3. Not offered (the room's view without `stepBack`): no button anywhere.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-step-back.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-step-back", flag: "GEOMETRY_REQUIRED"});
const views = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views;
const sample = views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "stepback01";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
const PRIORITY = 13, ATTACKERS = 8, BACK = {phase: "MAIN1", to: "Main 1"};
let checks = 0, rev = 980000;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

try {
  for (const [mode, size] of [["full", {width: 1440, height: 900}], ["focus", {width: 1440, height: 900}], ["table", {width: 1440, height: 900}], ["full", {width: 390, height: 844}]]) {
    const at = `${mode} ${size.width}x${size.height}`;
    const context = await browser.newContext({viewport: size, reducedMotion: "reduce", serviceWorkers: "block"});
    await context.addInitScript((m) => {localStorage.setItem("cm-board-view", m); localStorage.setItem("crankmagic-audio-muted", "true");}, mode);
    const page = await context.newPage();
    if (stub) await stub(page);
    const sent = [], errors = [];
    let sock = null;
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
    await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
    await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
    await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
    await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {sock = ws; ws.onMessage((m) => sent.push(JSON.parse(m))); ws.send(JSON.stringify({type: "view", view: sample}));});
    await page.goto(`${base}/index.html#table?id=${TABLE}`);
    await page.locator("#cm-board").waitFor({timeout: 20000});
    await page.waitForTimeout(700);
    const ask = async (idx, back) => {
      const v = structuredClone(views[idx]);
      v.matchId = sample.matchId; v.revision = ++rev; v.decision = {...v.decision, id: `${v.decision.id}:${rev}`, ...(back ? {stepBack: back} : {})};
      sock.send(JSON.stringify({type: "receipt", receipt: {}})); sock.send(JSON.stringify({type: "view", view: v}));
      await page.waitForTimeout(600);
      return v;
    };
    /* The button a person would press: shown, its words, and what is drawn at its center is the button itself. */
    const reach = () => page.evaluate(() => [...document.querySelectorAll("[data-action=board-step-back]")].map((el) => {
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {text: el.textContent.trim(), label: el.getAttribute("aria-label"), shown: r.width > 0 && r.height > 0, reached: !!hit && (hit === el || el.contains(hit)), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, popup: !!el.closest("#cm-decision-slot")};
    }).filter((x) => x.shown));
    const press = async (v, where) => {
      const before = sent.length;
      await page.locator(`${where} [data-action=board-step-back]`).first().click();
      await page.waitForTimeout(300);
      eq(sent.slice(before), [{type: "step-back", choiceId: v.decision.id}], `${at}: a press sends the step back for this question, and nothing else`);
    };

    /* 1. Holding priority, the way back offered. */
    let v = await ask(PRIORITY, BACK);
    let found = await reach();
    ok(found.length >= 1, `${at}: holding priority with the way back offered, "Back to Main 1" is shown`);
    for (const f of found) {
      eq([f.text, f.label], ["Back to Main 1", "Go back to Main 1"], `${at}: its words, and whole words for a reader`);
      ok(f.reached && f.inside, `${at}: inside the window, and nothing drawn over its center (${JSON.stringify(f)})`);
    }
    await press(v, "body");

    /* 2. Declare attackers, the way back offered: in the pop-up, beside Cancel. */
    v = await ask(ATTACKERS, BACK);
    found = await reach();
    ok(found.some((f) => f.popup && f.reached && f.inside), `${at}: Declare attackers' pop-up has "Back to Main 1", in reach (${JSON.stringify(found)})`);
    ok(await page.locator("#cm-decision-slot [data-action=board-step-back] + [data-action=board-flow-cancel]").count() === 1, `${at}: beside its Cancel`);
    await press(v, "#cm-decision-slot");

    /* 3. Not offered: nowhere. */
    await ask(PRIORITY, null);
    eq(await page.locator("[data-action=board-step-back]").count(), 0, `${at}: not offered, no button`);
    await ask(ATTACKERS, null);
    eq(await page.locator("[data-action=board-step-back]").count(), 0, `${at}: nor in the attackers' pop-up`);
    eq(errors, [], `${at}: no page errors`);
    await context.close();
  }
} finally {
  await close();
}
console.log(`board-step-back: ${checks} checks passed`);
