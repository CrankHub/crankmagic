/* TRIAL ONLY (ROB-671). Screenshots, frame sequences and speed measurements of the trial server's page.

     node ui-prototypes/landscape-trial/shots.mjs --out <dir outside the repo> [--port 4317] [--repo <another checkout>] [--ground engine|page|today] [--name stem] [--tilt 52]
                    [--size 1920x1080] [--frames 48] [--span 4000] [--perf] [--gpu] [--headed] [--chrome] [--query "a=b&c=d"]
   --gpu     the full Chromium in its new headless mode with the graphics card switched on (the default headless shell
             draws without it); --chrome uses the installed Google Chrome the same way; --headed opens a window. */
import {writeFileSync, mkdirSync} from "node:fs";
import path from "node:path";
import {pathToFileURL, fileURLToPath} from "node:url";

if (!process.argv.includes("--out")) {console.error("shots.mjs: --out <dir> is required, and it is a folder outside the repository (screens are not committed)."); process.exit(2);}

const args = process.argv.slice(2), opt = (name, fallback = "") => {const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] ?? fallback;}, has = (name) => args.includes(`--${name}`);
const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = opt("repo") ? path.resolve(opt("repo")) : path.resolve(HERE, "..", ".."), OUT = path.resolve(opt("out", ".")), PORT = opt("port", "4317"), GROUND = opt("ground", "engine"), TILT = opt("tilt", "52");
const [W, H] = opt("size", "1920x1080").split("x").map(Number), NAME = opt("name", `${GROUND}-${TILT}`), FRAMES = Number(opt("frames", "0")), SPAN = Number(opt("span", "4000"));
mkdirSync(OUT, {recursive: true});

const {findPlaywright, WEB_HOST} = await import(pathToFileURL(path.join(REPO, "tests/uat/browser-runner.mjs")).href);
const entry = findPlaywright(), mod = await import(path.isAbsolute(entry) ? pathToFileURL(entry).href : entry), pw = mod.chromium ? mod : mod.default;
const gpu = has("gpu") || has("chrome") || has("headed");
const browser = await pw.chromium.launch({headless: !has("headed"), ...(has("chrome") ? {channel: "chrome"} : gpu ? {channel: "chromium"} : {}),
  args: [`--host-resolver-rules=MAP ${WEB_HOST} 127.0.0.1`, ...(gpu ? ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--enable-unsafe-swiftshader"] : [])]});
const still = true;
const context = await browser.newContext({viewport: {width: W, height: H}, serviceWorkers: "block", ...(has("reduced") ? {reducedMotion: "reduce"} : {})});
const page = await context.newPage();
page.on("pageerror", (e) => console.error("PAGE ERROR", e.message));
page.on("console", (m) => {if (m.type() === "error" || /shader|BJS|Babylon|WebGL/i.test(m.text())) console.error("CONSOLE", m.type(), m.text().slice(0, 1800));});
const query = new URLSearchParams(`ground=${GROUND}&tilt=${TILT}${has("hud") ? "" : "&hud=0"}${opt("query") ? "&" + opt("query") : ""}`);
await page.goto(`http://${WEB_HOST}:${PORT}/index.html?${query}#table?id=landscape01`);
await page.locator("#cm-board .cm-stage-top").first().waitFor({timeout: 60000});
await page.waitForTimeout(1500);
await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();});
await page.waitForTimeout(Number(opt("settle", "6000")));
await page.evaluate(() => dispatchEvent(new Event("resize")));
await page.waitForTimeout(2500);

const info = await page.evaluate(() => {
  const rect = (el) => {if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)];};
  const front = document.querySelector(".cm-stage-front"), d = globalThis.CrankStage?.diagnostics?.();
  return {mode: globalThis.__trialMode, renderer: globalThis.__trialRenderer, land: globalThis.__trialInfo?.() ?? null, pageGround: !!document.querySelector(".cm-trial-ground"),
    engine: d?.renderer, canvas: d?.graphics?.canvas, resolution: d?.graphics?.resolution,
    frontOnScreen: rect(front), rearOnScreen: [...document.querySelectorAll(".cm-stage-rear")].map(rect), tilt: document.querySelector('[data-stage-camera="tilt"]')?.value ?? null,
    card: rect(front?.querySelector(".cm-board-cards .cm-bcard:not(.is-tapped)")), scrollBoard: (() => {const b = document.getElementById("cm-board"); return b.scrollHeight - b.clientHeight;})(), domNodes: document.querySelectorAll("*").length};
});
console.log(NAME, JSON.stringify(info));
if (has("perf")) {
  const runs = [];
  for (let i = 0; i < Number(opt("runs", "2")); i++) runs.push(await page.evaluate((n) => globalThis.__trialPerf(n), Number(opt("count", "300"))));
  console.log("PERF", NAME, JSON.stringify(runs));
  writeFileSync(path.join(OUT, `${NAME}-perf.json`), JSON.stringify(runs, null, 1));
}
if (still) {
  await page.evaluate((t) => {if (globalThis.__trialStep) globalThis.__trialStep(t);}, Number(opt("at", "2200")));
  await page.waitForTimeout(300);
  await page.screenshot({path: path.join(OUT, `${NAME}.png`)});
  writeFileSync(path.join(OUT, `${NAME}.json`), JSON.stringify(info, null, 1));
}
if (FRAMES) {
  const dir = path.join(OUT, `${NAME}-frames`); mkdirSync(dir, {recursive: true});
  const clip = opt("clip") ? (([x, y, w, h]) => ({x, y, width: w, height: h}))(opt("clip").split(",").map(Number)) : undefined;
  for (let i = 0; i < FRAMES; i++) {
    await page.evaluate((t) => globalThis.__trialStep(t), Number(opt("from", "0")) + (SPAN * i) / FRAMES);
    await page.screenshot({path: path.join(dir, `f${String(i).padStart(3, "0")}.jpg`), type: "jpeg", quality: 90, ...(clip ? {clip} : {})});
  }
  console.log("frames", FRAMES, dir);
}
await context.close();
await browser.close();
