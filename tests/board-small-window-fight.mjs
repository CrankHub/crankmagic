/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   YOUR LIBRARY AND GRAVEYARD STAY IN A SMALL WINDOW DURING A FIGHT (ROB-782). A fight puts a strip over the table and the stage is that much shorter. In a
   window 640 px high your board was then shorter than its rows need at their smallest card, and your piles hung under the window: by 10 px beside opponents at
   their usual size, by 32 and more beside the largest (ROB-777).

   In a real browser with motion on, in the Realm view, at 1366x640, on their attack and on yours:

     1. With the opponents' boards and cards at 100%, both at their most, and either one alone, your whole side is inside the window: out of the fight, through
        the camera's move, in the fight and all the way back.
     2. Your rows and piles stand on your board: none of them ends below its foot.
     3. The opponents' boards, the stream and your board do not run into each other, and the stream is still there.
     4. Out of the fight the opponents are as large as was chosen again: the fight takes nothing from the setting.
     5. The same at a Playable area of 200%.
     6. The same where the fonts draw the numbers on cards and piles wider and taller, as another computer's may, and with px to spare. Your board is drawn at its
        full size or nearly: the room between the boards gives first.
     7. The board is the same whatever drew it first: one drawn before the page's font arrived is, once it is there, the board of a page that had it.
        A font its words are not in, or one loaded again, lays nothing out.
     8. What your rows need is one figure for one board, whatever size its cards were last drawn at.
     9. The stream has its whole width out of a fight, and in one where the window has the room (1440x900).

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-small-window-fight.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

const {browser, base, stub, close} = await openBrowser({name: "board-small-window-fight", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "small00001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
/* Seat 1 attacks you and AI 3; one of yours blocks (the fight tests/board-holo-hover.mjs sends). */
const ATTACKS = [{attacker: 549, defender: 0, blocked: true, blockers: [623]}, {attacker: 642, defender: 3, blocked: false, blockers: []}];
let rev = sample.revision;
const MINE = [{attacker: 623, defender: 1, blocked: false, blockers: []}];
const at = (phase, attacks) => {
  const v = structuredClone(sample);
  v.revision = ++rev; v.decision = null; v.waitingOn = [1]; v.state.phase = phase; v.state.combat = attacks ? {attacks} : null;
  return v;
};

/* A computer that draws letters on whole px gives a number another width at another zoom of its board (GitHub's: 30px, then 29). Made so here on any computer. */
const WHOLE = `#cm-board :is(.cm-stage-front,.cm-stage-rear)>*{--drawn-zoom:var(--mat-zoom,1)}
#matrix-v2 .cm-board .cm-mat .cm-bcard :is(.cm-bcard-pt,.cm-bcard-count){padding-right:calc(5px - 2px * min(1,max(0,var(--drawn-zoom,1) - 1) * 100))!important}`;
/* `css` is on the page from its start; `late` keeps the page's own fonts back until the board has been drawn without them. */
async function board({width, height, keep = {}, css = "", late = false}) {
  const context = await browser.newContext({viewport: {width, height}, serviceWorkers: "block"});
  await context.addInitScript((keep) => {
    for (const [k, v] of Object.entries({"cm-board-view": "full", "crankmagic-audio-muted": "true", "cm-stage-land-draw": "still", ...keep})) localStorage.setItem(k, v);
  }, keep);
  if (css) await context.addInitScript((css) => {
    const put = () => {const el = document.createElement("style"); el.textContent = css; document.head.append(el);};
    if (document.head) put(); else new MutationObserver((_, seen) => {if (document.head) {seen.disconnect(); put();}}).observe(document, {childList: true, subtree: true});
  }, css);
  /* As on a computer with a font of the same name installed: there the browser says the page's own is ready while it is still on its way. */
  if (late) await context.addInitScript(() => {document.fonts.check = () => true;});
  const page = await context.newPage(), errors = [];
  let socket = null;
  if (stub) await stub(page);
  let arrive, held = 0, without = null;
  const gate = new Promise((done) => {arrive = done;});
  if (late) await page.route(/\.woff2?(\?|$)/, async (r) => {held += 1; await gate; await r.fallback();});
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "side@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {socket = ws; ws.send(JSON.stringify({type: "view", view: at("MAIN1", null)}));});
  await page.goto(`${base}/index.html#table?id=${TABLE}`, late ? {waitUntil: "commit"} : {});   /* a page is not loaded until its fonts are */
  await page.locator("#cm-board :is(.cm-stage-front, .cm-stage-big) .cm-bcard").first().waitFor({timeout: 60000});
  if (late) {
    await page.waitForFunction(() => parseFloat(document.querySelector("#cm-board .cm-stage-front .cm-mat")?.style.getPropertyValue("--caption-card-min")) > 0 && CrankStage.geometryNow()?.front);
    without = {held, font: await page.evaluate(() => [...document.fonts].filter((f) => /Lato/.test(f.family)).map((f) => `${f.weight} ${f.status}`)), ...await plan(page)};
    arrive();
  }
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
  const fight = (phase, attacks) => watch(async () => {send(at(phase, attacks)); await strip("visible");});
  const after = () => watch(async () => {send(at("MAIN2", null)); await strip("detached");});
  return {context, page, errors, side, fight, after, still, without};
}
const MOST = {"cm-board-opponents-v1": "500", "cm-board-opponent-cards-v1": "500"};
/* The boards on the table's plane, before the camera: what stands where. */
const WIDER = "#matrix-v2 .cm-board .cm-board-pile figcaption{line-height:1.4!important}#matrix-v2 .cm-board :is(.cm-bcard-pt,.cm-bcard-count,.cm-bcard-tax){letter-spacing:1px!important}";
const plan = (page) => page.evaluate(() => {
  const g = CrankStage.geometryNow(), front = document.querySelector("#cm-board .cm-stage-front"), foot = front.getBoundingClientRect().bottom;
  const y = (r) => (r.plane || r), rear = Math.max(...g.rear.map((r) => y(r).y + y(r).height));
  return {others: Math.round(g.others.height), card: Math.round(g.others.card * 10) / 10, bank: g.front.y - rear, water: g.land.streamWidth, streamY: g.land.streamY, rear, front: g.front.y,
    drawn: g.front.drawn || 1, least: parseFloat(front.querySelector(".cm-mat").style.getPropertyValue("--caption-card-min")), room: innerHeight - Math.max(...[...front.querySelectorAll(".cm-board-pile, .cm-board-cards, .cm-bcard")].map((el) => el.getBoundingClientRect().bottom)),
    over: Math.round(Math.max(...[...front.querySelectorAll(".cm-board-pile, .cm-board-cards")].map((el) => el.getBoundingClientRect().bottom)) - foot)};
});
/* The room between their boards and yours, and the water in it, where nothing asks for that room (plane pixels). */
const WIDE = [86, 54];
async function fights(name, keep, {width = 1366, height = 640, fonts = "", css = "", late = false} = {}) {
  const b = await board({width, height, keep, css, late}), before = (await plan(b.page)).least;
  if (late) {
    ok(b.without.held > 0 && b.without.font.length > 0 && !b.without.font.some((f) => f.endsWith(" loaded")), `${name}: the board was drawn without the page's font (${b.without.held} held back; Lato: ${b.without.font.join(", ")})`);
    ok(b.without.least !== before, `${name}: whose numbers another font draws at another width (cards of at least ${b.without.least}px, then ${before})`);
  }
  if (fonts) {
    await b.page.addStyleTag({content: fonts});
    for (const w of [width - 6, width]) {await b.page.setViewportSize({width: w, height}); await b.page.waitForTimeout(250);}   /* the board measures its words again */
    await b.still();
    const now = (await plan(b.page)).least;
    ok(now >= before + 1, `${name}: a card must be wider to hold its numbers (${before} to ${now}px)`);
  }
  const rest = await b.side(), was = await plan(b.page);
  ok(rest.n.piles === 4 && rest.n.cards >= 8 && rest.zones.includes("library") && rest.zones.includes("graveyard"), `${name}: your side has its four piles and its cards to look at (${JSON.stringify(rest.n)})`);
  eq(rest.off, [], `${name}: out of the fight your whole side is inside the window`);
  if (!keep["cm-board-area-v1"]) eq([Math.round(was.bank), Math.round(was.water)], WIDE, `${name}: out of the fight the stream has its whole width`);
  for (const [who, phase, attacks] of [["their attack", "COMBAT_DECLARE_BLOCKERS", ATTACKS], ["your attack", "COMBAT_DECLARE_ATTACKERS", MINE]]) {
    const at = `${name}, ${who}`, seen = await b.fight(phase, attacks), now = await b.side(), p = await plan(b.page);
    ok(now.strip && now.top > rest.top + 100 && now.zones.includes("library") && now.zones.includes("graveyard"), `${at}: the strip is up and the stage begins lower (${rest.top} to ${now.top})`);
    eq(now.off, [], `${at}: your library, your graveyard and the rest of your side are inside the window`);
    ok(seen.frames >= 1, `${at}: the move was looked at as it went (${seen.frames} frames)`);
    eq(seen.off, [], `${at}: and nothing left the window on the way`);
    ok(p.over <= 1, `${at}: your rows and piles stand on your board (the lowest ends ${p.over}px past its foot)`);
    ok(p.streamY - p.rear >= 20 && p.front - p.streamY >= 20 && p.water >= 34, `${at}: the stream runs between their boards and yours (${Math.round(p.bank)}px between, ${Math.round(p.water)}px of water)`);
    ok(p.room >= 6, `${at}: with px to spare under them (${p.room.toFixed(1)}px)`);
    ok(p.drawn >= .88, `${at}: your board is drawn at its full size or nearly (${Math.round(p.drawn * 100)}%)`);
    const left = await b.after(), back = await plan(b.page);
    eq(left.off, [], `${at}: and nothing left the window on the way back`);
    eq((await b.side()).off, [], `${at}: nor after it`);
    eq([back.others, back.card, Math.round(back.front)], [was.others, was.card, Math.round(was.front)], `${at}: after it the opponents are as large as before it`);
  }
  eq(b.errors, [], `${name}: no page errors`);
  await b.context.close();
  return was;
}
async function roomy() {
  const b = await board({width: 1440, height: 900}), was = await plan(b.page);
  eq([Math.round(was.bank), Math.round(was.water)], WIDE, "1440x900: at rest the stream has its whole width");
  await b.fight("COMBAT_DECLARE_BLOCKERS", ATTACKS);
  const now = await plan(b.page);
  ok(Math.abs(now.bank - was.bank) < .5 && Math.abs(now.water - was.water) < .5, `1440x900: a fight leaves the stream as it is at rest (${was.bank.toFixed(0)} to ${now.bank.toFixed(0)}px between, ${was.water.toFixed(0)} to ${now.water.toFixed(0)}px of water)`);
  eq((await b.side()).off, [], "1440x900: and your side is inside the window");
  eq(b.errors, [], "1440x900: no page errors");
  await b.context.close();
}
async function again() {
  const b = await board({width: 1366, height: 640}), seen = await b.page.evaluate(async () => {
    const host = document.getElementById("cm-board"), style = host.style.setProperty.bind(host.style);
    let fits = 0;
    host.style.setProperty = (...a) => {if (a[0] === "--full-action-h") fits += 1; return style(...a);};   /* the board's own fit sets it, once */
    const tell = async () => {document.fonts.dispatchEvent(new Event("loadingdone")); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const n = fits; fits = 0; return n;};
    const out = [await tell()];
    window.dispatchEvent(new Event("resize")); host.style.width = "1300px"; await new Promise((r) => setTimeout(r, 300)); out.push(fits > 0);
    return out;
  });
  eq(seen, [0, true], "a font that comes again lays the board out not once more, and a change of its size does");
  eq(b.errors, [], "fonts again: no page errors");
  await b.context.close();
}
async function steady(css = "") {
  const b = await board({width: 1366, height: 640, css}), seen = await b.page.evaluate(async () => {
    const stage = CrankStage, tick = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), style = document.createElement("style"), out = {};
    let need = null;
    globalThis.CrankStage = {...stage, layout: (box, opts) => {if (opts?.frontMin) need = opts.frontMin; return stage.layout(box, opts);}};
    document.head.append(style);
    for (const h of [24.4, 30, 32.4, 34.6, 36.25]) {   /* up to about 28px the battlefield's rows need more than the piles do, and the captions do not show */
      const needs = new Set(), drawn = new Set();
      for (let w = 38; w <= 70; w += 1.5) {
        style.textContent = `#matrix-v2 .cm-board .cm-board-pile{--bc:${w}px!important}#matrix-v2 .cm-board .cm-board-pile>figcaption{height:${h}px!important;min-height:0!important}`;
        await tick(); need = null; window.dispatchEvent(new Event("resize")); document.getElementById("cm-board").style.paddingRight = `${w % 2}px`;
        for (let i = 0; i < 20 && need === null; i += 1) await tick();
        needs.add(need); drawn.add(document.querySelector("#cm-board .cm-stage-front .cm-board-pile .cm-bcard").offsetWidth);
      }
      out[h] = {needs: [...needs], sizes: drawn.size};
    }
    globalThis.CrankStage = stage;
    return out;
  });
  for (const [h, {needs, sizes}] of Object.entries(seen)) {
    ok(sizes > 10, `captions of ${h}px: cards were drawn at many sizes (${sizes})`);
    ok(needs.length === 1 && needs[0] > 0, `captions of ${h}px: your rows need one height, whatever size the cards were drawn at (${needs.join(", ")})`);
  }
  ok(seen["36.25"].needs[0] > seen["24.4"].needs[0], `and the tallest captions are what decides it (${seen["36.25"].needs[0]} over ${seen["24.4"].needs[0]})`);
  eq(b.errors, [], "one need: no page errors");
  await b.context.close();
}
try {
  const sizes = {}, failed = [], jobs = [
    async () => {sizes.usual = await fights("opponents at 100%", {});},
    async () => {sizes.most = await fights("opponents at their most", MOST);},
    () => fights("their boards at their most", {"cm-board-opponents-v1": "500"}),
    () => fights("their cards at their most", {"cm-board-opponent-cards-v1": "500"}),
    () => fights("opponents at their most, playable area 200%", {...MOST, "cm-board-area-v1": "200"}),
    () => fights("playable area 200%", {"cm-board-area-v1": "200"}),
    () => fights("wider numbers", {}, {fonts: WIDER}),
    () => fights("wider numbers, opponents at their most, playable area 200%", {...MOST, "cm-board-area-v1": "200"}, {fonts: WIDER}),
    () => fights("numbers of a fraction of a pixel, from the page's start", MOST, {css: WIDER.replace("1px", ".37px").replace("1.4", "1.27")}),
    async () => {sizes.late = await fights("the font late, opponents at their most", MOST, {late: true});},
    again, steady, () => steady(WHOLE),
    () => fights("numbers of another width on a zoomed board", MOST, {css: WHOLE}),
    roomy];
  await Promise.all([0, 1].map(async () => {while (jobs.length) await jobs.shift()().catch((e) => failed.push(e));}));   /* two boards at a time; every one reports */
  if (sizes.usual && sizes.most) try {ok(sizes.most.others > sizes.usual.others * 1.3 && sizes.most.card > sizes.usual.card * 1.5, `out of the fight the largest opponents are larger (${JSON.stringify([sizes.usual.others, sizes.most.others, sizes.usual.card, sizes.most.card])})`);} catch (e) {failed.push(e);}
  if (sizes.late && sizes.most) try {eq(sizes.late, sizes.most, "a board drawn before its font arrived is laid out as one that had it");} catch (e) {failed.push(e);}
  for (const e of failed) console.error(e.message);
  if (failed.length) process.exitCode = 1;
} finally {await close();}
if (!process.exitCode) console.log(`board-small-window-fight: ${checks} checks passed`);
