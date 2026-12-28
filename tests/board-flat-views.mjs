/* FOCUS IS THE 3D VIEW'S HUD ON A FLAT STAGE (Rob, 2026-10-28), AND THERE IS NO TABLE VIEW (ROB-673; Rob, 2026-12-21: "First, let's get rid of
 * the table view"), in a real Chromium on the recorded room views of
 * docs/reference/replit-sample-views.json (the cloud board over a stubbed socket, as tests/uat/browser-runner.mjs stands it in):
 *
 *   0. Two views: Camera's View group is Focus and 3D; a device that kept Table opens Focus and keeps Focus; nothing of the grid is drawn.
 *   1. One HUD: the header, the turn box, the action pop-up, the Camera and Table menus and the drawers are the same in Focus and 3D;
 *      the header carries no End turn or Skip to end (the pop-up over the stage has them).
 *   2. The drawers are the top layer: opening or closing either moves neither the stage nor the hand nor a board, in both views; a drawer
 *      lies over the stage (its edge is what a pointer finds), and a flat view's boards keep clear of where the drawers lie.
 *   3. Focus: the board looked at 16:9 with the others behind it, none under a drawer, none over another.
 *   4. The 3D view's zoom and pan move the flat boards: the wheel zooms, a drag across the table pans, Camera's slider zooms.
 *   5. Chat is a default module of the right drawer.
 *   6. No dial at the center (Rob: the top left box has the life, names and priority).
 *   8. A double click on a board focuses it; a board in the Boards module focuses it and, pressed again, gives the focus back to your own, the view
 *      staying the view it was; Focus's others are boards
 *      with only their name above them.
 *   9. The quick action tab under a card of yours (Tap, Cast, Play, Undo) in both views; the card pop-up is 20 percent smaller.
 *  10. The peek: the right button held on a board moves the view over it and zooms in, and letting go puts the view back.
 *   7. THE GAME FITS THE WINDOW: at small windows, in every view, nothing scrolls; the boards shrink to fit.
 *  11. The hand's tab puts the hand away and shows it. (Table's Max went with the view.)
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-flat-views", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[5];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table = {tableId: "r5fixture01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

async function open(mode, width, height, fresh = false) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block", fresh});
  await context.addInitScript((m) => {if (m && !localStorage.getItem("suite-seeded")) localStorage.setItem("cm-board-view", m); localStorage.setItem("suite-seeded", "1"); localStorage.setItem("crankmagic-audio-muted", "true");}, mode);
  const page = await context.newPage(); if (stub) await stub(page);
  const errors = []; page.on("pageerror", (x) => errors.push(x.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "r5@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(/\/api\/tables\/r5fixture01\/connect$/, (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  await page.goto(`${base}/index.html#table?id=r5fixture01`);
  await page.locator("#cm-board .cm-stage-top, #cm-board .cm-phone-rail").first().waitFor({timeout: 60000});
  await page.waitForTimeout(1200);
  await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="false"]', '[data-action="board-stage-side"][aria-expanded="false"]']) document.querySelector(sel)?.click();});
  await page.waitForTimeout(1200);
  return {page, context, errors};
}
const rects = (page) => page.evaluate(() => {
  const R = (e) => {const b = e.getBoundingClientRect(); return {x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height)};};
  const one = (s) => {const e = document.querySelector(s); return e ? R(e) : null;};
  return {region: one(".cm-stage-region"), hand: one(".cm-stage-hand"), fan: one(".cm-stage-fan"), rail: one(".cm-stage-rail.is-open"), side: one(".cm-stage-side.is-open"),
    boards: [...document.querySelectorAll(".cm-stage-slot > .cm-mat, .cm-stage-slot.cm-stage-big")].map(R), slots: [...document.querySelectorAll(".cm-stage-slot, .cm-stage-rear")].map(R)};
});
const toggle = async (page, action) => {await page.evaluate((a) => document.querySelector(`[data-action="${a}"]`)?.click(), action); await page.waitForTimeout(900);};
const hud = (page) => page.evaluate(() => ({
  top: !!document.querySelector(".cm-stage-top"), caption: !!document.querySelector(".cm-stage-caption"), actions: !!document.querySelector(".cm-stage-actions"),
  camera: !!document.querySelector('[data-action="board-camera"]'), menu: !!document.querySelector(".cm-table-menu, [data-action=\"board-table-menu\"]"),
  rail: !!document.querySelector(".cm-stage-rail"), side: !!document.querySelector(".cm-stage-side"),
  headerText: document.querySelector(".cm-stage-top")?.textContent || "", popup: document.querySelector(".cm-stage-actions")?.textContent || "",
  modules: [...document.querySelectorAll(".cm-stage-module")].map((m) => m.dataset.module)}));

/* TWO VIEWS (ROB-673). The View group; a device that kept Table; nothing of the grid in the document. */
{
  const {page, context, errors} = await open("table", 1440, 900);
  eq(await page.evaluate(() => document.getElementById("cm-board").dataset.view), "full", "a device that kept Table opens Realm (ROB-725; it opened Focus)");
  await page.evaluate(() => document.querySelector('[data-action="board-camera"]')?.click()); await page.waitForTimeout(400);
  eq(await page.locator("#cm-board .cm-board-views [data-action=board-view]").evaluateAll((bs) => bs.map((b) => [b.dataset.view, b.textContent.replace(/\s+/g, " ").trim().replace(/^\S+\s/, "")])), [["full", "Realm"], ["focus", "Playmat"]],
    "Camera's View group offers Realm first, then Playmat, and nothing else");
  eq(await page.locator("#cm-board [data-view=table], #cm-board [data-action=board-table-max], #cm-board .cm-stage-max").count(), 0, "no Table button and no Max button anywhere on the board");
  await page.evaluate(() => document.querySelector('[data-action="board-camera"]')?.click()); await page.waitForTimeout(300);
  for (const view of ["focus", "full"]) {
    await page.evaluate((v) => {document.querySelector('[data-action="board-camera"]')?.click(); document.querySelector(`[data-action="board-view"][data-view="${v}"]`)?.click();}, view); await page.waitForTimeout(900);
    eq(await page.evaluate(() => document.getElementById("cm-board").dataset.view), view, `${view}: the view is chosen`);
    eq(await page.locator(".cm-board-table, .cm-board-slot, [data-layout=grid], .cm-stage-slot[data-area], .cm-board-rowbar").count(), 0, `${view}: nothing of the grid is in the document`);
    eq(await page.locator(".cm-stage-region").getAttribute("data-layout"), "stage", `${view}: the stage is the one layout there is`);
  }
  ok(errors.length === 0, `two views: no page error (${errors.join("; ")})`);
  await context.close();
}

const results = {};
for (const mode of ["focus", "full"]) {
  const {page, context, errors} = await open(mode, 1440, 900);
  const h = results[mode] = await hud(page);
  ok(h.top && h.caption && h.actions && h.camera && h.rail && h.side, `${mode}: the header, turn box, action pop-up, Camera and both drawers are drawn`);
  ok(!/End turn|Skip to end/i.test(h.headerText), `${mode}: the header carries no End turn or Skip to end`);
  ok(/Next step|Skip to end|End turn/i.test(h.popup), `${mode}: the action pop-up over the stage carries the turn's buttons`);
  ok(h.modules.includes("chat"), `${mode}: Chat is a default module of the drawers`);

  /* the drawers move nothing */
  const both = await rects(page);
  ok(both.rail && both.side, `${mode}: both drawers are open to begin with`);
  await toggle(page, "board-stage-rail");
  const noRail = await rects(page);
  await toggle(page, "board-stage-side");
  const none = await rects(page);
  for (const [name, a] of [["with the left drawer shut", noRail], ["with both shut", none]]) {
    eq(a.region, both.region, `${mode}: the stage does not move ${name}`);
    eq(a.hand, both.hand, `${mode}: the hand does not move ${name}`);
    eq(a.fan, both.fan, `${mode}: the hand's cards do not move ${name}`);
    if (mode !== "full") eq(a.slots, both.slots, `${mode}: no board moves ${name}`);
  }
  ok(both.region.x === 0 && both.region.w === 1440, `${mode}: the stage is the window's whole width`);
  ok(both.hand.x === 0 && both.hand.w === 1440, `${mode}: the hand is the window's whole width`);
  await toggle(page, "board-stage-rail"); await toggle(page, "board-stage-side");
  const over = await page.evaluate(() => {
    const rail = document.querySelector(".cm-stage-rail.is-open").getBoundingClientRect(), side = document.querySelector(".cm-stage-side.is-open").getBoundingClientRect();
    const at = (x, y) => document.elementFromPoint(x, y);
    return {left: !!at(rail.left + 40, rail.top + rail.height - 30)?.closest(".cm-stage-rail"), right: !!at(side.left + 40, side.top + side.height - 30)?.closest(".cm-stage-side")};
  });
  ok(over.left && over.right, `${mode}: a drawer lies over the stage and the hand (it is what a pointer finds at its edge)`);

  if (mode !== "full") {
    const g = await rects(page), left = g.rail.x + g.rail.w, right = g.side.x;
    for (const b of g.slots) ok(b.x >= left && b.x + b.w <= right, `${mode}: a board lies between the drawers (${b.x}..${b.x + b.w} within ${left}..${right})`);
    eq(await page.locator(".cm-board-pie, .cm-board-center").count(), 0, `${mode}: no dial at the center`);
    eq(await page.locator(".cm-stage-slot .cm-mat-head, .cm-stage-slot [data-action=board-focus], .cm-flat-rear .cm-mat-head").count(), 0, `${mode}: no header chip and no Focus button on a board`);
    eq(await page.locator(".cm-stage-slot > .cm-stage-boardname, .cm-flat-rear > .cm-stage-boardname").count(), 4, `${mode}: each board has its name as plain text above it`);
    const flat = await page.evaluate(() => [...document.querySelectorAll(".cm-stage-boardname")].every((e) => {const c = getComputedStyle(e); return c.backgroundColor === "rgba(0, 0, 0, 0)" && c.borderTopWidth === "0px";}));
    ok(flat, "the name has no container or fill");
    for (const [i, a] of g.slots.entries()) for (const b of g.slots.slice(i + 1)) ok(a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1, `${mode}: no board lies over another`);
    for (const b of g.slots) ok(b.y + b.h <= g.hand.y + g.hand.h && b.y >= g.region.y, `${mode}: a board lies inside the stage`);
    const big = g.slots.find((s) => s.w === Math.max(...g.slots.map((x) => x.w))), rest = g.slots.filter((s) => s !== big);
    ok(Math.abs(big.w * 9 / 16 - big.h) <= 1.5, `focus: the board looked at is 16:9 (${big.w}x${big.h})`);
    ok(g.slots.length === 4 && g.slots.filter((s) => s.y + s.h <= big.y + 2).length === 3, "focus: the three others lie behind it");
    ok(rest.every((x) => Math.abs(x.w - rest[0].w) <= 1.5 && Math.abs(x.w * 9 / 16 - x.h) <= 1.5), `focus: the three others are the same size, each 16:9 (${rest.map((x) => `${x.w}x${x.h}`).join(", ")})`);
    /* nothing of a board is cut off inside its own board: its cards and piles keep to it */
    const cut = await page.evaluate(() => [...document.querySelectorAll(".cm-stage-slot .cm-mat")].filter((m) => m.scrollHeight > m.clientHeight + 1).map((m) => `${m.dataset.seat}:${m.scrollHeight}>${m.clientHeight}`));
    eq(cut, [], `${mode}: no board's content runs past its own edge`);
  }
  ok(errors.length === 0, `${mode}: no page error (${errors.join("; ")})`);
  await context.close();
}
eq(results.focus.modules, results.full.modules, "the same drawer modules in Focus and 3D");
eq(results.focus.headerText.replace(/\s+/g, " "), results.full.headerText.replace(/\s+/g, " "), "the header reads the same in Focus and 3D");
eq(results.focus.popup.replace(/\s+/g, " "), results.full.popup.replace(/\s+/g, " "), "the action pop-up reads the same in Focus and 3D");

/* focusing: a double click, the Boards module, and Focus's others */
{
  const {page, context} = await open("focus", 1440, 900);
  const seatOf = (sel) => page.evaluate((q) => document.querySelector(q)?.dataset.seat ?? null, sel);
  const mine = String(sample.seat);
  eq(await seatOf(".cm-stage-big"), mine, "focus opens on your own board");
  eq(await page.locator(".cm-flat-rear > .cm-stage-boardname").count(), 3, "focus: each of the others is a board with its name above it");
  eq(await page.locator(".cm-flat-rear .cm-stage-seat-label, .cm-flat-rear .cm-seat-header, [data-action=board-focus].cm-stage-seat-label").count(), 0, "and no chip of life, hand and a Focus button");
  const rear = await page.evaluate(() => {const e = document.querySelector(".cm-flat-rear .cm-stage-mini .cm-mat"), r = e.getBoundingClientRect(), s = e.closest(".cm-flat-rear").dataset.seat;
    for (let y = r.top + 3; y < r.bottom - 3; y += 3) for (let x = r.left + 3; x < r.right - 3; x += 3) {const el = document.elementFromPoint(x, y); if (el && e.contains(el) && !el.closest(".cm-bcard, button, a, [data-zone-scroll], [data-drag]")) return [x, y, s];} return null;});
  ok(rear, "focus: there is empty board to double-click on another board");
  await page.mouse.dblclick(rear[0], rear[1]); await page.waitForTimeout(700);
  eq(await seatOf(".cm-stage-big"), rear[2], "focus: a double click on another board focuses that one");
  /* the Boards module: press a board, then the same again */
  await page.evaluate(() => document.querySelector('[data-action="board-focus"][data-seat="1"]')?.closest(".cm-board-tile")?.scrollIntoView());
  const tile = page.locator('.cm-board-tile[data-seat="2"] [data-action="board-focus"]').first();
  await tile.scrollIntoViewIfNeeded(); await tile.click(); await page.waitForTimeout(600);
  eq([await page.evaluate(() => document.getElementById("cm-board").dataset.view), await seatOf(".cm-stage-big")], ["focus", "2"], "a board pressed in the Boards module is focused");
  await page.locator('.cm-board-tile[data-seat="2"] [data-action="board-focus"]').first().click(); await page.waitForTimeout(600);
  eq([await page.evaluate(() => document.getElementById("cm-board").dataset.view), await seatOf(".cm-stage-big")], ["focus", mine], "pressed again it gives the focus back to your own board, and the view is the view it was");
  eq(await page.evaluate(() => localStorage.getItem("cm-board-view")), "focus", "and the kept view is the one it was");
  /* the same two presses in 3D: the board in front, then your own again, the view 3D throughout */
  await page.evaluate(() => {document.querySelector('[data-action="board-camera"]')?.click(); document.querySelector('[data-action="board-view"][data-view="full"]')?.click();}); await page.waitForTimeout(1200);
  const tile3 = page.locator('.cm-board-tile[data-seat="2"] [data-action="board-focus"]').first();
  await tile3.scrollIntoViewIfNeeded(); await tile3.click(); await page.waitForTimeout(700);
  eq([await page.evaluate(() => document.getElementById("cm-board").dataset.view), await seatOf(".cm-stage-front > .cm-mat")], ["full", "2"], "3D: a board pressed in the Boards module is the one in front");
  await page.locator('.cm-board-tile[data-seat="2"] [data-action="board-focus"]').first().click(); await page.waitForTimeout(700);
  eq([await page.evaluate(() => document.getElementById("cm-board").dataset.view), await seatOf(".cm-stage-front > .cm-mat")], ["full", mine], "3D: pressed again your own board is in front, and the view is still 3D");
  await context.close();
}

/* the quick action tab and the card pop-up, in every view */
for (const mode of ["focus", "full"]) {
  const {page, context} = await open(mode, 1440, 900);
  await page.evaluate(() => document.querySelector('[data-action="board-stage-rail"][aria-expanded="true"]')?.click()); await page.waitForTimeout(600);
  const target = await page.evaluate(() => {const slot = [...document.querySelectorAll(".cm-card-slot")].find((s) => s.querySelector(".cm-quick-drawer") && s.getBoundingClientRect().width > 4); if (!slot) return null;
    const c = slot.querySelector(".cm-bcard").getBoundingClientRect(); return [c.left + c.width / 2, c.top + c.height / 3, slot.querySelector(".cm-quick-drawer").textContent.replace(/\s+/g, " ").trim()];});
  ok(target && /Tap|Cast|Play/.test(target[2]), `${mode}: a card of yours carries a quick action tab (${target && target[2]})`);
  await page.mouse.move(target[0], target[1]); await page.waitForTimeout(700);
  ok(await page.evaluate(() => [...document.querySelectorAll(".cm-quick-drawer")].some((d) => Number(getComputedStyle(d).opacity) > .9)), `${mode}: the tab opens under the card on hover`);
  await page.mouse.click(target[0], target[1], {button: "right"}); await page.waitForTimeout(500);
  eq(await page.locator("#cm-card-menu").count(), 1, `${mode}: a right click on a card of the mat opens its menu`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  const hand = page.locator(".cm-stage-fan-slot .cm-bcard").nth(2), hb = await hand.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.waitForTimeout(800);
  const peek = await page.evaluate(() => document.querySelector(".cm-board-peek .cm-bcard")?.getBoundingClientRect().width || 0);
  ok(peek >= 290 && peek <= 335, `${mode}: the card pop-up is 20 percent smaller than before (320px wide, was 400; ${Math.round(peek)})`);
  await context.close();
}

/* the peek */
for (const mode of ["focus"]) {
  const {page, context} = await open(mode, 1440, 900);
  const width = () => page.evaluate(() => document.querySelector(".cm-stage-big").getBoundingClientRect().width);
  const w0 = await width();
  const pt = await page.evaluate(() => {const slot = document.querySelector(".cm-stage-big"); for (const m of [slot.querySelector(".cm-mat")]) {const r = m.getBoundingClientRect();
    for (let y = r.top + 6; y < r.bottom - 6; y += 6) for (let x = r.left + 6; x < r.right - 6; x += 6) {const el = document.elementFromPoint(x, y); if (el && m.contains(el) && !el.closest(".cm-bcard, button, a, [data-zone-scroll], [data-drag]")) return [x, y];}} return null;});
  await page.mouse.move(pt[0], pt[1]); await page.mouse.down({button: "right"}); await page.waitForTimeout(900);
  const held = await width();
  ok(held > w0 * 1.25, `${mode}: the right button held on a board zooms in over it (${Math.round(w0)} to ${Math.round(held)})`);
  await page.mouse.up({button: "right"}); await page.waitForTimeout(700);
  ok(Math.abs(await width() - w0) < 2, `${mode}: letting go returns the view to where it was`);
  await context.close();
}

/* THE GAME FITS THE WINDOW (Rob, 2026-10-28, a standing rule): in every view, at small windows, nothing scrolls -- the board and the stage are the window, and the boards shrink to fit */
for (const mode of ["focus", "full"]) for (const [w, h] of [[1280, 720], [1100, 640], [1440, 560]]) {
  const {page, context} = await open(mode, w, h);
  const m = await page.evaluate(() => {const b = document.getElementById("cm-board"), r = document.querySelector(".cm-stage-region").getBoundingClientRect(), hand = document.querySelector(".cm-stage-hand").getBoundingClientRect();
    return {over: b.scrollHeight - b.clientHeight, overX: b.scrollWidth - b.clientWidth, overflow: getComputedStyle(b).overflowY, regionBottom: r.bottom, windowH: innerHeight, handBottom: hand.bottom,
      slots: [...document.querySelectorAll(".cm-stage-slot, .cm-stage-rear")].map((e) => {const q = e.getBoundingClientRect(); return [q.top, q.bottom, q.left, q.right];})};});
  ok(m.over <= 1 && m.overX <= 1 && m.overflow !== "auto" && m.overflow !== "scroll", `${mode} at ${w}x${h}: the board does not scroll (${m.over}px over, overflow ${m.overflow})`);
  ok(m.regionBottom <= m.windowH + 1 && m.handBottom <= m.windowH + 1, `${mode} at ${w}x${h}: the stage and the hand end at the window's foot`);
  if (mode !== "full") ok(m.slots.every(([t, b, l, r]) => t >= 0 && b <= m.windowH && l >= 0 && r <= w), `${mode} at ${w}x${h}: every board lies inside the window`);
  await context.close();
}

/* The hand's tab (Table's Max, which also put the hand away, went with the view: ROB-673) */
{
  const {page, context} = await open("focus", 1440, 900);
  const state = () => page.evaluate(() => {const R = (s) => {const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return {x: b.left, y: b.top, w: b.width, h: b.height};};
    return {hand: R(".cm-stage-hand"), fan: document.querySelector(".cm-stage-fan")?.hidden === false, tab: R(".cm-stage-hand-label"), windowH: innerHeight};});
  const base = await state();
  ok(base.fan && base.hand.h > 100, "focus: the hand is shown to begin with");
  await page.click('[data-action="board-hand-toggle"]'); await page.waitForTimeout(600);
  const hid = await state();
  ok(!hid.fan && hid.tab.y > hid.windowH - 80 && hid.tab.y + hid.tab.h <= hid.windowH + 1, "focus: the hand's tab puts the hand away, the tab left at the foot of the window");
  await page.click('[data-action="board-hand-toggle"]'); await page.waitForTimeout(600);
  ok((await state()).fan, "focus: and shows it again");
  await context.close();
}

/* zoom and pan, the 3D view's, on the flat boards */
for (const mode of ["focus"]) {
  const {page, context} = await open(mode, 1440, 900);
  /* a board is drawn at its sharp size and set by one matrix to the zoom: what is seen is the board's width on the page */
  const first = () => page.evaluate(() => {const b = document.querySelector(".cm-stage-slot").getBoundingClientRect(); return {w: b.width, x: b.left, y: b.top};});
  const w0 = (await first()).w;
    const at = await page.evaluate(() => {const r = document.querySelector(".cm-stage-region").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.45];});
  await page.mouse.move(at[0], at[1]); await page.mouse.wheel(0, -400); await page.waitForTimeout(500);
  const b = await first(); ok(b.w > w0 * 1.05, `${mode}: the wheel over the stage zooms the boards in (${b.w} from ${w0})`);
  await page.mouse.wheel(0, 900); await page.waitForTimeout(500);
  const c = await first(); ok(c.w < b.w, `${mode}: and out again`);
  await page.evaluate(() => document.querySelector('[data-action="board-camera"]')?.click()); await page.waitForTimeout(400);
  const zoom = page.locator('[data-stage-camera="zoom"]'); ok(await zoom.count() === 1, `${mode}: Camera has the zoom slider`);
  await zoom.evaluate((el) => {el.value = "150"; el.dispatchEvent(new Event("input", {bubbles: true}));}); await page.waitForTimeout(500);
  const d = await first(); ok(Math.abs(d.w / w0 - 1.5) < .02, `${mode}: Camera's zoom slider sets the scale (${d.w / w0})`);
  /* a drag across the table moves it, as in 3D: from empty mat, not from a card, a button or a handle */
  await zoom.evaluate((el) => {el.value = "100"; el.dispatchEvent(new Event("input", {bubbles: true}));}); await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('[data-action="board-camera"]')?.click()); await page.waitForTimeout(300);
  const pt = await page.evaluate(() => {for (const m of document.querySelectorAll(".cm-stage-slot .cm-mat")) {const r = m.getBoundingClientRect();
    for (let y = r.top + 4; y < r.bottom - 4; y += 6) for (let x = r.left + 4; x < r.right - 4; x += 6) {const el = document.elementFromPoint(x, y);
      if (el && m.contains(el) && !el.closest(".cm-bcard, button, a, [role=button], [data-zone-scroll], [data-drag], [draggable=true]")) return [x, y];}} return null;});
  ok(pt, `${mode}: there is empty mat to drag from`);
  const p0 = await first();
  await page.mouse.move(pt[0], pt[1]); await page.mouse.down(); await page.mouse.move(pt[0] - 90, pt[1] - 40, {steps: 6}); await page.mouse.up(); await page.waitForTimeout(400);
  const p1 = await first(); ok(p1.x < p0.x - 60 && p1.y < p0.y - 20, `${mode}: a drag across the table pans the boards (${p0.x},${p0.y} to ${p1.x},${p1.y})`);
  await context.close();
}
/* REALM IS THE DEFAULT, AND ONCE FOR A DEVICE THAT KEPT ANOTHER VIEW (ROB-725; Rob, 2026-12-27: "we want to default to the 3D view now"
   and "Both assumptions are right"). `fresh`: a browser that has not been to Play since. */
{
  const kept = (page) => page.evaluate(() => [document.getElementById("cm-board").dataset.view, localStorage.getItem("cm-board-view"), localStorage.getItem("cm-board-view-switched")]);
  const reload = async (page) => {await page.reload(); await page.locator("#cm-board .cm-stage-top").first().waitFor({timeout: 60000}); await page.waitForTimeout(600);};
  for (const [had, want] of [[null, ["full", null, "1"]], ["focus", ["full", "full", "1"]], ["table", ["full", "full", "1"]]]) {
    const {page, context, errors} = await open(had, 1440, 900, true);
    eq(await kept(page), want, `a browser that kept ${had || "no view"} opens in Realm, and is marked`);
    if (had === "focus") {
      await page.locator("#cm-board [data-action=board-camera]").click(); await page.locator('#cm-board [data-action=board-view][data-view="focus"]').click();
      await reload(page);
      eq(await kept(page), ["focus", "focus", "1"], "Playmat chosen after that is that person's choice, and is kept through a reload");
    }
    eq(errors, [], `kept ${had}: no browser errors`);
    await context.close();
  }
  const phone = await open("focus", 390, 844, true);
  eq([(await kept(phone.page)).slice(1), await phone.page.evaluate(() => document.querySelectorAll("#cm-board [data-engine=babylon], #cm-board [data-action=board-view]").length), phone.errors], [["full", "1"], 0, []], "a phone keeps the phone layout: no 3D stage, and no views to switch between");
  await phone.context.close();
}
console.log(`board-flat-views: ${checks} checks passed — two views and no Table, one HUD in Focus and 3D, the drawers over a stage that never moves, Focus's board 16:9 with the others behind it, zoom and pan on the flat boards, Chat a default module`);
await close();
