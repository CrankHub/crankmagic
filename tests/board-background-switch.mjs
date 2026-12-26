/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   A BACKGROUND KEPT BEFORE THE LANDSCAPE GOES TO THE LANDSCAPE, ONCE (ROB-698; Rob, 2026-12-25, asked "Should old saved
   backgrounds switch to the landscape automatically?": "Yes, switch them"; crankmagic-board.js).

   A browser that picked a room before the landscape was the default (ROB-682) kept reading that room, so its player
   never saw the landscape. Proven here, in a real browser, from what the browser keeps:

     1. An old room, with no mark of the switch: 3D opens on the landscape, the room is forgotten and the mark is kept.
        The table design kept beside it is not touched. A reload changes nothing more.
     2. A room picked afterward is that player's choice: it is drawn, kept, and still there after a reload, on the
        table design that was kept all along.
     3. A kept background that is no longer offered goes the same way as an old room.
     4. A kept landscape is left as it is.
     5. A browser that kept nothing keeps nothing still, takes the mark, and keeps a room picked later.
     6. A browser already marked keeps its room: the switch happens once.
     7. It happens whatever the view: a browser that opens in Focus, where no background is drawn, is switched too, and
        3D then shows the landscape.
     8. Restore default settings (ROB-699) forgets the kept background, which gives the landscape, and leaves the mark:
        the mark is not a setting. A room picked after a reset is kept through a reload, so a reset never runs the
        switch a second time.

   The landscape is asked for as its still (cm-stage-land-draw), which every browser can draw.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-background-switch.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, firstRoom, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const KEPT = "cm-stage-background", MARK = "cm-stage-background-switched", DESIGN = "cm-stage-table";
const ROOM = firstRoom();

const {browser, base, stub, close} = await openBrowser({name: "board-background-switch", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "switch0001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true}))};

/* A browser with `keep` on it before the app first loads, as an earlier visit left it. A reload keeps what the page itself kept. */
async function board(keep = {}, {view = "full"} = {}) {
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(([kept, view]) => {
    (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__cm = C;});   /* the app's own object, for Restore default settings */
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cm-board-view", view); localStorage.setItem("crankmagic-audio-muted", "true"); localStorage.setItem("cm-stage-land-draw", "still");
    for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
  }, [keep, view]);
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
  const open = async () => {
    if (opened) await page.reload(); else await page.goto(`${base}/index.html#table?id=${TABLE}`);
    opened = true;
    await page.locator("#cm-board .cm-mat.is-you .cm-bcard").first().waitFor({timeout: 30000});
    if (await page.evaluate(() => localStorage.getItem("cm-board-view")) === "full") await page.locator("[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 30000});
    await page.evaluate(async () => {await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));});
  };
  await open();
  /* what the browser keeps, and what the stage draws */
  const kept = () => page.evaluate(([a, b, c]) => [localStorage.getItem(a), localStorage.getItem(b), localStorage.getItem(c)], [KEPT, MARK, DESIGN]);
  const drawn = () => page.evaluate(() => {const region = document.querySelector("#cm-board .cm-stage-region"), d = CrankStage.diagnostics();
    return {land: region.dataset.land ?? null, backdrop: d.backdrop?.id ?? null, table: (d.parts?.length || 0) > 0, design: d.graphics?.design ?? null};});
  /* a landscape: the stage says so and no table part is in the scene; a room: a table is */
  const onLand = async (what) => {await page.waitForFunction(() => document.querySelector("#cm-board .cm-stage-region")?.dataset.land === "meadow" && !(CrankStage.diagnostics().parts?.length > 0), null, {timeout: 30000}).catch(() => {throw new Error(`${what}: the landscape was not drawn in time`);}); return drawn();};
  const inRoom = async (what) => {await page.waitForFunction(() => !document.querySelector("#cm-board .cm-stage-region")?.hasAttribute("data-land") && CrankStage.diagnostics().parts?.length > 0, null, {timeout: 30000}).catch(() => {throw new Error(`${what}: the room's table was not drawn in time`);}); return drawn();};
  const menu = async () => {if (!await page.locator("#cm-table-menu").count()) await page.locator("#cm-board [data-action=board-table-menu]").click(); return page.getByLabel("Background", {exact: true});};
  const pick = async (id) => {await (await menu()).selectOption(id);};
  return {page, context, errors, open, kept, drawn, onLand, inRoom, menu, pick};
}

try {
  /* ---------------------------------------------------------------- 1 and 2: an old room, and a room picked afterward */
  {
    const b = await board({[KEPT]: ROOM, [DESIGN]: "felt-card"});
    const first = await b.onLand("an old room kept");
    eq([first.land, first.backdrop, first.table], ["meadow", "meadow", false], "a browser that kept a room before the landscape opens 3D on the landscape, with no table");
    eq(await b.kept(), [null, "1", "felt-card"], "the old room is forgotten, the mark of the switch is kept, and the table design is not touched");
    eq(await (await b.menu()).inputValue(), "meadow", "the Table menu shows Meadow as the background drawn");
    await b.page.locator("#cm-board [data-action=board-table-menu]").click();
    await b.open();
    const again = await b.onLand("after a reload");
    eq([again.land, again.backdrop, await b.kept()], ["meadow", "meadow", [null, "1", "felt-card"]], "a reload: the landscape still, and nothing more is changed");
    /* 2. a room picked now is the player's choice */
    await b.pick(ROOM);
    const room = await b.inRoom("a room picked after the switch");
    eq([room.land, room.backdrop, room.table, room.design], [null, ROOM, true, "felt-card"], "a room picked afterward is drawn: a table in that room, on the table design that was kept all along");
    eq(await b.kept(), [ROOM, "1", "felt-card"], "and it is kept");
    await b.open();
    const still = await b.inRoom("the picked room after a reload");
    eq([still.land, still.backdrop, still.table, await b.kept()], [null, ROOM, true, [ROOM, "1", "felt-card"]], "a reload draws that room: the switch happens once, and a later pick stays");
    await b.open();
    eq([(await b.inRoom("a second reload")).backdrop, await b.kept()], [ROOM, [ROOM, "1", "felt-card"]], "and after another reload");
    eq(b.errors, [], "an old room: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 8: Restore default settings, on a browser already switched */
  {
    const b = await board({[KEPT]: ROOM, [MARK]: "1", [DESIGN]: "felt-card"});
    await b.inRoom("a room kept by a browser already switched");
    await b.page.evaluate(() => globalThis.__cm.restorePlayDefaults());
    const reset = await b.onLand("after Restore default settings");
    eq([reset.land, reset.backdrop, reset.table, await b.kept()], ["meadow", "meadow", false, [null, "1", null]], "Restore default settings draws the landscape, forgets the room and the table design, and leaves the mark of the switch");
    await b.pick(ROOM); await b.inRoom("a room picked after the reset");
    await b.open();
    const after = await b.inRoom("that room after a reload");
    eq([after.backdrop, after.table, await b.kept()], [ROOM, true, [ROOM, "1", null]], "a room picked after a reset is kept through a reload: the reset does not run the switch again");
    eq(b.errors, [], "Restore default settings: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 3: a background no longer offered */
  {
    const b = await board({[KEPT]: "a-room-long-gone"});
    const d = await b.onLand("a kept background no longer offered");
    eq([d.land, d.backdrop, await b.kept()], ["meadow", "meadow", [null, "1", null]], "a kept background that is no longer offered is forgotten the same way, and the landscape is drawn");
    eq(b.errors, [], "a background long gone: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 4: a kept landscape */
  {
    const b = await board({[KEPT]: "meadow", [DESIGN]: "glass-future"});
    const d = await b.onLand("a kept landscape");
    eq([d.land, d.backdrop, await b.kept()], ["meadow", "meadow", ["meadow", "1", "glass-future"]], "a kept landscape is left as it is: still kept, still drawn, and the browser is marked");
    await b.open(); await b.onLand("a kept landscape, reloaded");
    eq(await b.kept(), ["meadow", "1", "glass-future"], "and after a reload");
    eq(b.errors, [], "a kept landscape: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 5: nothing kept */
  {
    const b = await board();
    const d = await b.onLand("nothing kept");
    eq([d.land, d.backdrop, await b.kept()], ["meadow", "meadow", [null, "1", null]], "a browser that kept nothing opens on the landscape, keeps no background, and is marked");
    await b.pick(ROOM); await b.inRoom("a room picked on a new browser");
    await b.open();
    const room = await b.inRoom("that room after a reload");
    eq([room.backdrop, room.table, await b.kept()], [ROOM, true, [ROOM, "1", null]], "a room picked there is kept through a reload");
    eq(b.errors, [], "nothing kept: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 6: already marked */
  {
    const b = await board({[KEPT]: ROOM, [MARK]: "1"});
    const room = await b.inRoom("a marked browser's room");
    eq([room.land, room.backdrop, room.table, await b.kept()], [null, ROOM, true, [ROOM, "1", null]], "a browser already marked keeps its room: it is drawn and kept");
    eq(b.errors, [], "already marked: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 7: whatever the view */
  {
    const b = await board({[KEPT]: ROOM}, {view: "focus"});
    eq(await b.kept(), [null, "1", null], "a browser that opens in Focus, where no background is drawn, is switched too");
    await b.page.locator("#cm-board [data-action=board-camera]").click();
    await b.page.locator('#cm-board .cm-stage-camera [data-action=board-view][data-view="full"]').click();
    await b.page.locator("[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 30000});
    const d = await b.onLand("3D after Focus");
    eq([d.land, d.backdrop, d.table], ["meadow", "meadow", false], "and 3D then shows the landscape");
    eq(b.errors, [], "Focus first: no browser errors");
    await b.context.close();
  }
} finally {await close();}
console.log(`board-background-switch: ${checks} checks passed`);
