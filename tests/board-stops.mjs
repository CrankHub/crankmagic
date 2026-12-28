/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* WHAT THE BOARD SAYS WHEN IT STOPS FOR YOU (Linear ROB-733; findings B5, B6 and B7), against a real GameTable on the flags a
 * real table sets: Rob in the browser, Maya and Luke answered here. tests/room-stops.mjs holds the room's half.
 *
 *   1. On Maya's turn the control reads "Yield until my turn"; one press, and the board says Stop yielding.
 *   2. Yielding, Maya's Journey to Nowhere at his Solemn Simulacrum asks him, over the buttons: *Journey to Nowhere* ⤳ *Solemn
 *      Simulacrum*, each a press from its card, the live region saying the same; the target keeps its outline.
 *   3. Her creature attacks him with nothing to block it: *Soul Warden* ⚔ *You*, and again he is asked.
 *   4. Neither moves the boards under the buttons (ROB-697), and he is yielding still.
 *   5. In his own Main 1, with nothing left to play, the button reads Next step and the turn waits.
 *
 *     UAT_PLAYWRIGHT=.../playwright/index.js UAT_CHROME=.../chrome.exe UAT_SHOTS=<folder> node tests/board-stops.mjs
 */
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdirSync, readFileSync} from "node:fs";
import path from "node:path";
import {GameTable, tableCards} from "../cloud/game-room.mjs";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-stops", flag: "GEOMETRY_REQUIRED"});
let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const EMAILS = ["rob@example.com", "maya@example.com", "luke@example.com"], NAMES = ["Rob", "Maya", "Luke"], TABLE = "boardstops01";
let clock = Date.parse("2026-12-28T18:00:00Z"), queue = Promise.resolve();
const map = new Map(), sockets = [], latest = [null, null, null];
const ctx = {storage: {get: async (k) => map.get(k), put: async (k, v) => {map.set(k, v);}, delete: async (k) => map.delete(k),
  list: async ({prefix}) => new Map([...map].filter(([k]) => k.startsWith(prefix)).sort()), setAlarm: async () => {}, deleteAlarm: async () => {}},
acceptWebSocket: (s, tags) => {s.tags = tags; sockets.push(s);}, getWebSockets: () => sockets.filter((s) => !s.closed), getTags: (s) => s.tags};
const table = new GameTable(ctx, {}, {cards: tableCards, now: () => clock});
const serial = (fn) => (queue = queue.then(fn, fn));
const call = (p, who, body) => serial(async () => {
  const r = await table.fetch(new Request(`https://table.internal${p}`, {method: "POST", headers: {"content-type": "application/json", "x-crankmagic-email": EMAILS[who]}, body: JSON.stringify(body)}));
  assert.ok(r.status < 300, `${p}: ${r.status} ${await r.clone().text()}`);
  return r.json();
});
const join = (who, server) => serial(async () => {
  table.socketPair = () => [{}, server];
  table.upgraded = () => ({status: 101});
  await table.fetch(new Request("https://table.internal/connect", {headers: {upgrade: "websocket", "x-crankmagic-email": EMAILS[who]}}));
});
const DECKS = [["Mountain", "Solemn Simulacrum", "Mountain", "Mountain"], ["Plains", "Journey to Nowhere", "Plains", "Soul Warden"], ["Forest"]];
await call("/table/create", 0, {tableId: TABLE, hostName: "Rob", seats: [{kind: "human", name: "Maya"}, {kind: "human", name: "Luke"}]});
for (const who of [1, 2]) await call("/table/join", who, {code: (await call("/table/invite", 0, {seatId: who})).invite.code});
for (const who of [0, 1, 2]) await call("/table/deck", who, {seatId: who, deck: {name: `${NAMES[who]}'s deck`, commander: ["Teysa Karlov"], cards: Array.from({length: 99}, (_, i) => DECKS[who][i % DECKS[who].length])}});
for (const who of [0, 1, 2]) await call("/table/ready", who, {ready: true});
await call("/table/start", 0, {});
clock += 10000; await serial(() => table.alarm());
const wires = [];
for (const who of [0, 1, 2]) {
  wires[who] = {tags: null, closed: false, send(f) {const x = JSON.parse(f); if (x.view) latest[who] = x.view;}, close() {this.closed = true;}};
  await join(who, wires[who]);
}
const frame = (who, body) => serial(() => table.webSocketMessage(wires[who], JSON.stringify(body)));
const answer = (who, indices) => frame(who, {type: "act", actionId: randomUUID(), revision: latest[who].revision, kind: "answer", choiceId: latest[who].decision.id, indices: [indices].flat()});
const waitingOn = () => NAMES.findIndex((_, i) => latest[i]?.decision);
const field = (who, name) => latest[0].state.players[who].zones.Battlefield.cards.filter((c) => c.name === name);
const opt = (d, act, label = "") => d.options.find((o) => o.act === act && String(o.label).includes(label));
/* One answer for whoever is asked: a land, then what `cast` allows; aimed at the Solemn; attacking Rob if `attack`. */
async function step({cast = [[], [], []], attack = false} = {}) {
  await queue;
  const who = waitingOn(), v = latest[who], d = v.decision, mine = v.state.turnPlayerId === who, main = /^MAIN/.test(v.state.phase) && !v.state.stack.length;
  if (d.kind === "priority") {
    const land = mine && main && opt(d, "play-land"), spell = mine && main && cast[who].filter((n) => n === "Journey to Nowhere" || !field(who, n).length).map((n) => opt(d, "cast", n)).find(Boolean);
    return answer(who, (land || spell || opt(d, "pass")).index);
  }
  if (d.id.startsWith("declare-attackers")) {
    const one = attack && who === 1 && d.options.find((o) => o.defender === 0 || /Rob/.test(`${o.label} ${o.detail ?? ""}`));
    return answer(who, one ? [one.index] : []);
  }
  if (d.mode === "order") return answer(who, d.options.map((o) => o.index));
  const solemn = d.options.find((o) => /Solemn/.test(o.label));
  return answer(who, solemn && d.max > 0 ? [solemn.index] : d.mode === "many" ? d.options.slice(0, d.min).map((o) => o.index) : d.options[0].index);
}
async function until(test, how, limit = 1500) {
  for (let n = 0; n < limit; n += 1) {await queue; if (test()) return; await step(how);}
  throw new Error(`the game did not get there (turn ${latest[0].state.turn}, ${latest[0].state.phase})`);
}
const turnOf = (who) => latest[0].state.turnPlayerId === who;

const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const shot = async (page, name) => {if (process.env.UAT_SHOTS) {mkdirSync(process.env.UAT_SHOTS, {recursive: true}); await page.screenshot({path: path.join(process.env.UAT_SHOTS, `${name}.png`)});}};
try {
  /* Rob has a Solemn Simulacrum, Maya a Soul Warden and her mana; it is her main phase, a Journey in hand, nobody attacked yet. */
  const journey = () => turnOf(1) && waitingOn() === 1 && latest[1].state.phase === "MAIN1" && !latest[1].state.stack.length && opt(latest[1].decision, "cast", "Journey to Nowhere") && !opt(latest[1].decision, "play-land")
    && field(0, "Solemn Simulacrum").length > 0 && field(1, "Soul Warden").some((c) => !c.sick && !c.summoningSick);
  await until(() => journey(), {cast: [["Solemn Simulacrum"], ["Soul Warden"], []]});

  const context = await browser.newContext({viewport: {width: 1600, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(() => {localStorage.setItem("cm-board-view", "focus"); localStorage.setItem("crankmagic-audio-muted", "true");});
  const page = await context.newPage(), errors = [], sent = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (stub) await stub(page);
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html; charset=utf-8", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: EMAILS[0]}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, async (route) => {
    const req = route.request(), url = new URL(req.url()), m = /^\/api\/tables\/([a-z0-9]+)(?:\/([a-z]+))?$/.exec(url.pathname);
    if (!m || m[1] !== TABLE) return route.fulfill({status: 404, json: {error: "No such endpoint."}});
    const r = await serial(() => table.fetch(new Request(`https://table.internal${m[2] ? `/table/${m[2]}` : "/table"}${url.search}`, {method: req.method(), headers: {"content-type": "application/json", "x-crankmagic-email": EMAILS[0]}, ...(req.method() === "GET" ? {} : {body: req.postData() || "{}"})})));
    return route.fulfill({status: r.status, contentType: "application/json", body: await r.text()});
  });
  await page.routeWebSocket(/\/api\/tables\/[a-z0-9]+\/connect$/, (ws) => {
    const server = {tags: null, closed: false, send(f) {if (!this.closed) ws.send(f);}, close() {this.closed = true;}};
    join(0, server);
    ws.onMessage((m) => {sent.push(JSON.parse(m)); serial(() => table.webSocketMessage(server, m));});
    ws.onClose(() => {server.closed = true;});
  });
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  const bar = page.locator(".cm-stage-actions"), yieldIt = bar.locator("[data-yield-control] button"), why = bar.locator(".cm-stage-why");
  await yieldIt.waitFor({timeout: 60000});
  await page.waitForTimeout(900);
  /* The words, as a person reads them: the chips and the mark between them, what only a listener hears left out. */
  const words = () => why.evaluate((el) => {const c = el.cloneNode(true); for (const x of c.querySelectorAll(".cm-sr-only")) x.remove(); return c.textContent.replace(/\s+/g, " ").replace(/([⤳⚔])/g, " $1 ").replace(/\s+/g, " ").trim();});
  const spoken = () => page.evaluate(() => [...document.querySelectorAll("[aria-live]")].map((e) => e.textContent).join(" "));
  /* From the top of the table: the combat strip over it, in the header, is its own. */
  const boardTop = () => page.evaluate(() => Math.round(document.querySelector(".cm-stage-big").getBoundingClientRect().top - document.querySelector(".cm-stage-region").getBoundingClientRect().top));
  const reached = (loc) => loc.evaluate((el) => {const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && (el === hit || el.contains(hit));});

  /* 1. YIELD UNTIL MY TURN */
  eq((await yieldIt.innerText()).trim(), "Yield until my turn", "1. on Maya's turn the control reads Yield until my turn");
  ok(/until yours/.test(await yieldIt.getAttribute("aria-description")) && /targeted/.test(await yieldIt.getAttribute("aria-description")), "its help says how long it lasts and what stops it");
  ok(await reached(yieldIt), "in reach");
  const top0 = await boardTop();
  await shot(page, "B5-yield-control");
  await yieldIt.click();
  await page.waitForFunction(() => /Stop yielding/.test(document.querySelector("[data-yield-control]")?.textContent || ""));
  eq(sent.filter((f) => f.type === "yield"), [{type: "yield", on: true}], "one press, one frame");
  await shot(page, "B5-yielding");

  /* 2. TARGETED WHILE YIELDING */
  await until(() => latest[0].decision?.kind === "priority" && latest[0].state.stack.some((e) => e.name === "Journey to Nowhere" && e.aimed?.length), {cast: [[], ["Journey to Nowhere"], []]});
  eq(latest[0].yielding, true, "2. Journey to Nowhere at his Solemn Simulacrum asks Rob, who is yielding still");
  await why.waitFor({timeout: 10000}); await page.waitForTimeout(700);
  eq(await words(), "Journey to Nowhere ⤳ Solemn Simulacrum", "the board says what is aimed at what, over the buttons");
  ok(/Journey to Nowhere targets Solemn Simulacrum/.test(await spoken()), `and says it aloud (${(await spoken()).trim().slice(0, 160)})`);
  const chips = why.locator("button.cm-aim");
  eq([await chips.count(), await reached(chips.nth(0)), await reached(chips.nth(1)), await reached(bar.locator("[data-action=board-pass]"))], [2, true, true, true], "both names are buttons in reach, and so is Resolve");
  eq(await boardTop(), top0, `4. the boards have not moved for it (the pop-up is ${await bar.evaluate((e) => e.offsetHeight)}px tall)`);
  ok(await page.locator(".cm-stage-big .is-targeted").count() >= 1, "and the target keeps its outline");
  await shot(page, "B6-targeted");
  await chips.nth(1).click();
  await page.waitForTimeout(500);
  await shot(page, "B6-target-read");
  eq((await page.locator("#cm-card-inspector h3").innerText()).trim(), "Solemn Simulacrum", "a press on the target shows its card");
  await page.locator("[data-action=board-inspect-close]").click(); await page.waitForTimeout(400);
  await bar.locator("[data-action=board-pass]").click();
  await page.waitForTimeout(500);

  /* 3. ATTACKED, WITH NOTHING TO BLOCK WITH */
  await until(() => latest[0].decision?.kind === "priority" && latest[0].state.combat?.attacks?.some((a) => a.defender === 0), {attack: true});
  await why.waitFor({timeout: 10000}); await page.waitForTimeout(700);
  eq([await words(), latest[0].yielding, latest[0].state.phase], ["Soul Warden ⚔ You", true, "COMBAT_DECLARE_ATTACKERS"], "3. attacked with nothing to block with, yielding: asked, and told by whom");
  ok(/Soul Warden attacks you/.test(await spoken()), "aloud too");
  if (process.env.UAT_SHOTS) await page.waitForTimeout(4000);   /* the INCOMING callout, gone by */
  await shot(page, "B6-attacked");
  ok(await boardTop() <= top0, "4. nor does the line push the boards down under the combat strip");
  await bar.locator("[data-action=board-pass]").click();

  /* 5. HIS OWN MAIN PHASE: the yield over at his turn, a land played, nothing else to cast. */
  await until(() => turnOf(0) && latest[0].decision?.kind === "priority" && latest[0].state.phase === "MAIN1");
  eq([latest[0].yielding, latest[0].mayYield], [undefined, undefined], "5. one yield lasted through Luke's turn to his own, and is over");
  for (let n = 0; n < 12 && latest[0].state.phase === "MAIN1" && (opt(latest[0].decision, "play-land") || opt(latest[0].decision, "cast") || latest[0].state.stack.length || latest[0].decision.kind !== "priority"); n += 1) {
    if (latest[0].state.stack.length && latest[0].decision?.kind === "priority") await answer(0, opt(latest[0].decision, "pass").index); else await step({cast: [["Solemn Simulacrum"], [], []]});
    await queue;
  }
  await page.waitForTimeout(process.env.UAT_SHOTS ? 5000 : 900);
  eq([latest[0].state.phase, latest[0].decision?.kind, (await bar.locator("[data-action=board-pass]").innerText()).trim()], ["MAIN1", "priority", "Next step"], "with nothing left to play the turn waits in Main 1 for his Next step");
  eq(await why.count(), 0, "with nothing to say, no line");
  await shot(page, "B7-main-waits");

  /* A PHONE: the line and the buttons fit. */
  await bar.locator("[data-action=board-pass]").click();
  await until(() => turnOf(1) && waitingOn() === 1 && latest[1].state.phase === "MAIN1");
  await until(() => latest[0].decision?.kind === "priority" && !turnOf(0) && (latest[0].state.stack.at(-1)?.aimed?.length || latest[0].state.combat?.attacks?.some((a) => a.defender === 0)), {attack: true, cast: [[], ["Journey to Nowhere"], []]});
  await page.setViewportSize({width: 390, height: 844}); await page.waitForTimeout(900);
  if (await page.locator("#cm-actions-drawer.is-open").count()) await page.locator("[data-action=board-stage-rail]").first().click();
  await page.waitForTimeout(500);
  const fits = await page.evaluate(() => {const w = [...document.querySelectorAll(".cm-stage-why")].find((e) => e.getBoundingClientRect().width > 0); if (!w) return null; const r = w.getBoundingClientRect(), one = w.querySelector(".cm-aim").getBoundingClientRect(), hit = document.elementFromPoint(one.x + one.width / 2, one.y + one.height / 2); return {in: r.left >= 0 && r.right <= innerWidth, seen: w.contains(hit), says: w.textContent.trim()};});
  await shot(page, "B6-phone");
  ok(fits?.in && fits.seen, `on a phone the line is inside the window, nothing over it (${JSON.stringify(fits)})`);
  ok(await page.evaluate(() => [...document.querySelectorAll(".cm-phone-pill button")].every((b) => {const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth;})), "and so is every button of the turn's bar, the yield's among them");
  eq(errors, [], "no page errors");
  await context.close();
} finally {
  await close();
}
console.log(`board-stops: ${checks} checks passed`);
