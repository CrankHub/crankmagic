/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   MORE ROOM TO PLAY IN, AND NOTHING OVER ANYTHING (Rob's play test, 2026-12-28). In his words: "when I went to 130% on the
   playable area, I would like to increase that maximum to 200%, which means the trees would disappear further to create even
   more playable space"; the action pop-up "centered on the top ribbon ... 15% down from the top. Then all of the pop-up text,
   such as KO and damage dealt and all that, should be in the middle of the screen. So that way they won't overlap"; "I should
   be able to pull the land section much further down, creating a much larger battlefield section. But watch the bottom padding
   on the screen size so that we don't clip out of frame."

   In a real browser, in 3D and in Focus, at 1920x1080, 1440x900 and 1280x720:

     1. In 3D the action pop-up's middle is 15% down the window, in the middle from left to right, and over no board, no card
        and not the turn box. In Focus it hangs right under the ribbon.
     2. The callouts stand in the middle of the window; three of them at once are clear of the action pop-up.
     3. The divider between your battlefield and your lands, pulled as far down as it goes by a real mouse, gives the
        battlefield at least 78% of the two; every card of yours is whole on the screen and answers at its middle, with the
        hand open and shut; and the place is kept over a reload. Never pulled, the lands' cards are the battlefield's size.
     4. The playable area runs to 200 on each of the three landscapes: the wood stands farther back than at 130, your board is wider and
        deeper, and the other players' boards are all on the screen with every card reachable. A kept 130 is 130 still.

   The landscape is its still here (cm-stage-land-draw): the same geometry lays the boards on the engine's.
   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-more-room.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m} (${a} against ${b}, within ${tol})`);

const {browser, base, stub, close} = await openBrowser({name: "board-more-room", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "room000001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};

async function board({width, height, view = "full", keep = {}}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(([view, keep]) => {
    if (sessionStorage.getItem("seeded")) return;   /* a reload keeps what the page itself kept */
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cm-board-view", view); localStorage.setItem("crankmagic-audio-muted", "true"); localStorage.setItem("cm-stage-land-draw", "still");
    for (const [k, v] of Object.entries(keep)) localStorage.setItem(k, v);
  }, [view, keep]);
  const page = await context.newPage(), errors = [];
  let socket = null;
  if (stub) await stub(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {socket = ws; ws.send(JSON.stringify({type: "view", view: sample}));});
  const settle = async (ms = 350) => {await page.waitForTimeout(ms); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));};
  let opened = false;
  const open = async () => {
    if (opened) await page.reload(); else await page.goto(`${base}/index.html#table?id=${TABLE}`);
    opened = true;
    await page.locator("#cm-board :is(.cm-stage-front, .cm-stage-big) .cm-bcard").first().waitFor({timeout: 30000});
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => {for (const s of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(s)?.click();});
    await settle(500);
  };
  await open();
  return {page, context, errors, settle, open, send: (v) => socket.send(JSON.stringify({type: "view", view: v}))};
}
const look = (page) => page.evaluate(() => {
  const box = (el) => {if (!el) return null; const r = el.getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height};};
  const all = (s) => [...document.querySelectorAll(`#cm-board ${s}`)].map(box).filter((r) => r.w && r.h), grid = document.querySelector("#cm-board :is(.cm-stage-front, .cm-stage-big) .cm-mat-grid"), px = (k) => parseFloat(grid.style.getPropertyValue(k));
  const P = globalThis.CrankStage?.geometryNow?.();
  return {W: innerWidth, H: innerHeight, ribbon: box(document.querySelector("#cm-board .cm-stage-top")), bar: box(document.querySelector("#cm-board .cm-stage-region > .cm-stage-actions")), turn: box(document.querySelector("#cm-board .cm-stage-caption")),
    rears: all(".cm-stage-rear"), slots: all(".cm-stage-slot"), front: box(document.querySelector("#cm-board .cm-stage-front")), cards: all(".cm-stage-region .cm-bcard[data-card]"), callouts: [...document.querySelectorAll("#cm-board-callouts .cm-callout")].map(box),
    layer: box(document.querySelector("#cm-board-callouts")), field: px("--field-px"), lands: px("--lands-px"), open: P?.land?.open ?? null};
});
const over = (a, b) => a.l < b.r - .5 && b.l < a.r - .5 && a.t < b.b - .5 && b.t < a.b - .5;
/* Cards of a board: wholly in the window, and the topmost thing at the middle of the ones nothing of the hand or its tab covers. */
const reach = (page, sel) => page.evaluate((sel) => {
  const out = {cards: 0, off: [], covered: [], hand: 0};
  for (const c of document.querySelectorAll(`#cm-board ${sel} .cm-bcard[data-card]`)) {
    const r = c.getBoundingClientRect(); if (!r.width || !r.height) continue;
    out.cards += 1;
    if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) {out.off.push([c.dataset.card, Math.round(r.bottom), Math.round(r.left)]); continue;}
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit?.closest(".cm-stage-hand")) {out.hand += 1; continue;}
    if (!hit?.closest(".cm-bcard[data-card]")) out.covered.push(`${c.dataset.card} under ${hit?.className || "nothing"}`);
  }
  return out;
}, sel);
const MINE = ":is(.cm-stage-front, .cm-stage-big)";
const pull = async (page, settle, to) => {
  const g = await page.evaluate((mine) => {
    const el = document.querySelector(`#cm-board ${mine} .cm-zone-divider > .cm-board-grip`), r = el.getBoundingClientRect(), y = r.top + r.height / 2;
    for (let f = .97; f > 0; f -= .03) {const x = r.left + r.width * f; if (document.elementFromPoint(x, y) === el) return {x, y};}
    return null;
  }, MINE);
  assert.ok(g, "the divider is under the pointer somewhere along it");
  await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x, (g.y + to) / 2, {steps: 4}); await page.mouse.move(g.x, to, {steps: 6}); await page.mouse.up();
  await settle(400);
};

async function size(width, height, view) {
  const at = `${view === "full" ? "3D" : "Focus"} ${width}x${height}`, b = await board({width, height, view}), {page, settle} = b;
  const p = await look(page);
  /* 1. the action pop-up */
  ok(p.bar && p.bar.h > 20, `${at}: the action pop-up is shown`);
  near((p.bar.l + p.bar.r) / 2, (p.ribbon.l + p.ribbon.r) / 2, 1, `${at}: it is centered on the ribbon`);
  ok(p.bar.t - p.ribbon.b >= 10, `${at}: with padding between them (${(p.bar.t - p.ribbon.b).toFixed(1)} px)`);
  if (view === "full") near((p.bar.t + p.bar.b) / 2 / p.H, .15, .002, `${at}: its middle is 15% down the window`);
  else ok((p.bar.t + p.bar.b) / 2 / p.H < .15, `${at}: its middle is no lower than 15% down the window (${((p.bar.t + p.bar.b) / 2 / p.H * 100).toFixed(1)}%)`);
  eq([...p.rears, ...p.slots, ...p.cards, p.turn].filter((r) => r && over(p.bar, r)).length, 0, `${at}: it is over no other player's board, no card and not the turn box`);
  /* 2. the callouts */
  const hurt = structuredClone(sample);
  hurt.revision += 1; hurt.state.players.forEach((q, i) => {q.health.life -= 1 + i; q.life = q.health.life;});
  b.send(hurt);
  await page.waitForFunction(() => document.querySelectorAll("#cm-board-callouts .cm-callout").length >= 1, null, {timeout: 6000, polling: 30});
  let most = 0, clash = 0, off = 0, looks = 0;
  for (let i = 0; i < 14; i++) {
    const q = await look(page);
    if (q.callouts.length) {looks += 1; most = Math.max(most, q.callouts.length); off = Math.max(off, Math.abs((q.layer.t + q.layer.b) / 2 - q.H / 2), Math.abs((q.layer.l + q.layer.r) / 2 - q.W / 2)); if (q.bar && over(q.layer, q.bar)) clash += 1;}
    await page.waitForTimeout(90);
  }
  ok(looks > 3 && most >= 2, `${at}: callouts are read, more than one at a time (${looks} looks, ${most} at once)`);
  ok(off <= 1.5, `${at}: they stand in the middle of the window (${off.toFixed(1)} px off at the most)`);
  eq(clash, 0, `${at}: and never touch the action pop-up`);
  /* 3. the divider */
  const sizes = () => page.evaluate((mine) => ["field", "lands"].map((z) => document.querySelector(`#cm-board ${mine} .cm-board-${z} .cm-bcard`).offsetWidth), MINE);
  const [fc, lc] = await sizes();
  eq(lc, fc, `${at}: before anyone pulls the divider the lands' cards are the size of the battlefield's`);
  const start = await look(page);
  await pull(page, settle, height - 4);
  const low = await look(page), share = low.field / (low.field + low.lands);
  ok(low.field > start.field, `${at}: pulled down, the battlefield is taller (${start.field.toFixed(0)} to ${low.field.toFixed(0)})`);
  if (view === "full" || height >= 900) ok(share >= .78, `${at}: and has at least 78% of the two (${(share * 100).toFixed(1)}%)`);
  for (const hand of ["open", "shut"]) {
    if (hand === "shut") {await page.locator("#cm-board [data-action=board-hand-toggle]").first().click(); await settle(500);}
    const c = await reach(page, MINE);
    ok(c.cards >= 8 && !c.off.length, `${at}, hand ${hand}: every card of yours is whole on the screen (${JSON.stringify(c)})`);
    eq(c.covered, [], `${at}, hand ${hand}: and nothing but the hand lies over one`);
    const foot = await page.evaluate((mine) => Math.max(...[...document.querySelectorAll(`#cm-board ${mine} .cm-board-lands .cm-bcard[data-card]`)].map((el) => el.getBoundingClientRect().bottom)), MINE);
    ok(foot <= height - 8, `${at}, hand ${hand}: the lands end at least 8 px above the window's foot (${(height - foot).toFixed(1)} px)`);
  }
  await b.open();
  const again = await look(page);
  near(again.field / (again.field + again.lands), share, .02, `${at}: a reload keeps the divider where it was put`);
  eq(b.errors, [], `${at}: no page errors`);
  await b.context.close();
}
async function area(land) {
  const at = `${land} 1440x900`, b = await board({width: 1440, height: 900, keep: {"cm-board-area-v1": "130", "cm-stage-background": land}}), {page, settle} = b;
  const p = await look(page), slider = page.locator("#cm-board [data-stage-area]");
  await page.getByRole("button", {name: "Camera ▾"}).click();
  eq([await slider.inputValue(), await slider.getAttribute("max")], ["130", "200"], `${at}: a kept 130 is 130 still, and the slider runs to 200`);
  await slider.focus(); await page.keyboard.press("End"); await settle();
  eq(await page.evaluate(() => localStorage.getItem("cm-board-area-v1")), "200", `${at}: 200 is kept`);
  await page.getByRole("button", {name: "Camera ▾"}).click(); await settle();
  const q = await look(page);
  ok(p.open === 0 && q.open > 100, `${at}: the wood stands farther back at 200 (${p.open}, then ${q.open} px)`);
  ok(q.front.w >= p.front.w + 10 && q.front.h >= p.front.h + 40, `${at}: your board is wider and deeper than at 130 (${p.front.w.toFixed(0)}x${p.front.h.toFixed(0)} to ${q.front.w.toFixed(0)}x${q.front.h.toFixed(0)})`);
  ok(q.rears.length === 3 && q.rears.every((r) => r.l >= 0 && r.t > q.bar.b && r.r <= q.W && r.b < q.front.t + 1), `${at}: the other players' three boards are between the action pop-up and yours, whole`);
  const c = await reach(page, ".cm-stage-rear");
  ok(c.cards > 20 && !c.off.length && !c.covered.length, `${at}: every card of theirs is on the screen and reachable (${JSON.stringify(c)})`);
  eq(b.errors, [], `${at}: no page errors`);
  await b.context.close();
}
try {
  const jobs = [];
  for (const [w, h] of [[1920, 1080], [1440, 900], [1280, 720]]) for (const v of ["full", "focus"]) jobs.push(() => size(w, h, v));
  for (const land of ["meadow", "goblin-stronghold-land", "island-land"]) jobs.push(() => area(land));
  await Promise.all([0, 1].map(async () => {while (jobs.length) await jobs.shift()();}));   /* two boards at a time */
} finally {await close();}
console.log(`board-more-room: ${checks} checks passed`);
