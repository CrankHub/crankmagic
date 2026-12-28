/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   A BACKGROUND KEPT BEFORE THE LANDSCAPE GOES TO THE LANDSCAPE, ONCE (ROB-698; Rob, 2026-12-25, asked "Should old saved
   backgrounds switch to the landscape automatically?": "Yes, switch them"; crankmagic-board.js).

   A browser that picked a room before the landscape was the default (ROB-682) kept reading that room, so its player
   never saw the landscape. Proven here, in a real browser, from what the browser keeps:

     1. An old room, with no mark of the switch: 3D opens on the landscape, the room is forgotten and the mark is kept.
        A table design kept beside it is not touched. A reload changes nothing more.
     2. Another landscape picked afterward is that player's choice: it is drawn, kept, and still there after a reload.
     3. A kept background that is no longer offered goes the same way as an old room.
     4. A kept landscape is left as it is.
     5. A browser that kept nothing keeps nothing still, takes the mark, and keeps a landscape picked later.
     6. A browser already marked is not switched again: a room it still keeps is left kept, and drawn as Meadow, since
        the rooms are gone (ROB-705).
     7. It happens whatever the view: a browser that opens in Focus, where no background is drawn, is switched too, and
        3D then shows the landscape.
     8. Restore Play defaults (ROB-699) forgets the kept background, which gives the landscape, and leaves the mark:
        the mark is not a setting. A landscape picked after a reset is kept through a reload, so a reset never runs the
        switch a second time.

     9. What there is to choose is the three landscapes (ROB-725; Rob, 2026-12-27: "Ensure all of the prior Tables and
        background videos are no longer available"): a room, a table design or a video offered again fails here.

   Since ROB-705 (Rob, 2026-12-25: "only keep these 3") there are no rooms to pick: where this suite once picked a room
   it picks Goblin Badlands, and the old room a browser kept is the first of the six that were removed.

   The landscape is asked for as its still (cm-stage-land-draw), which every browser can draw.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-background-switch.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, boardSettings, saveSettings, closeSettings, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const KEPT = "cm-stage-background", MARK = "cm-stage-background-switched", DESIGN = "cm-stage-table";
const ROOM = "dwarven-king", OTHER = "goblin-stronghold-land";   /* a room removed by ROB-705; the landscape picked in its place */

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
    (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__cm = C;});   /* the app's own object, for Restore Play defaults */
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
    return {land: region.dataset.land ?? null, backdrop: d.backdrop?.id ?? null};});
  /* a landscape drawn: the stage is marked with it (`theme`: its land, "meadow" or "goblin-stronghold") */
  const onLand = async (what, theme = "meadow") => {await page.waitForFunction((t) => document.querySelector("#cm-board .cm-stage-region")?.dataset.land === t && !!CrankStage.diagnostics().backdrop?.id, theme, {timeout: 30000}).catch(() => {throw new Error(`${what}: the landscape was not drawn in time`);}); return drawn();};
  const onOther = (what) => onLand(what, "goblin-stronghold");
  /* the background Settings › Video shows, and one chosen there and saved */
  const shown = async () => {await boardSettings(page, "video"); const id = await page.locator("#cm-set-background").inputValue(); await closeSettings(page); return id;};
  const pick = async (id) => {await boardSettings(page, "video"); await page.locator("#cm-set-background").selectOption(id); await saveSettings(page);};
  return {page, context, errors, open, kept, drawn, onLand, onOther, shown, pick};
}

try {
  /* ---------------------------------------------------------------- 1 and 2: an old room, and a landscape picked afterward */
  {
    const b = await board({[KEPT]: ROOM, [DESIGN]: "felt-card"});
    const first = await b.onLand("an old room kept");
    eq([first.land, first.backdrop], ["meadow", "meadow"], "a browser that kept a room before the landscape opens 3D on the landscape");
    eq(await b.kept(), [null, "1", "felt-card"], "the old room is forgotten, the mark of the switch is kept, and the table design is not touched");
    eq(await b.shown(), "meadow", "Settings shows Meadow as the background drawn");
    await b.open();
    const again = await b.onLand("after a reload");
    eq([again.land, again.backdrop, await b.kept()], ["meadow", "meadow", [null, "1", "felt-card"]], "a reload: the landscape still, and nothing more is changed");
    /* 2. a landscape picked now is the player's choice */
    await b.pick(OTHER);
    const other = await b.onOther("a landscape picked after the switch");
    eq([other.land, other.backdrop], ["goblin-stronghold", OTHER], "another landscape picked afterward is drawn");
    eq(await b.kept(), [OTHER, "1", "felt-card"], "and it is kept");
    await b.open();
    const still = await b.onOther("the picked landscape after a reload");
    eq([still.land, still.backdrop, await b.kept()], ["goblin-stronghold", OTHER, [OTHER, "1", "felt-card"]], "a reload draws that landscape: the switch happens once, and a later pick stays");
    await b.open();
    eq([(await b.onOther("a second reload")).backdrop, await b.kept()], [OTHER, [OTHER, "1", "felt-card"]], "and after another reload");
    eq(b.errors, [], "an old room: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 8: Restore Play defaults, on a browser already switched */
  {
    const b = await board({[KEPT]: OTHER, [MARK]: "1", [DESIGN]: "felt-card"});
    await b.onOther("a landscape kept by a browser already switched");
    await b.page.evaluate(() => globalThis.__cm.restorePlayDefaults());
    const reset = await b.onLand("after Restore Play defaults");
    eq([reset.land, reset.backdrop, await b.kept()], ["meadow", "meadow", [null, "1", null]], "Restore Play defaults draws Meadow, forgets the kept background and an old table design, and leaves the mark of the switch");
    await b.pick(OTHER); await b.onOther("a landscape picked after the reset");
    await b.open();
    const after = await b.onOther("that landscape after a reload");
    eq([after.backdrop, await b.kept()], [OTHER, [OTHER, "1", null]], "a landscape picked after a reset is kept through a reload: the reset does not run the switch again");
    eq(b.errors, [], "Restore Play defaults: no browser errors");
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
    await b.pick(OTHER); await b.onOther("a landscape picked on a new browser");
    await b.open();
    const other = await b.onOther("that landscape after a reload");
    eq([other.backdrop, await b.kept()], [OTHER, [OTHER, "1", null]], "a landscape picked there is kept through a reload");
    eq(b.errors, [], "nothing kept: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 6: already marked */
  {
    const b = await board({[KEPT]: ROOM, [MARK]: "1"});
    const room = await b.onLand("a marked browser's room");
    eq([room.land, room.backdrop, await b.kept()], ["meadow", "meadow", [ROOM, "1", null]], "a browser already marked is not switched again: its room stays kept, and is drawn as Meadow since the rooms went");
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
    eq([d.land, d.backdrop], ["meadow", "meadow"], "and 3D then shows the landscape");
    eq(b.errors, [], "Focus first: no browser errors");
    await b.context.close();
  }
  /* ---------------------------------------------------------------- 9: what there is to choose (ROB-725) */
  {
    const b = await board();
    const lands = await b.page.evaluate(() => CrankStage.appearances.backgrounds.map((x) => [x.id, x.name, x.land === true || !!x.land, JSON.stringify(x)]));
    eq(lands.map(([, name]) => name).sort(), ["Goblin Badlands", "Island Beach", "Meadow"], "the battlefields offered are the three landscapes, and nothing else");
    eq(lands.filter(([, , land, all]) => !land || /\.(webm|mp4|mov)|video|poster/i.test(all)).map(([id]) => id), [], "each is a landscape, and none is a video");
    eq(await b.page.evaluate(() => Object.keys(CrankStage.appearances)), ["backgrounds"], "there is no list of table designs beside them");
    await b.page.evaluate(() => {location.hash = "#settings?tab=video";});
    eq(await b.page.evaluate(() => document.querySelectorAll("#cm-board video").length), 0, "and no video is on the battlefield");
    await b.context.close();
  }
} finally {await close();}
console.log(`board-background-switch: ${checks} checks passed`);
