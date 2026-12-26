/* BOARD SHOTS: a screenshot and the measurements of the Play board, on a recorded mid-game view with real card pictures.
   For UI work on the board (ROB-671): the picture goes to Rob at each iteration, the numbers into the PR.

     node tools/board-shots.mjs --out <dir> [--name <file stem>] [--view focus|full] [--size 1920x1080]
                                [--index 30] [--tilt <0-90>] [--css <file>] [--drawers]
                                [--background <id>] [--chrome] [--still] [--motion] [--at <seconds>] [--perf [--drag]] [--frames n --span ms]

   --out    where the .png and .json go: a folder outside the repository (nothing here ignores a folder of shots)
   --size   the window; 390x844 and the like draw the phone board, whatever --view says

   --view   the board's view kept on the device (focus, or full for 3D)
   --index  which view of docs/reference/replit-sample-views.json is shown (30 is a busy battlefield, 5 an early turn)
   --tilt   Camera's Tilt, as its slider reads it (kept under every tilt key the board has had, so it applies)
   --css    a stylesheet injected after the board is drawn: a trial of a look before it is written into the app
   --drawers leaves the Actions and Stack drawers as they open; without it both are shut
   --background the 3D background kept on the device: a room's id, or a landscape's (meadow; ROB-681). With none kept the
             board opens on the landscape (ROB-682). Kept as a choice made since the landscape was the default: the
             mark of the one-time switch is kept beside it (ROB-698). A browser from before it, whose room the board
             forgets, is --keep cm-stage-background=<room id> with no --background
   --still   a landscape as its still, the picture a machine without a graphics card lays under the boards (ROB-682),
             on either browser
   --chrome  the installed Google Chrome with the graphics card switched on. Playwright's own browser draws without one
             (in software), where a landscape is 3 frames a second and its speed means nothing. Without --chrome a
             landscape is drawn through the suites' key (cm-stage-land-draw), slowly
   --motion  leaves motion on (the default asks for reduced motion, so a landscape stands still)
   --at      the moment of a landscape's motion the still is taken at, in seconds (2.2)
   --perf    with --chrome and --motion: the time between frames over 300 frames, twice, and the engine's own timers,
             into <name>-perf.json. Run it with nothing else drawing on the machine
   --drag    with --perf: the bare ground is dragged up and down through the timed frames (a drag there is the Tilt), so
             the camera moves at every one of them: what a still, or a room's table, costs to move in this browser
   --frames  that many stills of a landscape's motion over --span milliseconds (4000), into <name>-frames/
   --resolution  the Graphics resolution kept on the device, 50 to 200 (percent of the screen's pixels; unset, the default)
   --keep   key=value, as often as wanted: kept on the device before the board loads (ROB-697: a mat's kept rectangle,
            cm-board-mat-rect-v1={"x":-500,"y":0,"w":1000,"h":560,"c":700})
   --press  a selector, as often as wanted: each is clicked in turn once the board is drawn, before the picture
            (ROB-697, Max: [data-action=board-table-menu] then [data-action=board-max])

   The card pictures come from the network as they do in the app, so `pictures` can differ from run to run. Nothing here
   is a test: it asserts nothing. A machine without Playwright is an error here, not a skip. */
import {readFileSync, writeFileSync, mkdirSync, existsSync} from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {openBrowser, findPlaywright, serveRepo, WEB_HOST, ROOT} from "../tests/uat/browser-runner.mjs";

const args = process.argv.slice(2), opt = (name, fallback = "") => {const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] ?? fallback;};
const OUT = opt("out") && path.resolve(opt("out")), VIEW = opt("view", "focus"), INDEX = Number(opt("index", "30")), TILT = opt("tilt"), CSS = opt("css");
const all = (name) => args.flatMap((a, i) => (a === `--${name}` && args[i + 1] !== undefined ? [args[i + 1]] : []));
const KEEP = all("keep").map((kv) => {const i = kv.indexOf("="); return [kv.slice(0, i), kv.slice(i + 1)];}), PRESS = all("press");
const [W, H] = opt("size", "1920x1080").split("x").map(Number), NAME = opt("name", `${VIEW}-${W}x${H}`), DRAWERS = args.includes("--drawers");
const BACKGROUND = opt("background"), CHROME = args.includes("--chrome"), STILL = args.includes("--still"), DRAG = args.includes("--drag"), MOTION = args.includes("--motion"), PERF = args.includes("--perf"), AT = Number(opt("at", "2.2")), FRAMES = Number(opt("frames", "0")), SPAN = Number(opt("span", "4000")), RESOLUTION = opt("resolution");
if (!OUT || !["focus", "full"].includes(VIEW) || !W || !H) {console.error("usage: node tools/board-shots.mjs --out <dir> [--view focus|full] [--size WxH] [--index n] [--tilt n] [--css file] [--background id] [--chrome] [--motion] [--perf]"); process.exit(2);}
if (CSS && !existsSync(CSS)) {console.error(`no such stylesheet: ${CSS}`); process.exit(2);}
mkdirSync(OUT, {recursive: true});

process.env.BOARD_SHOTS_REQUIRED = "1";
/* --chrome: the installed Chrome, headless, on the graphics card (ANGLE over Direct3D 11 on Windows). */
async function openChrome() {
  const entry = findPlaywright(); if (!entry) {console.error("board-shots: Playwright is not installed"); process.exit(1);}
  const mod = await import(path.isAbsolute(entry) ? pathToFileURL(entry).href : entry), pw = mod.chromium ? mod : mod.default, {server, base} = await serveRepo();
  const browser = await pw.chromium.launch({headless: true, channel: "chrome", args: [`--host-resolver-rules=MAP ${WEB_HOST} 127.0.0.1`, "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"]});
  return {browser, base, close: async () => {await browser.close(); server.close();}};
}
const {browser, base, close} = CHROME ? await openChrome() : await openBrowser({name: "board-shots", flag: "BOARD_SHOTS_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[INDEX];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table = {tableId: "boardshots01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};

const context = await browser.newContext({viewport: {width: W, height: H}, ...(MOTION ? {} : {reducedMotion: "reduce"}), serviceWorkers: "block"});
await context.addInitScript(([view, tilt, background, draw, resolution, keep]) => {
  localStorage.setItem("cm-board-view", view); localStorage.setItem("crankmagic-audio-muted", "true");
  for (const [k, v] of keep) localStorage.setItem(k, v);
  if (tilt) localStorage.setItem("cm-board-tilt-v5", tilt);
  if (background) {localStorage.setItem("cm-stage-background", background); localStorage.setItem("cm-stage-background-switched", "1");}
  if (draw) localStorage.setItem("cm-stage-land-draw", draw);
  if (resolution) localStorage.setItem("cm-stage-resolution", resolution);
}, [VIEW, TILT, BACKGROUND, STILL ? "still" : CHROME ? "" : "engine", RESOLUTION, KEEP]);
const page = await context.newPage();
page.on("pageerror", (e) => console.error("PAGE ERROR", e.message));
page.on("console", (m) => {if (m.type() === "error" && !/Failed to load resource|ERR_FAILED/.test(m.text())) console.error("CONSOLE", m.text().slice(0, 1500));});
await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "shots@example.com"}}));
await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
await page.route(/\/assets\/environments\/[^/?]+\.webm(\?.*)?$/, (r) => r.abort());
await page.routeWebSocket(/\/api\/tables\/boardshots01\/connect$/, (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
await page.goto(`${base}/index.html#table?id=boardshots01`);
await page.locator("#cm-board .cm-stage-top, #cm-board .cm-phone-rail").first().waitFor({timeout: 60000});   /* the desktop board's top bar, or the phone board's rail */
await page.waitForTimeout(1500);
if (!DRAWERS) await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();});
if (CSS) await page.addStyleTag({content: readFileSync(CSS, "utf8")});
await page.waitForTimeout(6000);   /* the card pictures, and the 3D table's first frames */
await page.evaluate(() => dispatchEvent(new Event("resize")));
await page.waitForTimeout(2500);
for (const sel of PRESS) {await page.locator(sel).first().click(); await page.waitForTimeout(700);}
/* A landscape: its speed first, with the motion running; then one moment held for the still. */
const landOn = await page.evaluate(() => !!globalThis.CrankStage?.diagnostics?.().land);
/* --perf with a room chosen times the page's own frames beside it: a room draws its table only when something changes. */
if (PERF) {
  if (landOn) await page.evaluate(() => globalThis.CrankStage.landMeasure());
  const run = () => page.evaluate((n) => new Promise((resolve) => {
    const gaps = []; let last = 0;
    const step = (now) => {if (last) gaps.push(now - last); last = now; if (gaps.length < n) requestAnimationFrame(step); else {
      const sorted = [...gaps].sort((a, b) => a - b), at = (k) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))] * 10) / 10, d = globalThis.CrankStage.diagnostics();
      resolve({frames: n, fps: Math.round(10000 / (gaps.reduce((a, b) => a + b, 0) / n)) / 10, median: at(.5), p95: at(.95), p99: at(.99), worst: at(1), over25ms: gaps.filter((g) => g > 25).length,
        ...(d.land ? {drawn: d.land.frames, looping: d.land.looping, gpuFrameMs: d.land.gpuFrameMs, engineFrameMs: d.land.engineFrameMs, drawCalls: d.land.drawCalls, triangles: d.land.triangles} : {room: d.backdrop?.id ?? null})});
    }};
    requestAnimationFrame(step);
  }), 300);
  /* --drag: hold the bare ground and move the pointer up and down while the frames are timed. */
  const dragged = async () => {
    const at = await page.evaluate(() => {const r = document.querySelector(".cm-stage-region").getBoundingClientRect();
      for (let y = r.top + 20; y < r.bottom - 20; y += 7) for (let x = r.left + 20; x < r.right - 20; x += 7) if (document.elementFromPoint(x, y)?.matches(".cm-stage-canvas, .cm-stage-region")) return {x, y};
      return null;});
    if (!at) throw new Error("board-shots: no bare ground to drag");
    await page.mouse.move(at.x, at.y); await page.mouse.down();
    let going = true, moves = 0; const timed = run().then((r) => {going = false; return r;});
    while (going) {await page.mouse.move(at.x, at.y + 40 * Math.sin(moves / 9)); moves++;}
    await page.mouse.up();
    return {...(await timed), dragged: moves};
  };
  const runs = DRAG ? [await dragged(), await dragged()] : [await run(), await run()], renderer = await page.evaluate(() => {const c = document.createElement("canvas"), gl = c.getContext("webgl2"), x = gl?.getExtension("WEBGL_debug_renderer_info"); return gl ? String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : null;});
  writeFileSync(path.join(OUT, `${NAME}-perf.json`), JSON.stringify({renderer, size: [W, H], runs}, null, 1));
  console.log("PERF", NAME, renderer, JSON.stringify(runs));
}
if (landOn) {await page.evaluate((t) => globalThis.CrankStage.landFrame(t), AT); await page.waitForTimeout(400);}
await page.screenshot({path: path.join(OUT, `${NAME}.png`)});
if (FRAMES && landOn) {
  const dir = path.join(OUT, `${NAME}-frames`); mkdirSync(dir, {recursive: true});
  for (let i = 0; i < FRAMES; i++) {await page.evaluate((t) => globalThis.CrankStage.landFrame(t), AT + SPAN * i / FRAMES / 1000); await page.screenshot({path: path.join(dir, `f${String(i).padStart(3, "0")}.jpg`), type: "jpeg", quality: 90});}
  console.log("frames", FRAMES, dir);
}
const measured = await page.evaluate(() => {
  const rect = (el) => {if (!el) return null; const b = el.getBoundingClientRect(); return {x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height)};};
  const layout = (el) => el ? [el.offsetWidth, el.offsetHeight] : null, font = (el) => el ? getComputedStyle(el).fontSize : null;
  const board = document.getElementById("cm-board"), front = document.querySelector(".cm-stage-big, .cm-stage-front, .cm-phone-battlefield"), mat = front?.querySelector(".cm-mat");
  const cards = [...(front?.querySelectorAll(".cm-board-cards .cm-bcard") || [])], upright = cards.find((c) => !c.classList.contains("is-tapped")), pile = front?.querySelector(".cm-board-pile .cm-bcard");
  const seen = (el) => {const s = getComputedStyle(el), b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 2 && b.height > 2;};
  const stage = globalThis.CrankStage?.diagnostics?.(), land = stage?.land;
  return {background: stage?.backdrop?.id ?? null, land: land ? {trees: land.trees, bushes: land.bushes, reeds: land.reeds, stones: land.stones, triangles: land.triangles, drawCalls: land.drawCalls, shadowMap: land.shadowMap, buildMs: land.buildMs, builds: land.builds, looping: land.looping} : null,
    software: stage?.graphics?.software ?? null, corners: [...document.querySelectorAll(".cm-stage-corner")].map((c) => rect(c)),
    view: board?.dataset.view, tilt: document.querySelector('[data-stage-camera="tilt"]')?.value ?? null, selected: rect(front),
    cards: cards.length, pictures: cards.filter((c) => c.querySelector("img")?.naturalWidth > 0).length,
    card: rect(upright), cardLayout: layout(upright), pile: rect(pile), pileLayout: layout(pile),
    battlefield: rect(front?.querySelector(".cm-board-field")), lands: rect(front?.querySelector(".cm-board-lands")), history: rect(front?.querySelector(".cm-board-band")),
    historyLine: font(front?.querySelector(".cm-board-band li")), historyHead: font(front?.querySelector(".cm-board-band h3")),
    /* the static words standing on the mats and the hand, as a person sees them: text with a letter in it, in the places such words stand.
       "Out of the game." is a seat's state, not a label, and is left out. ROB-674 empties this list. */
    words: [...board.querySelectorAll(".cm-mat-label, .cm-board-empty, .cm-board-group > h3, .cm-board-pile figcaption em, .cm-stage-hand-label, .cm-stage-hand-empty")]
      .filter(seen).map((el) => [...el.childNodes].filter((n) => n.nodeType === 3 || (!n.matches?.("button") && seen(n))).map((n) => n.textContent).join("").trim().replace(/\s+/g, " "))
      .filter((text) => /\p{L}/u.test(text) && text !== "Out of the game."),
    /* the game fits the window: how far the board's content runs past the board (tests/board-flat-views.mjs's measure) and the selected mat's past
       the mat; neither should be over 1. `page` is how much taller the document is than the window and whether a person can scroll it
       (html / body overflow-y: "hidden" or "clip" means they cannot). */
    scroll: {board: board ? board.scrollHeight - board.clientHeight : null, mat: mat ? mat.scrollHeight - mat.clientHeight : null,
      page: document.documentElement.scrollHeight - innerHeight, pageOverflow: `${getComputedStyle(document.documentElement).overflowY} / ${getComputedStyle(document.body).overflowY}`}};
});
writeFileSync(path.join(OUT, `${NAME}.json`), JSON.stringify(measured, null, 1));
console.log(NAME, JSON.stringify(measured));
await context.close();
await close();
