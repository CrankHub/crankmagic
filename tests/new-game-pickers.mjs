/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   A DECK AND A MARKER COLOR FOR EACH SEAT, CHOSEN ON THE NEW GAME SCREEN (Linear ROB-769; Rob, 2026-12-28), in a real Chromium against the
   real table object (cloud/game-room.mjs over game/room/table.mjs), as tests/lounge-board.mjs stands it in:

     1. The rows: every AI seat and every person's has a deck list beside its other fields, every person's a marker color too, in the
        window's own width, nothing cut off or overlapping at any size it is used at.
     2. The deck list says each deck's name alone, offers no choice, and says in the lobby's words why one cannot be seated.
     3. The commander's card stands beside the list, inside the page and never over the list; it follows the pointer and the focus and goes
        away; two commanders show both; a finger's first tap shows it and Use this deck chooses.
     4. The colors: eight named dots; one another seat holds cannot be picked.
     5. What was chosen reaches the lobby: your deck, an AI's, an invited person's, who sees it, can change it, and is told nothing of
        whose library it came from; and in the game each person's picture, and their board as others see it, wear their color.
     6. Observe an AI game: the owner, at no seat, is taken from the lobby to the board and watches it, and still does after a reload.

   Visual: `UAT_SHOTS=<dir> node tests/new-game-pickers.mjs` writes the screens it checks. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, loadLiveState, ROOT} from "./uat/browser-runner.mjs";
import {basicCards} from "../game/room/room.mjs";
import {GameTable} from "../cloud/game-room.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const shots = process.env.UAT_SHOTS;
const shot = async (page, name) => {if (shots) await page.screenshot({path: path.join(shots, `pickers-${name}.png`)});};

const ROB = "rob@example.com", MAYA = "maya@example.com";
/* Every card but a basic is a plain legendary creature with Partner here: this suite is about who is given which deck, not what it does. */
const cards = (name) => basicCards(name) ?? {types: ["Creature"], supertypes: ["Legendary"], partners: [{kind: "partner"}], power: 2, toughness: 2, manaCost: "{1}"};
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const {browser, base, stub, close} = await openBrowser({name: "new-game-pickers", flag: "GEOMETRY_REQUIRED"});

/* One stood-in server: a table object for each table made, every request it was sent, and the sockets of its game. */
function server() {
  const tables = new Map(), sent = [], w = {clock: Date.parse("2026-12-28T20:00:00Z"), sent, unknown: new Set(), sockets: 0};
  let queue = Promise.resolve(), made = 0;
  const serial = (fn) => (queue = queue.then(fn, fn));
  const object = (id) => {
    if (!tables.has(id)) {
      const map = new Map(), open = [];
      const ctx = {storage: {get: async (k) => map.get(k), put: async (k, v) => {map.set(k, v);}, delete: async (k) => map.delete(k),
        list: async ({prefix}) => new Map([...map].filter(([k]) => k.startsWith(prefix)).sort()), setAlarm: async () => {}, deleteAlarm: async () => {}},
      acceptWebSocket: (s, tags) => {s.tags = tags; open.push(s);}, getWebSockets: () => open.filter((s) => !s.closed), getTags: (s) => s.tags};
      tables.set(id, new GameTable(ctx, {OWNER_EMAIL: ROB}, {cards, now: () => w.clock}));
    }
    return tables.get(id);
  };
  const ask = (id, p, method, email, body) => serial(() => object(id).fetch(new Request(`https://table.internal${p}`, {method, headers: {"content-type": "application/json", "x-crankmagic-email": email}, ...(method === "GET" ? {} : {body: JSON.stringify(body ?? {})})})));
  w.call = async (id, p, email, body) => (await ask(id, p, body === undefined ? "GET" : "POST", email, body)).json();
  w.alarm = (id) => serial(() => object(id).alarm());
  w.answer = async (route, email) => {
    const req = route.request(), url = new URL(req.url()), method = req.method(), body = req.postData() ? JSON.parse(req.postData()) : null;
    if (method === "POST") sent.push({path: url.pathname, body, email});
    if (url.pathname === "/api/tables/known") {await w.known; return route.fulfill({json: {unknown: body.names.filter((n) => w.unknown.has(n))}});}
    if (url.pathname === "/api/tables/live") return route.fulfill({json: {games: []}});
    if (url.pathname === "/api/tables/mine") return route.fulfill({json: {tables: []}});
    const id = url.pathname === "/api/tables" ? `pickers0${++made}` : url.pathname.split("/")[3], rest = url.pathname.split("/")[4];
    const r = await ask(id, url.pathname === "/api/tables" ? "/table/create" : rest === "known" ? "/table/known" : `/table${rest ? `/${rest}` : ""}${url.search}`, method, email, url.pathname === "/api/tables" ? {...body, tableId: id} : body);
    return route.fulfill({status: r.status, contentType: "application/json", body: await r.text()});
  };
  w.carry = (email) => (ws) => {
    const id = new URL(ws.url()).pathname.split("/")[3];
    const line = {tags: null, closed: false, send(f) {if (!this.closed) ws.send(f);}, close() {this.closed = true;}};
    serial(async () => {
      const o = object(id); o.socketPair = () => [{}, line]; o.upgraded = () => ({status: 101});
      const r = await o.fetch(new Request(`https://table.internal/connect${new URL(ws.url()).search}`, {headers: {upgrade: "websocket", "x-crankmagic-email": email}}));
      if (r.status !== 101) {line.closed = true; ws.close({code: 1008, reason: "refused"});} else w.sockets += 1;
    });
    ws.onMessage((m) => serial(() => object(id).webSocketMessage(line, m)));
    ws.onClose(() => serial(async () => {if (!line.closed) {line.closed = true; await object(id).webSocketClose(line, 1001);}}));
  };
  return w;
}

async function person(w, email, {width = 1440, height = 900, library = true, view = "focus", touch = false} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block", hasTouch: touch});
  const page = await context.newPage(), errors = [];
  page.on("pageerror", (x) => errors.push(x.message));
  await page.addInitScript(({view, email}) => {if (location.origin === "null") return; localStorage.setItem("crankmagic-audio-muted", "true");
    localStorage.setItem("cm-board-view", view); localStorage.setItem("cm-board-view-switched", "1"); localStorage.setItem("cm-table-setup", JSON.stringify({owner: email, hostName: "Rob"}));}, {view, email});
  await page.addInitScript(() => {(globalThis.CrankFeatures ||= []).push((C) => {globalThis.testC = C;});});
  if (stub) await stub(page);
  if (library) await loadLiveState(page, base);
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html; charset=utf-8", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email, group: "owner", admin: email === ROB}}));
  await page.route(`${base}/api/social/me`, (r) => r.fulfill({json: {name: "Rob", email, canInvite: true, isAdmin: email === ROB, emailReady: true}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/ai-seat`, (r) => r.fulfill({json: {open: false, levels: ["easy", "normal"]}}));
  await page.route(`${base}/api/leaderboard`, (r) => r.fulfill({json: {rows: []}}));
  await page.route(/\/api\/users\/search/, (r) => r.fulfill({json: {users: []}}));
  await page.route(/\/api\/tables(\/|$|\?)/, (r) => w.answer(r, email));
  await page.routeWebSocket(/\/api\/tables\/[^/]+\/connect/, w.carry(email));
  return {page, errors, context};
}
const openNewGame = async (page) => {
  await page.goto("about:blank");   /* the library was loaded on the page as it is served; this one has Play in the cloud */
  await page.goto(`${base}/index.html#game`);
  await page.getByRole("button", {name: "Start a new game"}).waitFor({timeout: 30000});
  await page.getByRole("button", {name: "Start a new game"}).click();
  await page.locator(".cm-ng-dialog").waitFor();
};
const pick = {
  humans: (page, n) => page.locator(`[data-ng=humans][data-n="${n}"]`).click(),
  ai: (page, n) => page.locator(`[data-ng=ai][data-n="${n}"]`).click(),
  openDecks: async (page, who) => {await page.locator(`[data-ng=toggle-deck][data-who=${who}]`).click(); await page.locator(".cm-ng-pop.is-deck [role=group][aria-label='Public precons']").waitFor({state: "attached", timeout: 30000});},
  color: async (page, who, id) => {await page.locator(`[data-ng=toggle-color][data-who=${who}]`).click(); await page.locator(`[data-ng=pick-color][data-id=${id}]`).click();},
};
const option = (page, name) => page.locator(".cm-ng-pop.is-deck [data-ng=pick-deck]").filter({hasText: name}).first();
const box = (page, sel) => page.locator(sel).first().evaluate((x) => {const r = x.getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height};});
const apart = (a, b) => a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5;
const cardAt = (page) => page.locator(".cm-ng-card").getAttribute("data-peek-of");

/* 1. THE ROWS, at every size and seat mix: each seat's own fields, none over another, none cut off by the window. */
const w = server();
const SIZES = [[1440, 900], [1280, 720], [1366, 640], [390, 844]];
await Promise.all(SIZES.map(async ([width, height]) => {
  const at = `${width}x${height}`, {page, errors, context} = await person(w, ROB, {width, height, library: false, touch: width < 500});
  await openNewGame(page);
  for (const [humans, ai] of [[1, 1], [1, 3], [2, 0], [2, 2], [3, 1], [4, 0]]) {
    await pick.humans(page, humans); await pick.ai(page, ai);
    if (humans > 1) await page.locator('[data-ng-field=kind][data-row="0"]').selectOption("new");
    const seen = await page.evaluate(() => {
      const dialog = document.querySelector(".cm-ng-dialog"), d = dialog.getBoundingClientRect(), body = dialog.querySelector(".cm-ng-body");
      const rows = [...dialog.querySelectorAll(".cm-ng-row")].map((row) => {
        const all = [...row.querySelectorAll(".cm-ng-youname,input,select,.cm-ng-btn")].filter((x) => x.offsetParent && !x.closest(".cm-ng-youname input")).filter((x) => !(x.matches("input") && x.closest(".cm-ng-youname")));
        const at = all.map((x) => x.getBoundingClientRect());
        let over = 0;
        at.forEach((a, i) => at.slice(i + 1).forEach((b) => {if (a.right > b.left + 0.5 && b.right > a.left + 0.5 && a.bottom > b.top + 0.5 && b.bottom > a.top + 0.5) over += 1;}));
        return {ai: row.classList.contains("is-ai"), deck: row.querySelectorAll("[data-ng=toggle-deck]").length, color: row.querySelectorAll("[data-ng=toggle-color]").length, over,
          out: at.filter((r) => r.left < d.left || r.right > d.right).length, small: at.filter((r) => r.height < 40 || r.width < 60).length};
      });
      return {rows, wide: d.width, scrolls: body.scrollWidth > body.clientWidth + 1};
    });
    eq(seen.rows.map((r) => [r.ai, r.deck, r.color]), [...Array(humans).fill([false, 1, 1]), ...Array(ai).fill([true, 1, 0])], `${at}, ${humans} people and ${ai} AI: a deck list on every seat, a marker color on every person's`);
    ok(seen.rows.every((r) => !r.over && !r.out && !r.small) && !seen.scrolls, `${at}, ${humans} people and ${ai} AI: no field over another, past the window's edge or too small to press (${JSON.stringify(seen.rows)})`);
    if (width > 800) ok(seen.wide <= 822, `${at}: the window is as wide as it was (${seen.wide}px)`);
  }
  /* An account with no decks still has the precons, and the choice to wait. */
  await pick.humans(page, 1); await pick.openDecks(page, "host");
  const first = page.locator(".cm-ng-pop.is-deck [role=option]").first();
  eq([await first.textContent(), await first.getAttribute("aria-selected"), await page.locator(".cm-ng-pop.is-deck [aria-label='Your decks']").count()], ["Choose in the lobby", "true", 0], `${at}: with no decks of your own the list says so by leaving them out, and nothing is chosen for you`);
  await shot(page, `${width}-no-decks`);
  eq(errors, [], `${at}: no page errors`);
  await context.close();
}));

/* 2 and 3. THE LIST AND THE CARD BESIDE IT, with a library, at a desk. */
{
  const {page, errors, context} = await person(w, ROB, {width: 1366, height: 640});
  await openNewGame(page);
  /* One card only the last of your decks holds is one the table does not know yet. */
  w.unknown.add(await page.evaluate(() => {const t = globalThis.testC.tableTools, all = t.libraryDecks().map((d) => t.deckForTable(d).cards); return all.at(-1).find((n) => !all.slice(0, -1).some((c) => c.includes(n)));}));
  await pick.openDecks(page, "a1");
  await page.locator(".cm-ng-pop.is-deck [aria-disabled=true]").first().waitFor({timeout: 30000});
  const words = await page.evaluate(() => ({own: [...document.querySelectorAll(".cm-ng-pop.is-deck [aria-label='Your decks'] [role=option]")].map((x) => x.textContent), first: document.querySelector(".cm-ng-pop.is-deck [role=option]").textContent, lib: globalThis.testC.tableTools.libraryDecks().map((d) => d.name || d.commander.join(" + "))}));
  eq([words.first, words.own], ["Random precon", words.lib], "an AI's list opens on Random precon, then your decks, each by its name alone");
  const no = page.locator(".cm-ng-pop.is-deck [aria-label='Your decks'] [aria-disabled=true]").first();
  await no.hover();
  ok(/\d+ of 100 known · 1 to learn/.test(await page.locator(".cm-ng-card p").textContent()), "a deck the table cannot play says so in the lobby's words, beside its commander");
  await no.click({force: true});   /* it is only aria-disabled: a person can press it */
  eq(await page.locator(".cm-ng-pop.is-deck").count(), 1, "and choosing it does nothing");

  /* The pointer: each deck's own card, beside the list and inside the page. */
  const own = page.locator(".cm-ng-pop.is-deck [aria-label='Your decks'] [role=option]");
  for (const n of [0, 1, 2]) {
    await own.nth(n).hover();
    const [key, says, list, card] = [await own.nth(n).getAttribute("data-key"), await page.locator(".cm-ng-card img, .cm-ng-cardface>span").first().evaluate((x) => x.alt || x.textContent), await box(page, ".cm-ng-pop.is-deck"), await box(page, ".cm-ng-card")];
    eq(await cardAt(page), key, "the card is the deck's under the pointer");
    eq(says, await page.evaluate((k) => globalThis.testC.tableTools.ownChoice(k.slice(5)).commander[0], key), "and it is that deck's commander");
    ok(apart(list, card) && card.l >= 0 && card.t >= 0 && card.r <= 1366 && card.b <= 640, `beside the list, whole, inside the page (${JSON.stringify({list, card})})`);
  }
  await page.mouse.move(400, 60);
  eq(await page.locator(".cm-ng-card").count(), 0, "it goes when the pointer leaves the list");
  const pair = option(page, "Blast from the Past"); await pair.scrollIntoViewIfNeeded(); await pair.hover();
  eq(await page.locator(".cm-ng-card .cm-ng-cardface").count(), 2, "a deck with two commanders shows both");
  const [list, card] = [await box(page, ".cm-ng-pop.is-deck"), await box(page, ".cm-ng-card")];
  ok(apart(list, card) && card.r <= 1366 && card.b <= 640 && card.l >= 0 && card.t >= 0, "both beside the list and inside the page");
  await shot(page, "pair");
  await page.keyboard.press("Escape");
  eq([await page.locator(".cm-ng-card").count(), await page.locator(".cm-ng-pop").count(), await page.locator(".cm-ng-dialog").count()], [0, 0, 1], "Escape closes the list and its card, and not the window");

  /* The keyboard: the arrows walk the list, the card follows, Enter chooses. */
  await page.mouse.move(5, 5);
  await page.locator("[data-ng=toggle-deck][data-who=a0]").focus(); await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
  const at = await page.evaluate(() => document.activeElement.dataset.key);
  ok(/^mine:/.test(at) && await cardAt(page) === at, "the arrows move to the first deck and its card shows");
  await page.keyboard.press("ArrowDown");
  const next = await page.evaluate(() => [document.activeElement.dataset.key, document.activeElement.textContent]);
  ok(next[0] !== at && await cardAt(page) === next[0], "and to the next, whose card replaces it");
  await page.keyboard.press("Enter");
  eq([await page.locator("[data-ng=toggle-deck][data-who=a0]").textContent(), await page.locator(".cm-ng-card").count(), await page.evaluate(() => document.activeElement.dataset.who)], [next[1], 0, "a0"], "Enter chooses it, the card goes, and the keyboard is back on the field");

  /* A long name is cut with an ellipsis in its field and whole in its title. */
  const cut = await page.locator("[data-ng=toggle-deck][data-who=a0]").evaluate((x) => {const c = x.querySelector(".cm-ng-clip"); c.textContent = "A deck name far longer than any field on this row could ever hold"; const s = getComputedStyle(c); return [s.textOverflow, c.getBoundingClientRect().right <= x.getBoundingClientRect().right, x.title.length > 0];});
  eq(cut, ["ellipsis", true, true], "a long deck name stays inside its field");

  /* 4. The colors. */
  await pick.humans(page, 2);
  await page.locator("[data-ng=toggle-color][data-who=host]").click();
  const dots = await page.locator(".cm-ng-dot").evaluateAll((all) => all.map((x) => [x.getAttribute("aria-label"), getComputedStyle(x.querySelector(".cm-marker-dot")).backgroundColor, x.getBoundingClientRect().width >= 24 && x.getBoundingClientRect().height >= 24]));
  eq([dots.length, new Set(dots.map((d) => d[0])).size, new Set(dots.map((d) => d[1])).size, dots.every((d) => d[2])], [8, 8, 8, true], "eight dots, each its own color and spoken name, each big enough to press");
  ok(/Marker color/.test(await page.locator(".cm-ng-pop.is-color").textContent()), "under the words Marker color");
  await page.locator("[data-ng=pick-color][data-id=blue]").click();
  await page.locator("[data-ng=toggle-color][data-who=h0]").click();
  const blue = page.locator("[data-ng=pick-color][data-id=blue]");
  eq([await blue.isDisabled(), await blue.getAttribute("aria-label")], [true, "Blue, taken by seat 1"], "a color another seat has cannot be picked, and says whose it is");
  await page.locator("[data-ng=pick-color][data-id=orange]").click();
  await pick.humans(page, 1); await pick.color(page, "host", "orange"); await pick.humans(page, 2);
  eq(await page.locator("[data-ng=toggle-color][data-who=h0]").getAttribute("aria-label"), "Seat 2 marker color: Not chosen", "a row that comes back does not share a color taken while it was away");
  eq(errors, [], "no page errors");
  await context.close();
}

w.unknown.clear();

/* A PRESS IS NEVER LOST: the server's word on the decks' cards arrives while the mouse is down on one, and the deck is still chosen. */
{
  let answer; w.known = new Promise((go) => {answer = go;});
  const {page, errors, context} = await person(w, ROB, {width: 1280, height: 720});
  await openNewGame(page); await pick.openDecks(page, "host");
  await option(page, "D2 Chulane").evaluate((x) => {x.dataset.sameButton = "1";});
  await option(page, "D2 Chulane").hover(); await page.mouse.down();
  const told = page.waitForResponse((r) => r.url().includes("/api/tables/known"));
  answer(); await told; await page.waitForTimeout(400);
  eq(await page.locator("[data-same-button]").count(), 1, "the list is not redrawn under a press");
  await page.mouse.up();
  eq(await page.locator("[data-ng=toggle-deck][data-who=host]").textContent(), "D2 Chulane Value Loop", "and the press chooses the deck");
  eq(errors, [], "no page errors");
  w.known = null; await context.close();
}

/* A FINGER: the first tap shows the card, Use this deck chooses. The browser goes on reporting a mouse at its last spot, here another
   deck, after the tap, after the list is redrawn and after it is scrolled: the tapped deck's card stays through all three. */
{
  let answer; w.known = new Promise((go) => {answer = go;});
  const {page, errors, context} = await person(w, ROB, {width: 390, height: 844, touch: true});
  await openNewGame(page);
  await pick.openDecks(page, "host");
  const other = await option(page, "D1").boundingBox(); await page.mouse.move(other.x + 30, other.y + 12);
  const d = option(page, "D2 Chulane"), shown = () => page.evaluate(() => {const c = document.querySelector(".cm-ng-card"); return c && [c.dataset.peekOf, Boolean(c.querySelector("[data-use]"))];}), D2 = ["mine:deck:live:D2", true];
  await d.tap(); await page.waitForTimeout(300);
  eq(await shown(), D2, "a mouse left on another deck does not take the tapped deck's card");
  const told = page.waitForResponse((r) => r.url().includes("/api/tables/known")); answer(); await told; await page.waitForTimeout(400);
  eq(await shown(), D2, "nor does the list redrawn");
  for (const by of [60, -60]) {await page.locator(".cm-ng-pop.is-deck .cm-ng-poplist").evaluate((x, n) => {x.scrollTop += n;}, by); await page.waitForTimeout(300); eq(await shown(), D2, "nor the list scrolled under it");}
  w.known = null;
  ok(await page.locator(".cm-ng-card").waitFor({timeout: 5000}).then(() => true, () => false), "the first tap shows the commander, and it stays");
  const [list, card] = [await box(page, ".cm-ng-pop.is-deck"), await box(page, ".cm-ng-card")];
  ok(apart(list, card) && card.l >= 0 && card.r <= 390 && card.b <= 844, `the first tap shows the commander, clear of the list (${JSON.stringify({list, card})})`);
  await shot(page, "390-tap");
  await page.locator(".cm-ng-card [data-use]").tap();
  eq([await page.locator("[data-ng=toggle-deck][data-who=host]").textContent(), await page.locator(".cm-ng-card").count()], ["D2 Chulane Value Loop", 0], "Use this deck chooses it");
  eq(errors, [], "no page errors on a phone");
  await context.close();
}

/* 5. TO THE LOBBY, AND INTO THE GAME. */
{
  const rob = await person(w, ROB), {page} = rob;
  await openNewGame(page);
  await pick.humans(page, 2);
  await page.locator('[data-ng-field=kind][data-row="0"]').selectOption("new");
  await page.locator("[data-ng-field=name]").fill("Maya Cole"); await page.locator("[data-ng-field=email]").fill(MAYA);
  await pick.color(page, "host", "blue"); await pick.color(page, "h0", "orange");
  for (const [who, name] of [["host", "D3 Atraxa"], ["h0", "D2 Chulane"], ["a0", "D6 Krenko"]]) {await pick.openDecks(page, who); await option(page, name).click();}
  w.sent.length = 0;
  await page.locator("[data-ng=submit]").click();
  await page.waitForFunction(() => /#table\?id=/.test(location.hash), null, {timeout: 30000});
  const id = (await page.evaluate(() => location.hash)).split("id=")[1];
  await page.locator(".cm-lobby-seat[data-marker]").first().waitFor();
  const gift = w.sent.find((x) => /\/deck$/.test(x.path) && x.body.seatId === 1);
  ok(gift && !("source" in gift.body.deck), "the page never sends which of your decks an invited person was given");
  const said = async (p) => p.locator(".cm-lobby-seat").evaluateAll((all) => all.sort((a, b) => a.dataset.seat - b.dataset.seat).map((x) => [x.dataset.marker, x.querySelector(".cm-marker-tag")?.getAttribute("aria-label"), x.textContent]));
  const host = await said(page);
  eq(host.map((x) => x[0]), ["blue", "orange", "yellow", "red"], "each seat has its color, the AI seats given theirs");
  eq(host[0][1], "Marker color: Blue", "said by name");
  ok(/D3 Atraxa Proliferate/.test(host[0][2]) && /D2 Chulane Value Loop is set out for Maya Cole · they can change it here/.test(host[1][2]) && /D6 Krenko Goblins/.test(host[2][2]), "the decks chosen are on their seats, Maya's waiting for her");
  await shot(page, "lobby-host");

  await w.call(id, "/table/join", MAYA, {});
  const maya = await person(w, MAYA, {library: false});
  await maya.page.goto(`${base}/index.html#table?id=${id}`);
  await maya.page.locator(".cm-lobby-seat[data-marker]").first().waitFor();
  const hers = maya.page.locator(".cm-lobby-seat[data-seat='1']");
  ok(/D2 Chulane Value Loop/.test(await hers.textContent()) && await hers.getByRole("button", {name: "Change deck"}).count() === 1 && await hers.getByRole("button", {name: "Ready"}).count() === 1, "Maya finds the deck on her seat, may change it, and says Ready herself");
  await shot(maya.page, "lobby-guest");
  await rob.context.close(); await maya.context.close();

  for (const as of [ROB, MAYA]) await w.call(id, "/table/ready", as, {ready: true});
  await w.call(id, "/table/start", ROB, {}); w.clock += 11000; await w.alarm(id);
  const TOKEN = {s0: "blue", s1: "orange", s2: "yellow", s3: "red"};
  await Promise.all([["focus", 1440, 900], ["full", 1440, 900], ["focus", 390, 844]].map(async ([view, width, height]) => {
    const at = `${view} ${width}`, m = await person(w, MAYA, {library: false, view, width, height, touch: width < 500}), p = m.page;
    await p.goto(`${base}/index.html#table?id=${id}`);
    await p.locator(".cm-seat-header[data-marker]").first().waitFor({timeout: 60000});
    if (width < 500) await p.locator(".cm-phone-seat").nth(1).click();
    await p.locator(".cm-mat[data-marker]:not(.is-you)").first().waitFor({timeout: 60000});
    const got = await p.evaluate(() => {
      const paint = (id) => {const i = document.createElement("i"); i.style.color = `var(--marker-${id})`; document.querySelector(".cm-board").append(i); const c = getComputedStyle(i).color; i.remove(); return c;};
      return {heads: [...document.querySelectorAll(".cm-seat-header[data-marker]")].map((x) => [x.dataset.seatHeader, x.dataset.marker, getComputedStyle(x.querySelector(".cm-seat-portrait")).boxShadow.includes(paint(x.dataset.marker))]),
        mats: [...document.querySelectorAll(".cm-mat[data-marker]")].map((x) => {const s = getComputedStyle(x); return [x.classList.contains("is-you"), s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2 && s.outlineColor === paint(x.dataset.marker), x.dataset.marker, x.getBoundingClientRect().width > 0];})};
    });
    eq([...new Set(got.heads.map((h) => h[0]))].length, 4, `${at}: four seats' pictures are marked`);
    ok(got.heads.every((h) => h[2] && Object.values(TOKEN).includes(h[1])) && new Set(got.heads.map((h) => h[1])).size === 4, `${at}: each picture is ringed in its seat's color (${JSON.stringify(got.heads)})`);
    const others = got.mats.filter((x) => !x[0]);
    ok(others.length >= (width < 500 ? 1 : 3) && others.every((x) => x[1]) && !others.some((x) => x[2] === "orange"), `${at}: other players' boards are outlined in theirs (${JSON.stringify(got.mats)})`);
    ok(got.mats.filter((x) => x[0]).every((x) => !x[1]), `${at}: your own board is not`);
    await shot(p, `board-${view}-${width}`);
    eq(m.errors, [], `${at}: no page errors`);
    await m.context.close();
  }));
}

/* 6. OBSERVE AN AI GAME (ROB-338): its host holds no seat, so the page must connect as a spectator. It asked for a seat, was refused, and stayed on
   "Reconnecting to the game". The page is opened as New game leaves it, `#table?id=` with no `watch`, and the lobby's own Start is pressed. */
{
  const w = server(), id = "observed1", {page, errors, context} = await person(w, ROB, {library: false});
  const made = await w.call(id, "/table/create", ROB, {tableId: id, hostName: "Rob", observe: true, seats: [{kind: "ai", name: "Sable"}, {kind: "ai", name: "Birch"}]});
  eq([made.table?.observe, made.table?.yourSeat], [true, null], "an AI-only game, its owner at no seat");
  for (const seatId of [0, 1]) await w.call(id, "/table/deck", ROB, {seatId, deck: {name: `Deck ${seatId}`, commander: [`General ${seatId}`], cards: Array(40).fill("Forest")}});
  await page.goto(`${base}/index.html#table?id=${id}`);
  await page.locator(".cm-lb-sub").waitFor();
  ok(/^Your game\./.test(await page.locator(".cm-lb-sub").innerText()), "in the lobby it is still the owner's own game to start");
  await page.locator("[data-action=table-start]").click();
  await page.locator("#cm-table-seconds").waitFor();
  w.clock += 11000; await w.alarm(id);
  for (const when of ["when it starts", "after a reload"]) {
    if (when === "after a reload") await page.reload();
    await page.locator(".cm-stage-watching").waitFor({timeout: 30000}).catch(() => {});
    eq([await page.locator(".cm-stage-watching").count(), await page.locator(".cm-board-conn").count(), await page.locator(".cm-stage-actions button").count()], [1, 0, 0], `${when} the owner is on the board, connected and watching, with nothing to answer`);
  }
  await shot(page, "observe");
  eq(errors, [], "no page errors");
  await context.close();
}

/* NOBODY CHOSE A COLOR: the lobby and the board are as they were. */
{
  const made = await w.call("plain01", "/table/create", ROB, {tableId: "plaintable1", hostName: "Rob", seats: [{kind: "ai", name: "Sable"}]});
  ok(made.table.seats.every((s) => !s.color), "a table where nobody chose has no colors");
  const {page, errors, context} = await person(w, ROB, {library: false});
  await page.goto(`${base}/index.html#table?id=plain01`);
  await page.locator(".cm-lobby-seat").first().waitFor();
  eq([await page.locator("[data-marker]").count(), await page.locator(".cm-marker-tag").count()], [0, 0], "and nothing in its lobby is marked");
  eq(errors, [], "no page errors");
  await context.close();
}

await close();
console.log(`new-game-pickers: ${checks} checks passed — a deck for every seat and a marker color for every person in New game's own width, the commander beside the list by pointer, key and finger, both carried to the lobby and the board, and the owner watching an AI-only game`);
