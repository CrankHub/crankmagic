/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   A HOLOGRAM SHOWS ITS CARD (ROB-752; Rob, 2026-12-28: "when I hover my cursor over one of the hollows that are coming to attack, for
   example, I'd like to see the card pop up, if that's possible. If it's going to mess things up, then I'd rather not").

   In a real browser at 1600x900, on the recorded view tests/board-holo.mjs plays through a combat, with a real mouse:

     1. The pointer over an attacker's standee, on bare table, shows that attacker's card large, as hovering the card does.
     2. It holds still: moved about over the standee the pop-up is neither taken away nor drawn again.
     3. It is in nobody's way: no standee and no pop-up is ever what a press at a point would hit, and a card under a standee keeps its own hover.
     4. The board drawn again in the same fight keeps it. Off the standee it goes; when the fight ends under a still pointer it goes; with a button held it does not come.
     5. A face-down attacker shows nothing. With Holograms off there is nothing to hover.
     6. Asking what is under the pointer takes well under a frame.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-holo-hover.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (cond, msg) => {checks++; assert.ok(cond, msg);};
const eq = (a, b, msg) => {checks++; assert.deepEqual(a, b, msg);};

const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table = {tableId: "holo01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
/* Friend (seat 1) attacks: Geist of Saint Thalia (549, flying) at you, blocked by your Proft (623); Containment Construct (642) at AI 3. */
const FLIER = 549, RUNNER = 642, BLOCKER = 623;
const clone = (x) => JSON.parse(JSON.stringify(x));
let rev = sample.revision;
function at(phase, attacks, edit) {
  const v = clone(sample);
  v.revision = ++rev; v.decision = null; v.waitingOn = [1]; v.state.phase = phase; v.state.combat = attacks ? {attacks} : null;
  for (const p of v.state.players) for (const c of p.zones.Battlefield.cards) if (attacks && [FLIER, RUNNER].includes(c.cardId)) c.tapped = true;
  edit?.(v);
  return v;
}
const atk = (blocked) => [{attacker: FLIER, defender: 0, blocked, blockers: blocked ? [BLOCKER] : []}, {attacker: RUNNER, defender: 3, blocked: false, blockers: []}];
const gone = (v) => {const p = v.state.players[1]; p.zones.Battlefield.cards = p.zones.Battlefield.cards.filter((c) => c.cardId !== FLIER);};
const VIEWS = {
  main: () => at("MAIN1", null),
  declared: () => at("COMBAT_DECLARE_ATTACKERS", atk(false)),
  blocked: () => at("COMBAT_DECLARE_BLOCKERS", atk(true)),
  damage: () => at("COMBAT_DAMAGE", atk(true)),
  died: () => at("COMBAT_END", atk(true), gone),
  after: () => at("MAIN2", null, gone),
  faceDown: () => at("COMBAT_DECLARE_ATTACKERS", atk(false), (v) => {const c = v.state.players[1].zones.Battlefield.cards.find((x) => x.cardId === RUNNER); Object.assign(c, {faceDown: true, name: null});}),
};

const {browser, base, stub, close} = await openBrowser({name: "board-holo-hover", flag: "GEOMETRY_REQUIRED"});
async function board({reduced = false, play = {}} = {}) {
  const context = await browser.newContext({viewport: {width: 1600, height: 900}, ...(reduced ? {reducedMotion: "reduce"} : {}), serviceWorkers: "block"});
  await context.addInitScript(() => {localStorage.setItem("cm-board-view", "full"); localStorage.setItem("crankmagic-audio-muted", "true"); localStorage.setItem("cm-stage-land-draw", "still");
    (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__holoApp = C;});   /* the app, to set the Play preferences as Settings keeps them */});
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (stub) await stub(page);
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "holo@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.route(/\/assets\/environments\/[^/?]+\.webm(\?.*)?$/, (r) => r.abort());
  let socket = null;
  await page.routeWebSocket(/\/api\/tables\/holo01\/connect$/, (ws) => {socket = ws; ws.send(JSON.stringify({type: "view", view: VIEWS.main()}));});
  await page.goto(`${base}/index.html#table?id=holo01`);
  await page.locator("#cm-board .cm-stage-top").first().waitFor({timeout: 60000});
  await page.evaluate((p) => {const s = globalThis.__holoApp.state; s.preferences = {...(s.preferences || {}), play: {...((s.preferences || {}).play || {}), ...p}};}, play);
  await page.waitForTimeout(800);
  const send = async (name) => {socket.send(JSON.stringify({type: "view", view: VIEWS[name]()})); await page.waitForTimeout(150);
    await page.waitForFunction(() => !globalThis.CrankHolo?.diagnostics().animating, null, {timeout: 15000}); await page.waitForTimeout(120);};
  const holo = () => page.evaluate(() => globalThis.CrankHolo.diagnostics());
  const eye = () => page.evaluate(() => globalThis.CrankStage.geometryNow()?.camera.eye.map((n) => Math.round(n)) ?? null);
  return {context, page, errors, send, holo, eye};
}
/* A point over a card's standee where nothing but the table is under the pointer, well inside it. */
const over = (page, id) => page.evaluate((id) => {
  const r = document.querySelector(`.cm-holo[data-card="${id}"]`)?.getBoundingClientRect(); if (!r) return null;
  const bare = (x, y) => {const el = document.elementFromPoint(x, y); return !!el?.closest("#cm-board .cm-stage-region") && !el.closest(".cm-bcard, button, .cm-stage-actions, .cm-stage-caption, .cm-stage-hand") && CrankHolo.at(x, y)?.id === id;};
  for (const fy of [.5, .4, .6, .3, .7, .2, .8]) for (const fx of [.5, .4, .6, .3, .7]) {
    const x = r.left + r.width * fx, y = r.top + r.height * fy, d = [-.07, 0, .07];
    if (d.every((a) => d.every((b) => bare(x + r.width * a, y + r.height * b)))) return {x, y, w: r.width, h: r.height};   /* with room to move about in */
  }
  return null;
}, id);
const shown = (page) => page.evaluate(() => {const el = document.getElementById("cm-board-peek"), r = el?.getBoundingClientRect(); return el ? {src: el.querySelector("img")?.getAttribute("src") || null, w: Math.round(r.width)} : null;});
const pictureOf = (page, id) => page.evaluate((id) => document.querySelector(`.cm-stage-region .cm-bcard[data-card="${id}"] img`)?.getAttribute("src"), id);
const key = (src) => (/[?&]exact=([^&]+)/.exec(src || "") || /([0-9a-f-]{36})/.exec(src || "") || [null, src])[1];
const away = async (page) => {await page.mouse.move(800, 24); await page.waitForTimeout(80);};

{
  const {context, page, errors, send} = await board();
  await send("declared"); await page.waitForTimeout(900);   /* the camera has gone into the fight */
  for (const id of [FLIER, RUNNER]) {
    await away(page);
    const p = await over(page, id);
    ok(p, `attacker ${id}: its standee stands over bare table somewhere`);
    await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(150);
    eq(await shown(page), null, `attacker ${id}: not at once: the pointer passing over shows nothing`);
    await page.waitForTimeout(450);
    const s = await shown(page);
    ok(s && s.w > 200 && key(s.src) === key(await pictureOf(page, id)), `attacker ${id}: its card is shown large (${JSON.stringify(s)})`);
    /* 2. still */
    await page.evaluate(() => {globalThis.__n = 0; globalThis.__o = new MutationObserver((l) => {for (const m of l) if (m.target.id === "cm-board-peek" || [...m.addedNodes, ...m.removedNodes].some((n) => n.id === "cm-board-peek")) globalThis.__n += 1;}); __o.observe(document.getElementById("cm-board"), {childList: true, subtree: true});});
    for (let i = 0; i < 24; i++) {await page.mouse.move(p.x + Math.sin(i) * p.w * .06, p.y + Math.cos(i) * p.h * .06); await page.waitForTimeout(25);}
    eq(await page.evaluate(() => {__o.disconnect(); return __n;}), 0, `attacker ${id}: moved about over it, the pop-up is never taken away or drawn again`);
    /* 3. in nobody's way */
    eq(await page.evaluate(() => {const r = document.getElementById("cm-board-peek").getBoundingClientRect(), bad = []; for (let fy = .05; fy < 1; fy += .1) for (let fx = .05; fx < 1; fx += .1) {const el = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); if (el?.closest("#cm-board-peek, .cm-holo-layer")) bad.push(el.className);} return bad;}), [], `attacker ${id}: a press through the pop-up or a standee reaches what is under it`);
    await away(page);
    eq(await shown(page), null, `attacker ${id}: off it, the pop-up is gone`);
  }
  /* 3. a card under a standee keeps its own hover: a standee is set over one, as a near camera can */
  const under = await page.evaluate((id) => {
    const h = document.querySelector(`.cm-holo[data-card="${id}"]`), all = [...document.querySelectorAll(".cm-stage-front .cm-bcard[data-card]")].filter((c) => c.querySelector("img"));
    for (const c of all) {const r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; if (document.elementFromPoint(x, y)?.closest(".cm-bcard") === c) return {x, y, id: Number(c.dataset.card), holo: !!h};}
    return null;
  }, RUNNER);
  await page.evaluate(({x, y}) => {const was = CrankHolo.at; globalThis.__asked = 0; globalThis.CrankHolo = {...CrankHolo, at: (...a) => {__asked += 1; return {id: 642, el: document.querySelector('.cm-holo[data-card="642"]')};}, __was: was};}, under);
  await page.mouse.move(under.x, under.y); await page.waitForTimeout(600);
  const s = await shown(page);
  ok(s && key(s.src) === key(await pictureOf(page, under.id)), `a card under the pointer shows itself, whatever standee stands over it (${JSON.stringify(s)})`);
  await page.evaluate(() => {globalThis.CrankHolo = {...CrankHolo, at: CrankHolo.__was};});
  /* 4. a held button */
  await away(page);
  let p = await over(page, RUNNER);
  await page.mouse.down(); await page.mouse.move(p.x, p.y, {steps: 6}); await page.waitForTimeout(600);   /* pressed off it, and brought onto it */
  eq(await shown(page), null, "with a button held, as in a drag, nothing comes");
  await page.mouse.up(); await away(page);
  /* 6. what it costs */
  await page.waitForTimeout(300); p = await over(page, RUNNER);
  const cost = await page.evaluate(({x, y}) => {const t = performance.now(); let hit = 0; for (let i = 0; i < 2000; i++) if (CrankHolo.at(x, y)) hit += 1; return {each: (performance.now() - t) / 2000, hit};}, p);
  ok(cost.hit === 2000 && cost.each < .5, `asking takes ${cost.each.toFixed(4)} ms (under half a millisecond)`);
  /* 4. the fight ends under a still pointer */
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(600);
  ok(await shown(page), "(shown again)");
  await page.evaluate(() => {globalThis.__gone = 0; globalThis.__shown = document.getElementById("cm-board-peek"); globalThis.__watch = setInterval(() => {if (!document.getElementById("cm-board-peek")) __gone += 1;}, 10);});
  await send("declared"); await page.waitForTimeout(500);
  eq(await page.evaluate(() => {clearInterval(__watch); return [__gone, document.getElementById("cm-board-peek") === __shown];}), [0, true], "the board drawn again in the same fight, under a still pointer, keeps the pop-up up");
  await send("after"); await page.waitForTimeout(200);
  eq(await shown(page), null, "the fight over, the pop-up goes though the pointer never moved");
  /* 5. face down */
  await away(page); await send("faceDown"); await page.waitForTimeout(900);
  p = await over(page, RUNNER);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(600);
  eq(await shown(page), null, "a face-down attacker shows nothing");
  eq(errors, [], "no page errors");
  await context.close();
}
{
  const {context, page, send} = await board({play: {holograms: false}});
  await send("declared"); await page.waitForTimeout(900);
  eq(await page.evaluate(() => [CrankHolo.at(800, 450), document.querySelectorAll(".cm-holo").length]), [null, 0], "Holograms off: nothing stands, and nothing answers");
  await context.close();
}
await close();
console.log(`board-holo-hover: ${checks} checks passed`);
