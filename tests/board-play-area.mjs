/* THE LANDSCAPE'S PLAY AREA (ROB-700). Rob, 2026-12-25, of 3D on the Meadow: "there should be no boundaries by the
   semi-translucent mat. That should not exist. It will be invisible to the end user. The opponent's boards should be
   about 40% increased height, pushing the trees at the top back. And we should add a slider in camera. For playable
   area. And when that is at max, the trees are 1/3 the width on each side and height above and below the playable area
   as it currently is. At maximum, the playable area is 70% the width of the current play area." Of Max: "Maximize this
   mat should now, with our changes, go to max playable area. And when it pushes everything back, it should push the
   trees back and the opponent's boards. So we should still be able to see the opponent's boards. Those don't
   disappear." And, 2026-12-26, of where the taller boards take their room: "Move the button over the river".

   In a real browser, at 1920x1080, 1600x900 and 1280x720, 3D on the landscape:

     1. A board has no shade and no line: your board and each of the others' have no background and no outline, and
        the line between a board's rows is not drawn until the pointer is on it.
     2. The other players' boards are 1.4 times the 19% of the resting length they were, and their far edge is
        just under the action pop-up. Every row of theirs, and their piles' counts, end over their name plate; where a
        window is too low for that at the smallest card (1280x720), the boards are taller by just what it takes.
     3. The action pop-up is centered under the ribbon, its middle 15% down the window (Rob, 2026-12-28: "I'd like it 15%
        down from the top"; it lay over the stream before), and it is over no card and no name plate.
     4. The turn box is over no board: the first of the other players' boards begins to its right. With the Actions
        drawer open (it carries its tab and the turn box in over the stage) the row begins to the right of all three,
        and with the Stack drawer open it ends to the left of that drawer and its tab: every card of the others is
        still reachable, your own board has not moved, and shut again the row is where it was.
     5. Camera has a "Playable area" slider, 70 to 200, at 100. At 130 the land beside your board's near corners, beside
        the others' far corner and under your board is a third of what it is at 100 (the foot never under its floor),
        at 115 two thirds; at 70 your board and the others' row are 70% as wide, about the middle; every board is on
        the screen at each. The setting is kept on the device, a reload honors it, Camera's Reset forgets it.
     6. Maximize in 3D: the browser is full screen, the play area is the largest whatever the slider says, the slider
        is not offered, and all three of the other players' boards are drawn and wholly on the screen with every card
        of theirs reachable. Restore: the window again, and the play area the slider's own.
     7. Focus has no play area to set: Camera offers no such slider there.

   The suite's browser draws in software: the landscape is asked for as its still (cm-stage-land-draw), whose boards
   are laid by the same geometry as the engine's.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-play-area.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, openSettings, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-play-area", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "area000001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
const KEY = "cm-board-area-v1";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m} (${a} against ${b}, within ${tol})`);

async function board({width, height, keep = {}, view = "full"} = {}) {
  /* The screen is the window's size, so the full screen of Max is the size the window was. */
  const context = await browser.newContext({viewport: {width, height}, screen: {width, height}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(([kept, view]) => {
    (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__areaAct = (name, data) => C.actions[name]({dataset: data});});   /* section 8 chooses a theme */
    if (sessionStorage.getItem("area-seeded")) return;   /* a reload keeps what the page itself kept */
    sessionStorage.setItem("area-seeded", "1");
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
  const settle = async (ms = 350) => {await page.waitForTimeout(ms); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));};
  let opened = false;
  const open = async () => {
    if (opened) await page.reload(); else await page.goto(`${base}/index.html#table?id=${TABLE}`);
    opened = true;
    await page.locator(view === "full" ? "#cm-board .cm-stage-front .cm-bcard" : "#cm-board .cm-stage-big .cm-bcard").first().waitFor({timeout: 30000});
    if (view === "full") await page.locator("[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 30000});
    await page.evaluate(async () => {await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));});
    await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();});
    await settle(500);
  };
  await open();
  return {page, context, errors, settle, reload: open};
}
/* Where the boards are, on the stage (px from its left and top): the stage's own geometry, and the page's elements. */
const places = (page) => page.evaluate(() => {
  const region = document.querySelector("#cm-board .cm-stage-region"), R = region.getBoundingClientRect(), d = CrankStage.diagnostics(), p = d.place;
  const box = (el) => {if (!el) return null; const b = el.getBoundingClientRect(); return {l: b.left - R.left, t: b.top - R.top, r: b.right - R.left, b: b.bottom - R.top, w: b.width, h: b.height};};
  const fq = p.front.quad, last = p.rear[p.rear.length - 1].quad, first = p.rear[0].quad;
  return {W: R.width, H: R.height, vw: innerWidth, vh: innerHeight, area: p.area, streamScreen: p.streamScreen, base: d.length.base,
    rearHeight: p.rear.map((r) => r.height), rearX: p.rear[0].x, frontWidth: p.front.width,
    /* a quad is its four corners in turn from the far left: far left, far right, near right, near left */
    top: first[1], farRight: R.width - last[2], farLeftX: first[0], nearLeft: fq[6], nearRight: R.width - fq[4], foot: R.height - fq[5], nearWidth: fq[4] - fq[6], rowRight: last[2] - R.width / 2,
    rears: [...document.querySelectorAll("#cm-board .cm-stage-rear")].map(box), front: box(document.querySelector("#cm-board .cm-stage-front")),
    caption: box(region.querySelector(":scope > .cm-stage-caption")), popup: box(region.querySelector(":scope > .cm-stage-actions"))};
});
const lastEdge = (page, y) => page.evaluate((y) => {const r = CrankStage.diagnostics().place.rear, q = r[r.length - 1].quad; return q[2] + (q[4] - q[2]) * (y - q[3]) / (q[5] - q[3]);}, y);
const firstEdge = (page, y) => page.evaluate((y) => {const q = CrankStage.diagnostics().place.rear[0].quad; return q[0] + (q[6] - q[0]) * (y - q[1]) / (q[7] - q[1]);}, y);
const kept = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);
const slider = (page) => page.locator('#cm-board [data-stage-area]');
const camera = async (page) => {if (!await page.locator("#cm-board .cm-stage-camera [data-stage-camera=zoom]").isVisible().catch(() => false)) await page.getByRole("button", {name: "Camera ▾"}).click();};
const setArea = async (page, settle, v) => {
  await camera(page);
  await slider(page).evaluate((el, v) => {el.value = String(v); el.dispatchEvent(new Event("input", {bubbles: true})); el.dispatchEvent(new Event("change", {bubbles: true}));}, v);
  await settle();
};
const shut = async (page) => {if (await page.locator("#cm-board .cm-stage-camera [data-stage-camera=zoom]").isVisible().catch(() => false)) {await page.getByRole("button", {name: "Camera ▾"}).click(); await page.waitForTimeout(80);}};
/* Every card of the other players' boards: on the screen, and the browser's own hit at its middle is that card. Camera's
   menu is shut first: open, it lies over the far right of their row, as any open menu lies over what is under it. */
const rearCards = async (page) => {await shut(page); return page.evaluate(() => {
  const out = {boards: 0, cards: 0, off: [], covered: []};
  for (const b of document.querySelectorAll("#cm-board .cm-stage-rear")) {
    out.boards += 1;
    for (const c of b.querySelectorAll(".cm-bcard[data-card]")) {
      const r = c.getBoundingClientRect(); if (!r.width || !r.height) continue;
      out.cards += 1;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) {out.off.push(c.dataset.card); continue;}
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(hit.closest(".cm-bcard") && hit.closest(".cm-stage-rear") === b)) out.covered.push(`${c.dataset.card} under ${hit?.className || "nothing"}`);
    }
  }
  return out;
});};
const over = (a, b) => a && b && a.l < b.r - .5 && b.l < a.r - .5 && a.t < b.b - .5 && b.t < a.b - .5;

try {
  for (const [width, height] of [[1920, 1080], [1600, 900], [1280, 720]]) {
    const at = `${width}x${height}`;
    const {page, context, errors, settle, reload} = await board({width, height});
    const p = await places(page);

    /* ---- 1. no shade, no line ---- */
    const drawn = await page.evaluate(() => {
      const clear = (c) => /rgba\(.*,\s*0\)|transparent/.test(c), out = {mats: [], lines: []};
      for (const m of document.querySelectorAll("#cm-board .cm-stage-front > .cm-mat, #cm-board .cm-stage-mini > .cm-mat")) {
        const c = getComputedStyle(m); out.mats.push({shade: !clear(c.backgroundColor) || c.backgroundImage !== "none", line: c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0, border: ["Top", "Right", "Bottom", "Left"].some((s) => parseFloat(c[`border${s}Width`]) > 0 && c[`border${s}Style`] !== "none" && !clear(c[`border${s}Color`]))});
      }
      for (const g of document.querySelectorAll("#cm-board :is(.cm-stage-front, .cm-stage-mini) .cm-zone-divider > .cm-board-grip")) for (const pseudo of ["::before", "::after"]) {
        const c = getComputedStyle(g, pseudo); if (c.content !== "none") out.lines.push(!clear(c.backgroundColor) || c.backgroundImage !== "none");
      }
      return out;
    });
    eq(drawn.mats.length, 4, `${at}: your board and the three others' are there`);
    ok(drawn.mats.every((m) => !m.shade && !m.line && !m.border), `${at}: no board has a shade, an outline or a border (${JSON.stringify(drawn.mats)})`);
    ok(drawn.lines.length >= 2 && drawn.lines.every((l) => !l), `${at}: the line between a board's rows is not drawn at rest (${drawn.lines.length} looked at)`);
    {
      /* a place on the line that nothing lies over: in a lower window the hand's cards stand over its middle */
      const grip = page.locator("#cm-board .cm-stage-front .cm-zone-divider > .cm-board-grip").first();
      const g = await grip.evaluate((el) => {const r = el.getBoundingClientRect(), y = r.top + r.height / 2; for (let f = .95; f > 0; f -= .05) {const x = r.left + r.width * f; if (document.elementFromPoint(x, y) === el) return {x, y};} return null;});
      ok(g, `${at}: the row line can be reached by the pointer`);
      await page.mouse.move(g.x, g.y); await settle(150);
      const lit = await grip.evaluate((el) => el.matches(":hover") && !/rgba\(.*,\s*0\)|transparent/.test(getComputedStyle(el, "::before").backgroundColor));
      ok(lit, `${at}: with the pointer on it the row line is drawn, as the handle it is`);
      await page.mouse.move(p.W - 4, p.H - 4); await settle(150);
    }

    /* ---- 2. the others' boards, taller, up to the top ---- */
    const span = p.H * .88;
    /* a board's rows against its plate, in the board's own px: what the rows take, the room over the plate, the lowest card or count */
    const rows = await page.evaluate(() => [...document.querySelectorAll("#cm-board .cm-stage-rear")].map((rear) => {
      const grid = rear.querySelector(".cm-mat-grid"), plate = rear.querySelector(".cm-stage-seat-label").getBoundingClientRect();
      const low = Math.max(...[...grid.querySelectorAll(".cm-bcard, figcaption")].map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => r.bottom));
      return {need: grid.scrollHeight, room: grid.clientHeight, low, plate: plate.top};
    }));
    eq(rows.length, 3, `${at}: three other boards to measure`);
    ok(rows.every((r) => r.need <= r.room + .5 && r.low <= r.plate + .5), `${at}: every row of the others' boards, and their piles' counts, end over the name plate (${JSON.stringify(rows.map((r) => [r.need, r.room, Math.round(r.low), Math.round(r.plate)]))})`);
    if (height >= 900) for (const h of p.rearHeight) near(h / span, .19 * 1.4, .0005, `${at}: another player's board is 1.4 times the 19% of the resting length it was`);
    else {
      ok(p.rearHeight.every((h) => h / span > .19 * 1.4), `${at}: in a window this low another player's board is taller than 1.4 times what it was (${p.rearHeight.map((h) => (h / span).toFixed(3))})`);
      ok(rows.every((r) => r.need >= r.room - 1.5), `${at}: and no taller than its rows need at the smallest card (${JSON.stringify(rows.map((r) => [r.need, r.room]))})`);
    }
    near(p.top, (p.popup.t + p.popup.b) / 2 + 46, 1.1, `${at}: their far edge is under the action pop-up, 6 px below the tallest one (80 px, with its second line)`);
    ok(p.rears.length === 3 && p.rears.every((r) => r.l >= -.5 && r.t >= -.5 && r.r <= p.W + .5 && r.b <= p.H + .5), `${at}: all three are wholly on the stage (${JSON.stringify(p.rears.map((r) => [Math.round(r.l), Math.round(r.t), Math.round(r.r), Math.round(r.b)]))})`);

    /* ---- 3. the action pop-up over the stream ---- */
    ok(p.popup && p.popup.h > 0, `${at}: the action pop-up is shown`);
    ok(p.popup.t >= 10 && p.popup.b < p.top, `${at}: it is under the ribbon and over the others' boards (${p.popup.t.toFixed(1)} to ${p.popup.b.toFixed(1)}, their far edge at ${p.top.toFixed(1)})`);
    near((p.popup.t + p.popup.b) / 2 + (p.vh - p.H), p.vh * .15, 1, `${at}: its middle is 15% down the window`);
    near((p.popup.l + p.popup.r) / 2, p.W / 2, 1, `${at}: and in the middle from left to right`);
    const under = await page.evaluate(() => {
      const pop = document.querySelector("#cm-board .cm-stage-region > .cm-stage-actions").getBoundingClientRect(), hit = [];
      for (const el of document.querySelectorAll("#cm-board .cm-stage-rear .cm-bcard[data-card], #cm-board .cm-stage-front .cm-bcard[data-card], #cm-board .cm-stage-rear .cm-seat-header, #cm-board .cm-stage-seat-label")) {
        const r = el.getBoundingClientRect(); if (r.width && r.height && r.left < pop.right - .5 && pop.left < r.right - .5 && r.top < pop.bottom - .5 && pop.top < r.bottom - .5) hit.push(el.dataset.card || el.className);
      }
      return hit;
    });
    eq(under, [], `${at}: it is over no card and no name plate`);
    /* A pop-up with a second line is 80 px tall ("Yield this turn" over its note). It keeps its middle, and the others' boards begin
       under it, so it is over no card and no name plate. */
    const tall = await page.evaluate(() => {
      const el = document.querySelector("#cm-board .cm-stage-region > .cm-stage-actions"), R = document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect();
      el.style.minHeight = "80px"; const pop = el.getBoundingClientRect(), cards = [], plates = [];
      const over = (r) => r.width && r.height && r.left < pop.right - .5 && pop.left < r.right - .5 ? Math.min(r.bottom, pop.bottom) - Math.max(r.top, pop.top) : 0;
      for (const c of document.querySelectorAll("#cm-board .cm-stage-front .cm-bcard[data-card], #cm-board .cm-stage-rear .cm-bcard[data-card]")) if (over(c.getBoundingClientRect()) > .5) cards.push(c.dataset.card);
      for (const c of document.querySelectorAll("#cm-board .cm-stage-seat-label")) plates.push(Math.max(0, over(c.getBoundingClientRect())));
      el.style.removeProperty("min-height");
      return {h: pop.height, mid: (pop.top + pop.bottom) / 2 - R.top, cards, plates: Math.max(0, ...plates)};
    });
    near(tall.h, 80, .6, `${at}: (a pop-up with a second line, 80 px tall)`);
    near(tall.mid, (p.popup.t + p.popup.b) / 2, .6, `${at}: with a second line its middle is where it was`);
    eq(tall.cards, [], `${at}: and it is over no card, yours or theirs`);
    ok(tall.plates === 0, `${at}: and over no name plate (${tall.plates.toFixed(1)})`);

    /* ---- 4. the turn box over no board ---- */
    ok(p.caption && p.caption.h > 0, `${at}: the turn box is shown`);
    const edge = await firstEdge(page, Math.min(p.caption.b, p.rears[0].b));
    ok(edge >= p.caption.r, `${at}: the first board's left edge is to the right of the turn box at the box's foot (${edge.toFixed(1)} against ${p.caption.r.toFixed(1)})`);
    ok(p.rearX > 22.5 || p.caption.b <= p.top, `${at}: (the row begins farther in than the plane's own margin, or under the turn box: ${p.rearX.toFixed(1)}; the box ends at ${p.caption.b.toFixed(1)}, they begin at ${p.top.toFixed(1)})`);
    const cards100 = await rearCards(page);
    ok(cards100.boards === 3 && cards100.cards > 0 && !cards100.off.length && !cards100.covered.length, `${at}: every card of the others' boards is on the screen and reachable (${JSON.stringify(cards100)})`);

    /* ---- 4b. an open drawer hides no board of theirs ---- */
    for (const [side, action, sel] of [["Actions", "board-stage-rail", ".cm-stage-rail"], ["Stack", "board-stage-side", ".cm-stage-side"]]) {
      await page.locator(`#cm-board .cm-stage-handle[data-action="${action}"]`).click(); await settle(600);
      const d = await page.evaluate(([action, sel]) => {
        const R = document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect(), box = (el) => {if (!el) return null; const b = el.getBoundingClientRect(); return {l: b.left - R.left, t: b.top - R.top, r: b.right - R.left, b: b.bottom - R.top, w: b.width};};
        const tab = document.querySelector(`#cm-board .cm-stage-handle[data-action="${action}"]`);
        return {open: tab.getAttribute("aria-expanded"), tab: box(tab), drawer: box(document.querySelector(`#cm-board > ${sel}.is-open`))};
      }, [action, sel]);
      ok(d.open === "true" && d.drawer && d.drawer.w > 100, `${at}: the ${side} drawer is open (${JSON.stringify(d.drawer)})`);
      const q = await places(page), c = await rearCards(page);
      ok(c.boards === 3 && c.cards === cards100.cards && !c.off.length && !c.covered.length, `${at}, ${side} open: every card of the others' boards is on the screen and reachable (${JSON.stringify(c)})`);
      if (side === "Actions") {
        const foot = Math.min(Math.max(d.tab.b, q.caption.b), q.rears[0].b), edge = await firstEdge(page, foot), reach = Math.max(d.drawer.r, d.tab.r, q.caption.r);
        ok(edge >= reach, `${at}, Actions open: the first board begins to the right of the drawer, its tab and the turn box (${edge.toFixed(1)} against ${reach.toFixed(1)})`);
        ok(q.rearX > p.rearX + 50, `${at}, Actions open: (the row has given way: it begins at ${q.rearX.toFixed(0)}, from ${p.rearX.toFixed(0)})`);
      } else {
        const foot = Math.min(d.tab.b, q.rears[2].b), edge = await lastEdge(page, foot), reach = Math.min(d.drawer.l, d.tab.l);
        ok(edge <= reach, `${at}, Stack open: the last board ends to the left of the drawer and its tab (${edge.toFixed(1)} against ${reach.toFixed(1)})`);
        ok(q.rowRight < p.rowRight - 50, `${at}, Stack open: (the row has given way: it ends ${q.rowRight.toFixed(0)} from the middle, from ${p.rowRight.toFixed(0)})`);
      }
      near(q.nearLeft, p.nearLeft, .6, `${at}, ${side} open: your own board has not moved: its near left corner`);
      near(q.nearRight, p.nearRight, .6, `${at}, ${side} open: its near right corner`);
      near(q.foot, p.foot, .6, `${at}, ${side} open: its near edge`);
      near(q.top, p.top, .6, `${at}, ${side} open: and the others' far edge is where it was`);
      await page.locator(`#cm-board .cm-stage-handle[data-action="${action}"]`).click(); await settle(600);
    }
    {
      const q = await places(page);
      near(q.rearX, p.rearX, .6, `${at}: with both drawers shut the row begins where it did`);
      near(q.rowRight, p.rowRight, .6, `${at}: and ends where it did`);
    }

    /* ---- 5. the slider ---- */
    await camera(page);
    eq(await slider(page).evaluate((el) => [el.min, el.max, el.value, el.getAttribute("aria-label"), `${el.closest("label").querySelector("span:not([aria-hidden])").textContent} ${el.closest("label").querySelector("output").textContent}`]), ["70", "200", "100", "Playable area", "Playable area 100%"], `${at}: Camera has the Playable area slider, 70 to 200, at 100%`);
    eq([p.area, await kept(page)], [100, null], `${at}: the play area is today's and nothing is kept for it`);
    const floor = 26;
    for (const [v, mu] of [[130, 1 / 3], [115, 2 / 3]]) {
      await setArea(page, settle, v);
      const q = await places(page);
      eq([q.area, await kept(page)], [v, String(v)], `${at}: at ${v} the stage lays the boards for ${v}, and it is kept`);
      near(q.nearLeft, p.nearLeft * mu, 1, `${at}: at ${v} the land left of your board's near corner is ${mu === 1 / 3 ? "a third" : "two thirds"} of today's`);
      near(q.nearRight, p.nearRight * mu, 1, `${at}: at ${v} the land right of it too`);
      /* ...unless the Stack drawer's tab, at the top right of the stage, is in the way first: the row stops 10 px short of it, at the tab's foot */
      if (Math.abs(q.farRight - p.farRight * mu) <= 1) near(q.farRight, p.farRight * mu, 1, `${at}: at ${v} the land beside the others' far corner too`);
      else {
        const tab = await page.evaluate(() => {const R = document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect(), b = document.querySelector("#cm-board .cm-stage-handle.cm-stage-right").getBoundingClientRect(); return {l: b.left - R.left, b: b.bottom - R.top};});
        ok(q.farRight > p.farRight * mu, `${at}: at ${v} the land beside the others' far corner is more than ${mu === 1 / 3 ? "a third" : "two thirds"} of today's only because the Stack tab is there (${q.farRight.toFixed(1)} against ${(p.farRight * mu).toFixed(1)})`);
        near(await lastEdge(page, tab.b + 6), tab.l - 10, 1, `${at}: at ${v} the row ends 10 px short of the Stack tab, at the tab's foot`);
      }
      near(q.foot, Math.max(Math.min(p.foot, floor), p.foot * mu), 1, `${at}: at ${v} the land under your board too, never under its floor of ${floor} px`);
      near(q.top, p.top, 1, `${at}: at ${v} their far edge keeps its place under the pop-up`);
      ok(q.nearWidth > p.nearWidth && q.rears.every((r) => r.l >= -.5 && r.t >= -.5 && r.r <= q.W + .5 && r.b <= q.H + .5) && q.front.l >= -.5 && q.front.r <= q.W + .5 && q.front.b <= q.H + .5,
        `${at}: at ${v} your board is wider on the screen (${q.nearWidth.toFixed(0)} from ${p.nearWidth.toFixed(0)}) and every board is on the stage`);
      near(q.popup.t, p.popup.t, .6, `${at}: at ${v} the pop-up is where it was`);
      const c = await rearCards(page);
      ok(c.boards === 3 && !c.off.length && !c.covered.length, `${at}: at ${v} every card of the others' boards is on the screen and reachable (${JSON.stringify(c)})`);
    }
    await setArea(page, settle, 70);
    {
      const q = await places(page);
      eq([q.area, await kept(page)], [70, "70"], `${at}: at 70 the stage lays the boards for 70, and it is kept`);
      near(q.frontWidth / p.frontWidth, .7, .0005, `${at}: at 70 your board is 70% as wide`);
      near(q.nearWidth / p.nearWidth, .7, .002, `${at}: and 70% as wide on the screen at its near edge`);
      near((q.nearLeft + q.nearWidth / 2), q.W / 2, .6, `${at}: about the middle of the stage`);
      near(q.rowRight / p.rowRight, .7, .002, `${at}: the others' row ends 70% as far from the middle`);
      near(q.top, p.top, .6, `${at}: and nothing else has moved: their far edge`);
      near(q.foot, p.foot, .6, `${at}: your near edge`);
      /* In a window 720 high a narrower board's name plate wraps to a second line, and the boards are that much taller for their rows. */
      if (height >= 900) near(q.streamScreen, p.streamScreen, .6, `${at}: the stream`);
      else ok(q.streamScreen >= p.streamScreen - .6 && q.streamScreen <= p.streamScreen + 20, `${at}: the stream, but for a name plate's second line (${q.streamScreen.toFixed(1)} against ${p.streamScreen.toFixed(1)})`);
      const fit = await page.evaluate(() => [...document.querySelectorAll("#cm-board .cm-stage-rear .cm-mat-grid")].map((g) => [g.scrollHeight, g.clientHeight]));
      ok(fit.length === 3 && fit.every(([need, room]) => need <= room + .5), `${at}: at 70 every row of theirs ends over the name plate still (${JSON.stringify(fit)})`);
      const c = await rearCards(page);
      ok(c.boards === 3 && !c.off.length && !c.covered.length, `${at}: at 70 every card of the others' boards is on the screen and reachable (${JSON.stringify(c)})`);
    }
    await reload();
    {
      const q = await places(page);
      eq([q.area, await kept(page)], [70, "70"], `${at}: a reload honors the kept play area`);
      await camera(page);
      eq(await slider(page).inputValue(), "70", `${at}: and the slider reads it`);
      await page.locator("#cm-board [data-action=board-camera-reset]").click(); await settle();
      const r = await places(page);
      eq([r.area, await kept(page)], [100, null], `${at}: Camera's Reset puts the play area back to today's and forgets the kept one`);
      near(r.nearLeft, p.nearLeft, .6, `${at}: your board where it was`);
      /* The Table length slider stays where it is put, and the table is longer by that share of its resting length. The plane is longer at its far end
         on a landscape now (ROB-700), and what a point of the slider adds is the stage's own unit (`reachUnit`): read by another length, the slider
         sprang back a little from where it was put and a Ctrl drag grew the table by less than the pointer crossed. */
      await camera(page);
      const length = () => page.locator("#cm-board [data-stage-length]"), most = Number(await length().getAttribute("max")), v = 100 + Math.round((most - 100) / 2);
      ok(most > 100, `${at}: the table can be drawn longer than it rests (${most}%)`);
      await length().evaluate((el, v) => {el.value = String(v); el.dispatchEvent(new Event("input", {bubbles: true})); el.dispatchEvent(new Event("change", {bubbles: true}));}, v);
      await settle();
      const long = await page.evaluate(() => CrankStage.diagnostics().length);
      eq(await length().inputValue(), String(v), `${at}: the Table length slider stays at the ${v}% it was put at`);
      near(long.reach, (v - 100) / 100 * long.base, .5, `${at}: and the table is longer by that share of its resting length`);
      await page.locator("#cm-board [data-action=board-camera-reset]").click(); await settle();
      near((await places(page)).nearLeft, p.nearLeft, .6, `${at}: Camera's Reset puts the length back, your board where it was`);
    }

    /* ---- 6. Maximize in 3D ---- */
    await setArea(page, settle, 85);
    const own = await places(page);
    await page.locator("#cm-board [data-action=board-table-menu]").click();
    await page.locator('#cm-table-menu [data-action="board-max"]').click();
    await page.waitForFunction(() => !!document.fullscreenElement && document.getElementById("cm-board").hasAttribute("data-max"), null, {timeout: 15000});
    await settle(700);
    {
      const q = await places(page);
      eq([q.vw, q.vh], [width, height], `${at}, Max: the browser is full screen, the size the window was`);
      eq([q.area, await kept(page)], [200, "85"], `${at}, Max: the play area is the largest, and the slider's own 85 is still what is kept`);
      await camera(page);
      ok(await page.locator("#cm-board .cm-stage-camera [data-stage-camera=zoom]").isVisible(), `${at}, Max: Camera opens`);
      eq(await slider(page).count(), 0, `${at}, Max: and it does not offer the slider`);
      await shut(page);
      eq(q.rears.length, 3, `${at}, Max: all three of the other players' boards are drawn`);
      ok(q.rears.every((r) => r.w > 40 && r.h > 20 && r.l >= -.5 && r.t >= -.5 && r.r <= q.vw + .5 && r.b <= q.vh + .5), `${at}, Max: each wholly on the screen (${JSON.stringify(q.rears.map((r) => [Math.round(r.l), Math.round(r.t), Math.round(r.r), Math.round(r.b)]))})`);
      const c = await rearCards(page);
      ok(c.boards === 3 && c.cards === cards100.cards && !c.off.length && !c.covered.length, `${at}, Max: every card of theirs is on the screen and reachable (${JSON.stringify(c)})`);
      ok(q.nearWidth > own.nearWidth && q.front.h > own.front.h && q.rears[0].w > own.rears[0].w && q.rears[0].h >= 100, `${at}, Max: your board is wider and deeper than at the slider's own 85 (${q.nearWidth.toFixed(0)} from ${own.nearWidth.toFixed(0)}; ${q.front.h.toFixed(0)} from ${own.front.h.toFixed(0)}), and theirs are wider and at least 100 px tall (${q.rears[0].w.toFixed(0)} from ${own.rears[0].w.toFixed(0)}; ${q.rears[0].h.toFixed(0)})`);
      const edge = await firstEdge(page, Math.min(q.caption.b, q.rears[0].b));
      ok(edge >= q.caption.r || q.caption.b <= q.top, `${at}, Max: the turn box is over no board (${edge.toFixed(1)} against ${q.caption.r.toFixed(1)})`);
      ok(q.popup.b < q.top, `${at}, Max: the pop-up is over no board (it ends at ${q.popup.b.toFixed(1)}, theirs begin at ${q.top.toFixed(1)})`);
      near((q.popup.t + q.popup.b) / 2 + (q.vh - q.H), q.vh * .15, 1, `${at}, Max: and 15% down the window`);
    }
    await page.locator("#cm-board [data-action=board-table-menu]").click();
    await page.locator('#cm-table-menu [data-action="board-max"]').click();
    await page.waitForFunction(() => !document.fullscreenElement && !document.getElementById("cm-board").hasAttribute("data-max"), null, {timeout: 15000});
    await settle(700);
    {
      const q = await places(page);
      eq([q.area, await kept(page)], [85, "85"], `${at}, Restore: the play area is the slider's own again`);
      near(q.nearLeft, own.nearLeft, .6, `${at}, Restore: your board where it was`);
      await camera(page);
      eq(await slider(page).inputValue(), "85", `${at}, Restore: and the slider is offered again, at 85`);
    }
    ok(!errors.length, `${at}: no page error (${errors.join(" | ")})`);
    await context.close();
  }

  /* ---- 7. Focus has no play area: its boards are flat, with no land around them to give way ---- */
  {
    const {page, context, errors} = await board({width: 1600, height: 900, view: "focus", keep: {[KEY]: "130"}});
    await page.getByRole("button", {name: "Camera ▾"}).click();
    ok(await page.getByRole("slider", {name: "Battlefield zoom", exact: true}).isVisible(), "Focus: Camera opens, with its Zoom");
    eq(await slider(page).count(), 0, "Focus: Camera offers no Playable area slider, whatever is kept");
    ok(!errors.length, `Focus: no page error (${errors.join(" | ")})`);
    await context.close();
  }

  /* ---- 8. the page is rendered again under the open board: the landscape stays, and so does the fit to the window ----
     Choosing a theme renders the page. The table page is left and shown again at once, its board still standing; leaving takes the stage and the watch of
     the board's size away, and with nothing new to draw they were not put back: no landscape (the mats drawn over nothing), the action pop-up out of its place, no fit when the window changed, until the game next said something. */
  {
    const {page, context, errors, settle} = await board({width: 1440, height: 900});
    const state = () => page.evaluate(() => {
      const r = document.querySelector("#cm-board .cm-stage-region");
      return {land: r.dataset.land || null, mat: getComputedStyle(r.querySelector(".cm-stage-front .cm-mat")).backgroundColor, theme: document.documentElement.dataset.theme || "", skin: document.documentElement.className};
    });
    const was = await state(), before = await places(page);
    /* Read as the choice returns: the page under the board is being rendered, the old stage is gone and the new one is not up yet. The boards are still
       laid out for the landscape, and the stage's place still says it is one, so nothing is styled as if it were not meanwhile. */
    await openSettings(page, "appearance");
    await page.locator("#cm-set-skin-chalk-coal").click();
    const said = await page.evaluate(async () => {
      await __areaAct("settings-save");
      const r = document.querySelector("#cm-board .cm-stage-region"), popup = r.querySelector(":scope > .cm-stage-actions").getBoundingClientRect();
      return {said: document.body.textContent.includes("Settings saved.") && document.documentElement.dataset.palette === "chalk-coal", land: r.dataset.land || null, popupTop: popup.top - r.getBoundingClientRect().top};
    });
    await settle(600);
    const mounted = await page.evaluate(() => ({place: !!CrankStage.diagnostics().place, engine: !!document.querySelector("#cm-board [data-engine=babylon][data-renderer=webgl]")}));
    eq(mounted, {place: true, engine: true}, "the page rendered again: a stage is up under the board again");
    const now = await state(), after = await places(page);
    ok(said.said, "a theme is chosen with the board open, and the page says so");
    ok(was.land && said.land === was.land, `as the choice returns the stage's place is still the landscape it was (${was.land}, then ${said.land})`);
    near(said.popupTop, before.popup.t, .6, "and the action pop-up has not moved");
    ok(now.land === was.land, `and it stays (${now.land})`);
    eq(now.mat, was.mat, "its mats are still not drawn");
    near(after.popup.t, before.popup.t, .6, "the action pop-up is where it was");
    ok(after.popup.b < after.top, `and not over the other players' boards (${after.popup.b} above ${after.top})`);
    near(after.top, before.top, .6, "the other players' boards are where they were");
    near(after.nearLeft, before.nearLeft, .6, "and so is yours");
    /* The board made lower with the window as it is (so nothing but the watch of the board's own size can know): it is laid out again in the room it has. */
    await page.evaluate(() => {const b = document.getElementById("cm-board"); b.style.height = `${b.getBoundingClientRect().height - 160}px`; b.style.flex = "none";});
    await settle(600);
    const low = await places(page);
    ok(low.H < before.H - 100, `the board is made 160px lower, the window as it was (the stage ${before.H} high, then ${low.H})`);
    ok(low.foot >= -.5 && low.front.b <= low.H + .5, `and your board is laid out again inside it (its near edge ${low.foot.toFixed(1)}px above the stage's foot)`);
    await page.evaluate(() => {const b = document.getElementById("cm-board"); b.style.height = ""; b.style.flex = "";});
    await settle(400);
    await page.setViewportSize({width: 1280, height: 800});
    await settle(600);
    const small = await places(page);
    ok(small.W < before.W - 100 && small.frontWidth < before.frontWidth - 50 && small.nearRight >= 0 && small.nearLeft >= 0, `the window made smaller, the board still fits itself to it (${before.frontWidth} wide at ${before.W}, ${small.frontWidth} at ${small.W})`);
    ok(!errors.length, `the page rendered again: no page error (${errors.join(" | ")})`);
    await context.close();
  }
  /* ---- 9. the page is really rendered again under the open board ----
     Since ROB-724 a setting saved at a table no longer renders the page (crankmagic-settings-window.js, save), so section 8's theme leaves the stage and
     the watch where they were. The page is still rendered under a live board when the library moves: Undo, and the account's sync as the window is
     come back to (crankmagic-account.js, bringIn). Here the saved theme is undone, and the first two checks hold that the render happened. */
  {
    const {page, context, errors, settle} = await board({width: 1440, height: 900});
    await openSettings(page, "appearance");
    await page.locator("#cm-set-skin-chalk-coal").click();
    await page.evaluate(() => __areaAct("settings-save"));
    await settle(600);
    const before = await places(page);
    const between = await page.evaluate(async () => {
      const r = document.querySelector("#cm-board .cm-stage-region"), popup = () => r.querySelector(":scope > .cm-stage-actions").getBoundingClientRect().top - r.getBoundingClientRect().top;
      const was = {land: r.dataset.land || null, popupTop: popup()};
      globalThis.__areaCanvas = r.querySelector(":scope > canvas");
      let rendered = 0; document.addEventListener("cm-rendered", () => {rendered += 1;});
      await __areaAct("undo");
      /* Read as the render returns: the old stage is gone, the new one is not up yet. */
      return {was, rendered, stageGone: !!__areaCanvas && !__areaCanvas.isConnected, same: r.isConnected, land: r.dataset.land || null, popupTop: popup()};
    });
    ok(between.rendered >= 1 && between.same, `the page is rendered again under the open board, the board still standing (${between.rendered} times)`);
    ok(between.stageGone, "and its stage is taken away");
    ok(between.was.land && between.land === between.was.land, `between two stages the place is still the landscape it was (${between.was.land}, then ${between.land})`);
    near(between.popupTop, between.was.popupTop, .6, "between two stages the action pop-up has not moved");
    await settle(600);
    const again = await page.evaluate(() => {const c = document.querySelector("#cm-board .cm-stage-region[data-renderer=webgl] > canvas"); return {place: !!CrankStage.diagnostics()?.place, fresh: !!c && c !== __areaCanvas};});
    eq(again, {place: true, fresh: true}, "a new stage is up under the board, with nothing new said by the game");
    const after = await places(page);
    near(after.top, before.top, .6, "after the render the other players' boards are where they were");
    await page.evaluate(() => {const b = document.getElementById("cm-board"); b.style.height = `${b.getBoundingClientRect().height - 160}px`; b.style.flex = "none";});
    await settle(600);
    const low = await places(page);
    ok(low.H < before.H - 100 && low.foot >= -.5 && low.front.b <= low.H + .5, `after the render a board made 160px lower is laid out again inside it (its near edge ${low.foot.toFixed(1)}px above the stage's foot)`);
    ok(!errors.length, `rendered again by an undo: no page error (${errors.join(" | ")})`);
    await context.close();
  }
} finally {
  await close();
}
console.log(`board-play-area: ${checks} checks passed`);
