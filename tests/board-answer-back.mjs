/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   CANCEL ON THE LEGEND RULE, ON THE BOARD (Rob, 2026-12-17: "provide a cancel option for when the legend rule requires
   discarding a legendary ... that allows the user to back up to the prior choice that determined whether or not the legend
   copy occurred"; game/room/room.mjs `decision.cancel` {way: "rewind", to}, crankmagic-board.js `rewindNote`).

     1. The legend rule asked with a way back: the pop-up says where Cancel goes, by the question's words; Cancel is in reach
        (hit-tested at its center, in every view and on a phone), and a press sends {type: "cancel", choiceId} and nothing else,
        at once (no Resume step).
     2. Without a way back (`cancel.way` null): no note, and Cancel sends nothing; the pop-up says why it can't be canceled.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-answer-back.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-answer-back", flag: "GEOMETRY_REQUIRED"});
const views = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views;
const sample = views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "answerback01";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
/* The legend rule's question, as the room words it (rules/sba.mjs, legendChoice), on a one-of choice from the samples. */
const ONE = 34, PAY = "Inalla, Archmage Ritualist: pay {1}?";
const WHY = "The legend rule can't be canceled (CR 704.5j): choose the legend to keep.";
let checks = 0, rev = 990000;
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
    const ask = async (cancel) => {
      const v = structuredClone(views[ONE]);
      v.matchId = sample.matchId; v.revision = ++rev;
      v.decision = {...v.decision, id: `legend-rule:54:${rev}`, title: "The legend rule: keep which Naban, Dean of Iteration?",
        options: v.decision.options.slice(0, 2).map((o, i) => ({...o, label: `Keep Naban, Dean of Iteration (untapped, #${i + 1})`})), cancel};
      sock.send(JSON.stringify({type: "receipt", receipt: {}})); sock.send(JSON.stringify({type: "view", view: v}));
      await page.waitForTimeout(600);
      return v;
    };
    const cancelReach = () => page.evaluate(() => [...document.querySelectorAll("#cm-decision-slot [data-action=board-flow-cancel]")].map((el) => {
      const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {shown: r.width > 0 && r.height > 0, reached: !!hit && (hit === el || el.contains(hit)), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight};
    }).filter((x) => x.shown));

    /* 1. A way back: the note, and Cancel goes there at once. */
    let v = await ask({way: "rewind", to: PAY});
    const note = await page.locator("#cm-decision-slot .cm-board-rewind").allTextContents();
    eq(note.map((t) => t.trim()), [`Cancel goes back to “${PAY}”, so you can choose again.`], `${at}: the pop-up says where Cancel goes`);
    const found = await cancelReach();
    ok(found.length === 1 && found[0].reached && found[0].inside, `${at}: Cancel in the pop-up, in reach (${JSON.stringify(found)})`);
    let before = sent.length;
    await page.locator("#cm-decision-slot [data-action=board-flow-cancel]").first().click();
    await page.waitForTimeout(300);
    eq(sent.slice(before), [{type: "cancel", choiceId: v.decision.id}], `${at}: a press sends the cancel for this question, and nothing else`);
    ok(await page.locator("[data-action=board-flow-resume]").count() === 0, `${at}: at once, no Resume step`);

    /* 2. No way back: no note, and Cancel sends nothing, saying why. */
    v = await ask({way: null, why: WHY});
    eq(await page.locator(".cm-board-rewind").count(), 0, `${at}: without a way back, no note`);
    before = sent.length;
    await page.locator("#cm-decision-slot [data-action=board-flow-cancel]").first().click();
    await page.waitForTimeout(300);
    eq(sent.slice(before), [], `${at}: and Cancel sends nothing`);
    ok((await page.locator(".cm-board-cancel-why").allTextContents()).some((t) => t.includes(WHY)), `${at}: it says why it can't be canceled`);
    eq(errors, [], `${at}: no page errors`);
    await context.close();
  }
} finally {
  await close();
}
console.log(`board-answer-back: ${checks} checks passed`);
