/* THE WHEEL'S ZOOM GLIDES (ROB-700; Rob, 2026-12-25: "can we make the scroll when zooming in and out with the scroll
   wheel smooth scroll?"). A turn of the wheel names a zoom and the board goes there over a few frames, in Focus and in
   3D. This suite holds, in a real browser:

     1. a turn of the wheel ends at the zoom it always gave (100% and a turn of 240 is 143%, kept on this device), and
        gets there through frames in between, each nearer than the last;
     2. at every one of those frames the place under the pointer is still under it;
     3. many fine steps, as a trackpad sends them, end where one turn of their sum ends: they add up to one place to
        reach and are not eased twice;
     4. a turn back while the board is still on its way ends where it began, exactly;
     5. Camera's Zoom slider, moved while the board glides, ends the glide: the slider's zoom is the zoom;
     6. with Reduce motion on there is no glide: the zoom is the whole of it before the wheel event has returned, the
        same zoom to the pixel, and the board never says it is gliding.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-zoom-glide.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT, firstRoom} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-zoom-glide", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "glide00001";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m} (${a} against ${b}, within ${tol})`);
/* What a turn of the wheel gives, as the board has always worked it out: the zoom times e to the turn over 667. */
const turned = (from, delta) => Math.max(10, Math.min(200, from * Math.exp(-delta * .0015)));

/* 3D is opened on a room: the camera over the landscape is tests/board-landscape.mjs, and a room's table draws in a
   browser without a graphics card at a speed a suite can wait for. */
async function board(mode, {width = 1440, height = 900, reduced = false} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: reduced ? "reduce" : "no-preference", serviceWorkers: "block"});
  /* Your board as the page draws it: Focus's large board, or 3D's front one. Named in the page for the frames' own reads. */
  await context.addInitScript((sel) => {globalThis.BOARD = sel;}, mode === "full" ? "#cm-board .cm-stage-front" : "#cm-board .cm-stage-big");
  await context.addInitScript(([m, room]) => {
    if (sessionStorage.getItem("glide-seeded")) return;
    sessionStorage.setItem("glide-seeded", "1");
    localStorage.setItem("cm-board-view", m); localStorage.setItem("crankmagic-audio-muted", "true");
    localStorage.setItem("cm-stage-background", room); localStorage.setItem("cm-stage-background-switched", "1");
  }, [mode, firstRoom()]);
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  await page.locator("#cm-board .cm-bcard").first().waitFor({timeout: 20000});
  await page.locator(mode === "full" ? "#cm-board .cm-stage-front" : "#cm-board .cm-stage-big").first().waitFor({timeout: 20000});
  if (mode === "full") await page.locator("[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 20000});
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();
    await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.waitForTimeout(400);
  return {page, context, errors};
}
/* A bare place the wheel zooms from: the browser's own hit there is the stage or a mat, not a card, a row that scrolls
   or anything that lies over the stage, and the stage can say which place of the table it is. */
const barePoint = (page) => page.evaluate(() => {
  const r = document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect(), want = {x: r.left + r.width * .42, y: r.top + r.height * .5};
  let best = null, d = Infinity;
  for (let y = r.top + 30; y < r.bottom - 30; y += 9) for (let x = r.left + 30; x < r.right - 30; x += 9) {
    const el = document.elementFromPoint(x, y);
    if (!el || !el.closest(".cm-stage-region") || el.closest(".cm-bcard, button, a, input, [role=button], [data-zone-scroll], .cm-stage-camera, .cm-stage-actions, .cm-stage-side, .cm-stage-rail, .cm-stage-fan, .cm-hand-tray, .cm-mat-handle")) continue;
    if (!CrankStage.pick(x, y)) continue;
    const k = (x - want.x) ** 2 + (y - want.y) ** 2; if (k < d) {d = k; best = {x, y};}
  }
  return best;
});
const frontWidth = (page) => page.evaluate(() => document.querySelector(BOARD).getBoundingClientRect().width);
const kept = (page) => page.evaluate(() => localStorage.getItem("cm-board-zoom-v2"));
const gliding = (page) => page.evaluate(() => "zoomGlide" in document.getElementById("cm-board").dataset);
/* Every frame from now: the board's width on the screen, whether it says it glides, and the place of the table under the pointer. */
const watch = (page, at) => page.evaluate(({x, y}) => {
  const host = document.getElementById("cm-board"), frames = globalThis.__frames = [];
  let on = true; globalThis.__unwatch = () => {on = false; return frames;};
  const tick = () => {
    if (!on) return;
    const p = CrankStage.pick(x, y);
    frames.push({w: document.querySelector(BOARD).getBoundingClientRect().width, glide: "zoomGlide" in host.dataset, at: p ? [p.world[0], p.world[2]] : null});
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, at);
const settled = async (page) => {
  await page.waitForFunction(() => globalThis.__frames?.some((f) => f.glide) && !("zoomGlide" in document.getElementById("cm-board").dataset), null, {timeout: 8000});
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate(() => globalThis.__unwatch());
};
const keptIs = (page, v) => page.waitForFunction((want) => localStorage.getItem("cm-board-zoom-v2") === want, v, {timeout: 3000}).then(() => true, () => false);

const ends = {};
try {
  for (const mode of ["focus", "full"]) {
    const name = mode === "full" ? "3D" : "Focus";
    /* ---------------- motion on: the glide ---------------- */
    {
      const {page, context, errors} = await board(mode);
      const at = await barePoint(page);
      ok(at, `${name}: a bare place on the stage the pointer reaches`);
      await page.mouse.move(at.x, at.y);
      const w0 = await frontWidth(page);
      ok(!(await gliding(page)), `${name}: at rest the board does not say it glides`);

      /* 1. one turn: the zoom it always gave, through frames in between */
      await watch(page, at);
      await page.mouse.wheel(0, -240);
      const frames = await settled(page), w1 = await frontWidth(page), want = String(Math.round(turned(100, -240)));
      eq(want, "143", "a turn of 240 from 100% is 143%, as it always was");
      ok(await keptIs(page, want), `${name}: one turn of the wheel ends at ${want}% and is kept on this device (kept ${await kept(page)})`);
      ok(w1 > w0 * 1.2, `${name}: and the board is that much larger on the screen (${w0} to ${w1})`);
      const moving = frames.filter((f) => f.glide), between = [...new Set(moving.map((f) => Math.round(f.w * 100) / 100))].filter((w) => w > w0 + .5 && w < w1 - .5);
      /* The glide goes by the clock and is over 260 ms after the turn: a 3D board drawn without a graphics card takes
         a tenth of a second or more over a frame and shows one or two on the way (never none: section 6), where Focus
         (and 3D on a graphics card) shows a dozen. */
      const slow = mode === "full" && await page.evaluate(() => !!CrankStage.diagnostics().graphics?.software), least = slow ? 1 : 3;
      ok(between.length >= least, `${name}: it gets there through frames in between (${between.length} sizes between ${Math.round(w0)} and ${Math.round(w1)}, at least ${least} wanted: ${between.slice(0, 8).join(", ")})`);
      ok(frames.every((f, i) => !i || f.w >= frames[i - 1].w - .01), `${name}: each frame is nearer than the last, none goes back`);
      ok(moving.length && moving[0].w < w1 - 1, `${name}: the first frame after the turn is not yet the whole of it (${moving[0]?.w} of ${w1})`);
      near(frames[frames.length - 1].w, w1, .01, `${name}: the last frame is where the board rests`);
      /* 2. the place under the pointer stays under it, at every frame */
      const first = frames.find((f) => f.at), worst = Math.max(...frames.filter((f) => f.at).map((f) => Math.hypot(f.at[0] - first.at[0], f.at[1] - first.at[1])));
      ok(first && worst < 1.5, `${name}: at every frame the place under the pointer is still under it (it moved ${worst.toFixed(3)}px of table at most)`);
      await page.waitForTimeout(350);
      near(await frontWidth(page), w1, .01, `${name}: and nothing moves after it has arrived`);
      ok(!(await gliding(page)), `${name}: arrived, the board no longer says it glides`);
      ends[mode] = {w0, w1};

      /* 4. a turn back while it is still on its way: where it began, exactly */
      await watch(page, at);
      await page.mouse.wheel(0, 240);
      await settled(page);
      ok(await keptIs(page, "100"), `${name}: a turn back ends at 100% again (kept ${await kept(page)})`);
      near(await frontWidth(page), w0, .01, `${name}: and the board is the size it began at`);
      await watch(page, at);
      await page.mouse.wheel(0, -240);
      /* The turn back is sent from the page at the first frame of the glide, so no slow frame can let it arrive first. */
      const midway = await page.evaluate(({x, y}) => new Promise((done) => {
        const host = document.getElementById("cm-board"), tick = () => {
          if (!("zoomGlide" in host.dataset)) {requestAnimationFrame(tick); return;}
          requestAnimationFrame(() => {
            const w = document.querySelector(BOARD).getBoundingClientRect().width;
            document.elementFromPoint(x, y).dispatchEvent(new WheelEvent("wheel", {deltaY: 240, clientX: x, clientY: y, bubbles: true, cancelable: true}));
            done(w);
          });
        };
        tick();
      }), at);
      await settled(page);
      ok(midway > w0 + .5 && midway < w1 - .5, `${name}: (the second turn came while the board was on its way: ${midway} between ${w0} and ${w1})`);
      near(await frontWidth(page), w0, .01, `${name}: turned back before it arrived, it ends where it began, exactly`);
      ok(await keptIs(page, "100"), `${name}: and 100% is what is kept`);

      /* 3. a trackpad's fine steps add up to one place */
      await watch(page, at);
      for (let i = 0; i < 30; i++) {await page.mouse.wheel(0, -8); await page.waitForTimeout(6);}
      await settled(page);
      ok(await keptIs(page, want), `${name}: thirty fine steps of 8 end where one turn of 240 ends, ${want}% (kept ${await kept(page)})`);
      near(await frontWidth(page), w1, .01, `${name}: at the same size on the screen`);

      /* 5. Camera's Zoom slider ends a glide */
      await page.getByRole("button", {name: "Camera", exact: false}).click();
      const slider = page.getByRole("slider", {name: "Table zoom", exact: true});
      eq(await slider.inputValue(), want, `${name}: Camera's Zoom slider reads ${want}`);
      await page.mouse.move(at.x, at.y);
      await watch(page, at);
      await page.mouse.wheel(0, 240);
      await page.waitForFunction(() => globalThis.__frames.filter((f) => f.glide).length >= 2, null, {timeout: 8000});
      await slider.evaluate((el) => {el.value = "120"; el.dispatchEvent(new Event("input", {bubbles: true})); el.dispatchEvent(new Event("change", {bubbles: true}));});
      await page.waitForTimeout(500);
      await page.evaluate(() => globalThis.__unwatch());
      ok(!(await gliding(page)), `${name}: the slider moved while the board glided: the glide is over`);
      eq([await slider.inputValue(), await kept(page)], ["120", "120"], `${name}: and the slider's zoom is the zoom, kept`);

      /* 6. it arrives on time however slowly the machine draws. Here a frame is drawn only every 320 ms: the first is on the way (never one jump), and the
         second, drawn after the glide's 260 ms are up, is the zoom the turn gave. Counted frame by frame it took three and more, and whatever read the zoom
         0.4 s after a turn (tests/board-3d-camera.mjs does) read one still on its way. */
      const wStart = await frontWidth(page), want2 = String(Math.round(turned(120, -240)));
      const drawn = await page.evaluate(({x, y}) => new Promise((done) => {
        const host = document.getElementById("cm-board"), real = globalThis.requestAnimationFrame, seen = [];
        globalThis.requestAnimationFrame = (cb) => setTimeout(() => {
          cb(performance.now());
          seen.push(document.querySelector(BOARD).getBoundingClientRect().width);
          if (!("zoomGlide" in host.dataset)) {globalThis.requestAnimationFrame = real; done(seen);}
        }, 320);
        document.elementFromPoint(x, y).dispatchEvent(new WheelEvent("wheel", {deltaY: -240, clientX: x, clientY: y, bubbles: true, cancelable: true}));
      }), at);
      const sizes = [...new Set(drawn.map((w) => Math.round(w * 100) / 100))].filter((w) => Math.abs(w - wStart) > .5);
      await page.waitForTimeout(350);
      const wEnd = await frontWidth(page);
      eq(sizes.length, 2, `${name}: a frame drawn only every 320 ms, a turn takes two: one on the way, then the zoom itself (sizes ${sizes.join(", ")} from ${wStart})`);
      ok(sizes[0] > wStart + .5 && sizes[0] < wEnd - .5, `${name}: the first of them is on the way (${sizes[0]} between ${wStart} and ${wEnd})`);
      near(sizes[1], wEnd, .01, `${name}: the second is where the board rests`);
      ok(await keptIs(page, want2), `${name}: at ${want2}%, the zoom the turn gave, kept (kept ${await kept(page)})`);
      eq(await slider.inputValue(), want2, `${name}: and Camera's slider reads it`);
      ok(!(await gliding(page)), `${name}: the board no longer says it glides`);
      ok(!errors.length, `${name}: no page error (${errors.join(" | ")})`);
      await context.close();
    }
    /* ---------------- Reduce motion: no glide ---------------- */
    {
      const {page, context, errors} = await board(mode, {reduced: true});
      const at = await barePoint(page);
      ok(at, `${name}, motion reduced: a bare place on the stage`);
      const w0 = await frontWidth(page);
      near(w0, ends[mode].w0, .01, `${name}, motion reduced: the board starts at the size it starts at with motion on`);
      /* The wheel event is sent from the page so that the board can be read before anything else runs. */
      const now = await page.evaluate(({x, y}) => {
        const host = document.getElementById("cm-board"), target = document.elementFromPoint(x, y);
        let flagged = false; const seen = new MutationObserver(() => {if ("zoomGlide" in host.dataset) flagged = true;}); seen.observe(host, {attributes: true});
        target.dispatchEvent(new WheelEvent("wheel", {deltaY: -240, clientX: x, clientY: y, bubbles: true, cancelable: true}));
        const w = document.querySelector(BOARD).getBoundingClientRect().width, said = "zoomGlide" in host.dataset;
        return new Promise((r) => setTimeout(() => {seen.disconnect(); r({w, said, flagged, later: document.querySelector(BOARD).getBoundingClientRect().width});}, 400));
      }, at);
      near(now.w, ends[mode].w1, .01, `${name}, motion reduced: the zoom is the whole of it before the wheel event has returned, the size the glide ends at`);
      near(now.later, now.w, .001, `${name}, motion reduced: and nothing moves after`);
      ok(!now.said && !now.flagged, `${name}, motion reduced: the board never says it glides`);
      ok(await keptIs(page, "143"), `${name}, motion reduced: 143% is kept (kept ${await kept(page)})`);
      ok(!errors.length, `${name}, motion reduced: no page error (${errors.join(" | ")})`);
      await context.close();
    }
  }
} finally {
  await close();
}
console.log(`board-zoom-glide: ${checks} checks passed`);
