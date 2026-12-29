/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   YOUR WHOLE SIDE STAYS IN THE WINDOW IN COMBAT (ROB-766). The camera eases into a fight (ROB-369): lower, closer and part of
   the way toward it. Closer and across took your library and graveyard off the right edge of the window and your board's foot
   under the window's.

   In a real browser with motion on, in the Realm view, at 1920x1080, 1440x900 and 1280x720:

     1. Out of combat, all through the camera's move and at its end, your board, its foot, each pile, each row and each card
        of yours is inside the window.
     2. The camera still moves into the fight: it is lower than at rest, and it is back at rest when combat ends.
     3. Where there is room (a Playable area of 70%), the camera still comes closer, and your side is still inside the window.
     4. A wheel in the fight keeps the view where it is then: nothing jumps back.
     5. At a Playable area of 200%, and in Playmat, your library and graveyard and the rest of your side are inside the window in combat.
     6. A player who had zoomed in until part of their side was off the window gets the camera's whole move, as before.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-combat-side.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

const {browser, base, stub, close} = await openBrowser({name: "board-combat-side", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "side000001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
/* Seat 1 attacks you and AI 3; one of yours blocks (the fight tests/board-holo-hover.mjs sends). */
const ATTACKS = [{attacker: 549, defender: 0, blocked: true, blockers: [623]}, {attacker: 642, defender: 3, blocked: false, blockers: []}];
let rev = sample.revision;
const at = (phase, attacks) => {
  const v = structuredClone(sample);
  v.revision = ++rev; v.decision = null; v.waitingOn = [1]; v.state.phase = phase; v.state.combat = attacks ? {attacks} : null;
  return v;
};

async function board({width, height, keep = {}}) {
  const context = await browser.newContext({viewport: {width, height}, serviceWorkers: "block"});
  await context.addInitScript((keep) => {
    for (const [k, v] of Object.entries({"cm-board-view": "full", "crankmagic-audio-muted": "true", "cm-stage-land-draw": "still", ...keep})) localStorage.setItem(k, v);
  }, keep);
  const page = await context.newPage(), errors = [];
  let socket = null;
  if (stub) await stub(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "side@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {socket = ws; ws.send(JSON.stringify({type: "view", view: at("MAIN1", null)}));});
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  await page.locator("#cm-board :is(.cm-stage-front, .cm-stage-big) .cm-bcard").first().waitFor({timeout: 60000});
  await page.evaluate(() => document.fonts.ready);
  /* What of your side is outside the window, and the camera. */
  await page.evaluate(() => {
    globalThis.__side = () => {
      const front = document.querySelector("#cm-board :is(.cm-stage-front, .cm-stage-big)"), off = [], zones = [], n = {piles: 0, rows: 0, cards: 0};
      const see = (kind, el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        if (kind in n) n[kind] += 1;
        if (el.dataset.zone) zones.push(el.dataset.zone);
        if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) off.push(`${kind} ${el.dataset.zone || el.dataset.card || el.className}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
      };
      const flat = front.classList.contains("cm-stage-big");
      see("board", front);
      for (const el of front.querySelectorAll(".cm-board-pile")) see("piles", el);
      /* A row a player scrolls (Playmat's) holds cards below its own foot: those are its to show, not off your side. */
      const shown = (el) => {const s = el.closest(".is-scrolling-zone, .is-scrolling-rows, .is-scrolling"); if (!s || s === el) return true; const a = s.getBoundingClientRect(), r = el.getBoundingClientRect(); return r.top < a.bottom && r.bottom > a.top && r.left < a.right && r.right > a.left;};
      if (!flat) for (const el of front.querySelectorAll(".cm-board-cards")) see("rows", el);
      for (const el of front.querySelectorAll(".cm-bcard")) if (!flat || shown(el)) see("cards", el);
      const g = CrankStage.geometryNow() || {angle: 0, sx: 1, pan: {x: 0, y: 0}};
      return {off, zones, n, tilt: g.angle * 180 / Math.PI, scale: g.sx, pan: [g.pan.x, g.pan.y], strip: !!document.querySelector("#cm-board .cm-combat"), top: document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect().top};
    };
  });
  /* The camera has stopped: the same for ten frames running. */
  const still = () => page.evaluate(() => new Promise((done, fail) => {
    let was = "", same = 0; const t0 = performance.now();
    const step = () => {
      const g = CrankStage.geometryNow(), now = JSON.stringify([g?.angle, g?.sx, g?.pan, g?.height]);
      same = now === was ? same + 1 : 0; was = now;
      if (same >= 10) done(); else if (performance.now() - t0 > 20000) fail(new Error("the camera never stopped")); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  await still();
  const side = () => page.evaluate(() => globalThis.__side());
  const send = (v) => socket.send(JSON.stringify({type: "view", view: v}));
  /* A move of the camera, your side looked at on every frame that moved it, until the camera is still. */
  const watch = async (move) => {
    await page.evaluate(() => {
      const seen = globalThis.__seen = {frames: 0, tilt: 0, off: []}; globalThis.__watch = true;
      const step = () => {if (!globalThis.__watch) return; const s = globalThis.__side(), k = JSON.stringify([s.tilt, s.top]); if (seen.last !== undefined && k !== seen.last) {seen.frames += 1; seen.tilt = Math.max(seen.tilt, s.tilt); if (s.off.length && seen.off.length < 5) seen.off.push(s.off.slice(0, 3));} seen.last = k; requestAnimationFrame(step);};
      requestAnimationFrame(step);
    });
    await move();
    await page.waitForTimeout(150); await still();
    return page.evaluate(() => {globalThis.__watch = false; return globalThis.__seen;});
  };
  const strip = (state) => page.locator("#cm-board .cm-combat").first().waitFor({state, timeout: 15000});
  const fight = () => watch(async () => {send(at("COMBAT_DECLARE_BLOCKERS", ATTACKS)); await strip("visible");});
  const after = () => watch(async () => {send(at("MAIN2", null)); await strip("detached");});
  return {context, page, errors, side, fight, after, still};
}
const PLAYMAT = {"cm-board-view": "focus", "cm-board-view-switched": "1"};
const close2 = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

async function size(width, height) {
  const name = `${width}x${height}`, b = await board({width, height});
  const rest = await b.side();
  ok(rest.n.piles >= 2 && rest.n.rows >= 2 && rest.n.cards >= 8, `${name}: your side has piles, rows and cards to look at (${JSON.stringify(rest.n)})`);
  eq(rest.off, [], `${name}: out of combat your whole side is inside the window`);
  const seen = await b.fight(), now = await b.side();
  ok(now.strip && now.top > rest.top + 100, `${name}: the combat strip is up and the stage begins lower (${rest.top} to ${now.top})`);
  eq(now.off, [], `${name}: in combat every pile, row and card and the foot of your side are inside the window`);
  ok(seen.frames >= 1, `${name}: the move was looked at as it went (${seen.frames} frames)`);
  eq(seen.off, [], `${name}: and nothing left the window on the way`);
  ok(seen.tilt <= now.tilt + .1, `${name}: nor did it overshoot (${seen.tilt.toFixed(1)} degrees at the most)`);
  ok(now.tilt > rest.tilt + 2, `${name}: the camera still moves into the fight, lower (${rest.tilt.toFixed(1)} to ${now.tilt.toFixed(1)} degrees)`);
  /* the window made smaller in the fight */
  if (width > 1280) {
    await b.page.setViewportSize({width: 1280, height: 720}); await b.page.waitForTimeout(400); await b.still();
    eq((await b.side()).off, [], `${name}: the window made 1280x720 in the fight, your side is inside it still`);
    await b.page.setViewportSize({width, height}); await b.page.waitForTimeout(400); await b.still();
  }
  const left = await b.after();
  ok(left.tilt <= now.tilt + .1, `${name}: the move back does not overshoot (${left.tilt.toFixed(1)} degrees at the most)`);
  ok(left.frames >= 1, `${name}: the move back was looked at as it went (${left.frames} frames)`);
  eq(left.off, [], `${name}: and nothing left the window on the way back`);
  const back = await b.side();
  ok(close2(back.tilt, rest.tilt) && close2(back.scale, rest.scale) && close2(back.pan[0], rest.pan[0]) && close2(back.pan[1], rest.pan[1]), `${name}: after combat the camera is back where it was`);
  eq(back.off, [], `${name}: with your whole side inside the window`);
  eq(b.errors, [], `${name}: no page errors`);
  await b.context.close();
}
async function room() {
  const b = await board({width: 1440, height: 900, keep: {"cm-board-area-v1": "70"}}), rest = await b.side();
  await b.fight();
  const now = await b.side();
  ok(now.scale > rest.scale * 1.005, `playable area 70: with room beside your side the camera comes closer (${rest.scale.toFixed(3)} to ${now.scale.toFixed(3)})`);
  eq(now.off, [], "playable area 70: and your whole side is inside the window");
  eq(b.errors, [], "playable area 70: no page errors");
  await b.context.close();
}
/* Where the camera has no move to make, or hardly any: the end of it is what is looked at. */
async function also(name, width, height, keep) {
  const at = `${name}, ${width}x${height}`, b = await board({width, height, keep});
  await b.fight();
  const now = await b.side();
  ok(now.strip && now.zones.includes("library") && now.zones.includes("graveyard") && now.n.cards >= 6, `${at}: the strip is up, and your library, graveyard and cards are there to look at (${JSON.stringify([now.zones, now.n])})`);
  eq(now.off, [], `${at}: in combat your library, your graveyard and the rest of your side are inside the window`);
  eq(b.errors, [], `${at}: no page errors`);
  await b.context.close();
}
/* The wheel over bare table: the picture under the pointer is not a card, a row or a control. */
const bare = (page) => page.evaluate(() => {
  const r = document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect();
  for (let y = r.top + r.height * .25; y < r.bottom - 60; y += 12) for (const x of [6, 14, 24, innerWidth / 2]) {
    const el = document.elementFromPoint(x, y);
    if (el?.closest(".cm-stage-region") && !el.closest("button, .cm-bcard, [data-zone-scroll], .cm-stage-actions, .cm-stage-caption, .cm-stage-hand, .cm-stage-handle")) return {x, y};
  }
  return null;
});
async function wheel() {
  const b = await board({width: 1440, height: 900});
  await b.fight();
  const p = await bare(b.page), before = await b.side();
  ok(p, "a wheel in the fight: there is bare table under the pointer");
  await b.page.mouse.move(p.x, p.y); await b.page.mouse.wheel(0, 100); await b.page.waitForTimeout(150); await b.still();
  const now = await b.side();
  ok(Math.abs(now.tilt - before.tilt) < .6, `a wheel in the fight: the camera keeps its tilt, nothing jumps (${before.tilt.toFixed(1)} to ${now.tilt.toFixed(1)} degrees)`);
  ok(now.scale < before.scale && now.scale > before.scale * .7, `a wheel in the fight: and zooms by the wheel's step alone (${before.scale.toFixed(3)} to ${now.scale.toFixed(3)})`);
  eq(b.errors, [], "a wheel in the fight: no page errors");
  await b.context.close();
}
async function chosen() {
  const b = await board({width: 1440, height: 900}), p = await bare(b.page);
  await b.page.mouse.move(p.x, p.y);
  for (let i = 0; i < 2; i++) {await b.page.mouse.wheel(0, -120); await b.page.waitForTimeout(60);}
  await b.still();
  const rest = await b.side();
  ok(rest.off.length > 0, "zoomed in: part of your side is off the window, as the player chose");
  await b.fight();
  const now = await b.side();
  ok(Math.abs(now.scale / rest.scale - 1.1) < .005 && now.tilt > rest.tilt + 7, `zoomed in: the camera makes its whole move into the fight (${rest.scale.toFixed(3)} to ${now.scale.toFixed(3)}, ${rest.tilt.toFixed(1)} to ${now.tilt.toFixed(1)} degrees)`);
  eq(b.errors, [], "zoomed in: no page errors");
  await b.context.close();
}
try {
  const jobs = [() => size(1920, 1080), () => size(1440, 900), () => size(1280, 720), room, wheel, chosen,
    ...[[1440, 900], [1280, 720]].flatMap(([w, h]) => [() => also("Realm at 200%", w, h, {"cm-board-area-v1": "200"}), () => also("Playmat", w, h, PLAYMAT), () => also("Playmat at 200%", w, h, {...PLAYMAT, "cm-board-area-v1": "200"})])], failed = [];
  await Promise.all([0, 1, 2].map(async () => {while (jobs.length) await jobs.shift()().catch((e) => failed.push(e));}));   /* three boards at a time; every size reports */
  for (const e of failed) console.error(e.message);
  if (failed.length) process.exitCode = 1;
} finally {await close();}
if (!process.exitCode) console.log(`board-combat-side: ${checks} checks passed`);
