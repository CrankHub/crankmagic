#!/usr/bin/env node
/* A LANDSCAPE'S STILL: THE PICTURE OF THE LAND A MACHINE WITHOUT A GRAPHICS CARD LAYS UNDER THE BOARDS (ROB-682).
 *
 *   node tools/land-still.mjs [--id meadow] [--scale .5] [--quality .82] [--assets <dir>] [--stage <file>]
 *
 * A landscape is drawn again at every frame by the 3D engine (crankmagic-stage-land.js): 60 frames a second on a
 * laptop's graphics chip, 3 where the browser draws in software. Those machines get this instead: one picture of the
 * same land from straight overhead, which the stage sets on the boards' plane as a page element, so it tilts, zooms
 * and pans with the camera and nothing in it moves (crankmagic-stage.js, the still).
 *
 * The picture is made by the land's own builder, so it is the same stream, wood and grass: the builder's land for a
 * 1920-wide plane, seen by a camera with no perspective straight above it, the wind at rest, the trees' shadows in it.
 * Three things are set for a picture that has to serve every window and every length of your side:
 *   - the plane is laid long (three times its resting length), so the bushes that stand past the foot of your side
 *     are past the foot of the picture too: nothing but grass is ever under a board;
 *   - the far wood starts PULL px farther back than the engine's, since the stage sets the picture by the plane's width
 *     and the stream's place, and in a narrower window the other players' boards reach farther back than in this one;
 *   - its four edges fade into one flat green, the mean of its open grass (`grass`), which is the color of the page
 *     behind it: where a low or zoomed-out camera sees past the picture, the land goes on as plain grass.
 * It is drawn at one pixel per plane pixel -- the builder's grass keeps its blades and flowers only that close -- and
 * kept at --scale of that (half: 1960x1550).
 *
 * Written to assets/land/<id>-still.webp, a folder of its own: tools/stage-backdrops.mjs deletes every picture under
 * assets/environments/ that it did not make. Then the catalog between the land-stills:begin and land-stills:end
 * markers in crankmagic-stage.js is written again, the file named with a ?v= number that goes up by one whenever the
 * picture's bytes change: tests/asset-versions.mjs holds every .webp the app names to that rule, so after a new
 * picture run `node tests/asset-versions.mjs --update` (and bump crankmagic-stage.js's own ?v=, since it changed).
 *
 * Needs Playwright and the installed Chrome on a graphics card (the engine in software is the 3 frames a second this
 * picture exists to spare; the tool stops there rather than write a picture made that way). Nothing is uploaded. */
import {createHash} from "node:crypto";
import {existsSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {findPlaywright, serveRepo, WEB_HOST, ROOT} from "../tests/uat/browser-runner.mjs";

/* The picture's rectangle, in the pixels of a 1920-wide plane whose far left corner is the origin (y toward the
   viewer): 1,000 px of land at each side, 1,100 beyond the far edge, down to 2,000. */
export const FRAME = Object.freeze({across: 1920, stage: 1000, x: -1000, y: -1100, width: 3920, height: 3100, fade: 240, pull: 60, at: 2.2});

export function catalogLine(entries) {
  /* a name that is not a bare word (goblin-stronghold) is quoted, or the stage file would not parse */
  const key = (id) => (/^[A-Za-z_$][\w$]*$/.test(id) ? id : JSON.stringify(id));
  const one = (e) => `${key(e.id)}:{src:${JSON.stringify(e.src)},size:[${e.size.join(",")}],plane:{x:${e.plane.x},y:${e.plane.y},width:${e.plane.width},height:${e.plane.height},across:${e.plane.across},streamY:${e.plane.streamY}},grass:[${e.grass.join(",")}]}`;
  return `  const LAND_STILLS={${entries.map(one).join(",")}};`;
}
export function writeCatalog(stageFile, entries) {
  const text = readFileSync(stageFile, "utf8");
  const re = /(\/\* land-stills:begin \*\/\r?\n)[\s\S]*?(\r?\n\s*\/\* land-stills:end \*\/)/;
  if (!re.test(text)) throw new Error(`land-still: no land-stills:begin/end markers in ${stageFile}`);
  writeFileSync(stageFile, text.replace(re, (_, a, b) => a + catalogLine(entries) + b));
}
/** The catalog as the stage file holds it now: [{id, src, size, plane, grass}]. */
export function readCatalog(stageFile) {
  const m = /\/\* land-stills:begin \*\/\r?\n\s*const LAND_STILLS=(\{[\s\S]*?\});\r?\n\s*\/\* land-stills:end \*\//.exec(readFileSync(stageFile, "utf8"));
  if (!m) return [];
  const all = Function(`"use strict";return (${m[1]});`)();
  return Object.entries(all).map(([id, e]) => ({id, ...e}));
}
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** The ?v= a picture gets: the catalog's number for it while its bytes are what they were, one more when they change, 1 for a new one. */
export function version(file, bytes, was) {
  const n = Number(/\?v=(\d+)$/.exec(was?.src || "")?.[1] || 0);
  return n > 0 && existsSync(file) && digest(readFileSync(file)) === digest(bytes) ? n : n + 1;
}

/* In the page: the land built for the frame's plane and drawn once from overhead. Returns the picture and what it is. */
async function draw({id, frame, scale, quality}) {
  const B = globalThis.BABYLON, S = globalThis.CrankStage, L = globalThis.CrankLand, U = 50, F = frame;
  const g = S.geometry(F.across, F.stage, {tilt: 52, land: true, seats: 3});
  const canvas = document.createElement("canvas"); canvas.width = F.width; canvas.height = F.height;
  const engine = new B.Engine(canvas, true, {preserveDrawingBuffer: true, stencil: true, alpha: false}, false);
  const gl = engine._gl, dbg = gl.getExtension("WEBGL_debug_renderer_info"), renderer = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const scene = new B.Scene(engine); scene.clearColor = new B.Color4(0, 0, 0, 1);
  scene.imageProcessingConfiguration.ditheringEnabled = true; scene.imageProcessingConfiguration.ditheringIntensity = 1 / 255;
  /* The stage's own two lights, by the names the builder looks them up under (crankmagic-stage.js, mount). */
  const fill = new B.HemisphericLight("sky", new B.Vector3(0, 1, 0), scene); fill.intensity = .95; fill.groundColor = new B.Color3(.12, .09, .07);
  const sun = new B.DirectionalLight("key", new B.Vector3(.3, -1, .5), scene); sun.position = new B.Vector3(-8, 16, -12); sun.intensity = 2;
  const camera = new B.FreeCamera("overhead", new B.Vector3(0, 60, 0), scene); scene.activeCamera = camera;
  const long = g.base * 3, rect = (r) => [r.x, r.y, r.width, r.height].map(Math.round);
  const rear = g.rear.map(rect).map(([x, y, w, h]) => [x, y - F.pull, w, h + F.pull]), front = [Math.round(g.front.x), Math.round(g.front.y), Math.round(g.front.width), Math.round(long - g.front.y - 18)];
  const land = L.build(B, scene, id, {engine, camera, width: g.width, length: long, most: long, cy: g.cy, streamY: g.land.streamY, streamWidth: g.land.streamWidth, rear, front, distance: g.distance, quality: 2});
  scene.fogMode = B.Scene.FOGMODE_NONE;   /* the stage hazes the far land on the page, by the camera it has */
  const X = (x) => (x - g.width / 2) / U, Z = (y) => -(y - g.cy) / U;
  camera.mode = B.Camera.ORTHOGRAPHIC_CAMERA; camera.minZ = .1; camera.maxZ = 200;
  camera.position.set(X(F.x + F.width / 2), 60, Z(F.y + F.height / 2)); camera.rotation.set(Math.PI / 2, 0, 0);   /* straight down: x to the right, the far side at the top */
  camera.orthoLeft = -F.width / 2 / U; camera.orthoRight = F.width / 2 / U; camera.orthoTop = F.height / 2 / U; camera.orthoBottom = -F.height / 2 / U;
  land.time(F.at);
  await new Promise((resolve) => scene.executeWhenReady(resolve));
  for (let i = 0; i < 4; i++) {land.time(F.at); scene.render(); await new Promise((resolve) => requestAnimationFrame(resolve));}
  const w = Math.round(F.width * scale), h = Math.round(F.height * scale), out = document.createElement("canvas"); out.width = w; out.height = h;
  const c = out.getContext("2d", {willReadFrequently: true}); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.drawImage(canvas, 0, 0, w, h);
  /* The flat green the edges fade into: the mean of the open grass of your side. */
  const at = (x, y) => [Math.round((x - F.x) * scale), Math.round((y - F.y) * scale)], [gx0, gy0] = at(300, g.front.y + 220), [gx1, gy1] = at(F.across - 300, g.front.y + 900);
  const px = c.getImageData(gx0, gy0, gx1 - gx0, gy1 - gy0).data, sum = [0, 0, 0]; for (let i = 0; i < px.length; i += 4) {sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2];}
  const grass = sum.map((v) => Math.round(v / (px.length / 4))), solid = `rgb(${grass.join(" ")})`, clear = `rgb(${grass.join(" ")} / 0)`, fade = Math.round(F.fade * scale);
  const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {const gr = c.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, solid); gr.addColorStop(1, clear); c.fillStyle = gr; c.fillRect(rx, ry, rw, rh);};
  edge(0, 0, fade, 0, 0, 0, fade, h); edge(w, 0, w - fade, 0, w - fade, 0, fade, h); edge(0, 0, 0, fade, 0, 0, w, fade); edge(0, h, 0, h - fade, 0, h - fade, w, fade);
  const info = land.info(), url = out.toDataURL("image/webp", quality);
  land.dispose(); scene.dispose(); engine.dispose();
  return {url, renderer, size: [w, h], grass, streamY: g.land.streamY, trees: info.trees, bushes: info.bushes, reeds: info.reeds, stones: info.stones};
}

async function main() {
  const args = process.argv.slice(2), opt = (name, fallback) => {const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] ?? fallback;};
  const id = opt("id", "meadow"), scale = Number(opt("scale", ".5")), quality = Number(opt("quality", ".82"));
  const assets = path.resolve(opt("assets", path.join(ROOT, "assets/land"))), stage = path.resolve(opt("stage", path.join(ROOT, "crankmagic-stage.js")));
  if (!(scale > 0 && scale <= 1) || !(quality > 0 && quality <= 1)) throw new Error("land-still: --scale and --quality are each over 0 and at most 1");
  const entry = findPlaywright(); if (!entry) throw new Error("land-still: Playwright is not installed");
  const mod = await import(path.isAbsolute(entry) ? pathToFileURL(entry).href : entry), pw = mod.chromium ? mod : mod.default, {server, base} = await serveRepo();
  /* The installed Chrome, headless, on the graphics card (ANGLE over Direct3D 11 on Windows), as tools/board-shots.mjs --chrome. */
  const browser = await pw.chromium.launch({headless: true, channel: "chrome", args: [`--host-resolver-rules=MAP ${WEB_HOST} 127.0.0.1`, "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"]});
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 720}});
    page.on("pageerror", (e) => console.error("PAGE ERROR", e.message));
    await page.route(`${base}/land-still.html`, (r) => r.fulfill({contentType: "text/html", body: '<!doctype html><meta charset="utf-8"><title>land still</title><script src="vendor/babylon.js"></script><script src="crankmagic-stage.js"></script><script src="crankmagic-stage-land.js"></script>'}));
    await page.goto(`${base}/land-still.html`);
    await page.waitForFunction(() => globalThis.BABYLON && globalThis.CrankStage && globalThis.CrankLand, null, {timeout: 60000});
    const made = await page.evaluate(draw, {id, frame: FRAME, scale, quality});
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(made.renderer)) throw new Error(`land-still: this browser draws in software (${made.renderer}); the picture is made on a graphics card`);
    if (!made.url.startsWith("data:image/webp;base64,")) throw new Error("land-still: this browser did not encode WebP");
    mkdirSync(assets, {recursive: true});
    const name = `${id}-still.webp`, file = path.join(assets, name), bytes = Buffer.from(made.url.slice(made.url.indexOf(",") + 1), "base64");
    const v = version(file, bytes, readCatalog(stage).find((e) => e.id === id));
    writeFileSync(file, bytes);
    const src = `${path.relative(ROOT, file).split(path.sep).join("/")}?v=${v}`;
    const mine = {id, src, size: made.size, plane: {x: FRAME.x, y: FRAME.y, width: FRAME.width, height: FRAME.height, across: FRAME.across, streamY: Math.round(made.streamY * 10) / 10}, grass: made.grass};
    writeCatalog(stage, [...readCatalog(stage).filter((e) => e.id !== id), mine]);
    console.log(`land-still: ${name}, ${made.size.join("x")}, ${(bytes.length / 1024).toFixed(0)} KiB, grass rgb(${made.grass.join(" ")}); ${made.trees} trees, ${made.bushes} bushes, ${made.reeds} reeds, ${made.stones} stones; drawn by ${made.renderer}`);
    console.log(`land-still: catalog written to ${path.relative(ROOT, stage) || stage}`);
  } finally {await browser.close(); server.close();}
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {await main();} catch (e) {console.error(e.message); process.exit(1);}
}
