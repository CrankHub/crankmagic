/* RESTORE PLAY DEFAULTS (ROB-699; its name since ROB-724; Rob, 2026-12-25: "add a 'restore default settings' button in the settings screen. This
 * resets all Play settings, not decks or data."), in a real Chromium:
 *
 *   0. Every key the Play files keep on this device is accounted for: reset by the button, or named here as not a setting
 *      (with why). A Play key added later and left out of the reset fails this suite until it is put on one side.
 *      And every setting Gameplay, Video and Audio show is one of them (ROB-724): the registry is walked.
 *   1. Gameplay, Video and Audio carry "Restore Play defaults" at the window's foot. With the committed library restored, a game recorded, every
 *      Play setting set away from its default and settings that are not Play set too, the button asks once, in plain words;
 *      Cancel changes nothing.
 *   2. Restore defaults puts each Play setting back to the code's own default (the key forgotten, so every reader falls back
 *      to its default; the account's Play preferences emptied) and the card shows the defaults. Rob's three (ROB-699, "To
 *      both"): Reduce motion is off again and the page moves, the default card size is the code's and the page draws at it,
 *      and cards moved by hand in a game are forgotten. The decks, the game record, the theme, the lobby, the Library's
 *      views and the AI Coach settings are as they were.
 *   3. A board already open takes the defaults without a reload: kept in Focus, it is in 3D after the reset; the graphics
 *      resolution and the sound are the defaults; a card placed by hand on its battlefield is back in its row.
 *
 * SHOT_DIR=<folder> also saves the Settings card with the button and the confirmation (for Rob, ROB-699).
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, loadLiveState, openSettings, boardSettings, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (cond, msg) => {checks++; assert.ok(cond, msg);};
const eq = (a, b, msg) => {checks++; assert.deepEqual(a, b, msg);};
const src = (f) => readFileSync(path.join(ROOT, f), "utf8");

/* The Play settings this device keeps, by key, and a value away from each one's default. Written here, not read from the
   code, so a key dropped from the reset fails rather than passes. Values that must name a real choice are filled in the page. */
const PLAY = {
  "cm-board-view": "focus", "cm-board-tilt-v5": "30", "cm-board-tilt-v4": "31", "cm-board-tilt-v2": "32", "cm-board-zoom-v2": "140",
  "cm-stage-card-size-v2": "130", "cm-stage-reach-v1": "0.7", "cm-board-area-v1": "118", "cm-board-opponents-v1": "140", "cm-board-opponent-cards-v1": "150", "cm-board-scale:board": "120", "cm-board-scale:hand": "125",
  "cm-card-scale:board": "130", "cm-play-hud-scale": "150", "cm-board-history-text": "18", "cm-board-spacing": "-30", "cm-board-snap-v1": "off",
  "cm-board-mat-rect-v1": JSON.stringify({x: -300, y: 20, w: 600, h: 320, c: 600}),   /* ROB-697: Focus's mat as set by hand */
  "cm-board-focus-box-v1": JSON.stringify({l: 40, t: 30, r: 40, b: 30}), "cm-board-mat-side-v1": "0.3", "cm-board-hold": "on",
  "cm-board-skip-empty": "off", "cm-play-left-drawer": "shut", "cm-board-pane": "300", "cm-board-panel-w": "400",
  "cm-board-module-h": JSON.stringify({history: 300}), "cm-board-desk-card": "200", "cm-board-split:panel": "0.4",
  "cm-board-split:side": "0.3", "cm-board-life-shut": "1",
  "cm-stage-background": null, "cm-stage-table": null, "cm-stage-resolution": "80", "cm-stage-land-motion": "off",
  "cm-mat": null, "cm-table-deck-playable": "off",
  "crankmagic-audio-sfx": "0.9", "crankmagic-audio-bgm": "0.7", "crankmagic-audio-muted": "true",
  /* the default card size and the Table's old S/M/L it carries over from (Rob, ROB-699) */
  "cm-card-scale": "90", "cm-tabletop-size": "L"};
const PREFIXED = {"cm-board-zone-split:focus:1": "0.3", "cm-board-zone-split:full:2": "0.7",
  /* cards moved by hand in a game: their rows and spots (Rob, ROB-699) */
  "cm-card-rows:local:m1:0": JSON.stringify({c1: "lands"}), "cm-card-spots:local:m1:0": JSON.stringify([["c2", 0.4, 0.5]])};
/* Kept by the Play files but not a setting: each stays through the reset. */
const NOT_SETTINGS = {
  "cm-stage-land-draw": "the suites' way to draw the landscape in software, never a player's choice",
  "cm-stage-background-switched": "the mark that this browser's old room went to the landscape once (ROB-698): a record of what happened to this browser, not a choice",
  "cm-board-view-switched": "the mark that this browser's old view went to Realm once (ROB-725): a record of what happened to this browser, not a choice",
  "crankmagic-play-seat": "your seat in the game you are at, so a reload takes you back to it",
  "crankmagic-known-": "this tab's cache of which cards a kind of table can play (sessionStorage)",
  "cm-lobby": "the lobby you are setting up: decks and seats for the next game"};
/* Kept, and left alone: not Play. */
const KEPT = {"cm-lobby": JSON.stringify({bracket: 4}), "crankmagic-play-seat": "s1", "cm-stage-land-draw": "engine", "cm-stage-background-switched": "1", "cm-tabletop-canvas": "grid"};

/* 0. Every Play key is on one side or the other. */
{
  const found = new Set();
  const grab = (file, re) => {for (const m of src(file).matchAll(re)) found.add(m[1]);};
  grab("crankmagic-board.js", /[A-Z_]+_KEY\s*=\s*["']([^"']+)["']/g);
  grab("crankmagic-board.js", /SCALE_KEY\s*=\s*\{board:\s*"([^"]+)",\s*hand:\s*"[^"]+"\}/g);
  grab("crankmagic-board.js", /SCALE_KEY\s*=\s*\{board:\s*"[^"]+",\s*hand:\s*"([^"]+)"\}/g);
  grab("crankmagic-board.js", /SPLIT_KEY\s*=\s*\{panel:\s*"([^"]+)"/g);
  grab("crankmagic-board.js", /SPLIT_KEY\s*=\s*\{panel:\s*"[^"]+",\s*side:\s*"([^"]+)"/g);
  grab("crankmagic-board.js", /(?:stored|keep)\(\s*["'](cm-[^"']+)["']/g);
  grab("crankmagic-board.js", /localStorage\.(?:get|set|remove)Item\(\s*["'](cm-[^"']+)["']/g);
  grab("crankmagic-board.js", /`(cm-board-zone-split:)\$\{/g);
  grab("crankmagic-stage.js", /[A-Z_]+_KEY\s*=\s*'([^']+)'/g);
  grab("crankmagic-table.js", /[A-Z_]+_KEY\s*=\s*"([^"]+)"/g);
  grab("crankmagic-game.js", /\bKEY\s*=\s*"([^"]+)"/g);
  for (const m of src("crankmagic-audio.js").match(/KEYS\s*=\s*\{([^}]*)\}/)[1].matchAll(/"([^"]+)"/g)) found.add(m[1]);
  const named = new Set([...Object.keys(PLAY), ...Object.keys(NOT_SETTINGS), "cm-board-zone-split:", "cm-card-rows:", "cm-card-spots:"]);
  /* The view's old tilts are named in the board's reset rather than as constants. */
  for (const k of found) ok(named.has(k), `${k}, kept by a Play file, is either reset by Restore Play defaults or named as not a setting`);
  ok(found.size >= 30, `the Play files' keys were found (${found.size})`);
}

const {browser, base, stub, close} = await openBrowser({name: "settings-play-defaults", flag: "GEOMETRY_REQUIRED"});
const shots = process.env.SHOT_DIR || "";
const capture = (ctx) => ctx.addInitScript(() => (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__cm = C;}));

try {
  /* 1. The button, and the question it asks. */
  const context = await browser.newContext({viewport: {width: 1400, height: 900}, serviceWorkers: "block"});
  await capture(context);
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = []; page.on("pageerror", (x) => errors.push(x.message));
  await loadLiveState(page, base);
  const library = () => page.evaluate(async () => {const r = await CrankRepository.open(); try {return await r.getState();} finally {r.close();}});
  const decksBefore = (await library()).decks.map((d) => d.id);
  ok(decksBefore.length > 0, `the committed library has decks (${decksBefore.length})`);
  const deckId = decksBefore[0];
  await page.evaluate((id) => globalThis.__cm.commit({type: "game", gameId: "game:defaults:1", deckId: id, outcome: "win", pod: 4, finish: 1}), deckId);
  await page.evaluate(() => globalThis.__cm.commit({type: "preferences", values: {
    play: {stepByStep: true, overlay: 20, sidePane: {version: 2, owner: null, left: [], right: ["stack"], chatOffered: true}},
    reduceMotion: true, theme: "light", confirmSkips: {archive: true}, aiCoach: {suggestUnowned: true, preferOwned: true, inBracket: true, length: "detailed", coachSees: "board"}}}));
  const chosen = await page.evaluate(({play, prefixed, kept}) => {
    const S = globalThis.CrankStage, other = (list, def) => list.map((x) => x.id ?? x[0]).find((id) => id !== def);
    const set = {...play,
      "cm-stage-background": other(S.appearances.backgrounds, S.DEFAULT_BACKGROUND),
      "cm-stage-table": "stone-dais",   /* a table design a browser kept before the designs went with the rooms (ROB-705) */
      "cm-mat": other(globalThis.__cm.tableTools.MATS, "felt")};
    for (const [k, v] of Object.entries({...set, ...prefixed, ...kept})) localStorage.setItem(k, v);
    return set;
  }, {play: PLAY, prefixed: PREFIXED, kept: KEPT});
  for (const k of ["cm-stage-background", "cm-stage-table", "cm-mat"]) ok(typeof chosen[k] === "string" && chosen[k], `${k} is set to a real choice away from its default (${chosen[k]})`);
  await page.reload();
  await page.locator("#cm-main h1").first().waitFor({timeout: 60000});
  await openSettings(page, "appearance");
  eq(await page.locator("#cm-set-motion").getAttribute("aria-checked"), "true", "before: the Reduce motion switch is On");
  await openSettings(page, "gameplay");
  const row = (id) => page.locator(`#cm-set-${id}`);
  /* Every Play row's key is one the reset puts back; and the walk is shown one that is not, so it can fail. */
  const loose = await page.evaluate(() => __cm.settingsRegistry().filter((t) => ["gameplay", "video", "audio"].includes(t.id)).flatMap((t) => t.rows).filter((r) => r.key && !/^account:confirmSkips/.test(r.key)).map((r) => [r.key, __cm.isPlaySetting(r.key)]));
  ok(loose.length >= 22, `the Play tabs' settings were found (${loose.length})`);
  eq(loose.filter(([, reset]) => !reset), [], "every setting Gameplay, Video and Audio show is put back by Restore Play defaults");
  eq(await page.evaluate(() => [__cm.isPlaySetting("device:cm-nobody-resets-this"), __cm.isPlaySetting("account:theme")]), [false, false], "and one it does not put back is told apart");
  const playKeys = new Set([...Object.keys(PLAY)]);
  for (const [key] of loose) if (key.startsWith("device:")) ok(playKeys.has(key.slice(7)), `${key} is among the keys this suite sets and sees forgotten`);
  eq(await row("step-by-step").getAttribute("aria-checked"), "true", "before: Stop at every step is On");
  eq(await page.evaluate(() => document.documentElement.dataset.motion), "reduce", "before: Reduce motion holds the page still");
  const cardScale = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--card-scale").trim());
  eq(await cardScale(), "0.9", "before: the page draws cards at the default card size set, 90%");
  eq(await row("callouts").inputValue(), "20", "before: the callouts are at 20%");
  eq(await row("mat").inputValue(), chosen["cm-mat"], "before: the play mat is the one chosen");
  const button = page.locator("#cm-dialog .cm-set-foot").getByRole("button", {name: "Restore Play defaults", exact: true});
  for (const tab of ["audio", "video", "gameplay"]) {await openSettings(page, tab); eq(await button.count(), 1, `${tab} has Restore Play defaults at the window's foot`); if (tab === "video") eq(await row("resolution").inputValue(), "80", "before: the graphics resolution is 80%");}
  await openSettings(page, "appearance"); eq(await button.count(), 0, "and Appearance, which is not Play's, has not");
  await openSettings(page, "gameplay");
  if (shots) await page.screenshot({path: path.join(shots, "rob-699-settings-gameplay.png")});
  await button.click();
  const ask = page.locator("#cm-play-defaults-ask");
  await ask.waitFor({timeout: 10000});
  eq((await ask.innerText()).trim(), "Reset all Play settings to their defaults? Your decks and data stay.", "it asks once, in plain words");
  eq(await page.locator("#cm-set-pane-title").innerText(), "Restore Play defaults", "the question's pane is titled with the button's words");
  if (shots) await page.screenshot({path: path.join(shots, "rob-699-confirmation.png")});
  await page.locator(".cm-set-pane").getByRole("button", {name: "Cancel", exact: true}).click();
  await page.locator(".cm-set-pane").waitFor({state: "detached"});
  eq(await page.evaluate(() => localStorage.getItem("cm-board-view")), "focus", "Cancel changes nothing: the kept view stays");
  eq((await library()).preferences.play.stepByStep, true, "nor the Play preferences");

  /* 2. Restore defaults. */
  await button.click();
  await ask.waitFor({timeout: 10000});
  await page.getByRole("button", {name: "Restore defaults", exact: true}).click();
  await page.locator(".cm-set-pane").waitFor({state: "detached"});
  await page.waitForFunction(() => document.querySelector("#cm-set-step-by-step")?.getAttribute("aria-checked") === "false", null, {timeout: 10000});
  const stored = await page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), [...Object.keys(PLAY), ...Object.keys(PREFIXED), ...Object.keys(KEPT)]);
  for (const k of [...Object.keys(PLAY), ...Object.keys(PREFIXED)]) eq(stored[k], null, `${k} is forgotten, so it reads as the code's default`);
  for (const [k, v] of Object.entries(KEPT)) eq(stored[k], v, `${k} is not a Play setting and stays`);
  const after = await library();
  eq(after.preferences.play, {}, "the account's Play preferences are empty: Stop at every step, the callouts and the drawer layout take their defaults");
  eq(after.decks.map((d) => d.id), decksBefore, "every deck stays");
  ok(after.games.some((g) => g.id === "game:defaults:1" || g.gameId === "game:defaults:1"), "the game record stays");
  eq([after.preferences.theme, after.preferences.confirmSkips, after.preferences.aiCoach?.coachSees],
    ["light", {archive: true}, "board"], "the theme, Confirmations and the AI Coach settings stay");
  eq(after.preferences.reduceMotion, false, "Reduce motion is off again in the account's preferences (Rob, ROB-699)");
  ok(await page.evaluate(() => document.documentElement.dataset.motion !== "reduce"), "and the page moves again at once");
  await openSettings(page, "appearance");
  eq(await page.locator("#cm-set-motion").getAttribute("aria-checked"), "false", "the Reduce motion switch shows Off");
  await openSettings(page, "gameplay");
  eq(await cardScale(), String(await page.evaluate(() => globalThis.__cm.cardScale() / 100)), "the page draws cards at the code's default card size");
  ok((await cardScale()) !== "0.9", "and no longer at the 90% that was set");
  eq(await row("callouts").inputValue(), "60", "Gameplay shows the callouts' default, 60%");
  eq(await row("mat").inputValue(), "felt", "the play mat is the default, Felt");
  await openSettings(page, "video");
  eq(await row("resolution").inputValue(), String(await page.evaluate(() => CrankStage.resolution())), "the graphics resolution is the stage's default");
  ok((await row("resolution").inputValue()) !== "80", "and no longer 80%");
  eq(await row("background").inputValue(), await page.evaluate(() => CrankStage.DEFAULT_BACKGROUND), "the background is the default, Meadow");
  eq(await page.getByLabel("Table design").count(), 0, "and Settings offers no Table design: the designs went with the rooms");
  eq(await page.evaluate(() => CrankStage.landDraw()), await page.evaluate(() => CrankStage.landDraw(CrankStage.DEFAULT_BACKGROUND)), "the background is the landscape, the default");
  ok(/back to their defaults/.test(await page.locator("#cm-notice").innerText().catch(() => "")), "a notice says it is done");
  eq(errors, [], "no page errors");
  await context.close();

  /* 3. A board already open takes them without a reload. */
  const sample = JSON.parse(src("docs/reference/replit-sample-views.json")).views[5];
  const html = src("index.html").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
  const table = {tableId: "r699fixture", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
    seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
  const ctx = await browser.newContext({viewport: {width: 1400, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  await capture(ctx);
  await ctx.addInitScript(() => {if (!sessionStorage.getItem("r699")) {sessionStorage.setItem("r699", "1"); for (const [k, v] of Object.entries({"cm-board-view": "focus", "cm-stage-resolution": "80", "crankmagic-audio-muted": "true", "crankmagic-audio-sfx": "0.9"})) localStorage.setItem(k, v);
    /* a card of yours placed by hand on the battlefield (Everflowing Chalice, card 461 of the recorded view), as a drag leaves it */
    localStorage.setItem("cm-card-spots:r699@example.com:sample-7:0", JSON.stringify([["461", 0.3, 0.4]])); localStorage.setItem("cm-card-spots:local:sample-7:0", JSON.stringify([["461", 0.3, 0.4]]));}});
  const board = await ctx.newPage(); if (stub) await stub(board);
  const boardErrors = []; board.on("pageerror", (x) => boardErrors.push(x.message));
  await board.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await board.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "r699@example.com"}}));
  await board.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await board.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await board.routeWebSocket(/\/api\/tables\/r699fixture\/connect$/, (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
  await board.goto(`${base}/index.html#table?id=r699fixture`);
  await board.locator("#cm-board .cm-stage-top").first().waitFor({timeout: 60000});
  eq(await board.evaluate(() => document.getElementById("cm-board").dataset.view), "focus", "before: the board opens in the kept view, Focus");
  eq(await board.evaluate(() => CrankStage.resolution()), 80, "before: at the kept resolution");
  const placed = () => board.locator("#cm-board .cm-board-placed .cm-placed").count();
  eq(await placed(), 1, "before: the card placed by hand stands where it was let go");
  const drawnAt = () => board.evaluate(() => {const c = document.querySelector("#cm-board canvas.cm-stage-canvas, canvas.cm-stage-canvas"); return c && c.clientWidth ? Math.round(100 * c.width / c.clientWidth / (devicePixelRatio || 1)) : null;});
  /* The board's sound player, as a game makes it, read from what is kept. */
  eq(await board.evaluate(() => {const v = globalThis.__cm.playTable.sound().volumes(); return [v.sfx, v.muted];}), [0.9, true], "before: the player the board holds has them");
  eq(await board.evaluate(() => [localStorage.getItem("crankmagic-audio-muted"), localStorage.getItem("crankmagic-audio-sfx")]), ["true", "0.9"], "before: the board's sound is muted, effects at 90%");
  const loads = await board.evaluate(() => performance.getEntriesByType("navigation").length + ":" + performance.timeOrigin);
  await board.evaluate(() => globalThis.__cm.restorePlayDefaults());
  await board.waitForFunction(() => document.getElementById("cm-board")?.dataset.view === "full", null, {timeout: 10000});
  ok(true, "after: the open board is in 3D, the default view, without a reload");
  await board.evaluate(() => globalThis.__cm.actions["board-view"]({dataset: {view: "focus"}}));
  await board.waitForFunction(() => document.getElementById("cm-board")?.dataset.view === "focus", null, {timeout: 10000});
  eq(await placed(), 0, "back in Focus, where it stood, the card placed by hand is in its row again (Rob, ROB-699)");
  await board.evaluate(() => {globalThis.__cm.actions["board-view"]({dataset: {view: "full"}}); localStorage.removeItem("cm-board-view");});
  eq(await board.evaluate(() => performance.getEntriesByType("navigation").length + ":" + performance.timeOrigin), loads, "the page was not reloaded");
  ok((await board.evaluate(() => CrankStage.resolution())) !== 80, "the graphics resolution is the default again");
  /* Now in 3D: the resolution set on the slider, then the reset, and the table already drawn changes with it. */
  const want = await board.evaluate(() => CrankStage.resolution());
  await board.waitForFunction(() => document.querySelector("canvas.cm-stage-canvas")?.clientWidth > 0, null, {timeout: 60000});
  const drawnNear = (w) => board.waitForFunction((x) => {const c = document.querySelector("canvas.cm-stage-canvas"); return c && c.clientWidth && Math.abs(100 * c.width / c.clientWidth / (devicePixelRatio || 1) - x) <= 2;}, w, {timeout: 10000}).catch(() => {});
  await board.evaluate(() => CrankStage.setResolution(80)); await drawnNear(80);
  ok(Math.abs((await drawnAt()) - 80) <= 2, `the 3D table set to 80% is drawn at 80% of the screen's pixels (${await drawnAt()}%)`);
  await board.evaluate(() => globalThis.__cm.restorePlayDefaults()); await drawnNear(want);
  ok(Math.abs((await drawnAt()) - want) <= 2, `after the reset the open 3D table is drawn at the default at once (${await drawnAt()}% against ${want}%)`);
  eq(await board.evaluate(() => ["cm-board-view", "cm-stage-resolution", "crankmagic-audio-muted", "crankmagic-audio-sfx"].map((k) => localStorage.getItem(k))), [null, null, null, null],
    "and the device keeps none of them, so the sound is back at its default volumes and unmuted");
  /* The sound the board holds, read where a player reads it: Settings, opened from the board's header. */
  await boardSettings(board, "audio");
  eq([await board.locator("#cm-set-sfx").inputValue(), await board.locator("#cm-set-mute").getAttribute("aria-checked")], [String(Math.round(await board.evaluate(() => CrankAudio.DEFAULTS.sfx * 100))), "false"], "the open board's sound is the default: effects at their default volume, not muted");
  await board.keyboard.press("Escape");
  eq(boardErrors, [], "no page errors on the board");
  await ctx.close();
} finally {
  await close();
}
console.log(`settings-play-defaults: ${checks} checks passed`);
