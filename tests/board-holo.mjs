/* THE HOLOGRAM STANDEES AND THE CAMERA INTO THE FIGHT (ROB-369, H0; crankmagic-holo.js, crankmagic-board.js), in a real
 * Chromium, on a recorded four-player view (docs/reference/replit-sample-views.json, view 30) played through one combat:
 * Friend's flier attacks you and your creature blocks it; Friend's other creature attacks AI 3 and is not blocked.
 *
 *   1. In 3D, the declared attackers stand up from their cards and nothing else does; each standee's foot is on its card;
 *      its picture is the card's own art, cropped (Rob, December 26, 2026: "B: true color, narrow").
 *   2. They travel with the attack: the attackers toward what they attack; the blocker out to meet its attacker, the two
 *      apart and face to face; at combat damage the unblocked one runs on, and smoke rises at the clash.
 *   3. A creature that leaves the battlefield dissolves; at the end of combat the rest go back and sink; none is left.
 *   4. A face-down attacker's standee is the card back, never its art.
 *   5. The camera eases into the fight and back out at the end of combat; a wheel during the fight keeps the view where
 *      the player put it, and nothing eases back.
 *   6. Effects at 0: standees, but no glow and no smoke. Holograms off: none. Focus: none.
 *   7. Reduce motion: the standees stand still on their cards, no smoke, and the camera does not move.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure. The land is drawn as its
 * still (cm-stage-land-draw), so a browser without a graphics card runs it at speed; the standees are page elements.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (cond, msg) => {checks++; assert.ok(cond, msg);};
const eq = (a, b, msg) => {checks++; assert.deepEqual(a, b, msg);};

const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table = {tableId: "holo01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
/* Friend (seat 1) attacks: Geist of Saint Thalia (549, flying) at you, blocked by your Proft (623); Containment Construct (642) at AI 3. */
const FLIER = 549, RUNNER = 642, BLOCKER = 623;
const clone = (x) => JSON.parse(JSON.stringify(x));
let rev = sample.revision;
function at(phase, attacks, edit) {
  const v = clone(sample);
  v.revision = ++rev; v.decision = null; v.waitingOn = [1]; v.state.phase = phase; v.state.combat = attacks ? {attacks} : null;
  for (const p of v.state.players) for (const c of p.zones.Battlefield.cards) if (attacks && [FLIER, RUNNER].includes(c.cardId)) c.tapped = true;
  edit?.(v);
  return v;
}
const atk = (blocked) => [{attacker: FLIER, defender: 0, blocked, blockers: blocked ? [BLOCKER] : []}, {attacker: RUNNER, defender: 3, blocked: false, blockers: []}];
const gone = (v) => {const p = v.state.players[1]; p.zones.Battlefield.cards = p.zones.Battlefield.cards.filter((c) => c.cardId !== FLIER);};
const VIEWS = {
  main: () => at("MAIN1", null),
  declared: () => at("COMBAT_DECLARE_ATTACKERS", atk(false)),
  blocked: () => at("COMBAT_DECLARE_BLOCKERS", atk(true)),
  damage: () => at("COMBAT_DAMAGE", atk(true)),
  died: () => at("COMBAT_END", atk(true), gone),
  after: () => at("MAIN2", null, gone),
  faceDown: () => at("COMBAT_DECLARE_ATTACKERS", atk(false), (v) => {const c = v.state.players[1].zones.Battlefield.cards.find((x) => x.cardId === RUNNER); Object.assign(c, {faceDown: true, name: null});}),
};

const {browser, base, stub, close} = await openBrowser({name: "board-holo", flag: "GEOMETRY_REQUIRED"});
async function board({reduced = false, play = {}} = {}) {
  const context = await browser.newContext({viewport: {width: 1600, height: 900}, ...(reduced ? {reducedMotion: "reduce"} : {}), serviceWorkers: "block"});
  await context.addInitScript(() => {localStorage.setItem("cm-board-view", "full"); localStorage.setItem("crankmagic-audio-muted", "true"); localStorage.setItem("cm-stage-land-draw", "still");
    (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__holoApp = C;});   /* the app, to set the Play preferences as Settings keeps them */});
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (stub) await stub(page);
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "holo@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.route(/\/assets\/environments\/[^/?]+\.webm(\?.*)?$/, (r) => r.abort());
  let socket = null;
  await page.routeWebSocket(/\/api\/tables\/holo01\/connect$/, (ws) => {socket = ws; ws.send(JSON.stringify({type: "view", view: VIEWS.main()}));});
  await page.goto(`${base}/index.html#table?id=holo01`);
  await page.locator("#cm-board .cm-stage-top").first().waitFor({timeout: 60000});
  await page.evaluate((p) => {const s = globalThis.__holoApp.state; s.preferences = {...(s.preferences || {}), play: {...((s.preferences || {}).play || {}), ...p}};}, play);
  await page.waitForTimeout(800);
  const send = async (name) => {socket.send(JSON.stringify({type: "view", view: VIEWS[name]()})); await page.waitForTimeout(150);
    await page.waitForFunction(() => !globalThis.CrankHolo?.diagnostics().animating, null, {timeout: 15000}); await page.waitForTimeout(120);};
  const holo = () => page.evaluate(() => globalThis.CrankHolo.diagnostics());
  const eye = () => page.evaluate(() => globalThis.CrankStage.geometryNow()?.camera.eye.map((n) => Math.round(n)) ?? null);
  return {context, page, errors, send, holo, eye};
}
const byCard = (d) => Object.fromEntries(d.standees.map((s) => [s.card, s]));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* 1 to 5: the combat in 3D, Effects at their default. */
{
  const {context, page, errors, send, holo, eye} = await board();
  await send("main");
  const rest = await eye();
  eq((await holo()).standees.length, 0, "no combat, no standees");
  ok(rest, "the 3D view has a camera");

  await send("declared");
  let d = await holo(), s = byCard(d);
  eq(d.standees.map((x) => x.card).sort(), [FLIER, RUNNER].sort(), "the two declared attackers stand up, and nothing else does");
  ok(d.standees.every((x) => x.role === "attacker" && !x.back), "as attackers, with their art");
  ok(s[FLIER].flying && !s[RUNNER].flying, "the flier is known as one from the view's keywords");
  const shape = await page.evaluate((ids) => ids.map((id) => {
    const el = document.querySelector(`.cm-holo[data-card="${id}"]`), img = el?.querySelector("img"), card = document.querySelector(`.cm-stage-region .cm-bcard[data-card="${id}"] img`);
    return {el: !!el, hidden: el?.getAttribute("aria-hidden") ?? el?.closest("[aria-hidden]")?.getAttribute("aria-hidden"), src: img?.getAttribute("src"), cardSrc: card?.getAttribute("src"),
      transform: el ? getComputedStyle(el).transform : "", pointer: el ? getComputedStyle(el).pointerEvents : ""};
  }), [FLIER, RUNNER]);
  for (const x of shape) {
    ok(x.el && x.hidden === "true" && x.pointer === "none", "a standee is a picture, hidden from assistive technology and never pressed");
    ok(x.src && x.src === x.cardSrc, "its picture is the very image the board shows for the card");
    ok(/^matrix3d\(/.test(x.transform), "it is set on the table by the stage's matrix");
  }
  const crop = await page.evaluate(() => globalThis.CrankHolo.CROP);
  eq(crop, {x: .2, y: .11, w: .6, h: .46}, "cropped to the middle of the art window (Rob's B)");
  for (const id of [FLIER, RUNNER]) ok(dist(s[id].at, s[id].home) > 20, `attacker ${id} has gone forward off its card`);
  const declaredEye = await eye();
  ok(JSON.stringify(declaredEye) !== JSON.stringify(rest), "the camera has moved into the fight");

  await send("blocked");
  d = await holo(); s = byCard(d);
  eq(d.standees.map((x) => x.card).sort(), [FLIER, RUNNER, BLOCKER].sort(), "the blocker stands up too");
  eq(s[BLOCKER].role, "blocker", "as a blocker");
  ok(dist(s[BLOCKER].at, s[BLOCKER].home) > 5, "the blocker steps out from its card");
  ok(dist(s[FLIER].at, s[BLOCKER].home) < dist(s[FLIER].home, s[BLOCKER].home), "the blocked flier goes toward its blocker");
  ok(dist(s[FLIER].at, s[BLOCKER].at) > 20, "and the two stand apart, face to face, not on top of each other");
  const runnerDeclared = s[RUNNER].at;

  {
    const p = page.evaluate(() => new Promise((res) => {let most = 0; const t0 = performance.now(); const f = () => {most = Math.max(most, globalThis.CrankHolo.diagnostics().puffs); if (performance.now() - t0 < 1800) requestAnimationFrame(f); else res(most);}; requestAnimationFrame(f);}));
    await send("damage");
    ok(await p > 0, "combat damage raises smoke at the clash");
  }
  d = await holo(); s = byCard(d);
  ok(dist(s[RUNNER].at, s[RUNNER].home) > dist(runnerDeclared, s[RUNNER].home) + 20, "the unblocked attacker runs on toward the board it attacks");

  await send("died");
  d = await holo(); s = byCard(d);
  ok(!s[FLIER], "the flier, gone from the battlefield, has dissolved");
  ok(s[RUNNER] && s[BLOCKER], "the others still stand until combat ends");

  await send("after");
  await page.waitForFunction(() => globalThis.CrankHolo.diagnostics().standees.length === 0, null, {timeout: 5000});
  eq(await page.evaluate(() => document.querySelectorAll(".cm-holo, .cm-holo-glow").length), 0, "after combat every standee has sunk into its card and is gone");
  await page.waitForTimeout(900);
  eq(await eye(), rest, "and the camera has eased back to where it was");

  /* The player moves the camera mid-fight: it stays. */
  await send("declared");
  await page.waitForTimeout(900);
  const mid = await eye();
  const drawn = () => page.evaluate((id) => document.querySelector(`.cm-holo[data-card="${id}"]`)?.style.transform || "", RUNNER);
  const before = await drawn();
  const bare = await page.evaluate(() => {const r = document.querySelector(".cm-stage-region").getBoundingClientRect();
    for (let y = r.top + r.height * .45; y < r.bottom - 20; y += 9) for (let x = r.left + r.width * .4; x < r.right - 40; x += 9) if (document.elementFromPoint(x, y)?.matches(".cm-stage-canvas, .cm-stage-region, .cm-stage-front, .cm-mat, .cm-mat-grid, .cm-board-field")) return {x, y};
    return null;});
  ok(bare, "there is bare ground to turn the wheel over");
  await page.mouse.move(bare.x, bare.y);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(400);
  const moved = await eye();
  ok(JSON.stringify(moved) !== JSON.stringify(mid), "the wheel moves the camera during the fight");
  const after = await drawn();
  ok(before && after && after !== before, "the standing standees move with the camera, drawn by the stage as it moves");
  await send("after");
  await page.waitForTimeout(900);
  eq(await eye(), moved, "after combat it stays where the player put it: nothing eases back");

  /* Face down: the attacker stands with its art, then turns face down in the same fight (a manifest, a morph's
     opponent's view). Its standee becomes the card back, as the board's own card does, and keeps none of the old picture. */
  const look = (id) => page.evaluate((id) => {const el = document.querySelector(`.cm-holo[data-card="${id}"]`);
    return el && {imgs: el.querySelectorAll("img").length, scans: el.querySelectorAll(".cm-holo-scan").length, back: el.classList.contains("is-back"),
      card: document.querySelectorAll(`.cm-stage-region .cm-bcard[data-card="${id}"] img`).length};}, id);
  await send("declared");
  let r = await look(RUNNER);
  ok(r && r.imgs === 1 && !r.back, "the attacker first stands with its own art");
  await send("faceDown");
  d = await holo(); s = byCard(d); r = await look(RUNNER);
  eq(r?.card, 0, "the board shows the face-down card with no picture");
  ok(s[RUNNER]?.back, "a face-down attacker's standee is the card back");
  ok(r?.back, "and it is drawn as the card back");
  eq(r?.imgs, 0, "with no picture in it at all, the old one gone too");
  eq(r?.scans, 1, "and one set of scanlines, not one left from its art");

  /* Focus: none. */
  await page.locator('[data-action="board-camera"]').first().click();
  await page.locator('[data-action="board-view"][data-view="focus"]').first().click();
  await page.waitForTimeout(1200);
  eq(await page.evaluate(() => document.querySelector("#cm-board")?.dataset.view), "focus", "the board is in Focus");
  eq(await page.evaluate(() => document.querySelectorAll(".cm-holo").length), 0, "Focus draws no standees");
  eq(errors, [], "no page errors");
  await context.close();
}

/* 6. Effects at 0, then Holograms off. */
{
  const {context, send, holo, page, errors} = await board({play: {effects: 0}});
  await send("main"); await send("blocked");
  const p = page.evaluate(() => new Promise((res) => {let most = 0; const t0 = performance.now(); const f = () => {most = Math.max(most, globalThis.CrankHolo.diagnostics().puffs); if (performance.now() - t0 < 1500) requestAnimationFrame(f); else res(most);}; requestAnimationFrame(f);}));
  await send("damage");
  const d = await holo();
  eq(d.standees.length, 3, "Effects at 0: the standees still stand");
  eq(await p, 0, "but no smoke rises");
  eq(await page.evaluate(() => [...document.querySelectorAll(".cm-holo-glow")].filter((g) => !g.hidden).length), 0, "and no glow lies under them");
  eq(errors, [], "no page errors");
  await context.close();
}
{
  const {context, send, holo, page} = await board({play: {holograms: false}});
  await send("main"); await send("blocked");
  eq((await holo()).standees.length, 0, "Holograms off: no standees");
  eq(await page.evaluate(() => document.querySelectorAll(".cm-holo-layer").length), 0, "and no layer for them");
  await context.close();
}

/* 7. Reduce motion. */
{
  const {context, send, holo, eye, page, errors} = await board({reduced: true});
  await send("main");
  const rest = await eye();
  await send("blocked");
  let d = await holo();
  eq(d.standees.length, 3, "Reduce motion: the fighters' standees stand");
  ok(d.standees.every((s) => s.home.x === s.at.x && s.home.y === s.at.y && !s.moving && !s.life), "still, on their cards: nothing rises or travels");
  eq(await eye(), rest, "the camera does not move");
  const p = page.evaluate(() => new Promise((res) => {let most = 0; const t0 = performance.now(); const f = () => {most = Math.max(most, globalThis.CrankHolo.diagnostics().puffs); if (performance.now() - t0 < 1200) requestAnimationFrame(f); else res(most);}; requestAnimationFrame(f);}));
  await send("damage");
  eq(await p, 0, "no smoke");
  d = await holo();
  ok(d.standees.every((s) => s.home.x === s.at.x && s.home.y === s.at.y), "no lunge, no run");
  eq(await page.evaluate(() => getComputedStyle(document.querySelector(".cm-holo-scan")).animationName), "none", "and the scanlines stand still");
  const dying = page.evaluate(() => new Promise((res) => {let most = 0; const t0 = performance.now(); const f = () => {const d = globalThis.CrankHolo.diagnostics(); most = Math.max(most, d.puffs + d.standees.filter((s) => s.life).length); if (performance.now() - t0 < 1200) requestAnimationFrame(f); else res(most);}; requestAnimationFrame(f);}));
  await send("died");
  eq(await dying, 0, "a creature that dies does not dissolve: its standee is simply gone");
  eq((await holo()).standees.filter((s) => s.card === FLIER).length, 0, "the dead flier's standee is gone");
  await send("after");
  eq((await holo()).standees.length, 0, "at the end of combat they are gone at once");
  eq(errors, [], "no page errors");
  await context.close();
}

await close();
console.log(`board-holo: ${checks} checks passed`);
