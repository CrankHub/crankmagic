/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* SAFEWRIGHT CAVALRY AT A REAL TABLE (ROB-192; CR 509.1b): "This creature can't be blocked by more than one creature."
 *
 * The rule was proved in the engine (tests/engine-libload-l4-combat.mjs) and never on the board. Here a real room plays the real
 * card's definition, and the real board, joined to it by its socket as the cloud joins them (cloud/game-room.mjs), is where Maya
 * presses her blocks: a second creature on the Cavalry is said to be refused and cannot be sent; one, sent, blocks it.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";
import {memoryStorage} from "../game/engine/storage.mjs";
import {startRoom, basicCards, leastAnswer, PILOT_RULES} from "../game/room/room.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};
const CAVALRY = "Safewright Cavalry", ELF = "Elvish Mystic";
const WHY = `${CAVALRY} can't be blocked by more than one creature. Choose one creature to block it.`;

/* ---- the game, to Maya's blocks: Rob attacks with the Cavalry, she has two Mystics or more ---- */
const index = loadCardIndex();
const deck = (names) => Array.from({length: 60}, (_, i) => names[i % names.length]);
const room = await startRoom({storage: memoryStorage(), matchId: "cavalry", seed: "cavalry-1", cards: (name) => index.definition(name) ?? basicCards(name),
  pod: {passEmpty: true, endAsks: true, pilotRules: PILOT_RULES, seats: [
    {seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: deck(["Forest", CAVALRY])},
    {seatId: "maya", name: "Maya", pilot: "human", commander: [], cards: deck(["Forest", ELF])}]}});
const field = (view, seat, name) => view.state.players[seat].zones.Battlefield.cards.filter((c) => c.name === name);
const blocking = () => {const d = room.view("maya").decision; return d?.id?.startsWith("declare-blockers") ? d : null;};
for (let n = 0; n < 600 && !blocking(); n += 1) {
  const seatId = room.view("rob").decision ? "rob" : "maya", v = room.view(seatId), d = v.decision;
  let answer = leastAnswer(d);
  if (d.kind === "priority") answer = {indices: [(d.options.find((o) => o.act === "play-land") ?? d.options.find((o) => o.act === "cast") ?? d.options.find((o) => o.act === "pass")).index]};
  else if (d.id.startsWith("declare-attackers") && seatId === "rob" && field(v, 1, ELF).length >= 2) {
    const o = d.options.find((x) => field(v, 0, CAVALRY).some((c) => c.cardId === x.cardId));
    if (o) answer = {indices: [o.index]};
  }
  await room.act(seatId, {actionId: randomUUID(), revision: v.revision, kind: "answer", choiceId: d.id, ...answer});
}
ok(blocking(), "Rob attacks with the Cavalry; Maya is asked for blocks");
const view = room.view("maya"), cavalry = view.state.combat.attacks[0].attacker;
const pairs = blocking().options.filter((o) => o.attackerId === cavalry).slice(0, 2);
eq(pairs.length, 2, "two of her Mystics may each block it");

/* ---- the board, joined to that room ---- */
const {browser, base, stub, close} = await openBrowser({name: "board-one-blocker", flag: "GEOMETRY_REQUIRED"});
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const errors = [], sent = [];
try {
  const context = await browser.newContext({viewport: {width: 1366, height: 768}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(() => {localStorage.setItem("cm-board-view", "focus"); localStorage.setItem("crankmagic-audio-muted", "true");});
  const page = await context.newPage();
  if (stub) await stub(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "maya@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table: {tableId: "cavalry1", phase: "playing", matchId: view.matchId, away: [],
    seats: view.state.players.map((p) => ({seatId: p.playerId === view.seat ? "maya" : "rob", name: p.name, kind: "human", mat: "felt", you: p.playerId === view.seat}))}, now: Date.now()}}));
  await page.routeWebSocket(/\/api\/tables\/cavalry1\/connect$/, (ws) => {
    const send = (frame) => ws.send(JSON.stringify(frame)), now = () => send({type: "view", view: room.view("maya")});
    ws.onMessage(async (data) => {
      const {type, ...frame} = JSON.parse(data);
      sent.push({type, ...frame});
      if (type === "ping") return send({type: "pong", id: frame.id});
      if (type === "check") return send({type: "checked", choiceId: frame.choiceId ?? null, ...room.check("maya", frame)});
      if (type === "prefer") { await room.prefer("maya", {stepByStep: frame.stepByStep === true, askStack: frame.askStack === true}); return now(); }
      if (type === "act") {
        try { const {receipt} = await room.act("maya", frame); send({type: "receipt", receipt}); return now(); }
        catch (error) { return send({type: "refused", status: error.status, error: error.message, view: room.view("maya")}); }
      }
      if (type === "view") now();
    });
    now();
  });
  await page.goto(`${base}/index.html#table?id=cavalry1`);
  const pair = (o) => page.locator(`[data-action="board-block-pair"][data-index="${o.index}"]`).first();
  const send = page.locator('[data-action="board-send-blockers"]').first(), row = page.locator(`.cm-block-row[data-combat-attacker="${cavalry}"]`);
  await row.waitFor();
  ok((await page.locator("body").innerText()).includes("At most one blocker"), "the board says so before a press: at most one blocker");

  const draft = async (o, until) => { await pair(o).click(); await page.waitForFunction(until, cavalry); };
  await draft(pairs[0], (id) => document.querySelector(`.cm-block-row[data-combat-attacker="${id}"]`)?.classList.contains("is-blocked") && !document.querySelector('[data-action="board-send-blockers"]').disabled);
  ok(await send.isEnabled(), "one Mystic on the Cavalry: may be sent");
  await draft(pairs[1], (id) => document.querySelector(`.cm-block-row[data-combat-attacker="${id}"]`)?.classList.contains("is-refused"));
  ok((await row.innerText()).includes(WHY), "a second: the Cavalry's row says why not");
  ok(await send.isDisabled(), "and the blocks cannot be sent");
  if (process.env.UAT_SHOTS) await page.screenshot({path: path.join(process.env.UAT_SHOTS, "one-blocker.png")});
  eq(room.view("maya").revision, view.revision, "the game has not moved");
  /* Sent past the board, the table refuses them too. */
  await assert.rejects(room.act("maya", {actionId: randomUUID(), revision: view.revision, kind: "answer", choiceId: view.decision.id, indices: pairs.map((o) => o.index)}), (e) => e.message === WHY);
  checks += 1;

  await draft(pairs[0], () => !document.querySelector('[data-action="board-send-blockers"]').disabled);
  await send.click();
  await page.waitForFunction(() => !document.querySelector(".cm-block-row"));
  eq(sent.filter((f) => f.type === "act").map((f) => f.indices), [[pairs[1].index]], "one taken back, the other sent, once");
  /* Fought at once, nobody having anything to do in between: the Mystic that blocked died, and nothing got through. */
  const after = room.view("maya"), lives = (o) => field(after, 1, ELF).some((c) => c.cardId === o.cardId);
  eq([lives(pairs[0]), lives(pairs[1]), after.state.players[1].life], [true, false, view.state.players[1].life], "that one blocked the Cavalry: it died, the other lives, and Maya lost no life");
  eq(errors, [], "no page errors");
} finally { await close(); }

console.log(`board-one-blocker: ${checks} checks passed -- at a real table, a second creature on Safewright Cavalry is refused in words and cannot be sent; one blocks it.`);
