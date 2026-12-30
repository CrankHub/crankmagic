/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* SEVERAL PEOPLE AT ONE TABLE, each in their own browser, over the Worker's real front door and the real table object
 * (tests/helpers/lounge-harness.mjs `world`): every request is signed in and goes through cloud/worker.mjs, and each socket is
 * the table object's own, carried to the page. For the suites that need two or more connected people (tests/table-chat-*.mjs).
 * Not a suite: tests/helpers is not walked by the runner. */
import {readFileSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {openBrowser, loadLiveState} from "../uat/browser-runner.mjs";
import {world, deckFor} from "./lounge-harness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const T = (id, tail = "") => `/api/tables/${id}${tail}`;

export async function people({name}) {
  const w = await world({db: true});
  const {browser, base, stub, close} = await openBrowser({name, flag: "GEOMETRY_REQUIRED"});
  const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
  /* One table object takes one thing at a time, as the platform's input gate has it. */
  let queue = Promise.resolve();
  const serial = (fn) => (queue = queue.then(fn, fn));
  const sockets = [], requests = [];
  const api = (method, url, as, body) => serial(() => w.call(method, url, {as, body}));

  function carry(email) {
    return (ws) => {
      const url = new URL(ws.url()), id = url.pathname.split("/")[3];
      const mine = {email, url: ws.url(), frames: [], sent: [], open: true, drop: () => {}};
      sockets.push(mine);
      const server = {closed: false, tags: null,
        send(f) {if (!this.closed) {mine.frames.push(JSON.parse(f)); ws.send(f);}},
        close(code) {if (this.closed) return; this.closed = true; mine.open = false; ws.close({code: code === 1000 ? 1000 : 1008, reason: "closed by the table"});}};
      const gone = async () => {if (server.closed) return; server.closed = true; mine.open = false; if (server.tags) await w.objects.get(id).webSocketClose(server, 1001);};
      /* The line dropped, as a train's tunnel drops it: the page hears a close it did not ask for. */
      /* A frame of the test's own, as the table would send it. */
      mine.push = (frame) => {ws.send(JSON.stringify(frame));};
      mine.drop = () => serial(async () => {await gone(); ws.close({code: 1011, reason: "dropped"});});
      serial(async () => {
        const table = w.env.TABLES.get(id), pair = table.socketPair;
        table.socketPair = () => [{client: true}, server];
        const r = await w.call("GET", url.pathname + url.search, {as: email, headers: {upgrade: "websocket", origin: "https://crankmagic.test"}});
        table.socketPair = pair;
        /* What the platform does by itself: a closed socket is no longer among the object's. */
        const ctx = w.contexts.get(id);
        if (!ctx.prunes) {ctx.prunes = true; const all = ctx.getWebSockets; ctx.getWebSockets = () => all().filter((s) => !s.closed);}
        mine.status = r.status;
        if (!r.json?.upgraded) {server.closed = true; mine.open = false; ws.close({code: 1008, reason: "refused"});}
      });
      ws.onMessage((m) => {mine.sent.push(m); serial(async () => {if (!server.closed) await w.objects.get(id).webSocketMessage(server, m);});});
      ws.onClose(() => {serial(gone);});
    };
  }

  /** A person signed in as `email`, in a browser of their own. */
  async function person(email, {width = 1440, height = 900, view = "focus", reduced = false, touch = false} = {}) {
    const context = await browser.newContext({viewport: {width, height}, serviceWorkers: "block", reducedMotion: reduced ? "reduce" : "no-preference", ...(touch ? {hasTouch: true, isMobile: true} : {})});
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.addInitScript((mode) => {if (!localStorage.getItem("cm-board-view")) localStorage.setItem("cm-board-view", mode); (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__cm = C;}); try {localStorage.setItem("cm-lobby-tour-seen", "1");} catch {}}, view);
    if (stub) await stub(page);
    await loadLiveState(page, base);
    await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html; charset=utf-8", body: html}));
    await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email}}));
    await page.route(`${base}/api/ai-coach`, (r) => r.fulfill({json: {open: false}}));
    await page.route(`${base}/api/library**`, (r) => r.request().method() === "GET" ? r.fulfill({json: {head: null}})
      : r.fulfill({json: {head: {id: "00000000-0000-4000-8000-000000000000", revision: 1, checksum: "x", device: "test", createdAt: new Date().toISOString()}}}));
    await page.route(`${base}/api/tables**`, async (r) => {
      const req = r.request(), url = new URL(req.url()), method = req.method();
      requests.push({email, method, path: url.pathname + url.search});
      const got = await api(method, url.pathname + url.search, email, method === "GET" ? undefined : JSON.parse(req.postData() || "{}"));
      await r.fulfill({status: got.status, json: got.json ?? {}}).catch(() => {});
    });
    await page.routeWebSocket(/\/api\/tables\/[a-z0-9]+\/connect/, carry(email));
    const open = async (id, {watch = false} = {}) => {await page.goto("about:blank"); await page.goto(`${base}/index.html#table?id=${id}${watch ? "&watch=1" : ""}`);};
    return {email, page, context, errors, open, sockets: () => sockets.filter((s) => s.email === email)};
  }

  /** A table in its lobby: the host and the named guests seated. */
  async function lobby(host, guests, {privacy = "private", ai = 0} = {}) {
    const hostName = host.split("@")[0].replace(/^./, (c) => c.toUpperCase());
    const made = await api("POST", "/api/tables", host, {hostName, privacy, seats: [...guests.map((g) => ({kind: "human", name: g.name})), ...Array.from({length: ai}, (_, i) => ({kind: "ai", name: `Ember${i || ""}`}))]});
    const id = made.json.table.tableId;
    for (const [i, g] of guests.entries()) {
      const code = (await api("POST", T(id, "/invite"), host, {seatId: i + 1})).json.invite.code;
      await api("POST", T(id, "/join"), g.email, {code});
    }
    return id;
  }
  /** The lobby's game begun: every seat's deck, every person ready, the countdown run out. */
  async function begin(id, host, guests, {ai = 0} = {}) {
    for (const [i, email] of [host, ...guests.map((g) => g.email)].entries()) {
      await api("POST", T(id, "/deck"), email, {seatId: i, deck: deckFor(`p${i}`)});
    }
    for (let i = 0; i < ai; i += 1) await api("POST", T(id, "/deck"), host, {seatId: guests.length + 1 + i, deck: deckFor(`ai${i}`)});
    for (const email of [host, ...guests.map((g) => g.email)]) await api("POST", T(id, "/ready"), email, {ready: true});
    const started = await api("POST", T(id, "/start"), host, {});
    if (started.status !== 200) throw Error(`the game did not start: ${JSON.stringify(started.json)}`);
    w.clock.t += 10000;
    await serial(() => w.objects.get(id).alarm());
  }
  /** What a person says, sent as their page would. The clock moves on first, so a scene is never the rate limit's. */
  const say = (id, email, text) => {w.clock.t += 1500; return api("POST", T(id, "/chat"), email, {text});};
  return {w, api, serial, person, lobby, begin, say, sockets, requests, base, close};
}
