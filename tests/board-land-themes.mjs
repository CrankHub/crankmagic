/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   MORE LANDSCAPES BESIDE MEADOW (ROB-701; Rob, 2026-12-26: "Use our existing backgrounds as inspiration for the other
   backgrounds, particularly the meadow, island, golden fields, and goblin stronghold. And if I were to focus anywhere,
   it would be goblin stronghold and island"; 2026-12-25, asked: drawn from code like Meadow, Goblin Stronghold first).
   Narrowed the same day (relayed by the orchestrator): "only keep these 3 that are Meadow, the updated Goblin Stronghold,
   and the updated Island", so Golden Fields is not a landscape here.
   crankmagic-stage-land.js (THEMES), crankmagic-stage.js (LANDS, LAND_STILLS), crankmagic-stage.css (each land's haze).

     1. The catalog: Goblin Stronghold and Island are landscapes after Meadow, with ids and names of their own (none is
        the id or name of the room it is inspired by, which ROB-705 removed), the Tilt slider meaning the same camera on
        each as on Meadow.
     2. Each has its still: the stage's catalog names a WebP of its own under assets/land/, the file is in the
        repository and held to its bytes by tests/asset-versions.mjs, over the same rectangle as Meadow's, and it is not
        Meadow's picture (its flat edge color is its own). Each has a haze of its own in the stylesheet.
     3. The builder knows each land by name, and a name it does not know is drawn as the meadow.
     4. In the browser, each is chosen in Settings › Video › Background and drawn by the engine: its own land (diagnostics name
        it), no table, within Meadow's budget (20 draw calls, 600,000 triangles), every land material's shader compiled,
        the stage marked with its land, and the choice kept; a reload draws it again.
     5. As a still (the kept key cm-stage-land-draw: still, the way a machine without a graphics card draws it): the
        picture on the page is that land's, and the page behind it is that land's edge color.
     6. Meadow is drawn as it was: its land is the meadow's, with its trees, bushes, reeds and stones.

   The suite's browser draws in software: the engine's landscape is asked for through the kept key the stage honors
   for this (cm-stage-land-draw: engine), with motion reduced. GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-land-themes.mjs
*/
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {openBrowser, boardSettings, saveSettings, closeSettings, ROOT} from "./uat/browser-runner.mjs";
import {readCatalog} from "../tools/land-still.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

/* The two new lands: the background's id, the land the builder draws, and the room each is inspired by (its id and name; removed, ROB-705). */
const LANDS = [
  {id: "goblin-stronghold-land", land: "goblin-stronghold", room: "goblin-stronghold", roomName: "Goblin Stronghold"},
  {id: "island-land", land: "island", room: "island", roomName: "Island"}];

/* ------------------------------------------------------------------ 1 to 3: without a browser */
const sandbox = {performance, setTimeout, clearTimeout}; sandbox.globalThis = sandbox; vm.createContext(sandbox);
vm.runInContext(readFileSync(path.join(ROOT, "crankmagic-stage.js"), "utf8"), sandbox);
vm.runInContext(readFileSync(path.join(ROOT, "crankmagic-stage-land.js"), "utf8"), sandbox);
const Stage = sandbox.CrankStage, Land = sandbox.CrankLand;
const catalog = Stage.appearances.backgrounds;
const stills = readCatalog(path.join(ROOT, "crankmagic-stage.js")), meadowStill = stills.find((x) => x.id === "meadow");
const recorded = JSON.stringify(JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/asset-versions.json"), "utf8")));
const css = readFileSync(path.join(ROOT, "crankmagic-stage.css"), "utf8");
eq([...Land.lands].sort(), ["goblin-stronghold", "island", "meadow"], "the builder draws three lands: Meadow and the two new ones");
for (const {id, land, room, roomName} of LANDS) {
  const entry = catalog.find((x) => x.id === id);
  ok(entry && entry.land === land && !entry.video && !entry.poster, `${id} is in the catalog as a landscape drawing "${land}"`);
  ok(catalog.indexOf(entry) > catalog.findIndex((x) => x.id === "meadow"), `${id} comes after Meadow`);
  ok(room !== entry.id && roomName !== entry.name && !catalog.some((x) => x.id === room), `${id} has an id and a name of its own, not the ${roomName} room's, which is gone ("${entry.name}")`);
  eq(Stage.backgroundOf(id).id, id, `${id}, kept, is the background drawn`);
  eq(Stage.floorTilt(id), Stage.floorTilt("meadow"), `the Tilt slider means the same camera on ${id} as on Meadow`);
  ok(Land.lands.includes(land), `the builder knows "${land}" by name`);

  /* 2. its still */
  const pic = stills.find((x) => x.id === land);
  ok(pic && new RegExp(`^assets/land/${land}-still\\.webp\\?v=[0-9]+$`).test(pic.src), `the stage's catalog names ${land}'s still under assets/land/ (${pic?.src})`);
  const file = path.join(ROOT, pic.src.split("?")[0]);
  ok(existsSync(file), `and ${pic.src.split("?")[0]} is a file in the repository`);
  ok(recorded.includes(`"${pic.src.split("?")[0]}"`), "whose ?v= tests/asset-versions.mjs holds to its bytes");
  const bytes = readFileSync(file);
  ok(bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP" && bytes.length < 1200 * 1024, `a WebP of ${Math.round(bytes.length / 1024)} KiB, under 1,200`);
  eq([pic.size, pic.plane], [meadowStill.size, meadowStill.plane], "over the same rectangle as Meadow's still, at the same size");
  ok(pic.grass.some((v, i) => Math.abs(v - meadowStill.grass[i]) > 20), `and not Meadow's picture: its edge color rgb(${pic.grass.join(" ")}) is its own`);
  ok(new RegExp(`\\.cm-stage-region\\[data-land=${land}\\]\\{--land-haze:rgb\\(`).test(css), `the stylesheet gives ${land} a haze of its own`);
}

/* ------------------------------------------------------------------ the browser */
const {browser, base, stub, close} = await openBrowser({name: "board-land-themes", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "landthemes01";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true}))};

async function board({draw = "engine", keep = {}} = {}) {
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(([kept, draw]) => {
    if (sessionStorage.getItem("seeded")) return;   /* a reload keeps what the page itself kept */
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cm-board-view", "full"); localStorage.setItem("crankmagic-audio-muted", "true");
    localStorage.setItem("cm-stage-land-draw", draw);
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
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  let opened = false;
  const open = async () => {
    if (opened) await page.reload(); else await page.goto(`${base}/index.html#table?id=${TABLE}`);
    opened = true;
    await page.locator("#cm-board .cm-stage-front .cm-bcard").first().waitFor({timeout: 30000});
    await page.locator("[data-engine=babylon][data-renderer=webgl]").waitFor({timeout: 30000});
    await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();});
  };
  await open();
  const diag = () => page.evaluate(() => CrankStage.diagnostics());
  /* the land named, built and current (a new layout is built once it has rested) */
  const settled = async (land) => {
    await page.waitForFunction((want) => {const d = CrankStage.diagnostics(); return d.land && d.land.current && d.land.land === want;}, land, {timeout: 30000}).catch(() => {throw new Error(`${land} was not built and current in time`);});
    return diag();
  };
  const background = async (id) => {
    await boardSettings(page, "video");
    if (await page.locator("#cm-set-background").inputValue() === id) {await closeSettings(page); return;}
    await page.locator("#cm-set-background").selectOption(id);
    await saveSettings(page);
  };
  /* Every material of the land in the engine's scene, by name, with whether its shader compiled. */
  const shaders = () => page.evaluate(() => {
    const scene = globalThis.BABYLON?.Engine?.Instances?.[0]?.scenes?.[0];
    return (scene?.materials || []).filter((m) => /^land /.test(m.name)).map((m) => {
      const fx = m.getEffect?.() || m._effect || m.subMaterials?.[0]?.getEffect?.();
      return {name: m.name, ready: !!fx && fx.isReady(), error: fx ? (fx.getCompilationError?.() || "") : "no effect"};
    });
  });
  return {page, context, errors, diag, settled, background, shaders, open};
}

/* ------------------------------------------------------------------ 4 and 6: each land chosen in Settings › Video */
{
  const b = await board(), {page} = b;
  const meadow = await b.settled("meadow");
  ok(meadow.land.trees > 200 && meadow.land.bushes > 20 && meadow.land.reeds > 100 && meadow.land.stones > 10 && meadow.land.id === "meadow", `with nothing kept, Meadow is drawn as it was: ${meadow.land.trees} trees, ${meadow.land.bushes} bushes, ${meadow.land.reeds} reeds, ${meadow.land.stones} stones`);
  await boardSettings(page, "video");
  const offered = await page.locator("#cm-set-background").evaluate((el) => [...el.options].map((o) => ({value: o.value, name: o.textContent, disabled: o.disabled})));
  await closeSettings(page);
  for (const {id} of LANDS) ok(offered.some((o) => o.value === id && !o.disabled), `Settings › Video › Background offers ${id}, enabled ("${offered.find((o) => o.value === id)?.name}")`);
  for (const {id, land} of LANDS) {
    await b.background(id);
    const d = await b.settled(land);
    ok(d.land.land === land && d.land.id === land, `${id}: the engine draws "${land}", not the meadow`);
    ok(d.land.trees > 20 && d.land.bushes > 10 && d.land.reeds > 100 && d.land.stones > 10, `and stands it up: ${d.land.trees} trees, ${d.land.bushes} bushes, ${d.land.reeds} reeds, ${d.land.stones} stones`);
    ok(d.land.triangles <= 600000, `within Meadow's budget of triangles (${d.land.triangles} of 600,000)`);
    ok(d.land.drawCalls === null || d.land.drawCalls <= 20, `and of draw calls (${d.land.drawCalls} of 20)`);
    eq(d.backdrop.id, id, "the stage reports it as its backdrop");
    await page.waitForFunction(() => (globalThis.BABYLON?.Engine?.Instances?.[0]?.scenes?.[0]?.materials || []).filter((m) => /^land /.test(m.name)).every((m) => m.getEffect?.()?.isReady()), null, {timeout: 30000}).catch(() => {});
    const fx = await b.shaders();
    ok(fx.length >= 6, `${id} has its land's materials in the scene (${fx.map((m) => m.name).join(", ")})`);
    for (const m of fx) ok(m.ready && !m.error, `${id}: "${m.name}" compiled${m.error ? `: ${m.error.slice(0, 300)}` : ""}`);
    eq(await page.evaluate(() => [document.querySelector(".cm-stage-region").dataset.land, localStorage.getItem("cm-stage-background")]), [land, id], "the stage is marked with that land, and the choice is kept on this device");
  }
  /* a reload draws the land kept */
  await b.open();
  const kept = await b.settled(LANDS.at(-1).land);
  eq(kept.backdrop.id, LANDS.at(-1).id, "a reload draws the land that was kept");
  /* back to Meadow: the meadow again, as it was */
  await b.background("meadow");
  const again = await b.settled("meadow");
  eq([again.land.trees, again.land.bushes, again.land.reeds, again.land.stones], [meadow.land.trees, meadow.land.bushes, meadow.land.reeds, meadow.land.stones], "Meadow chosen again is the same meadow, plant for plant");
  eq(b.errors, [], "and nothing on the page threw");
  await b.context.close();
}

/* ------------------------------------------------------------------ 5: each land as its still */
for (const {id, land} of LANDS) {
  const b = await board({draw: "still", keep: {"cm-stage-background": id}}), {page} = b;
  await page.locator(".cm-stage-still").waitFor({state: "attached", timeout: 30000});
  const pic = stills.find((x) => x.id === land);
  const shown = await page.evaluate(() => ({src: document.querySelector(".cm-stage-still")?.getAttribute("src"), land: document.querySelector(".cm-stage-region").dataset.land,
    grass: document.querySelector(".cm-stage-region").style.getPropertyValue("--land-grass"), engine: CrankStage.diagnostics().land}));
  ok(String(shown.src).endsWith(pic.src), `${id} as a still: the picture on the page is ${land}'s (${shown.src})`);
  eq([shown.land, shown.grass, shown.engine], [land, `rgb(${pic.grass.join(" ")})`, null], "the page behind it is that land's edge color, and the engine draws no land");
  eq(b.errors, [], "and nothing on the page threw");
  await b.context.close();
}

await close();
console.log(`board-land-themes: ${checks} checks passed`);
