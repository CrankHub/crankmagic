#!/usr/bin/env node
/* THE LAG PROBE (ROB-619, under ROB-228): where each action's wait goes, measured from a real browser.
 *
 * Rob, 2026-10-29 (ROB-228): "Instrument the lag: send-to-paint per action, Durable Object time and colo, a trace per
 * view." The room now stamps every reply and view with `t: {held, colo, cold, by}` (ROB-617, cloud/game-room.mjs) and
 * answers {type: "ping", id} with a pong. This is the browser's half: one person plays a game through the board's own
 * controls while the page's WebSocket is watched from outside the board, and each action is cut into its phases.
 *
 *   node tools/lag-probe.mjs [--actions 40] [--pings 10] [--out <dir>] [--cells all|quick|none]
 *
 * THE TABLE is local: the real GameTable object (game/room/table.mjs) in this process, as tests/table-board.mjs runs it,
 * the person in seat 1 against one Normal AI (the house pilot), on decks of basic lands and one-mana creatures. The
 * page's socket is carried to the object through Playwright, so "the wire" here is one process talking to another.
 * The page half (instrument, pair, summarize, traceSummary) does not know or care where the table is: ROB-620 points it
 * at staging.
 *
 * THE WATCH (instrument, an init script, so no Play file changes): the page's WebSocket class is replaced before the
 * board's scripts run by one that writes down every frame sent, and every frame received with the board's own message
 * handler wrapped -- when it arrived, when the handler returned, the next animation frame, and a task posted from that
 * frame. That last one runs once the frame the handler drew has been through style, layout and paint on the main
 * thread, which is as close to "painted" as a page can see; the GPU's part is in the trace, not here.
 *
 * PER ACTION (an `act`, `yield` or `cancel` sent), milliseconds on the page's clock unless said:
 *   receipt        send -> the receipt (or refusal) arrives
 *   receiptServer  the receipt's t.held: the object's time from the message's arrival to the receipt being sent
 *   receiptWire    receipt - receiptServer: the network and the platform's queues, both ways (an estimate)
 *   receiptDraw    the board's handler for the receipt (it redraws the board: ROADMAP 2026-10-29, section 4)
 *   view           send -> this action's view arrives (the broadcast right behind the receipt, by "message")
 *   viewServer     the view's t.held
 *   viewDraw       the board's handler for the view
 *   viewPaint      the view's arrival -> painted
 *   sendToPaint    send -> painted: what the person waited
 * PER PING: pingRtt (send -> pong), pingServer (pong's t.held), pingWire (the difference).
 *
 * THE TRACES: one action under a Chrome performance trace (CDP Tracing) in each view -- 3D, Table, Focus -- at 100, 150
 * and 200% Graphics resolution (`cm-stage-resolution`, crankmagic-stage.js), and on a phone-sized page (Focus only on a
 * phone, ROB-18). Each trace file opens in DevTools' Performance panel; its summary (the main thread's tasks, style,
 * layout and paint between the send and the paint) is in the report.
 *
 * WHAT IT CANNOT PROVE: Chromium in a container draws WebGL in software, has no GPU and is not a phone; its frame times
 * are an upper bound. Real devices are ROB-238 (Rob's call). Locally, `colo` is null: the room only looks itself up on
 * Cloudflare (ROB-617).
 *
 * OUTPUT: <out>/lag-probe.json ({actions, pings, summary, colo, cells}) and <out>/trace-<cell>.json. The default <out>
 * is <the system temp folder>/lag-probe/<time>/, outside any checkout: a trace is tens of megabytes.
 */
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* ---- the page half ---- */

/** Runs in the page before its own scripts (page.addInitScript(instrument)). Self-contained: Playwright sends its text. */
export function instrument() {
  if (globalThis.__lag) return;
  const lag = globalThis.__lag = {events: [], sockets: 0, socket: null};
  const now = () => performance.now();
  const read = (data) => {try {return JSON.parse(data);} catch {return null;}};
  const Real = globalThis.WebSocket;
  class Watched extends Real {
    constructor(...args) {
      super(...args);
      this.__lagSocket = ++lag.sockets;
      lag.socket = this;
    }
    send(data) {
      const f = read(data), at = now();
      lag.events.push({e: "send", at, socket: this.__lagSocket, type: f?.type ?? null, id: f?.actionId ?? f?.id ?? null});
      if (f && (f.type === "act" || f.type === "yield" || f.type === "cancel")) performance.mark("lag:send");
      return super.send(data);
    }
    addEventListener(type, listener, options) {
      if (type !== "message" || typeof listener !== "function") return super.addEventListener(type, listener, options);
      const socket = this.__lagSocket;
      return super.addEventListener("message", function (event) {
        const at = now(), f = read(event.data);
        const r = {e: "recv", at, socket, type: f?.type ?? null, id: f?.id ?? f?.actionId ?? null, t: f?.t ?? null, revision: f?.view?.revision ?? null};
        lag.events.push(r);
        try {return listener.call(this, event);} finally {
          r.handled = now();
          requestAnimationFrame(() => {
            r.frame = now();
            const channel = new MessageChannel();
            channel.port1.onmessage = () => {r.painted = now(); if (f?.type === "view") performance.mark("lag:painted");};
            channel.port2.postMessage(0);
          });
        }
      }, options);
    }
  }
  globalThis.WebSocket = Watched;
  /** A ping on the board's current socket; false when it is not open. */
  lag.ping = (id) => {const s = lag.socket; if (!s || s.readyState !== 1) return false; s.send(JSON.stringify({type: "ping", id})); return true;};
}

export const ACTION_TYPES = new Set(["act", "yield", "cancel", "step-back"]);
export const PHASES = ["receipt", "receiptServer", "receiptWire", "receiptDraw", "view", "viewServer", "viewDraw", "viewPaint", "sendToPaint"];
export const PING_PHASES = ["pingRtt", "pingServer", "pingWire"];
const ms = (n) => Math.round(n * 10) / 10;

/** The page's events cut into actions and pings. An action's reply is the next receipt or refusal on its socket (the
 *  object answers one message at a time); its view is the frame right behind the receipt when that frame is a view sent
 *  "by" a message (cloud/game-room.mjs sends the receipt and then broadcasts, with nothing between). A yield or cancel
 *  has no receipt: its view is the next view by a message. An action still waiting for any of these is left out and
 *  counted, never guessed. */
export function pair(events) {
  const actions = [], pings = [];
  let unanswered = 0, refused = 0;
  events.forEach((s, i) => {
    if (s.e !== "send") return;
    const after = events.slice(i + 1).filter((r) => r.e === "recv" && r.socket === s.socket);
    if (s.type === "ping") {
      const pong = after.find((r) => r.type === "pong" && r.id === s.id);
      if (!pong || !pong.t) {unanswered++; return;}
      pings.push({id: s.id, pingRtt: ms(pong.at - s.at), pingServer: pong.t.held, pingWire: ms(pong.at - s.at - pong.t.held), colo: pong.t.colo, cold: pong.t.cold});
      return;
    }
    if (!ACTION_TYPES.has(s.type)) return;
    let receipt = null, view;
    if (s.type === "act") {
      const k = after.findIndex((r) => r.type === "receipt" || r.type === "refused");
      if (k < 0) {unanswered++; return;}
      receipt = after[k];
      if (receipt.type === "refused") {refused++; return;}
      view = after[k + 1]?.type === "view" && after[k + 1].t?.by === "message" ? after[k + 1] : null;
    } else view = after.find((r) => r.type === "view" && r.t?.by === "message") ?? null;
    if (!view || view.painted === undefined || (receipt && receipt.handled === undefined)) {unanswered++; return;}
    const a = {type: s.type, id: s.id, revision: view.revision, colo: view.t.colo, cold: view.t.cold,
      view: ms(view.at - s.at), viewServer: view.t.held, viewDraw: ms(view.handled - view.at), viewPaint: ms(view.painted - view.at), sendToPaint: ms(view.painted - s.at)};
    if (receipt) Object.assign(a, {receipt: ms(receipt.at - s.at), receiptServer: receipt.t?.held, receiptWire: ms(receipt.at - s.at - (receipt.t?.held ?? NaN)), receiptDraw: ms(receipt.handled - receipt.at)});
    actions.push(a);
  });
  return {actions, pings, unanswered, refused};
}

/** p50, p90 and max of each phase, over the actions that have it (a yield has no receipt). */
export function summarize({actions, pings}) {
  const stat = (values) => {
    const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    if (!v.length) return {n: 0, p50: null, p90: null, max: null};
    const at = (q) => v[Math.min(v.length - 1, Math.ceil(q * v.length) - 1)];
    return {n: v.length, p50: at(0.5), p90: at(0.9), max: v[v.length - 1]};
  };
  const phases = {};
  for (const p of PHASES) phases[p] = stat(actions.map((a) => a[p]));
  for (const p of PING_PHASES) phases[p] = stat(pings.map((x) => x[p]));
  return {actions: actions.length, pings: pings.length, phases, colo: [...new Set([...actions, ...pings].map((x) => x.colo))], cold: actions.filter((a) => a.cold).length};
}

/** What one trace says of the main thread between the action's send and its paint (the page's lag:send and lag:painted
 *  marks): tasks run, the longest, and the style, layout and paint inside them, in milliseconds. */
export function traceSummary(trace) {
  const events = Array.isArray(trace) ? trace : trace.traceEvents || [];
  const main = events.find((e) => e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain" && events.some((m) => m.pid === e.pid && m.name === "lag:send"));
  if (!main) return null;
  const on = events.filter((e) => e.pid === main.pid && e.tid === main.tid);
  const mark = (name) => events.filter((e) => e.pid === main.pid && e.name === name).map((e) => e.ts).sort((a, b) => a - b);
  const start = mark("lag:send")[0], end = mark("lag:painted").find((t) => t > start);
  if (start === undefined || end === undefined) return null;
  const inside = on.filter((e) => e.ph === "X" && e.ts >= start && e.ts <= end);
  const total = (names) => ms(inside.filter((e) => names.includes(e.name)).reduce((n, e) => n + (e.dur || 0), 0) / 1000);
  /* Chrome nests one task event in another (ThreadControllerImpl::RunTask around RunTask): only the outermost count. */
  let reach = -Infinity;
  const tasks = inside.filter((e) => e.name === "RunTask" || e.name === "ThreadControllerImpl::RunTask")
    .sort((a, b) => a.ts - b.ts || (b.dur || 0) - (a.dur || 0))
    .filter((e) => {if (e.ts < reach) return false; reach = e.ts + (e.dur || 0); return true;});
  return {
    window: ms((end - start) / 1000),
    tasks: ms(tasks.reduce((n, e) => n + (e.dur || 0), 0) / 1000), longestTask: ms(Math.max(0, ...tasks.map((e) => e.dur || 0)) / 1000),
    style: total(["UpdateLayoutTree"]), layout: total(["Layout"]), layouts: inside.filter((e) => e.name === "Layout").length,
    paint: total(["Paint", "PrePaint", "Layerize", "UpdateLayer"]),
  };
}

/* The trace cells: each view at each Graphics resolution, and a phone. */
export const VIEWS = ["full", "table", "focus"];
export const SCALES = [100, 150, 200];
export const PHONE = {name: "phone-focus", view: "focus", scale: 100, phone: true};
export const CELLS = [...VIEWS.flatMap((view) => SCALES.map((scale) => ({name: `${view}-${scale}`, view, scale}))), PHONE];
/* One cell of each view, a different resolution each, and the phone: what the suite traces. */
export const QUICK = [{name: "full-200", view: "full", scale: 200}, {name: "table-100", view: "table", scale: 100}, {name: "focus-150", view: "focus", scale: 150}, PHONE];
const TRACE_CATEGORIES = ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "toplevel", "blink.user_timing", "v8.execute"];

/* ---- the local table ---- */

/** A local table: the GameTable object, one request at a time, a person and a Normal AI, the page's socket carried. */
export async function localTable({email = "probe@example.com", tableId = "lagprobe0001", start = Date.parse("2026-12-11T20:00:00Z")} = {}) {
  const {basicCards} = await import("../game/room/room.mjs");
  const {GameTable} = await import("../cloud/game-room.mjs");
  const legendary = (name) => (/ General$/.test(name) ? {supertypes: ["Legendary"]} : {});
  const cards = (name) => basicCards(name) ?? {types: ["Creature"], ...legendary(name), power: 2, toughness: 2, manaCost: "{1}"};
  let clock = start;
  const map = new Map(), live = [];
  const ctx = {storage: {get: async (k) => map.get(k), put: async (k, v) => {map.set(k, v);}, delete: async (k) => map.delete(k),
    list: async ({prefix}) => new Map([...map].filter(([k]) => k.startsWith(prefix)).sort()), setAlarm: async () => {}, deleteAlarm: async () => {}},
  acceptWebSocket: (s, tags) => {s.tags = tags; live.push(s);}, getWebSockets: () => live.filter((s) => !s.closed), getTags: (s) => s.tags};
  const object = new GameTable(ctx, {}, {cards, now: () => clock});
  let queue = Promise.resolve();
  const serial = (fn) => (queue = queue.then(fn, fn));
  const call = async (p, body) => (await serial(() => object.fetch(new Request(`https://table.internal${p}`, {method: body === undefined ? "GET" : "POST", headers: {"content-type": "application/json", "x-crankmagic-email": email}, ...(body !== undefined ? {body: JSON.stringify(body)} : {})})))).json();
  const deck = (who, land) => ({name: `${who}'s deck`, commander: [`${who} General`], cards: [...Array(40)].map((_, i) => (i % 2 ? land : `${who} Bear ${i}`))});
  await call("/table/create", {tableId, hostName: "Probe", seats: [{kind: "ai", name: "Nina"}]});
  await call("/table/deck", {seatId: 0, deck: deck("Probe", "Forest")});
  await call("/table/deck", {seatId: 1, deck: deck("Nina", "Mountain")});
  await call("/table/ready", {ready: true});
  await call("/table/start", {});
  clock += 10000;
  await serial(() => object.alarm());
  /* The AI plays on in alarm slices (cloud/game-room.mjs, schedule): run each as the platform would, straight away. */
  const timer = setInterval(() => {if (object.room?.continuing) serial(() => object.alarm());}, 25);
  let latest = null;
  function carry(ws) {
    const server = {tags: null, closed: false, send(f) {if (this.closed) return; try {const x = JSON.parse(f); if (x.type === "view" || x.view) latest = x.view;} catch {} ws.send(f);}, close() {this.closed = true;}};
    serial(async () => {
      object.socketPair = () => [{}, server];
      object.upgraded = () => ({status: 101});
      const r = await object.fetch(new Request("https://table.internal/connect", {headers: {upgrade: "websocket", "x-crankmagic-email": email}}));
      if (r.status !== 101) {server.closed = true; ws.close({code: 1008, reason: "refused"});}
    });
    ws.onMessage((message) => serial(() => object.webSocketMessage(server, message)));
    ws.onClose(() => serial(async () => {if (!server.closed) {server.closed = true; await object.webSocketClose(server, 1001);}}));
  }
  async function answer(route) {
    const req = route.request(), url = new URL(req.url()), method = req.method();
    const m = /^\/api\/tables\/([a-z0-9]+)(?:\/([a-z]+))?$/.exec(url.pathname);
    if (!m) return route.fulfill({status: 404, json: {error: "No such endpoint."}});
    const r = await serial(() => object.fetch(new Request(`https://table.internal${m[2] ? `/table/${m[2]}` : "/table"}${url.search}`, {method, headers: {"content-type": "application/json", "x-crankmagic-email": email}, ...(method === "GET" ? {} : {body: req.postData() || "{}"})})));
    return route.fulfill({status: r.status, contentType: "application/json", body: await r.text()});
  }
  return {email, tableId, cards, object, current: () => latest, carry, answer, stop: () => clearInterval(timer)};
}

/* ---- the run ---- */

const wait = (n) => new Promise((go) => setTimeout(go, n));

/** Plays `actions` actions through the board, `pings` pings between them, then one traced action per cell. */
export async function run({actions = 40, pings = 10, cells = CELLS, out = null, log = () => {}} = {}) {
  const {openBrowser, loadLiveState} = await import("../tests/uat/browser-runner.mjs");
  const {boardPerson, visible} = await import("../tests/uat/board-person.mjs");
  const table = await localTable();
  const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
  const {browser, base, stub, close} = await openBrowser({name: "lag-probe", flag: "GEOMETRY_REQUIRED"});
  const report = {when: new Date().toISOString(), table: "local", actions: [], pings: [], unanswered: 0, refused: 0, summary: null, cells: []};
  async function seat({view, scale, phone}) {
    const context = await browser.newContext(phone
      ? {viewport: {width: 390, height: 844}, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: "block"}
      : {viewport: {width: 1400, height: 900}, deviceScaleFactor: 1, serviceWorkers: "block"});
    await context.addInitScript(({view, scale}) => {
      localStorage.setItem("cm-board-view", view); localStorage.setItem("cm-stage-resolution", String(scale));
      localStorage.setItem("crankmagic-audio-muted", "true");
    }, {view, scale});
    const page = await context.newPage();
    if (stub) await stub(page);
    await loadLiveState(page, base);
    await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html; charset=utf-8", body: html}));
    await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: table.email}}));
    await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
    await page.route(`${base}/api/tables**`, (r) => table.answer(r));
    await page.routeWebSocket(/\/api\/tables\/[a-z0-9]+\/connect$/, (ws) => table.carry(ws));
    /* After the socket route: Playwright carries a routed socket by installing its own WebSocket in the page, and the
       watch must wrap that one, or the board's socket is never seen. On a real table there is no route and it wraps the
       browser's own. */
    await page.addInitScript(instrument);
    /* From a blank page, so the board's page is loaded anew through the route above, not reached by a hash change. */
    await page.goto("about:blank");
    await page.goto(`${base}/index.html#table?id=${table.tableId}`);
    await page.locator("#cm-board").waitFor({timeout: 30000});
    return {context, page, act: boardPerson({page, seat: 0, cards: table.cards, current: table.current})};
  }
  /* One answer from the person, waiting for the room to ask (the AI's turns run meanwhile); false once the game is over. */
  async function one(act, page) {
    for (let i = 0; i < 600; i++) {
      if (table.current()?.status === "finished") return false;
      if (await act()) return true;
      await page.waitForTimeout(50);
    }
    throw new Error("lag-probe: the person was asked nothing for 30 s");
  }
  /* Read the page's events once every frame it received has been painted (a 3D frame at 200% can take most of a second
     on a machine drawing in software); one still unpainted after 10 s is left for pair() to count as unanswered. */
  const settle = async (page) => {
    await page.waitForFunction(() => globalThis.__lag.events.every((e) => e.e !== "recv" || e.painted !== undefined), null, {timeout: 10000, polling: 50}).catch(() => {});
    return page.evaluate(() => globalThis.__lag.events);
  };
  try {
    const main = await seat({view: "focus", scale: 100});
    let answered = 0, pinged = 0;
    const every = pings ? Math.max(1, Math.floor(actions / pings)) : Infinity;
    while (answered < actions && await one(main.act, main.page)) {
      answered++;
      log(`lag-probe: action ${answered}, revision ${table.current()?.revision}`);
      if (pinged < pings && answered % every === 0) {
        await main.page.waitForTimeout(150);
        if (await main.page.evaluate((id) => globalThis.__lag.ping(id), `probe-${pinged}`)) pinged++;
      }
    }
    for (let tries = 0; pinged < pings; tries++) {
      if (tries === 100) throw new Error(`lag-probe: no open socket to ping on (${JSON.stringify(await main.page.evaluate(() => ({sockets: globalThis.__lag.sockets, state: globalThis.__lag.socket?.readyState ?? null, events: globalThis.__lag.events.length})))})`);
      await main.page.waitForTimeout(100);
      if (await main.page.evaluate((id) => globalThis.__lag.ping(id), `probe-${pinged}`)) pinged++;
    }
    Object.assign(report, pair(await settle(main.page)));
    log(`lag-probe: ${report.actions.length} actions paired, ${report.pings.length} pings`);
    /* Each trace is of one action, the same in every cell: Pass, on priority, the question a person meets most. A phone
       keeps the hand in a drawer, so the pilot's pick (a land, a spell) is not on its screen, and Pass is on every
       board. The desk page, still open, answers anything else first, and the cell's page is opened only once priority is
       asked, so the trace holds the action and not the wait for the AI. Where no Pass is shown, the pilot answers. */
    const pass = async (s) => {
      const before = table.current()?.revision, button = await visible(s.page, "[data-action=board-pass]:not([disabled])");
      if (!button) return one(s.act, s.page);
      await button.click({timeout: 10000});
      for (let i = 0; i < 1200 && table.current()?.revision === before; i++) await s.page.waitForTimeout(25);
      return true;
    };
    const toPriority = async () => {
      for (let i = 0; i < 1200; i++) {
        const v = table.current();
        if (!v || v.status === "finished") return false;
        if (v.decision?.kind === "priority") return true;
        if (!await main.act()) await main.page.waitForTimeout(50);
      }
      throw new Error("lag-probe: priority was not asked of the person in 60 s");
    };
    for (const cell of cells) {
      if (!await toPriority()) {report.cells.push({...cell, skipped: "the game was over"}); continue;}
      const s = await seat(cell);
      const file = out ? path.join(out, `trace-${cell.name}.json`) : null;
      await s.page.waitForTimeout(500);
      await browser.startTracing(s.page, {categories: TRACE_CATEGORIES, screenshots: false});
      let played = false, error = null;
      try {played = await pass(s); await s.page.waitForTimeout(400);}
      catch (e) {error = String(e.message || e).split("\n")[0];}
      const buffer = await browser.stopTracing();
      const trace = JSON.parse(buffer.toString("utf8"));
      const paired = pair(await settle(s.page));
      report.cells.push({...cell, played, ...(error ? {error} : {}), action: paired.actions[0] ?? null, trace: traceSummary(trace), file: file ? path.basename(file) : null, traceEvents: (trace.traceEvents || []).length});
      if (file) writeFileSync(file, buffer);
      log(`lag-probe: traced ${cell.name}${error ? ` (${error})` : ""}`);
      await s.context.close();
    }
    await main.context.close();
  } finally {
    table.stop();
    await close();
  }
  report.summary = summarize(report);
  if (out) writeFileSync(path.join(out, "lag-probe.json"), JSON.stringify(report, null, 2) + "\n");
  return report;
}

/* ---- the command ---- */

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), flag = (name, fallback) => {const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback;};
  const out = path.resolve(flag("--out", path.join(os.tmpdir(), "lag-probe", new Date().toISOString().replace(/[:.]/g, "-"))));
  const cells = {all: CELLS, quick: QUICK, none: []}[flag("--cells", "all")];
  if (!cells) {console.error("lag-probe: --cells is all, quick or none"); process.exit(2);}
  mkdirSync(out, {recursive: true});
  const report = await run({actions: Number(flag("--actions", 40)), pings: Number(flag("--pings", 10)), cells, out, log: console.log});
  const row = (name, s) => `  ${name.padEnd(14)} n=${String(s.n).padStart(3)}  p50 ${String(s.p50 ?? "-").padStart(7)}  p90 ${String(s.p90 ?? "-").padStart(7)}  max ${String(s.max ?? "-").padStart(7)}`;
  console.log(`\n${report.summary.actions} actions, ${report.summary.pings} pings (${report.unanswered} unanswered, ${report.refused} refused); colo ${report.summary.colo.map((c) => c ?? "none (not on Cloudflare)").join(", ")}`);
  for (const [name, s] of Object.entries(report.summary.phases)) console.log(row(name, s));
  for (const c of report.cells) console.log(`  trace ${c.name.padEnd(12)} ${c.trace ? `window ${c.trace.window}  tasks ${c.trace.tasks}  longest ${c.trace.longestTask}  style ${c.trace.style}  layout ${c.trace.layout} (${c.trace.layouts})  paint ${c.trace.paint}` : c.skipped || "no action traced"}`);
  console.log(`\n${path.join(out, "lag-probe.json")}`);
}
