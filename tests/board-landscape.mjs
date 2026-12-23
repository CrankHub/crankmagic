/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   THE OPEN SURFACE: 3D ON A LANDSCAPE (ROB-681; Rob, 2026-12-21: "instead of a table on a canvas, there is no table,
   and the canvas is a landscape that all the cards sit on"; 2026-12-22: "an enjoyable, open play surface screenwide";
   crankmagic-stage.js, crankmagic-stage-land.js, crankmagic-board.js, crankmagic-stage.css).

     1. Nothing changes for a room. The stage's layout without a landscape is what main computed before landscapes
        existed, field by field (tests/fixtures/stage-geometry-rooms.json), and a room chosen again after a landscape
        is drawn as it was.
     2. The landscape's layout: the stream a fifth of the way down, the other players' boards on screen at every tilt,
        your side screen wide and never past the stage's sides or its foot; a zoom or a pan moves none of it.
     3. With Meadow chosen through the Table menu the land is drawn and the table is not: no table part in the scene, no
        room video, the land within its budget (20 draw calls, 600,000 triangles), and no Table design to choose.
     4. The land is where the page says it is: the stream as the engine draws it, against the page's own geometry.
     5. It moves only when it may: drawn by its loop while motion is allowed and the page shows, once per change with
        reduced motion or while a moment is held, never twice for one change.
     6. It is built once per rest: a Tilt drag does not build a land at every step, nor a stretch at every move.
     7. Your side starts at its longest, a length you set is kept (the shortest too), and Reset returns to the longest.
        The four corner handles sit on your side's corners, inside the window, and take the press there.
     8. The game fits the window at three sizes, and every word on a board stands on a backing of its own.
     9. Where the browser draws without a graphics card a landscape is not offered, and a kept one is drawn as a room.
    10. A lost graphics context: the land stands again when it comes back.

   The suite's browser draws in software, where a landscape is a few frames a second: it asks for one through the kept
   key the stage honors for this (cm-stage-land-draw), holds motion reduced except where the loop itself is the
   subject, and never asserts a number of frames in a span of time.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-landscape.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m} (${a} against ${b}, within ${tol})`);

/* ------------------------------------------------------------------ 1 and 2: the layout, without a browser */
const sandbox = {performance, setTimeout, clearTimeout}; sandbox.globalThis = sandbox; vm.createContext(sandbox);
vm.runInContext(readFileSync(path.join(ROOT, "crankmagic-stage.js"), "utf8"), sandbox);
const Stage = sandbox.CrankStage;
{
  const rooms = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/stage-geometry-rooms.json"), "utf8")).cases;
  ok(rooms.length >= 80, "the room layouts recorded from main are all here");
  const flat = (v) => (Array.isArray(v) ? v.flat(Infinity) : [v]);
  for (const {width, height, options, geometry: was} of rooms) {
    const g = Stage.geometry(width, height, options), rect = (r) => [r.x, r.y, r.width, r.height];
    const now = {screenY: g.screenY, planeHeight: g.planeHeight, reach: g.reach, reachMost: g.reachMost, cy: g.cy, focal: g.focal, quad: g.quad, eye: g.camera.eye, pitch: g.camera.pitch,
      front: rect(g.front), frontQuad: g.front.quad, frontMatrix: g.front.matrix, rear: g.rear.map(rect), rearQuad: g.rear.map((r) => r.quad)};
    for (const key of Object.keys(was)) {
      const a = flat(now[key]), b = flat(was[key]), tol = key === "frontMatrix" ? 2e-7 : 2e-4;
      assert.ok(a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) <= tol), `a room's ${key} at ${width}x${height} ${JSON.stringify(options)} is what it was before landscapes (${JSON.stringify(a.slice(0, 8))} against ${JSON.stringify(b.slice(0, 8))})`);
    }
    assert.ok(!("land" in g), "and a room's geometry carries no landscape");
  }
  checks += 1;
  const catalog = Stage.appearances.backgrounds, meadow = catalog.find((x) => x.id === "meadow");
  ok(meadow && meadow.land === "meadow" && !meadow.video && catalog[0].video && !catalog[0].land, "Meadow is in the catalog as a landscape, after the rooms: the first background, the default, is still a room");
  ok(catalog.filter((x) => x.land).every((x) => catalog.indexOf(x) > catalog.findLastIndex((y) => y.video)), "every landscape comes after every room");
  eq(Stage.floorTilt("meadow"), Stage.floorTilt(catalog[0].id), "the Tilt slider means the same camera on the meadow as in the first room");

  const camera = (slider) => (90 - slider) * Stage.floorTilt("meadow") / 90;   /* Camera's Tilt, as crankmagic-board.js gives it to the stage */
  const land = (w, h, slider, more = {}) => Stage.geometry(w, h, {tilt: camera(slider), zoom: 100, reach: 1, seats: 3, land: true, ...more});
  const SIZES = [[1920, 1026], [1440, 846], [1280, 666]];
  for (const [w, h] of SIZES) {
    const g = land(w, h, 52), stream = g.project(w / 2, g.land.streamY)[1] / h;
    ok(stream >= .18 && stream <= .24, `at ${w}x${h} the stream runs a fifth of the way down the stage (${(stream * 100).toFixed(1)}%)`);
    const q = g.front.quad;
    ok((q[4] - q[6]) / w >= .94, `and your side's near edge is ${((q[4] - q[6]) / w * 100).toFixed(1)}% of the width at the longest, Tilt 52`);
    ok(g.land.streamWidth > 0 && g.land.streamY > g.rear[0].y + g.rear[0].height && g.land.streamY < g.front.y, "the stream lies between the other players' boards and yours");
    for (let slider = 0; slider <= 90; slider += 2) for (const seats of [1, 3]) {
      const t = land(w, h, slider, {seats}), f = t.front.quad, xs = [f[0], f[2], f[4], f[6]], ys = [f[1], f[3], f[5], f[7]];
      assert.ok(Math.min(...t.rear.flatMap((r) => [r.quad[1], r.quad[3]])) >= 7.99, `at Tilt ${slider}, ${w}x${h}, the other players' boards are on screen (their far edge at ${t.rear[0].quad[1].toFixed(1)})`);
      assert.ok(Math.min(...xs) >= 11.99 && Math.max(...xs) <= w - 11.99, `at Tilt ${slider}, ${w}x${h}, your side's corners are inside the stage's sides (${xs.map((n) => n.toFixed(1))})`);
      assert.ok(Math.max(...ys) <= h && Math.min(...ys) >= 0, `at Tilt ${slider}, ${w}x${h}, none of your side is below the stage or above it (${ys.map((n) => n.toFixed(1))})`);
      assert.ok(t.reach === t.reachMost && t.reachMost > 0, `at Tilt ${slider} the longest is a real length (${t.reachMost})`);
    }
    checks += 4;
    /* A zoom or a pan moves neither where the picture sits nor how long your side may run. */
    const rest = land(w, h, 40), moved = land(w, h, 40, {zoom: 160, pan: {x: 200, y: -120}, look: {x: 20, y: -10, z: 5, yaw: .1, pitch: .04}});
    ok(rest.screenY === moved.screenY && rest.reachMost === moved.reachMost && rest.planeHeight === moved.planeHeight, "a zoom, a pan and a head look leave the landscape's layout where it was");
    /* At the default angle, uncapped, the near corners would be at the window's sides: the cap is what holds them in. */
    const room = Stage.geometry(w, h, {tilt: camera(40), zoom: 100, reach: 1, seats: 3});
    ok(land(w, h, 40).front.quad[6] >= 11.99 && rest.screenY < room.screenY, "at Tilt 40 your side's near corners are 12px inside, and the picture sits higher than a table's");
  }
  ok(Stage.geometry(1920, 1026, {tilt: camera(52), land: true}).screenY / 1026 < .36 && Stage.geometry(1920, 1026, {tilt: camera(90), land: true}).screenY / 1026 > .36, "the picture sits at 35.5% of the height, and lower only where the far boards would leave the top");
}

/* ------------------------------------------------------------------ the browser */
const {browser, base, stub, close} = await openBrowser({name: "board-landscape", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "meadow0001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true}))};

async function board({width = 1440, height = 900, reduced = true, keep = {}, engine = true} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: reduced ? "reduce" : "no-preference", serviceWorkers: "block"});
  await context.addInitScript(([kept, draw]) => {
    if (sessionStorage.getItem("seeded")) return;   /* a reload keeps what the page itself kept */
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cm-board-view", "full"); localStorage.setItem("crankmagic-audio-muted", "true");
    if (draw) localStorage.setItem("cm-stage-land-draw", "engine");
    for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
  }, [keep, engine]);
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.route(/\/assets\/environments\/[^/?]+\.webm(\?.*)?$/, (r) => r.abort());
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  let opened = false;
  /* The first call opens the table; a later one reloads the page (the same address again would not: only its fragment is read). */
  const open = async () => {
    if (opened) await page.reload(); else await page.goto(`${base}/index.html#table?id=${TABLE}`);
    opened = true;
    await page.locator("#cm-board .cm-stage-front .cm-bcard").first().waitFor({timeout: 30000});
    await page.locator("[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 30000});
    await page.evaluate(async () => {await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));});
    await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();});
  };
  await open();
  const diag = () => page.evaluate(() => CrankStage.diagnostics());
  /* The land this layout calls for, built and drawn: a new layout is built once it has rested (220 ms). */
  const settled = async (what = "the land") => {
    await page.waitForFunction(() => {const d = CrankStage.diagnostics(); return d.land && d.land.current && d.land.trees > 0;}, null, {timeout: 30000}).catch(() => {throw new Error(`${what} was not built and current in time`);});
    return diag();
  };
  const background = async (id) => {
    if (!await page.locator("#cm-table-menu").count()) await page.locator("[data-action=board-table-menu]").click();
    await page.getByLabel("Background", {exact: true}).selectOption(id);
  };
  const camera = async () => {if (!await page.locator(".cm-stage-camera [data-stage-camera=tilt]").count()) await page.locator(".cm-stage-camera [data-action=board-camera]").click();};
  /* A Camera slider moved as a person's drag moves it: `input` at each value, `change` when let go. */
  const slide = (sel, values, {release = true} = {}) => page.evaluate(([s, list, let_go]) => {
    const el = document.querySelector(s);
    for (const v of list) {el.value = String(v); el.dispatchEvent(new Event("input", {bubbles: true}));}
    if (let_go) el.dispatchEvent(new Event("change", {bubbles: true}));
  }, [sel, values, release]);
  return {page, context, errors, diag, settled, background, camera, slide, open, width, height};
}

/* ------------------------------------------------------------------ 3, 4, 6, 7: one board, motion reduced */
{
  const b = await board(), {page} = b;
  const room = await b.diag();
  ok(room.land === null && room.parts.length > 0 && !!room.quad, "with nothing kept, 3D is a table in the first room");
  near(room.center[1], room.graphics.css[1] * .43, .51, "the table's center at 43% of the stage's height");
  ok(await page.evaluate(() => !document.querySelector(".cm-stage-region").hasAttribute("data-land")), "and the stage says nothing of a landscape");
  const roomLength = room.length.reach;
  eq(roomLength, 0, "a table's own length with nothing kept");

  /* 3. Meadow, through the menu */
  await b.background("meadow");
  const d = await b.settled("Meadow, chosen in the Table menu");
  ok(d.land.trees > 200 && d.land.bushes > 20 && d.land.reeds > 100 && d.land.stones > 10, `the land is drawn: ${d.land.trees} trees, ${d.land.bushes} bushes, ${d.land.reeds} reeds, ${d.land.stones} stones`);
  ok(d.parts.length === 0 && d.quad === null && d.graphics.design === undefined, "and no table: no part of one is in the scene");
  ok(d.land.triangles <= 600000, `within its budget of triangles (${d.land.triangles} of 600,000)`);
  ok(d.land.drawCalls === null || d.land.drawCalls <= 20, `and of draw calls (${d.land.drawCalls} of 20)`);
  eq(d.backdrop, {id: "meadow", lines: null, src: null}, "the stage reports the landscape as its backdrop, not the room before it");
  eq(await page.evaluate(() => ({land: document.querySelector(".cm-stage-region").dataset.land, video: !!document.querySelector("#cm-board .cm-stage-environment"), hasVideo: document.querySelector(".cm-stage-region").classList.contains("has-video")})),
    {land: "meadow", video: false, hasVideo: false}, "the stage is marked with its landscape, and no room video stands behind it");
  ok(await page.getByLabel("Table design", {exact: true}).count() === 0 && await page.getByLabel("Background", {exact: true}).inputValue() === "meadow", "the Table menu shows Meadow chosen and offers no Table design: there is no table");
  near(d.center[1], d.graphics.css[1] * .355, .51, "the picture sits at 35.5% of the stage's height");
  eq(await page.evaluate(() => localStorage.getItem("cm-stage-background")), "meadow", "the choice is kept on this device");

  /* 7. the longest, with nothing kept */
  ok(d.length.most > 0 && d.length.reach === d.length.most, `with no length kept your side runs to the longest (${d.length.reach} of ${d.length.most})`);
  eq(await page.evaluate(() => localStorage.getItem("cm-stage-reach-v1")), null, "and nothing is kept for it: it is the landscape's own default");

  /* 4. the land is where the page says it is */
  const aligned = (x, what) => {for (const p of x.land.stream) {near(p.engine[0], p.page[0], 1, `${what}: the stream across, as the engine draws it and as the page places it`); near(p.engine[1], p.page[1], 1, `${what}: and down`);}};
  aligned(d, "at rest");
  near(d.land.streamY, 18 + d.rear[0].height + 11 + 45, .01, "the stream was built down the middle of the gap between the other players' boards and yours");
  await b.camera();
  await b.slide('[data-stage-camera="zoom"]', [135]);
  aligned(await b.diag(), "zoomed");
  const front = await page.locator(".cm-stage-front").boundingBox();
  await page.mouse.move(front.x + front.width * .6, front.y + front.height * .3); await page.mouse.wheel(0, -240); await page.waitForTimeout(250);
  aligned(await b.diag(), "after the wheel zoomed toward the pointer (a zoom and a pan)");
  await b.camera();
  await b.slide('[data-stage-camera="zoom"]', [100]); await page.locator("[data-action=board-camera-reset]").click();

  /* 6. one build per rest */
  const before = (await b.settled("the land after Reset")).land.builds;
  await b.camera();
  await b.slide('[data-stage-camera="tilt"]', Array.from({length: 21}, (_, i) => 40 + i));
  const mid = await b.diag();
  eq(mid.land.builds, before, "a drag of the Tilt slider across 20 steps builds no land while it moves");
  aligned(mid, "mid-drag, the land that stands drawn under the new camera");
  const after = await b.settled("the land after the Tilt drag");
  ok(after.land.builds - before >= 1 && after.land.builds - before <= 2, `and it is built once it rests (${after.land.builds - before} build${after.land.builds - before === 1 ? "" : "s"})`);
  aligned(after, "at Tilt 60");
  /* the ↕ slider is the stretch from the keyboard: live while it moves, built when it is let go */
  const most = Number(await page.locator("[data-stage-length]").getAttribute("max"));
  ok(most > 110, `the ↕ slider runs to the longest (${most}%)`);
  await b.slide("[data-stage-length]", [most - 4, most - 8, most - 12, most - 16], {release: false});
  await page.waitForTimeout(500);
  eq((await b.diag()).land.builds, after.land.builds, "a stretch under way builds nothing, however long it is held");
  await page.evaluate(() => document.querySelector("[data-stage-length]").dispatchEvent(new Event("change", {bubbles: true})));
  const stretched = await b.settled("the land after the stretch");
  eq(stretched.land.builds, after.land.builds + 1, "and one land is built when it is let go");
  ok(stretched.length.reach < stretched.length.most, "your side is now shorter than the longest");
  const kept = await page.evaluate(() => localStorage.getItem("cm-stage-reach-v1"));
  ok(kept !== null && Number(kept) > 0, `and that length is kept (${kept})`);

  /* 7. a kept length is honored after a reload; Reset returns to the longest */
  await b.open();
  const reloaded = await b.settled("the land after a reload");
  near(reloaded.length.reach, stretched.length.reach, .5, "a reload draws the length you kept");
  await b.camera(); await page.locator("[data-action=board-camera-reset]").click();
  const reset = await b.settled("the land after Camera's Reset");
  ok(reset.length.reach === reset.length.most && await page.evaluate(() => localStorage.getItem("cm-stage-reach-v1")) === null, "Camera's Reset returns your side to the longest and keeps nothing");

  /* 1. back to a room and again: nothing left behind, and the room is the room */
  /* What the scene holds is counted after the first round trip: the table's builder keeps what its designs share once it has built one. */
  let first = null, builds = reset.land.builds;
  for (let n = 0; n < 3; n++) {
    await b.background(room.backdrop.id ?? "dwarven-king");
    await page.waitForFunction(() => {const x = CrankStage.diagnostics(); return !x.land && x.parts?.length > 0;}, null, {timeout: 30000});
    const r = await b.diag();
    ok(r.land === null && !!r.quad && r.length.reach === 0 && Math.abs(r.center[1] - r.graphics.css[1] * .43) < .51, "a room chosen again is a table at 43% of the height, at its own length");
    for (let i = 0; i < 8; i += 1) near(r.quad[i], r.domQuad[i], 1, "the table's mesh is where the page's plane is");
    ok(await page.evaluate(() => !document.querySelector(".cm-stage-region").hasAttribute("data-land")) && await page.getByLabel("Table design", {exact: true}).count() === 1, "the stage drops its landscape mark and the Table design is offered again");
    await b.background("meadow");
    const again = await b.settled("Meadow again");
    eq(again.land.builds, ++builds, "Meadow again builds one land");
    if (!first) first = {meshes: again.meshes, materials: again.materials, textures: again.textures};
    else ok(again.meshes === first.meshes && again.materials === first.materials && again.textures === first.textures, `and after round trip ${n + 1} the scene holds what it held after the first (${again.meshes} meshes, ${again.materials} materials, ${again.textures} textures, against ${first.meshes}, ${first.materials} and ${first.textures})`);
  }

  /* 7. a kept "0" is a choice, not nothing */
  await page.evaluate(() => localStorage.setItem("cm-stage-reach-v1", "0"));
  await b.open();
  const shortest = await b.settled("the land at a kept shortest");
  eq(shortest.length.reach, 0, 'a kept "0" (Ctrl + double-click) holds your side at its shortest on a landscape too');
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

/* ------------------------------------------------------------------ 7 and 8: the corners, the fit and the words, at three sizes */
for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 720]]) {
  const b = await board({width, height, keep: {"cm-stage-background": "meadow"}}), {page} = b;
  await b.settled(`Meadow kept, at ${width}x${height}`);
  for (const tilt of [40, 52]) {
    await b.camera(); await b.slide('[data-stage-camera="tilt"]', [tilt]);
    await b.settled(`Tilt ${tilt} at ${width}x${height}`);
    await page.evaluate(() => {document.querySelector('.cm-stage-camera [data-action=board-camera][aria-expanded="true"]')?.click();});
    const seen = await page.evaluate(() => {
      const board = document.getElementById("cm-board"), region = document.querySelector(".cm-stage-region").getBoundingClientRect(), front = CrankStage.diagnostics().front.quad;
      const corners = [...document.querySelectorAll(".cm-stage-corner")].map((h) => {
        const r = h.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, i = Number(h.dataset.corner), mx = region.left + region.width / 2, my = (front[1] + front[5]) / 2 + region.top;
        const inX = cx + Math.sign(mx - cx) * 20, inY = cy + Math.sign(my - cy) * 20, at = document.elementFromPoint(Math.max(1, Math.min(innerWidth - 2, cx)), Math.max(1, Math.min(innerHeight - 2, cy))), inside = document.elementFromPoint(inX, inY);
        return {i, cx, cy, quad: [region.left + front[i * 2], region.top + front[i * 2 + 1]], box: [r.left, r.top, r.right, r.bottom], isHandle: at === h || !!at?.closest?.(".cm-stage-hand, .cm-stage-top, .cm-stage-turn, .cm-stage-rail, .cm-stage-side, .cm-drawer-tab"), top: at?.className?.toString().slice(0, 60),
          insideFront: !!inside?.closest?.(".cm-stage-front, .cm-stage-hand, .cm-stage-rear"), insideIs: inside?.className?.toString().slice(0, 60)};
      });
      const hand = document.querySelector(".cm-stage-hand .cm-hcard, .cm-stage-hand [data-card]"), hr = hand?.getBoundingClientRect(), over = hr && document.elementFromPoint(hr.left + hr.width / 2, hr.top + hr.height / 2);
      return {corners, scroll: [board.scrollHeight - board.clientHeight, board.scrollWidth - board.clientWidth], window: [innerWidth, innerHeight], hand: !!hand && (over === hand || hand.contains(over)), handIs: over?.className?.toString().slice(0, 60)};
    });
    eq(seen.corners.length, 4, "four corner handles");
    for (const c of seen.corners) {
      near(c.cx, c.quad[0], 1, `Tilt ${tilt}, ${width}x${height}: corner ${c.i} sits on your side's own corner, across`); near(c.cy, c.quad[1], 1, "and down");
      ok(c.box[0] >= 0 && c.box[2] <= seen.window[0] && c.box[1] >= 0 && c.box[3] <= seen.window[1], `corner ${c.i} is inside the window (${c.box.map((n) => Math.round(n))} in ${seen.window})`);
      ok(c.isHandle, `corner ${c.i} takes the press at its own center, unless the hand or a bar lies over it (${c.top})`);
      ok(c.insideFront, `and 20px inside it is your side, not open grass (${c.insideIs})`);
    }
    ok(seen.scroll[0] <= 1 && seen.scroll[1] <= 1, `Tilt ${tilt}, ${width}x${height}: the game fits the window (the board runs ${seen.scroll} past it)`);
    ok(seen.hand, `and a card of your hand is the element at its own center (${seen.handIs})`);
  }
  /* A corner dragged outward zooms about the opposite corner, as it does on a table. */
  const z0 = (await b.diag()).front.quad, far = await page.locator('.cm-stage-corner[data-corner="1"]').boundingBox();
  await page.mouse.move(far.x + far.width / 2, far.y + far.height / 2); await page.mouse.down(); await page.mouse.move(far.x + far.width / 2 + 30, far.y + far.height / 2 - 14, {steps: 4}); await page.mouse.up();
  const z1 = (await b.diag()).front.quad;
  ok(Math.hypot(z1[2] - z1[6], z1[3] - z1[7]) > Math.hypot(z0[2] - z0[6], z0[3] - z0[7]) + 4, "a corner dragged outward makes the view larger");
  near(z1[6], z0[6], 6, "about the opposite corner, which stays where it was, across"); near(z1[7], z0[7], 6, "and down");

  /* 8. every word on a board stands on a backing of its own: never straight on moving grass */
  const words = await page.evaluate(() => {
    const parse = (c) => {const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return [0, 0, 0, 0]; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];};
    const lum = ([r, g, b]) => {const f = (v) => {v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;}; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b);};
    const out = [];
    for (const surface of document.querySelectorAll(".cm-stage-front, .cm-stage-rear")) {
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent.trim(), el = n.parentElement; if (!text || !el) continue;
        const cs = getComputedStyle(el), r = el.getBoundingClientRect();
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0 || r.width < 2 || r.height < 2 || el.closest(".cm-bcard img, [hidden], .sr-only, .cm-sr")) continue;
        if (el.closest(".cm-bcard") && !el.closest(".cm-bcard-badge, .cm-bcard-pt, .cm-bcard-count, .cm-bcard-stun, .cm-bcard-tag, [class*=badge], [class*=chip], [class*=count]")) continue;   /* a card's own face is a picture */
        /* the backing: the element's own or an ancestor's below the mat, laid over black (the darkest the grass under it can be) and over white */
        let back = null;
        for (let a = el; a && a !== surface && !a.classList.contains("cm-mat"); a = a.parentElement) {const bg = parse(getComputedStyle(a).backgroundColor); if (bg[3] >= .6) {back = bg; break;}}
        const ink = parse(cs.color);
        const ratio = back ? (() => {const mix = (under) => back.slice(0, 3).map((v, i) => v * back[3] + under[i] * (1 - back[3])), worst = Math.min(...[[40, 80, 30], [150, 190, 80], [230, 230, 220]].map((under) => {const a = lum(ink), bq = lum(mix(under)); return (Math.max(a, bq) + .05) / (Math.min(a, bq) + .05);})); return Math.round(worst * 100) / 100;})() : 0;
        out.push({text: text.slice(0, 30), cls: (el.className.toString() || `in ${el.parentElement?.className}`).slice(0, 60), backed: !!back, ratio, ink: cs.color, on: back ? `rgb(${back.join(" ")})` : ""});
      }
    }
    return out;
  });
  ok(words.length > 6, `${width}x${height}: the boards carry words to check (${words.length})`);
  const bare = words.filter((w) => !w.backed), faint = words.filter((w) => w.backed && w.ratio < 4.5);
  eq(bare.map((w) => `${w.text} [${w.cls}]`), [], `${width}x${height}: no word on a board stands straight on the grass`);
  eq(faint.map((w) => `${w.text} ${w.ratio} [${w.cls}] ${w.ink} on ${w.on}`), [], `${width}x${height}: every word has 4.5:1 against its own backing, over grass light or dark`);
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

/* ------------------------------------------------------------------ 5: the loop, with motion allowed */
{
  const b = await board({reduced: false, keep: {"cm-stage-background": "meadow"}}), {page} = b;
  const d = await b.settled("Meadow, with motion allowed");
  ok(d.land.looping && d.land.moving, "with motion allowed and the page showing, the land is drawn by its loop and the motes are in the air");
  await page.waitForFunction((f) => CrankStage.diagnostics().land.frames >= f + 2, d.land.frames, {timeout: 60000});
  const t0 = (await b.diag()).land.clock; await page.waitForFunction((t) => CrankStage.diagnostics().land.clock > t, t0, {timeout: 20000});
  ok(true, "its frames are drawn and its clock runs");
  /* a change of the camera is not drawn twice: the loop draws it, the layout does not */
  await b.camera();
  const twice = await page.evaluate(() => {
    const el = document.querySelector('[data-stage-camera="zoom"]'), f0 = CrankStage.diagnostics().frame;
    for (const v of [104, 108, 112, 116, 120]) {el.value = String(v); el.dispatchEvent(new Event("input", {bubbles: true}));}
    return CrankStage.diagnostics().frame - f0;
  });
  eq(twice, 0, "five moves of the camera in one turn of the page draw nothing by themselves while the loop runs: the loop's next frame draws them once");
  /* reduced motion holds everything */
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.waitForFunction(() => !CrankStage.diagnostics().land.looping, null, {timeout: 20000});
  const still = await b.diag();
  ok(!still.land.looping && !still.land.moving, "with reduced motion the loop stops and the motes are not in the air");
  await page.waitForTimeout(700);
  const held = await b.diag();
  /* The browser's own event, where it is delivered late, draws the still land once more: the same picture. */
  ok(held.land.clock === still.land.clock && held.land.frames === still.land.frames && held.frame - still.frame <= 1, `the loop draws nothing more and the land's clock stands still (${held.frame - still.frame} draw of the still land, ${held.land.frames - still.land.frames} by the loop)`);
  const once = await page.evaluate(() => {const el = document.querySelector('[data-stage-camera="zoom"]'), f0 = CrankStage.diagnostics().frame; el.value = "124"; el.dispatchEvent(new Event("input", {bubbles: true})); return CrankStage.diagnostics().frame - f0;});
  eq(once, 1, "and a change of the camera then draws exactly once");
  /* Allowed again: the browser's event starts the loop where it is delivered, and the next change of the camera does where it is not. */
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.waitForTimeout(300);
  await page.evaluate(() => {const el = document.querySelector('[data-stage-camera="zoom"]'); el.value = "120"; el.dispatchEvent(new Event("input", {bubbles: true}));});
  const again = await b.diag();
  ok(again.land.looping && again.land.moving && again.land.clock >= held.land.clock && again.land.clock < held.land.clock + 5, `motion allowed again, the loop runs on from the moment it stopped at (${held.land.clock.toFixed(2)} s then, ${again.land.clock.toFixed(2)} s now)`);
  /* and the app's own Reduce motion setting stops it as the device's does */
  await page.evaluate(() => {document.documentElement.dataset.motion = "reduce"; dispatchEvent(new Event("crankmotion"));});
  ok(!(await b.diag()).land.looping, "the app's own Reduce motion setting stops the loop at once");
  await page.evaluate(() => {delete document.documentElement.dataset.motion; dispatchEvent(new Event("crankmotion"));});
  ok((await b.diag()).land.looping, "and turned off, the loop runs again");
  /* a hidden page is not drawn */
  await page.evaluate(() => {Object.defineProperty(document, "hidden", {configurable: true, get: () => true}); document.dispatchEvent(new Event("visibilitychange"));});
  ok(!(await b.diag()).land.looping, "while the page is hidden the loop is stopped");
  await page.evaluate(() => {delete document.hidden; document.dispatchEvent(new Event("visibilitychange"));});
  ok((await b.diag()).land.looping, "and it runs again when the page shows");
  /* a moment held for a still: one frame, and the loop stays stopped until it is let go */
  const moment = await page.evaluate(() => {const f0 = CrankStage.diagnostics().frame, at = CrankStage.landFrame(3.5), d = CrankStage.diagnostics(); return {at, drew: d.frame - f0, looping: d.land.looping, clock: d.land.clock, held: d.land.held};});
  eq(moment, {at: 3.5, drew: 1, looping: false, clock: 3.5, held: 3.5}, "a moment held for a still draws that one frame and stops the loop");
  ok(await page.evaluate(() => {CrankStage.landFrame(null); return CrankStage.diagnostics().land.looping;}), "let go, the loop runs again");

  /* 10. a lost graphics context */
  const builds = (await b.diag()).land.builds;
  ok(await page.evaluate(() => {const canvas = document.querySelector(".cm-stage-canvas"), gl = canvas.getContext("webgl2") || canvas.getContext("webgl"); globalThis.__contextLoss = gl.getExtension("WEBGL_lose_context"); return !!__contextLoss;}), "the browser can lose a graphics context for real");
  await page.evaluate(() => __contextLoss.loseContext());
  await page.locator("[data-renderer=fallback]").waitFor({timeout: 20000});
  ok(await page.locator(".cm-stage-front .cm-bcard").count() > 0, "with the context lost the cards are still there to read and press");
  await page.evaluate(() => __contextLoss.restoreContext());
  await page.locator("[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 30000});
  const back = await b.settled("the land after the context came back");
  ok(back.land.builds === builds + 1 && back.land.trees > 200 && back.land.looping, "when it comes back the land is built afresh and drawn again");
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

/* ------------------------------------------------------------------ 9: no graphics card, no landscape */
{
  const b = await board({engine: false, keep: {"cm-stage-background": "meadow"}}), {page} = b;
  const d = await b.diag();
  if (!d.graphics.software) console.log("board-landscape: this browser draws on a graphics card, so the software fallback (part 9) has nothing to show here; Actions' runners draw in software and run it.");
  else {
    ok(d.land === null && d.parts.length > 0 && d.backdrop.id !== "meadow", `a kept Meadow is drawn as the first room where the browser draws in software (${d.backdrop.id})`);
    eq(d.length.reach, 0, "at the room's own length, not the landscape's longest");
    near(d.center[1], d.graphics.css[1] * .43, .51, "and at the room's place on the screen");
    ok(await page.evaluate(() => !document.querySelector(".cm-stage-region").hasAttribute("data-land")), "the stage carries no landscape mark");
    await page.locator("[data-action=board-table-menu]").click();
    const option = await page.evaluate(() => {const o = document.querySelector('[data-stage-style="background"] option[value="meadow"]'), s = o.closest("select"); return {disabled: o.disabled, text: o.textContent, shown: s.value};});
    ok(option.disabled && /needs a graphics card/.test(option.text) && option.shown !== "meadow", `Meadow is offered disabled, with the reason, and the menu shows the room that is drawn (${JSON.stringify(option)})`);
    ok(await page.getByLabel("Table design", {exact: true}).count() === 1, "and the Table design is offered: a table is drawn");
    /* a value set any other way is refused too */
    await page.evaluate(() => {const s = document.querySelector('[data-stage-style="background"]'), o = s.querySelector('option[value="meadow"]'); o.disabled = false; s.value = "meadow"; s.dispatchEvent(new Event("change", {bubbles: true}));});
    await page.waitForTimeout(300);
    ok((await b.diag()).land === null, "a landscape asked for some other way is not taken either");
  }
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

await close();
console.log(`board-landscape: ${checks} checks passed -- a room is laid out as before; the landscape's layout holds at every tilt; Meadow is drawn with no table, where the page says, moving only when it may, built once per rest; your side starts at its longest and keeps a length you set; the corners, the fit and the words hold at three sizes.`);
