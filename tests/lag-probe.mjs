/* THE LAG PROBE (ROB-619; tools/lag-probe.mjs): every phase of every action, or the suite says which is missing.
 *
 * Two halves. First the arithmetic, on events written by hand, exact to the tenth of a millisecond: an action is paired
 * with the receipt and then the view right behind it, sent "by" the message; a view the alarm sent is never taken for
 * it; a refusal and an action still waiting are counted, not guessed; a ping's wire is its round trip less the room's
 * time; a trace's tasks count once however Chrome nests them. Then the probe itself, against a local table in Chromium:
 * a person plays through the board, pings between, and one action is traced in each view (3D at 200%, Table at 100%,
 * Focus at 150%) and on a phone; every phase of every action is there, in order, and the room's time inside the
 * browser's.
 *
 *   UAT_CHROME=<chromium> GEOMETRY_REQUIRED=1 node tests/lag-probe.mjs
 *
 * Breaks: python3 game/tools/batch/breaks.py tools/lag-probe-breaks.py
 */
import assert from "node:assert/strict";
import {existsSync, mkdtempSync, readFileSync, rmSync, statSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {pair, summarize, traceSummary, run, PHASES, PING_PHASES, CELLS, QUICK} from "../tools/lag-probe.mjs";
/* The probe opens Chromium through the runner; named here so tools/run-suites.mjs runs this suite alone, as a browser suite. */
import "./uat/browser-runner.mjs";

let checks = 0;
const ok = (value, message) => {assert.ok(value, message); checks++; console.log(`  ok  ${message}`);};
const eq = (actual, expected, message) => {assert.deepEqual(actual, expected, message); checks++; console.log(`  ok  ${message}`);};

/* ---- the arithmetic ---- */
const t = (held, by = "message", colo = null) => ({held, colo, cold: false, by});
const frame = (at, type, extra) => ({e: "recv", at, socket: 1, type, handled: at + 1, frame: at + 2, painted: at + 3, ...extra});
const events = [
  {e: "send", at: 100, socket: 1, type: "act", id: "a1"},
  {e: "recv", at: 130, socket: 1, type: "receipt", t: t(10), handled: 140, frame: 150, painted: 155},
  {e: "recv", at: 145, socket: 1, type: "view", t: t(12), revision: 5, handled: 170, frame: 180, painted: 190},
  /* An act whose receipt has the alarm's view behind it, not its own (nothing changed, or the view is still coming). */
  {e: "send", at: 200, socket: 1, type: "act", id: "a2"},
  frame(220, "receipt", {t: t(5)}),
  frame(225, "view", {t: t(3, "alarm"), revision: 6}),
  {e: "send", at: 300, socket: 1, type: "act", id: "a3"},
  frame(310, "refused", {t: t(1)}),
  /* A yield: no receipt; another socket's view and the alarm's are passed over for its own. */
  {e: "send", at: 400, socket: 1, type: "yield", id: null},
  {...frame(405, "view", {t: t(1), revision: 7}), socket: 2},
  frame(410, "view", {t: t(4, "alarm"), revision: 8}),
  {e: "recv", at: 420, socket: 1, type: "view", t: t(6), revision: 9, handled: 430, frame: 435, painted: 440},
  {e: "send", at: 500, socket: 1, type: "ping", id: "p1"},
  frame(510, "pong", {id: "p1", t: t(2, "message", "TST")}),
  {e: "send", at: 600, socket: 1, type: "ping", id: "p2"},
  {e: "send", at: 700, socket: 1, type: "check", id: null},
];
const paired = pair(events);
eq(paired.actions, [
  {type: "act", id: "a1", revision: 5, colo: null, cold: false, view: 45, viewServer: 12, viewDraw: 25, viewPaint: 45, sendToPaint: 90,
    receipt: 30, receiptServer: 10, receiptWire: 20, receiptDraw: 10},
  {type: "yield", id: null, revision: 9, colo: null, cold: false, view: 20, viewServer: 6, viewDraw: 10, viewPaint: 20, sendToPaint: 40},
], "an act is its receipt and the view right behind it; a yield is its own socket's next view by a message, never the alarm's or another socket's");
eq(paired.pings, [{id: "p1", pingRtt: 10, pingServer: 2, pingWire: 8, colo: "TST", cold: false}], "a ping is its pong by id: the round trip, the room's time and the wire (the difference)");
eq([paired.unanswered, paired.refused], [2, 1], "an act with the alarm's view behind its receipt and an unanswered ping are counted, not paired; a refusal is counted apart");
const summary = summarize(paired);
eq(summary.phases.sendToPaint, {n: 2, p50: 40, p90: 90, max: 90}, "p50, p90 and max are values the actions had (nearest rank), over the actions that have the phase");
eq(summary.phases.receipt, {n: 1, p50: 30, p90: 30, max: 30}, "a yield, with no receipt, is not counted in the receipt's phases");
eq([summary.phases.pingWire.n, summary.colo, summary.actions, summary.pings], [1, [null, "TST"], 2, 1], "the pings are summarized beside the actions, with every colo seen");
eq(Object.keys(summary.phases), [...PHASES, ...PING_PHASES], "the summary has every phase the probe names, in order");

const X = (name, ts, dur, tid = 1, pid = 1) => ({ph: "X", name, ts, dur, pid, tid});
const trace = {traceEvents: [
  {ph: "M", name: "thread_name", pid: 2, tid: 1, args: {name: "CrRendererMain"}},
  {ph: "M", name: "thread_name", pid: 1, tid: 1, args: {name: "CrRendererMain"}},
  {ph: "R", name: "lag:send", pid: 1, tid: 1, ts: 1000}, {ph: "R", name: "lag:painted", pid: 1, tid: 1, ts: 9000},
  X("ThreadControllerImpl::RunTask", 1000, 3000), X("RunTask", 1100, 2000), X("RunTask", 5000, 1000),
  X("Layout", 1200, 500), X("Layout", 5100, 300), X("UpdateLayoutTree", 1300, 200), X("Paint", 5500, 100),
  X("Layout", 9500, 999), X("Layout", 2000, 777, 2), X("RunTask", 1000, 50000, 1, 2),
]};
eq(traceSummary(trace), {window: 8, tasks: 4, longestTask: 3, style: 0.2, layout: 0.8, layouts: 2, paint: 0.1},
  "a trace is read on the page's main thread between its marks: tasks counted once though nested, style, layout and paint inside the window only");
eq(traceSummary({traceEvents: trace.traceEvents.filter((e) => e.name !== "lag:send")}), null, "a trace with no action in it says so (null), not zero");

eq(CELLS.map((c) => c.name), ["full-100", "full-150", "full-200", "table-100", "table-150", "table-200", "focus-100", "focus-150", "focus-200", "phone-focus"],
  "the command's cells: 3D, Table and Focus at 100, 150 and 200% Graphics resolution, and a phone (Focus only there)");

/* ---- the probe, against a local table ---- */
const out = mkdtempSync(path.join(os.tmpdir(), "lag-probe-suite-"));
try {
  const ACTIONS = 8, PINGS = 3;
  const report = await run({actions: ACTIONS, pings: PINGS, cells: QUICK, out});
  eq([report.unanswered, report.refused], [0, 0], "every action and ping the person sent was answered, and none was refused");
  ok(report.actions.length >= ACTIONS - 2, `the board's own controls sent the actions (${report.actions.length} paired for ${ACTIONS} answers; a choice made in steps is one action)`);
  for (const [i, a] of report.actions.entries()) {
    const missing = PHASES.filter((p) => (a.type === "act" || !p.startsWith("receipt")) && !(Number.isFinite(a[p]) && a[p] >= 0));
    if (missing.length) assert.fail(`action ${i} (${a.type}) is missing ${missing.join(", ")}: ${JSON.stringify(a)}`);
    if (a.type === "act" && !(a.receipt <= a.view && a.view <= a.sendToPaint && a.receiptServer <= a.receipt && a.viewServer <= a.view))
      assert.fail(`action ${i} out of order: ${JSON.stringify(a)}`);
  }
  ok(true, `each action has every phase: receipt, the room's time inside it, wire, the board's draw, view, paint, send-to-paint (${report.actions.length} actions)`);
  ok(report.actions.every((a) => a.colo === null), "locally the room's colo is null: it looks itself up only on Cloudflare (ROB-617)");
  eq(report.pings.length, PINGS, "each ping came back as its pong");
  ok(report.pings.every((p) => PING_PHASES.every((k) => Number.isFinite(p[k])) && p.pingServer <= p.pingRtt), "each ping's room time is inside its round trip, and the wire is the rest");
  ok(PHASES.every((p) => report.summary.phases[p].n > 0 && report.summary.phases[p].p50 <= report.summary.phases[p].max), "the report summarizes every phase");
  eq(report.cells.map((c) => c.name), QUICK.map((c) => c.name), "a trace for each cell asked for");
  for (const c of report.cells) {
    ok(c.played && !c.error && c.action && c.action.type === "act", `${c.name}: the person answered priority through that view's board (${c.action?.sendToPaint} ms send to paint)`);
    ok(c.trace && c.trace.window > 0 && c.trace.window <= c.action.sendToPaint + 1 && c.trace.tasks > 0 && c.trace.layouts > 0 && c.trace.tasks <= c.trace.window + 1,
      `${c.name}: its trace holds the action's main thread from send to paint (${JSON.stringify(c.trace)})`);
    ok(existsSync(path.join(out, c.file)) && statSync(path.join(out, c.file)).size > 1000, `${c.name}: its trace file is written, for DevTools`);
  }
  const written = JSON.parse(readFileSync(path.join(out, "lag-probe.json"), "utf8"));
  eq([written.actions.length, written.cells.length, Object.keys(written.summary.phases).length], [report.actions.length, QUICK.length, PHASES.length + PING_PHASES.length], "lag-probe.json holds the actions, the pings' and actions' summary, and the cells");
} finally {
  rmSync(out, {recursive: true, force: true});
}
console.log(`lag-probe: ${checks} checks passed`);
