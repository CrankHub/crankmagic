/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   THE OPEN SURFACE: 3D ON A LANDSCAPE (ROB-681; Rob, 2026-12-21: "instead of a table on a canvas, there is no table,
   and the canvas is a landscape that all the cards sit on"; 2026-12-22: "an enjoyable, open play surface screenwide";
   crankmagic-stage.js, crankmagic-stage-land.js, crankmagic-board.js, crankmagic-stage.css).

     1. Nothing changes for a room. The stage's layout without a landscape is what main computed before landscapes
        existed, field by field (tests/fixtures/stage-geometry-rooms.json), and a room chosen again after a landscape
        is drawn as it was.
     2. The landscape's layout: the stream a fifth of the way down, the other players' boards on screen at every tilt,
        your side screen wide and never past the stage's sides or its foot; a zoom or a pan moves none of it.
     3. With nothing kept, 3D opens on Meadow (ROB-682): the land is drawn and the table is not: no table part in the
        scene, no room video, the land within its budget (20 draw calls, 600,000 triangles), and no Table design to
        choose. A room chosen through the Table menu is a table in that room, and it is kept: a reload draws the room.
     4. The land is where the page says it is: the stream as the engine draws it, against the page's own geometry.
     5. It moves only when it may: drawn by its loop while motion is allowed and the page shows, once per change with
        reduced motion or while a moment is held, never twice for one change.
     6. It is built once per rest: a Tilt drag does not build a land at every step, nor a stretch at every move.
     7. Your side starts at its longest, a length you set is kept (the shortest too), and Reset returns to the longest.
        The four corner handles sit on your side's corners, inside the window, and take the press there.
     8. The game fits the window at three sizes, and every word on a board stands on a backing of its own.
     9. Where the browser draws without a graphics card the landscape is its still (ROB-682): a picture of the same
        land laid on the boards' plane as a page element, its corners where the page's geometry puts the rectangle's at
        rest and after a zoom, a pan and a tilt; the engine draws nothing as the camera moves and nothing moves by
        itself; the far land is lost in haze at a low camera and not at the default one; a room chosen takes the
        picture off the page. The picture named in the stage's catalog is the file in the repository.
    10. A lost graphics context: the land stands again when it comes back.
    11. The landscape's motion has a switch in the table's Settings window: off, the loop stops and a change of the
        camera draws once; Cancel puts it back, Save keeps it, a reload honors it. Where the landscape is a still the
        window says so and offers no switch.

   The suite's browser draws in software, where the engine's landscape is a few frames a second: it asks for one
   through the kept key the stage honors for this (cm-stage-land-draw: engine), holds motion reduced except where the
   loop itself is the subject, and never asserts a number of frames in a span of time. Part 9 keeps no such key where
   the browser draws in software (Actions' runners), so the stage chooses the still by itself there; on a graphics
   card it asks for the still by the same key.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-landscape.mjs
*/
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";
import {readCatalog} from "../tools/land-still.mjs";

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
  ok(meadow && meadow.land === "meadow" && !meadow.video && catalog[0].video && !catalog[0].land, "Meadow is in the catalog as a landscape, after the rooms");
  /* 3. the default is named, not the list's first: the landscape, for a device that has kept none or one that is gone */
  eq(Stage.DEFAULT_BACKGROUND, "meadow", "the default background is the Meadow, by name");
  eq([Stage.backgroundOf("").id, Stage.backgroundOf(undefined).id, Stage.backgroundOf("a-room-long-gone").id], ["meadow", "meadow", "meadow"], "a device that has kept no background, or one that no longer exists, draws the landscape");
  eq(catalog.filter((x) => x.video).map((x) => Stage.backgroundOf(x.id).id), catalog.filter((x) => x.video).map((x) => x.id), "and every room that is kept is the room drawn");
  ok(catalog.filter((x) => x.land).every((x) => catalog.indexOf(x) > catalog.findLastIndex((y) => y.video)), "every landscape comes after every room");
  eq(Stage.floorTilt("meadow"), Stage.floorTilt(catalog[0].id), "the Tilt slider means the same camera on the meadow as in the first room");

  const camera = (slider) => (90 - slider) * Stage.floorTilt("meadow") / 90;   /* Camera's Tilt, as crankmagic-board.js gives it to the stage */
  const land = (w, h, slider, more = {}) => Stage.geometry(w, h, {tilt: camera(slider), zoom: 100, reach: 1, seats: 3, land: true, ...more});
  const SIZES = [[1920, 1026], [1440, 846], [1280, 666]];
  for (const [w, h] of SIZES) {
    const g = land(w, h, 52), stream = g.project(w / 2, g.land.streamY)[1] / h;
    ok(stream >= .18 && stream <= .34, `at ${w}x${h} the stream runs between a fifth and a third of the way down the stage (${(stream * 100).toFixed(1)}%)`);
    near(Math.min(...g.rear.flatMap((r) => [r.quad[1], r.quad[3]])), 24, .01, `and the other players' boards begin 24px down it, at the top of the stage: the action pop-up lies over the stream now (ROB-700; they began 96px down, under a pop-up at the top)`);
    const q = g.front.quad;
    ok((q[4] - q[6]) / w >= .93, `and your side's near edge is ${((q[4] - q[6]) / w * 100).toFixed(1)}% of the width at the longest, Tilt 52`);
    ok(g.land.streamWidth > 0 && g.land.streamY > g.rear[0].y + g.rear[0].height && g.land.streamY < g.front.y, "the stream lies between the other players' boards and yours");
    for (let slider = 0; slider <= 90; slider += 2) for (const seats of [1, 3]) {
      const t = land(w, h, slider, {seats}), f = t.front.quad, xs = [f[0], f[2], f[4], f[6]], ys = [f[1], f[3], f[5], f[7]];
      assert.ok(Math.min(...t.rear.flatMap((r) => [r.quad[1], r.quad[3]])) >= 23.99, `at Tilt ${slider}, ${w}x${h}, the other players' boards keep the stage's top margin (their far edge at ${t.rear[0].quad[1].toFixed(1)}; ROB-700: 24px, where it was 96px under the action pop-up)`);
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
  ok(Math.abs(Stage.geometry(1920, 3000, {tilt: camera(52), land: true}).screenY / 3000 - .355) < 1e-9 && Stage.geometry(1920, 1026, {tilt: camera(52), land: true}).screenY / 1026 > .36, "the picture sits at 35.5% of the height in a very tall stage, and lower wherever the far boards would lie behind the action pop-up");

  /* 9. the still: the catalog's picture is the file, and its rectangle is set by the plane's width and the stream's place */
  const pic = readCatalog(path.join(ROOT, "crankmagic-stage.js")).find((x) => x.id === "meadow");
  ok(pic && /^assets\/land\/meadow-still\.webp\?v=[0-9]+$/.test(pic.src), `the stage's catalog names Meadow's still, in a folder of its own (${pic?.src})`);
  const file = path.join(ROOT, pic.src.split("?")[0]), recorded = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/asset-versions.json"), "utf8"));
  ok(existsSync(file), "and that picture is a file in the repository");
  ok(JSON.stringify(recorded).includes(`"${pic.src.split("?")[0]}"`), "whose ?v= tests/asset-versions.mjs holds to its bytes: a new picture is a new address");
  const bytes = readFileSync(file);
  ok(bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP" && bytes.length < 1200 * 1024, `a WebP of ${Math.round(bytes.length / 1024)} KiB, under 1,200`);
  const P = pic.plane;
  ok(P.x < 0 && P.y < 0 && P.x + P.width > P.across && P.streamY > 0 && P.y + P.height > P.streamY + 1000 && pic.size[0] / pic.size[1] === P.width / P.height, "the picture shows the plane with land around it, as wide for its height as the rectangle it shows");
  const still = (w, h, slider, more = {}) => Stage.geometry(w, h, {tilt: camera(slider), zoom: 100, reach: 1, seats: 3, land: {still: P}, ...more});
  const rect = (r) => [r.x, r.y, r.width, r.height], inside = (pt, r) => pt && pt.x >= r.x && pt.x <= r.x + r.width && pt.y >= r.y && pt.y <= r.y + r.height;
  for (const [w, h] of SIZES) {
    for (const reach of [0, .4, 1]) for (const seats of [1, 3]) {
      const g = still(w, h, 52, {reach, seats}), r = g.land.still, k = w / P.across, plain = land(w, h, 52, {reach, seats});
      near(r.width / P.width, k, 1e-9, `${w}x${h}, reach ${reach}: the picture is set by the plane's width`); near(r.height / P.height, k, 1e-9, "at the same scale down as across: a tree is as round as it was drawn");
      near(r.x - P.x * k, 0, 1e-6, "the plane's left edge in the picture lies on the plane's left edge");
      near(r.y + (P.streamY - P.y) * k, g.land.streamY, 1e-6, "and the picture's stream lies on the stream's line, between the other players' boards and yours");
      eq([g.screenY, g.planeHeight, g.reachMost, rect(g.front), g.rear.map(rect), g.land.streamY], [plain.screenY, plain.planeHeight, plain.reachMost, rect(plain.front), plain.rear.map(rect), plain.land.streamY], "the still changes nothing of the landscape's layout");
      ok(!("still" in plain.land) && !("haze" in plain.land), "and a landscape the engine draws carries no still");
    }
    /* at the camera a person opens on, and at Tilt 40, the picture is under every corner of the stage */
    for (const slider of [52, 40]) {
      const g = still(w, h, slider), r = g.land.still;
      for (const [px, py] of [[0, 0], [w, 0], [w, h], [0, h], [w / 2, 0], [w / 2, h]]) assert.ok(inside(g.unproject(px, py), r), `at Tilt ${slider}, ${w}x${h}, the picture is under the stage at ${px},${py} (${JSON.stringify(g.unproject(px, py))} in ${JSON.stringify(rect(r).map(Math.round))})`);
      /* Tilt 52 is the camera a person opens on: no haze on the screen. Twelve steps lower it is in the strip above the other players' boards (they began 96px down; 24px since ROB-700) and ends well short of them. */
      assert.ok(slider === 52 ? g.land.haze[1] <= 0 : g.land.haze[1] <= 48, `at Tilt ${slider}, ${w}x${h}, ${slider === 52 ? "no haze is on the screen: it begins above the top" : "the haze ends in the upper half of the strip above the other players' boards"} (${g.land.haze[1].toFixed(1)})`);
    }
    checks += 2;
    /* the lower the camera, the farther down the haze comes; at the lowest it is whole above a line inside the stage */
    let last = -Infinity;
    for (let slider = 90; slider >= 0; slider -= 2) {
      const [full, none] = still(w, h, slider).land.haze;
      assert.ok(full <= none && none >= last - 1e-6, `at Tilt ${slider}, ${w}x${h}, the haze is whole above where it begins, and no higher than at the camera above (${full.toFixed(1)} to ${none.toFixed(1)})`);
      last = none;
    }
    const low = still(w, h, 0).land.haze;
    ok(low[1] > h * .1 && low[1] < h * .5 && low[0] < low[1] && low[1] - low[0] > 40, `at the lowest camera, ${w}x${h}, the far land fades into haze over the top of the stage, down to ${low[1].toFixed(0)} px (whole at ${low[0].toFixed(0)})`);
    const moved = still(w, h, 40, {zoom: 160, pan: {x: 200, y: -120}}), rest = still(w, h, 40);
    eq(rect(moved.land.still), rect(rest.land.still), "a zoom and a pan move the camera, not the picture on the plane");
  }
}

/* ------------------------------------------------------------------ the browser */
const pic = readCatalog(path.join(ROOT, "crankmagic-stage.js")).find((x) => x.id === "meadow");   /* Meadow's still, as the stage's catalog names it */
const {browser, base, stub, close} = await openBrowser({name: "board-landscape", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "meadow0001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true}))};

async function board({width = 1440, height = 900, reduced = true, keep = {}, draw = "engine", noGL = false} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: reduced ? "reduce" : "no-preference", serviceWorkers: "block"});
  /* A browser with no WebGL at all: every canvas refuses a WebGL context, at every load. */
  if (noGL) await context.addInitScript(() => {const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) {return /webgl/i.test(String(type)) ? null : get.call(this, type, ...rest);};});
  await context.addInitScript(([kept, draw]) => {
    if (sessionStorage.getItem("seeded")) return;   /* a reload keeps what the page itself kept */
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cm-board-view", "full"); localStorage.setItem("crankmagic-audio-muted", "true");
    if (draw) localStorage.setItem("cm-stage-land-draw", draw);
    for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
  }, [keep, draw]);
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
    await page.locator(noGL ? "[data-renderer=fallback]" : "[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 30000});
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
  /* 3. nothing kept: the landscape */
  const opened = await b.settled("Meadow, with nothing kept");
  ok(opened.land.trees > 200 && opened.parts.length === 0 && opened.quad === null && opened.backdrop.id === "meadow", "with nothing kept, 3D opens on the landscape: the land is drawn and no table");
  eq(await page.evaluate(() => [localStorage.getItem("cm-stage-background"), document.querySelector(".cm-stage-region").dataset.land]), [null, "meadow"], "nothing is kept for it: it is the default, not a choice");
  await page.locator("[data-action=board-table-menu]").click();
  eq(await page.getByLabel("Background", {exact: true}).inputValue(), "meadow", "and the Table menu shows Meadow as the background drawn");
  /* a room, through the menu: a table in that room, kept */
  const firstRoom = await page.evaluate(() => CrankStage.appearances.backgrounds[0].id);
  const tabled = () => page.waitForFunction(() => {const x = CrankStage.diagnostics(); return !x.land && x.parts?.length > 0;}, null, {timeout: 30000});
  await b.background(firstRoom); await tabled();
  const room = await b.diag();
  ok(room.land === null && room.parts.length > 0 && !!room.quad && room.backdrop.id === firstRoom, "a room chosen in the Table menu is a table in that room");
  near(room.center[1], room.graphics.css[1] * .43, .51, "the table's center at 43% of the stage's height");
  ok(await page.evaluate(() => !document.querySelector(".cm-stage-region").hasAttribute("data-land")), "and the stage says nothing of a landscape");
  const roomLength = room.length.reach;
  eq(roomLength, 0, "a table's own length with nothing kept");
  eq(await page.evaluate(() => localStorage.getItem("cm-stage-background")), firstRoom, "the room is kept on this device");
  await b.open(); await tabled();
  const keptRoom = await b.diag();
  ok(keptRoom.land === null && keptRoom.parts.length > 0 && keptRoom.backdrop.id === firstRoom, "a device that chose a room keeps it: a reload draws that room, not the landscape");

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
  ok(d.center[1] > d.graphics.css[1] * .355 && d.center[1] < d.graphics.css[1] * .43, `the picture sits higher than a table's 43% of the stage's height (${(d.center[1] / d.graphics.css[1] * 100).toFixed(1)}%)`);
  near(await page.evaluate(() => {const top = document.querySelector(".cm-stage-region").getBoundingClientRect().top; return Math.min(...[...document.querySelectorAll(".cm-stage-rear")].map((el) => el.getBoundingClientRect().top - top));}), 24, 1, "and the other players' boards begin 24px down the stage, at its top (ROB-700: the action pop-up lies over the stream)");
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

/* ------------------------------------------------------------------ 11: the motion switch, where the engine draws the land */
const openSettings = async (page) => {
  if (!await page.locator("#cm-table-menu").count()) await page.locator("[data-action=board-table-menu]").click();
  await page.locator("#cm-board [data-action=board-tools]").first().click();
  await page.locator("#cm-dialog[open] #cm-board-tools").waitFor({timeout: 5000});
  await page.locator("#cm-dialog [role=tab][data-tab=video]").click();
};
{
  const b = await board({reduced: false}), {page} = b;
  ok((await b.settled("Meadow by default, with motion allowed")).land.looping, "with nothing kept and motion allowed, the land moves");
  const sw = page.locator("#cm-dialog [data-stage-land-motion]"), kept = () => page.evaluate(() => localStorage.getItem("cm-stage-land-motion"));
  await openSettings(page);
  eq([await sw.getAttribute("role"), await sw.getAttribute("aria-checked"), (await sw.textContent()).trim()], ["switch", "true", "Landscape motion: On"], "Settings, Video, has the landscape's motion as a switch, on");
  await sw.click();
  const off = await b.diag();
  ok(!off.land.looping && !off.land.moving && off.land.trees > 200, "switched off, the loop stops at once and the land still stands");
  eq([await sw.getAttribute("aria-checked"), (await sw.textContent()).trim(), await kept()], ["false", "Landscape motion: Off", "off"], "the switch says Off and it is kept on this device");
  await page.waitForTimeout(600);
  const rested = await b.diag();
  ok(rested.land.frames === off.land.frames && rested.land.clock === off.land.clock && rested.frame === off.frame, `and nothing more is drawn: the graphics card rests (${rested.frame - off.frame} draws in 600 ms)`);
  /* Cancel puts it back with the rest */
  await page.locator("#cm-dialog .cm-play-settings-foot [data-action=close]").click();
  await page.waitForFunction(() => CrankStage.diagnostics().land.looping, null, {timeout: 10000});
  eq(await kept(), null, "Cancel puts the switch back: the land moves again and nothing is kept");
  /* Save keeps it; a change of the camera then draws once; a reload honors it */
  await openSettings(page); await sw.click(); await page.locator("#cm-dialog [data-action=board-settings-save]").click();
  ok(!(await b.diag()).land.looping && await kept() === "off", "Save keeps it off");
  await b.camera();
  const once = await page.evaluate(() => {const el = document.querySelector('[data-stage-camera="zoom"]'), f0 = CrankStage.diagnostics().frame; el.value = "124"; el.dispatchEvent(new Event("input", {bubbles: true})); return CrankStage.diagnostics().frame - f0;});
  eq(once, 1, "with the motion off a change of the camera draws exactly once, as on a table");
  await b.open();
  const reloaded = await b.settled("Meadow after a reload, its motion kept off");
  ok(!reloaded.land.looping && !reloaded.land.moving, "a reload honors it: the land is drawn and stands still");
  await openSettings(page);
  eq(await sw.getAttribute("aria-checked"), "false", "and the switch opens Off");
  await sw.click();
  ok((await b.diag()).land.looping && await kept() === null, "switched on again, the land moves and the key is gone: on is the absence of a choice");
  await page.locator("#cm-dialog [data-action=board-settings-save]").click();
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

/* ------------------------------------------------------------------ 9: no graphics card: the still */
{
  /* With no key kept the stage chooses by the machine: the still where the browser draws in software. On a graphics card it is asked for. */
  let b = await board({draw: "", reduced: false}), auto = true;
  if (!(await b.diag()).graphics.software) {
    console.log("board-landscape: this browser draws on a graphics card, so the still is asked for by its key here; Actions' runners draw in software and get it with nothing kept.");
    await b.context.close(); b = await board({draw: "still", reduced: false}); auto = false;
  }
  const {page} = b;
  await page.waitForFunction(() => CrankStage.diagnostics().still?.loaded, null, {timeout: 30000}).catch(() => {throw new Error("the still did not arrive in time");});
  const d = await b.diag();
  ok(d.still && d.land === null && d.parts.length === 0 && d.quad === null && d.backdrop.id === "meadow", auto ? "with nothing kept, a browser that draws in software lays the landscape's still: no land in the engine's scene and no table" : "asked for by its key, the landscape is its still: no land in the engine's scene and no table");
  eq([d.still.src, d.still.size], [pic.src, pic.size], "the picture laid is the one the catalog names, at its own pixels");
  const dom = await page.evaluate(() => {
    const region = document.querySelector(".cm-stage-region"), img = region.querySelector("img.cm-stage-still"), haze = region.querySelector(".cm-stage-haze"), ground = region.querySelector(".cm-stage-ground");
    const kids = [...region.children].slice(0, 2).map((el) => el.className.toString().split(" ")[0]), inside = [...ground.children].map((el) => el.className.toString().split(" ")[0]);
    const cs = getComputedStyle(img), gr = ground.getBoundingClientRect(), rr = region.getBoundingClientRect(), ir = img.getBoundingClientRect();
    return {kids, inside, clipped: !/visible/.test(getComputedStyle(ground).overflow), groundIsStage: [gr.left - rr.left, gr.top - rr.top, gr.width - rr.width, gr.height - rr.height].every((n) => Math.abs(n) < 1),
      larger: ir.width > rr.width && ir.bottom > rr.bottom, scroll: [region.scrollHeight - region.clientHeight, region.scrollWidth - region.clientWidth], natural: [img.naturalWidth, img.naturalHeight], hidden: [img.getAttribute("aria-hidden"), haze.getAttribute("aria-hidden"), img.alt], events: [cs.pointerEvents, getComputedStyle(haze).pointerEvents], ground: getComputedStyle(region).backgroundColor,
      marks: [region.dataset.land, region.hasAttribute("data-land-still")], video: !!document.querySelector("#cm-board .cm-stage-environment"), stills: region.querySelectorAll(".cm-stage-still").length};
  });
  eq([dom.kids, dom.inside], [["cm-stage-ground", "cm-stage-canvas"], ["cm-stage-still", "cm-stage-haze"]], "the ground and then the canvas are first in the stage, under the boards; the ground holds the picture and its haze");
  ok(dom.larger && dom.clipped && dom.groundIsStage, "the picture is larger than the stage, and the ground, which is the stage's own size, clips it");
  eq(dom.scroll, [0, 0], "so the stage cannot be scrolled: a control taking the focus at its foot moves nothing");
  eq([dom.natural, dom.hidden, dom.events, dom.marks, dom.video, dom.stills], [pic.size, ["true", "true", ""], ["none", "none"], ["meadow", true], false, 1], "one picture, whole, hidden from assistive technology, taking no press; the stage is marked with its landscape and its still, and no room video stands behind it");
  eq(dom.ground, `rgb(${pic.grass.join(", ")})`, "the page behind the picture is the picture's own flat green: the land goes on past its edges");
  near(await page.evaluate(() => {const top = document.querySelector(".cm-stage-region").getBoundingClientRect().top; return Math.min(...[...document.querySelectorAll(".cm-stage-rear")].map((el) => el.getBoundingClientRect().top - top));}), 24, 1, "the picture's layout is the landscape's: the other players' boards begin 24px down the stage (ROB-700; 96px before)");
  ok(d.length.most > 0 && d.length.reach === d.length.most, "and your side runs to its longest, as on the engine's land");

  /* where it lies: the picture's own corners through the matrix it is shown with, against the rectangle's as the page's geometry puts them */
  const placed = async (what) => {
    const x = await page.evaluate(() => {
      const st = CrankStage.diagnostics().still, img = document.querySelector("img.cm-stage-still"), region = document.querySelector(".cm-stage-region").getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(img).transform), box = img.getBoundingClientRect();
      const shown = [[0, 0], [img.width, 0], [img.width, img.height], [0, img.height]].flatMap(([px, py]) => {const q = m.transformPoint(new DOMPoint(px, py, 0, 1)); return [q.x / q.w, q.y / q.w];});
      return {quad: st.quad, shown, box: [box.left - region.left, box.top - region.top, box.right - region.left, box.bottom - region.top]};
    });
    for (let i = 0; i < 8; i += 1) near(x.shown[i], x.quad[i], 1, `${what}: corner ${i >> 1} of the picture is where the page puts the rectangle's, ${i % 2 ? "down" : "across"}`);
    const xs = [0, 2, 4, 6].map((i) => x.quad[i]), ys = [1, 3, 5, 7].map((i) => x.quad[i]), want = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    for (let i = 0; i < 4; i += 1) near(x.box[i], want[i], 2, `${what}: and the browser draws it there (side ${i} of its box)`);
    return x;
  };
  const rest = await placed("at rest");
  /* nothing moves by itself, and the engine draws nothing as the camera moves */
  const f0 = d.frame; await page.waitForTimeout(500);
  eq((await b.diag()).frame, f0, "with motion allowed nothing in the still moves: no frame is drawn while it rests");
  await b.camera();
  const drew = await page.evaluate(() => {const el = document.querySelector('[data-stage-camera="zoom"]'), g0 = CrankStage.diagnostics().frame; for (const v of [104, 112, 120, 128, 135]) {el.value = String(v); el.dispatchEvent(new Event("input", {bubbles: true}));} return CrankStage.diagnostics().frame - g0;});
  eq(drew, 0, "a zoom moves the picture on the page and the engine draws nothing");
  const zoomed = await placed("zoomed");
  ok(Math.abs(zoomed.quad[0] - rest.quad[0]) > 20, "and the picture did move with the camera");
  const front = await page.locator(".cm-stage-front").boundingBox();
  await page.mouse.move(front.x + front.width * .6, front.y + front.height * .3); await page.mouse.wheel(0, -240); await page.waitForTimeout(250);
  await placed("after the wheel zoomed toward the pointer (a zoom and a pan)");
  await b.camera(); await b.slide('[data-stage-camera="zoom"]', [100]); await page.locator("[data-action=board-camera-reset]").click();
  await b.camera(); await b.slide('[data-stage-camera="tilt"]', Array.from({length: 13}, (_, i) => 52 - i * 4));
  await placed("at the lowest camera");
  const hazed = await page.evaluate(() => {const h = document.querySelector(".cm-stage-haze"), region = document.querySelector(".cm-stage-region"), img = getComputedStyle(h).backgroundImage; return {hidden: h.hidden, shown: getComputedStyle(h).display !== "none", gradient: /linear-gradient/.test(img), lines: CrankStage.diagnostics().still.haze.lines, height: region.clientHeight, full: h.style.getPropertyValue("--haze-full"), none: h.style.getPropertyValue("--haze-none")};});
  ok(!hazed.hidden && hazed.shown && hazed.gradient && hazed.lines[1] > 0 && hazed.lines[1] < hazed.height && Math.abs(parseFloat(hazed.none) - hazed.lines[1]) <= 1 && Math.abs(parseFloat(hazed.full) - hazed.lines[0]) <= 1, `at the lowest camera the far land fades into haze, down to ${hazed.none} of the stage's ${hazed.height}px (${JSON.stringify(hazed)})`);
  await b.slide('[data-stage-camera="tilt"]', [52]);
  ok(await page.evaluate(() => document.querySelector(".cm-stage-haze").hidden), "and at the camera a person opens on there is no haze on the screen");
  await placed("back at Tilt 52");
  eq(await page.evaluate(() => {const board = document.getElementById("cm-board"); return [board.scrollHeight - board.clientHeight <= 1, board.scrollWidth - board.clientWidth <= 1];}), [true, true], "the game fits the window on the still");

  /* the Table menu and Settings on a still */
  await page.evaluate(() => {document.querySelector('.cm-stage-camera [data-action=board-camera][aria-expanded="true"]')?.click();});
  if (!await page.locator("#cm-table-menu").count()) await page.locator("[data-action=board-table-menu]").click();
  const option = await page.evaluate(() => {const o = document.querySelector('[data-stage-style="background"] option[value="meadow"]'), sel = o.closest("select"); return {disabled: o.disabled, text: o.textContent, shown: sel.value};});
  eq(option, {disabled: false, text: "Meadow", shown: "meadow"}, "Meadow is offered and chosen in the Table menu: every device can draw it now");
  ok(await page.getByLabel("Table design", {exact: true}).count() === 0, "and no Table design is offered: there is no table");
  await openSettings(page);
  eq([await page.locator("#cm-dialog [data-stage-land-motion]").count(), await page.locator("#cm-dialog [data-tab-panel=video]").getByText("The Meadow is a still picture on this device").count()], [0, 1], "Settings offers no motion switch where nothing moves, and says the Meadow is a still picture here");
  await page.locator("#cm-dialog .cm-play-settings-foot [data-action=close]").click();

  /* a room takes the picture off the page; Meadow again puts one back */
  const firstRoom = await page.evaluate(() => CrankStage.appearances.backgrounds[0].id);
  await b.background(firstRoom);
  await page.waitForFunction(() => {const x = CrankStage.diagnostics(); return !x.still && x.parts?.length > 0;}, null, {timeout: 30000});
  eq(await page.evaluate(() => {const region = document.querySelector(".cm-stage-region"); return [region.querySelectorAll(".cm-stage-ground, .cm-stage-still, .cm-stage-haze").length, region.hasAttribute("data-land"), region.hasAttribute("data-land-still"), region.style.getPropertyValue("--land-grass")];}), [0, false, false, ""], "a room chosen takes the picture and its haze off the page, and the stage's marks with them");
  const roomed = await b.diag();
  for (let i = 0; i < 8; i += 1) near(roomed.quad[i], roomed.domQuad[i], 1, "the room's table is drawn where the page's plane is");
  await b.background("meadow");
  await page.waitForFunction(() => CrankStage.diagnostics().still?.loaded, null, {timeout: 30000});
  ok((await b.diag()).parts.length === 0 && await page.locator(".cm-stage-region img.cm-stage-still").count() === 1, "Meadow again is its still again: one picture, and the table is gone");
  await placed("Meadow again");
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

/* ------------------------------------------------------------------ 12: a browser with no WebGL at all */
{
  /* The landscape is the default for a device that kept nothing (3), and its still is for a browser that draws in software (9). A browser with no WebGL
     can start no stage at all, so it gets no landscape: the room it had before, on the ground the fallback draws, never a bare land-colored stage. */
  const b = await board({noGL: true, draw: null}), {page} = b;
  eq(await page.evaluate(() => [CrankStage.landAvailable(), CrankStage.landDraw("meadow"), !!CrankStage.backgroundOf("").land, !!CrankStage.backgroundOf("meadow").land]), [false, null, false, false], "with no WebGL at all no landscape can be drawn, as the engine's picture or as a still, and the default background is a room");
  eq(await page.evaluate(() => {const region = document.querySelector(".cm-stage-region"); return [document.querySelectorAll("[data-renderer=webgl], .cm-stage-canvas").length, region.hasAttribute("data-land"), region.hasAttribute("data-land-still"), region.querySelectorAll(".cm-stage-ground, .cm-stage-still, .cm-stage-haze").length];}), [0, false, false, 0], "so the stage that cannot start is not dressed as a landscape: no land, no still, no haze");
  ok(await page.locator(".cm-stage-front .cm-bcard").count() > 0, "and the cards are there to read and press");
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

await close();
console.log(`board-landscape: ${checks} checks passed -- a room is laid out as before; the landscape's layout holds at every tilt; with nothing kept 3D opens on Meadow, and a room chosen is kept; the land is drawn with no table, where the page says, moving only when it may and when its switch is on, built once per rest; your side starts at its longest and keeps a length you set; the corners, the fit and the words hold at three sizes; without a graphics card the landscape is its still, laid where the page puts it, and nothing moves.`);
