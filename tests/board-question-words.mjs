/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE BOARD SAYS WHAT IS ASKED, OF WHAT, AND WITH WHAT (ROB-734, the playtest of December 28, 2026, B2, B3, B4, B8, B9;
 * crankmagic-board.js). Each scene is a real position, its question the room's own (game/room/decision.mjs), on the real page:
 *
 *   1. Two Plains in hand are one "Play Plains", with no question which; two cards that differ are still two.
 *   2. Triggers that differ are ordered with one line saying which way the numbers run, and Keep this order sends them as
 *      listed -- after any already numbered.
 *   3. Goblin Trashmaster is named by its ability; the Goblins alike in every way are one row, ×N, and the ones that are not say how.
 *   4. Brainstorm's title is Brainstorm's words, not "Search your hand".
 *   5. Caves of Koilos's abilities are named by what they do, and its colors are heard as colors; Selvala's pairs open on
 *      the deck's own color, every pair the rules allow still there.
 *   6. Damage among blockers opens filled in, enough for each and the rest on the last, and is the player's to change.
 *   UAT_SHOTS=<folder> keeps a picture of each; SHOTS_ONLY=1 takes them and checks nothing (an older board, for before and after).
 */
import assert from "node:assert/strict";
import {mkdirSync, readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";
import {loadCardIndex} from "../game/tools/engine-cards.mjs";
import {runScenario} from "../game/engine/cards/scenario.mjs";
import {legalActions} from "../game/engine/rules/actions.mjs";
import {awaitingChoice} from "../game/engine/rules/turn.mjs";
import {describeDecision} from "../game/room/decision.mjs";
import {offerDetails} from "../game/room/room.mjs";
import {projectFor} from "../game/engine/projection.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-question-words", flag: "GEOMETRY_REQUIRED"});
const SHOTS_ONLY = process.env.SHOTS_ONLY === "1", index = loadCardIndex();
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
let checks = 0;
const check = (run) => {if (SHOTS_ONLY) return; run(); checks += 1;};
const eq = (a, b, m) => check(() => assert.deepEqual(a, b, m)), ok = (c, m) => check(() => assert.ok(c, m));

/* A Goblin's only difference from its twins is what the scene gives it. */
const fixtures = {Goblin: {types: ["Creature"], subtypes: ["Goblin"], power: 1, toughness: 1, colors: ["R"], token: true}, Ogre: {types: ["Creature"], power: 23, toughness: 5, colors: ["R"], manaCost: "{4}{R}"},
  Runt: {types: ["Creature"], power: 1, toughness: 1, colors: ["G"], manaCost: "{G}"}, Trinket: {types: ["Artifact"], manaCost: "{1}"}};
const position = (setup, steps = []) => runScenario({name: "Question words", pooledTaps: true, setup, steps}, index.definition, fixtures).state;
function viewed(state, decision) {
  const v = structuredClone(sample), actions = decision || state.awaiting ? null : legalActions(state, 0);
  v.revision = 1; v.seat = 0; v.status = "playing"; v.state = projectFor(state, 0);
  const said = actions ? offerDetails(state, 0, actions) : [];
  const choice = decision ?? awaitingChoice(state) ?? {id: "priority:1", kind: "priority", title: "Your priority", mode: "one", min: 1, max: 1,
    options: actions.map((a, i) => ({index: i, label: a.kind === "pass" ? "Pass priority" : a.label || a.kind, act: a.kind, ...(a.objectId !== undefined ? {cardId: a.objectId} : {}), ...(said[i] ? {detail: said[i]} : {})}))};
  v.decision = describeDecision(state, choice, actions, v.state);
  return v;
}
async function open(v, {width = 1600, height = 900} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(() => {localStorage.setItem("cm-board-view", "focus"); localStorage.setItem("crankmagic-audio-muted", "true");});
  const page = await context.newPage(), errors = [], sent = [];
  page.setDefaultTimeout(15000);
  if (stub) await stub(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  const table = {tableId: "words01", phase: "playing", matchId: v.matchId, away: [], blockers: [], youAreHost: true, rules: {},
    seats: v.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === 0 ? "human" : "ai", you: p.playerId === 0, occupied: true, ready: true, mat: "felt"}))};
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(/\/api\/tables\/words01\/connect$/, (s) => {s.onMessage((m) => sent.push(JSON.parse(m))); s.send(JSON.stringify({type: "view", view: v}));});
  await page.goto(`${base}/index.html#table?id=words01`);
  await page.locator("#cm-board").waitFor();
  return {page, context, errors, acts: async () => {await page.waitForTimeout(60); return sent.filter((m) => m.type === "act");}};
}
async function shot(page, name) {
  if (!process.env.UAT_SHOTS) return;
  mkdirSync(process.env.UAT_SHOTS, {recursive: true});
  await page.mouse.move(3, 3); await page.waitForTimeout(250);
  await page.screenshot({path: path.join(process.env.UAT_SHOTS, `${name}.png`)});
}
async function scene(name, v, run) {
  const t = await open(v);
  try {await run(t); eq(t.errors, [], `${name}: no browser errors`);} catch (error) {if (!SHOTS_ONLY) throw error; console.log(`${name}: ${error.message.split("\n")[0]}`); await shot(t.page, name);} finally {await t.context.close();}
}
const rows = (page) => page.$$eval("#cm-board-decision .cm-flow-option", (bs) => bs.map((b) => b.innerText.replace(/\s+/g, " ").trim()));
const heard = (page) => page.$$eval("#cm-board-decision .cm-flow-option", (bs) => bs.map((b) => b.getAttribute("aria-label")));
const heading = (page) => page.locator("#cm-board-decision h2, #cm-board-decision h3").first().innerText();
const begin = (page, label) => page.locator(`[data-action=board-choose][data-group="${label}"]`).first().click();

try {
  /* ---- 1. the same land twice ---- */
  await scene("b4-plains", viewed(position([{seat: 0, zone: "hand", cards: ["Plains", "Plains", "Forest"]}])), async ({page, acts}) => {
    await begin(page, "Plains");
    await shot(page, "b4-plains");
    eq(await rows(page), [], "1. two Plains in hand: no question which");
    eq(await heading(page), "Plains", "the pop-up is the land's");
    await page.locator("[data-action=board-flow-confirm]").click();
    eq((await acts()).length, 1, "and one press plays one of them");
  });
  /* ---- 2. ordering ---- */
  {
    const v = viewed(position([{seat: 0, zone: "battlefield", cards: ["Elas il-Kor, Sadistic Pilgrim", "Purphoros, God of the Forge"]}]),
      {id: "order-triggers:5:0", title: "Choose the order your triggers go on the stack", mode: "order", min: 3, max: 3, options: [
        {index: 0, label: "Purphoros, God of the Forge: Whenever another creature you control enters, Purphoros deals 2 damage to each opponent."},
        {index: 1, label: "Elas il-Kor, Sadistic Pilgrim: Whenever another creature you control enters, you gain 1 life."},
        {index: 2, label: "Purphoros, God of the Forge: Whenever another creature you control enters, Purphoros deals 2 damage to each opponent."}]});
    await scene("b3-keep-order", v, async ({page, acts}) => {
      await page.locator("[data-action=board-option]").first().waitFor();
      await shot(page, "b3-keep-order");
      ok(/resolves last/.test(await page.locator(".cm-order-note").innerText()), "2. ordering says which way the numbers run");
      await page.locator("[data-action=board-keep-order]").click();
      eq((await acts()).map((s) => s.indices), [[0, 1, 2]], "Keep this order sends them as listed, one press");
    });
    await scene("b3-keep-rest", v, async ({page, acts}) => {
      if (SHOTS_ONLY) return;
      await page.locator("[data-action=board-option][data-index='2']").click();
      await page.locator("[data-action=board-keep-order]").click();
      eq((await acts()).map((s) => s.indices), [[2, 0, 1]], "with one numbered, it goes first and the rest keep their order");
    });
  }
  /* ---- 3. an ability by its effect, and seven Goblins ---- */
  {
    const state = position([{seat: 0, zone: "battlefield", cards: ["Goblin Trashmaster", ...Array(7).fill("Goblin")]}, {seat: 1, zone: "battlefield", cards: ["Trinket"]}]);
    const goblins = Object.values(state.objects).filter((o) => o.card === "Goblin");
    goblins[5].tapped = true; goblins[6].counters = {...goblins[6].counters, "+1/+1": 1};
    await scene("b9-goblins", viewed(state), async ({page}) => {
      const button = page.locator('[data-action=board-choose][data-group="Goblin Trashmaster"]').first();
      ok(/Sacrifice a Goblin: Destroy target artifact/.test(await button.innerText()), "3. Goblin Trashmaster's button says what it does");
      await shot(page, "b8-ability");
      await button.click();
      for (let n = 0; n < 4 && !(await rows(page)).some((r) => /^Goblin\b(?! Trash)/.test(r)); n += 1) await page.locator("#cm-board-decision .cm-flow-option").first().click();
      await shot(page, "b9-goblins");
      const said = await rows(page);
      ok(/Sacrifice a Goblin/.test(await page.locator(".cm-flow-ask").innerText()), "and so does its pop-up, under its name");
      eq(said.filter((r) => /^Goblin ×5/.test(r)).length, 1, `five Goblins alike are one row (${said.join(" | ")})`);
      ok(said.some((r) => /^Goblin .*tapped/.test(r) && !/untapped/.test(r)) && said.some((r) => /\+1\/\+1 counter/.test(r)), "the tapped one and the one with a counter say so");
      ok(!said.some((r) => /^Goblin [a-z]$/.test(r)), "and none is a bare letter");
    });
  }
  /* ---- 4. Brainstorm ---- */
  await scene("b8-brainstorm", viewed(position([{seat: 0, zone: "hand", cards: ["Brainstorm", "Island", "Plains"]}, {seat: 0, zone: "battlefield", cards: ["Island"]}], [{tap: "Island"}, {cast: "Brainstorm"}, {resolve: true}])), async ({page}) => {
    await page.locator("[data-action=board-option], [data-action=board-option-same]").first().waitFor();
    await shot(page, "b8-brainstorm");
    eq(await heading(page), "Put two cards from your hand on top of your library in any order", "4. Brainstorm's question is Brainstorm's words");
  });
  /* ---- 5. mana ---- */
  await scene("b2-caves", viewed(position([{seat: 0, zone: "battlefield", cards: ["Caves of Koilos"]}])), async ({page}) => {
    await begin(page, "Caves of Koilos");
    await shot(page, "b2-caves-abilities");
    const said = await rows(page);
    ok(said.length === 2 && said.some((r) => /deals 1 damage to you/.test(r)), `5. Caves of Koilos's two abilities say what they do (${said.join(" | ")})`);
    await page.locator("#cm-board-decision .cm-flow-option").nth(said.findIndex((r) => /damage/.test(r))).click();
    await shot(page, "b2-caves-colors");
    eq(await heard(page), ["White mana", "Black mana"], "and its colors are heard as colors, their symbols drawn");
  });
  {
    const selvala = "Selvala, Heart of the Wilds";
    const state = position([{seat: 0, zone: "battlefield", cards: ["Forest"]}, {seat: 0, zone: "command", cards: [selvala]}]);
    const v = viewed(state), id = v.decision.options.find((o) => o.label === "Forest").cardId;
    /* The fifteen pairs of any combination of colors, in the order the room lists them. */
    const pairs = [...["W", "U", "B", "R", "G"].entries()].flatMap(([i, a], _, all) => all.slice(i).map(([, b]) => `{${a}}{${b}}`));
    v.decision = {id: "priority:1", kind: "priority", title: "Your priority", mode: "one", min: 1, max: 1, options: pairs.map((mana, i) => ({index: i, label: "Forest", act: "activate-mana", cardId: id, detail: mana,
      decisionPath: [{key: "source", value: id, label: "Forest", kind: "source"}, {key: "produce", value: i, label: mana, kind: "mana"}]}))};
    await scene("b2-selvala", v, async ({page}) => {
      await begin(page, "Forest");
      await shot(page, "b2-selvala-pairs");
      const said = await heard(page);
      eq([said.length, said[0]], [15, "2 green mana"], "a mono-green commander: {G}{G} first of the fifteen, and all fifteen there");
    });
  }
  /* ---- 6. damage ---- */
  await scene("b4-damage", viewed(position([{seat: 0, zone: "battlefield", cards: ["Ogre"]}, {seat: 1, zone: "battlefield", cards: ["Runt", "Runt"]}]),
    {id: "damage:5:9", title: "Assign 23 damage", mode: "damage", total: 23, options: [{index: 0, label: "Runt", lethal: 1}, {index: 1, label: "Runt", lethal: 1}]}), async ({page, acts}) => {
    await page.locator("[data-board-amount]").first().waitFor();
    await shot(page, "b4-damage");
    eq(await page.$$eval("[data-board-amount]", (is) => is.map((i) => i.value)), ["1", "22"], "6. damage opens filled in: enough for the first, the rest on the last");
    await page.locator("[data-board-amount='0']").fill("23"); await page.locator("[data-board-amount='1']").fill("0");
    await page.locator("[data-action=board-confirm]").click();
    eq((await acts()).map((s) => s.amounts), [[23, 0]], "and is the player's to change (CR 510.1c)");
  });
} finally {await close();}
console.log(`board-question-words: ${checks} checks passed -- one Plains for two alike, Keep this order, abilities by their effect, Goblins by their state, the card's own words in the title, colors heard as colors with the deck's first, damage filled in and changeable.`);
