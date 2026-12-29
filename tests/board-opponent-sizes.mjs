/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   THE OPPONENTS' BOARDS AND CARDS, LARGER (ROB-777; Rob, 2026-12-29: "Need an option in Camera to 'Increase Opponent Boards'
   and Increase Opponent Cards sizes"). In a real browser, in Realm and Playmat:

     1. Camera's Sizes has Opponent boards and Opponent cards, from 100% (today's size) to the most this window has room for.
        A press on the slider and the arrow keys both move them, live.
     2. At 100% the boards, the cards and your own board are laid out as they are with neither size given.
     3. Opponent boards makes every opponent's board taller and leaves its cards the size they were. Opponent cards makes the cards
        larger, and a board whose rows would not stand in it taller.
     4. At the most of both, with one, two and three opponents, at 1440x900, 1366x640 and 1280x720, and at a Playable area of 100%
        and 200%: every opponent's board and name is in the window, over no other board, not over yours, the action pop-up nor the
        turn box; your board and its piles are in the window; and the first card of every opponent's row and each pile is whole
        inside its own board.
     5. In Playmat your own mat is made lower and is the same again at 100%, and what is kept of it does not change; a larger
        card shows how many lands are in its stack.
     6. Kept on this device over a reload; a window too small shows them as large as it can and a larger one gives them back; Reset camera
        and Restore Play defaults put them back.
     7. A press on a larger card reaches that card; a card offered as a target is lit where it lies, and a press opens it. In combat the hologram stands on the
        attacker's card at its new size, also when the size changes in the fight, and your whole side is in the window (ROB-766).
     8. With the drawers open, no opponent's board is under one.
     9. On a phone, which shows one board at a time, neither row is offered.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-opponent-sizes.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m} (${a} and ${b})`);

const BOARDS = "cm-board-opponents-v1", CARDS = "cm-board-opponent-cards-v1", MOST = {[BOARDS]: "500", [CARDS]: "500"};
const {browser, base, stub, close} = await openBrowser({name: "board-opponent-sizes", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "sizes00001";
let rev = sample.revision;
/* The sample's four-player table, or the same with fewer opponents. */
const at = (n, more = {}) => {
  const v = structuredClone(sample);
  v.revision = ++rev; v.decision = more.decision || null; v.state.players = v.state.players.filter((p) => p.playerId <= n);
  if (more.phase) v.state.phase = more.phase;
  v.state.combat = more.attacks ? {attacks: more.attacks} : null;
  return v;
};

async function board({view = "full", width = 1440, height = 900, n = 3, keep = {}, phone = false} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block", ...(phone ? {hasTouch: true} : {})});
  await context.addInitScript(([view, keep]) => {
    if (localStorage.getItem("cm-board-view")) return;   /* a reload keeps what the player kept */
    for (const [k, v] of Object.entries({"cm-board-view": view, "cm-board-view-switched": "1", "crankmagic-audio-muted": "true", "cm-stage-land-draw": "still", "cm-play-left-drawer": "shut", ...keep})) localStorage.setItem(k, v);
  }, [view, keep]);
  const page = await context.newPage(), errors = [], first = at(n);
  const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
    seats: first.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};
  let socket = null;
  if (stub) await stub(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "sizes@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {socket = ws; ws.send(JSON.stringify({type: "view", view: first}));});
  const ready = async () => {
    await page.locator("#cm-board .cm-mat.is-you .cm-bcard[data-card]").first().waitFor({timeout: 60000});
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(350);
  };
  await page.goto(`${base}/index.html#table?id=${TABLE}`); await ready();
  const settle = (ms = 200) => page.waitForTimeout(ms);
  const send = async (more) => {socket.send(JSON.stringify({type: "view", view: at(n, more)})); await settle(400);};
  const read = () => page.evaluate(() => {
    const $ = (s, el = document.querySelector("#cm-board")) => el.querySelector(s), all = (s, el = document.querySelector("#cm-board")) => [...el.querySelectorAll(s)];
    const box = (el) => {if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? [r.left, r.top, r.right, r.bottom] : null;};
    const mine = $(".cm-mat.is-you");
    const at = $(".cm-stage-region").getBoundingClientRect(), capFoot = $(".cm-stage-caption").getBoundingClientRect().bottom;
    /* a board's left side, at its top and at the turn box's foot */
    const beside = (el) => {
      const marks = ["left:0;top:0", "left:0;bottom:0"].map((s) => {const i = document.createElement("i"); i.style.cssText = `position:absolute;width:0;height:0;${s}`; el.append(i); const r = i.getBoundingClientRect(); i.remove(); return [r.left, r.top];}), [[x0, y0], [x1, y1]] = marks;
      return [x0, capFoot > y0 ? x0 + (x1 - x0) * Math.min(1, (capFoot - y0) / (y1 - y0)) : x0];
    };
    /* a card's foot as it stands upright: one turned 30 degrees reaches past its own slot at the corners, by design */
    const foot = (c) => {const b = c.getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight; return c.classList.contains("is-tapped") ? (b.top + b.bottom) / 2 + b.height / 2 * h / (w * .5 + h * .866) : b.bottom;};
    return {
      rears: all(".cm-stage-rear").map((el) => ({beside: beside(el), seat: el.dataset.seat, box: box(el), name: box($(".cm-stage-seat-label, .cm-stage-boardname", el)), card: $(".cm-board-cards .cm-bcard[data-card]", el).offsetWidth, tall: el.offsetHeight,
        firsts: all(".cm-board-cards", el).map((row) => box($(".cm-bcard[data-card]", row))).filter(Boolean), piles: all(".cm-board-pile", el).map(box), mat: box($(".cm-mat", el)), lands: box($(".cm-land-count", el)),
        cut: [".cm-board-field", ".cm-board-lands"].map((z) => {const zone = $(z, el), c = $(".cm-bcard[data-card]", zone); return c ? {by: Math.round(foot(c) - zone.getBoundingClientRect().bottom), cue: zone.scrollHeight > zone.clientHeight + 1 ? 10 : 1} : {by: 0, cue: 1};})})),
      mine: box(mine), mineName: box($(".cm-stage-slot .cm-stage-boardname")), minePiles: all(".cm-board-pile", mine).map((el) => [el.dataset.zone, box(el)]), mineCard: $(".cm-bcard[data-card]", mine).offsetWidth,
      action: box($(".cm-stage-actions")), caption: box($(".cm-stage-caption")), window: [innerWidth, innerHeight], hand: $(".cm-stage-hand").getBoundingClientRect().top, top: at.top};
  });
  const menu = async (open = true) => {if (open !== !!await page.locator("#cm-board .cm-stage-camera .cm-drop").count()) {await page.locator("[data-action=board-camera]").click(); await settle(250);}};
  const slider = (k) => page.locator(`#cm-board [data-stage-others="${k}"]`);
  const rows = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#cm-board [data-stage-others]")].map((el) => [el.dataset.stageOthers, {min: +el.min, max: +el.max, value: +el.value, said: el.getAttribute("aria-valuetext"), out: el.parentElement.querySelector("output").textContent, name: el.getAttribute("aria-label")}])));
  const kept = () => page.evaluate(([a, b]) => [localStorage.getItem(a), localStorage.getItem(b)], [BOARDS, CARDS]);
  return {context, page, errors, ready, settle, send, read, menu, slider, rows, kept};
}
const lap = (a, b) => a && b ? Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1 : false;
const inside = (a, b, tol = 1.5) => a[0] >= b[0] - tol && a[1] >= b[1] - tol && a[2] <= b[2] + tol && a[3] <= b[3] + tol;
const tall = (b) => b[3] - b[1];

/* 4. */
function whole(r, n, name) {
  const win = [0, r.top, r.window[0], r.window[1]];
  eq(r.rears.length, n, `${name}: ${n} opponents' boards`);
  for (const [i, o] of r.rears.entries()) {
    ok(inside(o.box, win) && inside(o.name, win), `${name}: opponent ${i + 1}'s board and name are in the window (${o.box.map(Math.round)})`);
    ok(![r.mine, r.mineName, r.action, ...r.rears.filter((x) => x !== o).map((x) => x.box)].some((b) => lap(o.box, b)), `${name}: opponent ${i + 1}'s board is over no other board, not yours nor the action pop-up`);
    ok(!lap([Math.min(...o.beside), o.box[1], ...o.box.slice(2)], r.caption), `${name}: nor the turn box`);   /* a far board's side leans: where it is beside the box, not where its foot is */
    ok(o.firsts.length >= 2 && o.firsts.every((c) => inside(c, o.box)), `${name}: the first card of each of opponent ${i + 1}'s rows is inside their board`);
    ok(o.cut.every((d) => d.by <= d.cue), `${name}: and stands whole in its row, but for the 10px a battlefield with more below is cut by to show it (ROB-700) (${JSON.stringify(o.cut)})`);
    ok(o.piles.length === 4 && o.piles.every((p) => inside(p, o.box) && !lap(p, o.name)), `${name}: with their four piles, off their name`);
  }
  ok(inside(r.mine, win), `${name}: your board is in the window (${r.mine.map(Math.round)})`);
  ok(["library", "graveyard"].every((z) => r.minePiles.some(([k, b]) => k === z && inside(b, win))), `${name}: with your library and graveyard`);
}
const same = (a, b, name) => {
  for (const [i, o] of a.rears.entries()) {near(tall(o.box), tall(b.rears[i].box), .6, `${name}: opponent ${i + 1}'s board is as tall`); eq(o.card, b.rears[i].card, `${name}: with cards as large`);}
  ok(a.mine.every((v, i) => Math.abs(v - b.mine[i]) <= 1), `${name}: and your board is where it was (${a.mine.map(Math.round)}; ${b.mine.map(Math.round)})`);
};

async function largest(view, width, height, n, area) {
  const name = `${view === "full" ? "Realm" : "Playmat"} ${width}x${height}, ${n} opponent${n > 1 ? "s" : ""}, area ${area}`;
  const b = await board({view, width, height, n, keep: {"cm-board-area-v1": String(area)}}), rest = await b.read();
  await b.menu(); const at100 = await b.rows(); await b.slider("boards").focus(); await b.page.keyboard.press("End"); await b.slider("foes").focus(); await b.page.keyboard.press("End"); await b.menu(false); await b.settle();
  const most = await b.read();
  ok(at100.boards.max >= 130 && at100.foes.max >= 140, `${name}: there is room to grow (${at100.boards.max}% and ${at100.foes.max}%)`);
  whole(most, n, name);
  ok(most.rears.every((o) => o.piles.every((p) => o.mat[3] - p[3] >= 3)), `${name}: every pile and its count stand inside the outline a seat's marker color draws (${most.rears.map((o) => (o.mat[3] - Math.max(...o.piles.map((p) => p[3]))).toFixed(1))}px over the foot)`);
  ok(most.rears.every((o, i) => o.tall > rest.rears[i].tall * 1.25 && o.card > rest.rears[i].card * 1.35), `${name}: and both are larger (${rest.rears[0].tall} to ${most.rears[0].tall}px, cards ${rest.rears[0].card} to ${most.rears[0].card}px)`);
  eq(b.errors, [], `${name}: no page errors`);
  if (process.env.SIZES_SAY) console.log(`${name}: boards to ${at100.boards.max}%, cards to ${at100.foes.max}%`);
  await b.context.close();
}

/* 1, 2, 3, 5, 6. */
async function sliders(view) {
  const name = view === "full" ? "Realm" : "Playmat", b = await board({view}), {page} = b, rest = await b.read();
  const rectKey = () => page.evaluate(() => localStorage.getItem("cm-board-mat-rect-v1"));
  /* 2. the stage's own geometry with neither size given is the one with both at 100 */
  ok(await page.evaluate((view) => {
    const say = (g) => JSON.stringify([g.rear, g.front, g.planeHeight]), o = {seats: view === "full" ? 3 : 4, tilt: 38, reach: .1, land: {}, rearMin: 191, rearLabel: 49, reserve: 220, top: 76, labelH: 24}, f = view === "full" ? CrankStage.geometry : CrankStage.flatGeometry;
    return [[1440, 900], [1366, 640], [2560, 1300]].every(([w, h]) => [100, 160, 200].every((area) => say(f(w, h, {...o, area})) === say(f(w, h, {...o, area, boards: 100, foes: 100})) && say(f(w, h, {...o, area})) !== say(f(w, h, {...o, area, boards: 130}))));
  }, view), `${name}: 100% is the layout with neither size given, and 130% is not`);
  await b.menu();
  let r = await b.rows();
  eq([r.boards.name, r.foes.name, r.boards.min, r.boards.value, r.foes.min, r.foes.value], ["Opponent boards", "Opponent cards", 100, 100, 100, 100], `${name}: Camera has both, at 100%, the least`);
  ok(await page.evaluate(() => [...document.querySelectorAll("#cm-board .cm-camera-row>span:nth-child(2)")].every((el) => el.getBoundingClientRect().height < 24)), `${name}: every row's name is on one line`);
  /* 3. boards alone, by a press on the slider */
  const box = await b.slider("boards").boundingBox();
  await page.mouse.click(box.x + box.width * .6, box.y + box.height / 2); await b.settle();
  r = await b.rows(); let now = await b.read();
  ok(r.boards.value > 120 && r.boards.value < r.boards.max && r.boards.out === `${r.boards.value}%` && r.boards.said === r.boards.out, `${name}: a press on Opponent boards sets it, and it says so (${JSON.stringify(r.boards)})`);
  for (const [i, o] of now.rears.entries()) {near(o.tall / rest.rears[i].tall, r.boards.value / 100, .03, `${name}: opponent ${i + 1}'s board is that much taller`); eq(o.card, rest.rears[i].card, `${name}: its cards are the size they were`);}
  ok(tall(now.mine) < tall(rest.mine), `${name}: the room is your side's`);
  eq(await b.kept(), [String(r.boards.value), null], `${name}: and it is kept`);
  await b.slider("boards").focus(); await page.keyboard.press("Home"); await b.settle();
  same(await b.read(), rest, `${name}, back at 100%`);
  /* cards alone, by the keyboard */
  await b.slider("foes").focus(); for (let i = 0; i < 50; i += 1) await page.keyboard.press("ArrowRight"); await b.settle();
  r = await b.rows(); now = await b.read();
  eq([r.foes.value, r.foes.out, (await b.kept())[1]], [150, "150%", "150"], `${name}: fifty presses of the right arrow, Opponent cards at 150%, kept`);
  for (const [i, o] of now.rears.entries()) {near(o.card / rest.rears[i].card, 1.5, .06, `${name}: opponent ${i + 1}'s cards are half as large again`); ok(o.tall > rest.rears[i].tall * 1.1, `${name}: and their board is taller, for its rows`);}
  whole(now, 3, `${name}, cards at 150%`);
  ok(Math.abs(r.boards.min - r.boards.value) <= 1 && r.boards.value > 110, `${name}: Opponent boards says how tall they are, its least now (${r.boards.value}%)`);
  await page.keyboard.press("End"); await b.slider("boards").focus(); await page.keyboard.press("End"); await b.settle();
  const most = await b.read(), top = await b.rows();
  if (view === "focus") {
    ok(most.rears.every((o) => o.lands && inside(o.lands, o.box) && tall(o.lands) >= 10 && o.lands[2] - o.lands[0] >= 24), `${name}: a larger card shows its land stack's count (${JSON.stringify(most.rears.map((o) => o.lands && o.lands.map(Math.round)))})`);
    ok(most.rears.every((o) => Math.abs(o.box[3] - Math.max(...o.piles.map((p) => p[3]))) <= 10), `${name}: a larger board is used to its foot, however few cards are on it (${most.rears.map((o) => Math.round(o.box[3] - Math.max(...o.piles.map((p) => p[3]))))}px under the lower piles)`);
    ok(rest.rears.every((o) => !o.lands || tall(o.lands) <= 1.5), `${name}: which today's thumbnail has no room for`);
  }
  /* 6. a reload, a smaller window and back */
  await b.menu(false); await page.reload(); await b.ready();
  const again = await b.read();
  ok(again.rears.every((o, i) => Math.abs(tall(o.box) - tall(most.rears[i].box)) <= 1 && o.card === most.rears[i].card), `${name}: a reload keeps both`);
  await page.setViewportSize({width: 1366, height: 640}); await b.settle(500);
  whole(await b.read(), 3, `${name}, the window made 1366x640`);
  await page.setViewportSize({width: 1440, height: 900}); await b.settle(500);
  const back = await b.read();
  ok(back.rears.every((o, i) => Math.abs(tall(o.box) - tall(most.rears[i].box)) <= 1), `${name}: and made large again, the boards are as large as before`);
  await b.menu(); eq((await b.rows()).boards.value, top.boards.value, `${name}: the slider says the same`);
  await page.locator("[data-action=board-camera-reset]").click(); await b.settle(400);
  eq(await b.kept(), [null, null], `${name}: Reset camera forgets both`);
  eq(Object.values(await b.rows()).map((x) => x.value), [100, 100], `${name}: and the sliders are at 100%`);
  same(await b.read(), rest, `${name}, after Reset camera`);
  await b.slider("foes").focus(); for (let i = 0; i < 20; i += 1) await page.keyboard.press("ArrowRight"); await b.settle();
  ok(/PLAY_KEYS=\[[^\]]*'cm-board-opponents-v1','cm-board-opponent-cards-v1'/.test(readFileSync(path.join(ROOT, "crankmagic-settings-play.js"), "utf8")), `${name}: Restore Play defaults forgets both`);
  eq(b.errors, [], `${name}: no page errors`);
  await b.context.close();
}
/* 5. a mat the player made their own size, in Playmat */
async function ownMat() {
  const kept = JSON.stringify({x: -330, y: 20, w: 660, h: 340, c: 600}), KEY = "cm-board-mat-rect-v1";
  const b = await board({view: "focus", keep: {"cm-board-mat-rect-v1": kept}}), rest = await b.read();
  const key = await b.page.evaluate(() => Object.keys(localStorage).find((k) => /mat-rect/.test(k)));
  eq(key, KEY, "Playmat: the mat's own rectangle is kept under its key");
  await b.menu(); await b.slider("boards").focus(); await b.page.keyboard.press("End"); await b.settle();
  const large = await b.read();
  whole(large, 3, "Playmat, your own mat's size");
  near(large.mine[2] - large.mine[0], rest.mine[2] - rest.mine[0], 1, "Playmat: your mat is as wide as you made it");
  ok(tall(large.mine) < tall(rest.mine) * .85 && large.mine[3] <= large.hand + 1, `Playmat: and lower, its foot above the hand (${large.mine.map(Math.round)}; ${rest.mine.map(Math.round)}; ${Math.round(large.hand)})`);
  /* its own size changed meanwhile */
  const width = b.page.locator("#cm-board [data-mat-size=width]"); await width.focus(); await b.page.keyboard.press("ArrowRight"); await b.page.keyboard.press("ArrowLeft"); await b.settle();
  near(tall((await b.read()).mine), tall(large.mine), 2, "Playmat: its width moved, its height stays");
  await b.slider("boards").focus(); await b.page.keyboard.press("Home"); await b.settle();
  const back = await b.read();
  near(tall(back.mine), tall(rest.mine), 2, "Playmat: at 100% again your mat is as tall as you made it"); near(back.mine[1], rest.mine[1], 2, "Playmat: and where it was");
  eq(b.errors, [], "Playmat, your own mat: no page errors");
  await b.context.close();
}

/* 7. */
const middle = (page, id) => page.evaluate((id) => {
  const el = document.querySelector(`#cm-board .cm-stage-rear .cm-bcard[data-card="${id}"]`), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  return {x, y, w: r.width, hit: document.elementFromPoint(x, y)?.closest(".cm-bcard")?.dataset.card === String(id)};
}, id);
async function targets(view) {
  const name = view === "full" ? "Realm" : "Playmat", b = await board({view, keep: MOST}), foes = [549, 493, 574];
  for (const id of foes) {const m = await middle(b.page, id); ok(m.hit, `${name}: a press in the middle of opponent card ${id} reaches it (${Math.round(m.w)}px wide)`);}
  await b.send({decision: {id: "choose-targets:900:0", kind: "targets", title: "Choose a target permanent", mode: "one", min: 1, max: 1, options: foes.map((id, index) => ({index, label: `card ${id}`, cardId: id, target: {kind: "object", id}}))}});
  eq(await b.page.evaluate(() => [...document.querySelectorAll("#cm-board .cm-stage-rear .cm-bcard.is-bright[data-card]")].map((el) => Number(el.dataset.card)).sort()), [...foes].sort(), `${name}: with a target to choose, the ones offered are lit where they lie`);
  const m = await middle(b.page, 549); await b.page.mouse.click(m.x, m.y);
  const shown = b.page.getByText("Object #549"); await shown.first().waitFor({timeout: 5000});
  ok(await shown.first().isVisible(), `${name}: and a press on a lit one opens that card`);
  eq(b.errors, [], `${name}, a target: no page errors`);
  await b.context.close();
}
/* The Actions drawer open, and the Stack drawer: the larger boards stand clear of both. */
async function drawers(view) {
  const name = `${view === "full" ? "Realm" : "Playmat"}, both drawers open`, b = await board({view, keep: {...MOST, "cm-play-left-drawer": "open"}});
  await b.page.locator("#cm-board .cm-stage-handle.cm-stage-right").click(); await b.settle(700);
  const r = await b.read(), open = await b.page.evaluate(() => [".cm-stage-rail", ".cm-stage-side"].map((s) => {const el = document.querySelector(`#cm-board ${s}.is-open`)?.getBoundingClientRect(); return el && [el.left, el.top, el.right, el.bottom];}));
  ok(open.every(Boolean), `${name}: they are (${JSON.stringify(open)})`);
  ok(r.rears.every((o) => !lap(o.box, r.caption) && !open.some((d) => lap(o.box, d))), `${name}: no opponent's board is under a drawer or the turn box (${r.rears.map((o) => o.box.map(Math.round))})`);
  eq(b.errors, [], `${name}: no page errors`);
  await b.context.close();
}
async function combat() {
  const b = await board({keep: MOST}), {page} = b, attacks = [{attacker: 549, defender: 0, blocked: true, blockers: [623]}];
  const holo = () => page.evaluate(() => {
    const st = CrankHolo.diagnostics().standees.find((s) => s.card === 549), el = document.querySelector('#cm-board .cm-stage-rear .cm-bcard[data-card="549"]').getBoundingClientRect(), at = document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect();
    const [x, y] = CrankStage.geometryNow().project(st.home.x, st.home.y);
    return {off: Math.hypot(x + at.left - el.left - el.width / 2, y + at.top - el.top - el.height / 2), wide: el.width};
  });
  await b.send({phase: "COMBAT_DECLARE_BLOCKERS", attacks}); await page.locator("#cm-board .cm-combat").first().waitFor();
  await b.settle(600);
  const large = await holo();
  ok(large.off < 4, `combat: the attacker's hologram stands on its larger card (${large.off.toFixed(1)}px off)`);
  const r = await b.read(), win = [0, 0, ...r.window];
  ok(inside(r.mine, win) && r.minePiles.every(([, p]) => !p || inside(p, win)), "combat: your board and piles are in the window (ROB-766)");
  ok(r.rears.every((o) => inside(o.box, win) && !lap(o.box, r.mine)), "combat: and every opponent's board, clear of yours");
  await b.menu(); await b.slider("foes").focus(); await page.keyboard.press("Home"); await b.slider("boards").focus(); await page.keyboard.press("Home"); await b.settle(300);
  const small = await holo();
  ok(small.wide < large.wide * .8 && small.off < 4, `combat: the size changed in the fight, the hologram is on its card still (${small.off.toFixed(1)}px off, the card ${Math.round(large.wide)} to ${Math.round(small.wide)}px)`);
  /* the slider held, not let go: letting go fits the board again, and would hide a hologram left behind */
  const bar = await b.slider("foes").boundingBox();
  await page.mouse.move(bar.x + bar.width * .85, bar.y + bar.height / 2); await page.mouse.down(); await b.settle(300);
  const held = await holo(); await page.mouse.up();
  ok(held.wide > small.wide * 1.3 && held.off < 4, `combat: and with the slider still held (${held.off.toFixed(1)}px off, the card ${Math.round(held.wide)}px)`);
  eq(b.errors, [], "combat: no page errors");
  await b.context.close();
}
/* 9. */
async function phone() {
  const b = await board({view: "focus", width: 390, height: 844, phone: true, keep: MOST});
  await b.menu();
  ok(await b.page.locator("#cm-board .cm-stage-camera .cm-camera-row").count() > 0, "phone: Camera is open");
  eq(await b.page.locator("#cm-board [data-stage-others]").count(), 0, "phone: it offers neither, one board being shown at a time");
  ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "phone: nothing runs off the side");
  eq(b.errors, [], "phone: no page errors");
  await b.context.close();
}

try {
  const jobs = [() => sliders("full"), () => sliders("focus"), ownMat, () => targets("full"), () => targets("focus"), () => drawers("full"), () => drawers("focus"), combat, phone,
    ...[[1440, 900], [1366, 640], [1280, 720]].flatMap(([w, h]) => [1, 2, 3].flatMap((n) => [() => largest("full", w, h, n, 100), () => largest("full", w, h, n, 200), () => largest("focus", w, h, n, 100)]))], failed = [];
  await Promise.all([0, 1].map(async () => {while (jobs.length) await jobs.shift()().catch((e) => failed.push(e));}));   /* two boards at a time; every one reports */
  for (const e of failed) console.error(e.message.split("\n").slice(0, 6).join("\n"));
  if (failed.length) process.exitCode = 1;
} finally {await close();}
if (!process.exitCode) console.log(`board-opponent-sizes: ${checks} checks passed`);
