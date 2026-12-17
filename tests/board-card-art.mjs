/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   A CARD'S PICTURE COMES FROM SCRYFALL'S IMAGE HOST, AND ONE THAT DOES NOT COME IS ASKED FOR AGAIN (ROB-660; Rob, 2026-12-17:
   "Some card images aren't loading in the game" … "Ni'Var Science Academy and Stonybrook Banneret are 2 examples";
   crankmagic-board.js `pictureOf` and `askAgain`; data/card-art.json from tools/build-card-art.mjs).

     1. A card with no catalog record is drawn from its picture on cards.scryfall.io, the one data/card-art.json names --
        never a request to Scryfall's API.
     2. A double-faced card with its back face up is drawn from that face's picture.
     3. A picture that fails is asked for again, and drawn when it comes (Scryfall's API answered some requests with a 503).
     4. A picture the image host never gives is asked of the API once before the card gives it up.
     5. One that comes from neither leaves the card's own frame, which names it, as before.
     6. Every view agrees: Table, Focus and 3D.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-card-art.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-card-art", flag: "GEOMETRY_REQUIRED"});
const views = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views;
const sample = views[13];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "cardart1";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/* The cards: Rob's two, and a modal double-faced land, none of them in data/cards.json (so none has a catalog record). */
const ART = JSON.parse(readFileSync(path.join(ROOT, "data/card-art.json"), "utf8"));
const CATALOG = new Set(JSON.parse(readFileSync(path.join(ROOT, "data/cards.json"), "utf8")).cards.map((c) => c.name));
const NIVAR = "Ni'Var Science Academy", BANNERET = "Stonybrook Banneret", MDFC = ART.backs.find((n) => !CATALOG.has(n));
for (const n of [NIVAR, BANNERET, MDFC]) assert.ok(ART.cards[n] && !CATALOG.has(n), `${n} has a picture in data/card-art.json and no catalog record`);
const host = (name, side = "front") => {const [id, ts] = ART.cards[name].split("?"); return `${ART.base}${side}/${id[0]}/${id[1]}/${id}.jpg?${ts}`;};
const CARDS = [
  {cardId: 991001, name: NIVAR, types: ["Land"], subtypes: [], power: null, toughness: null, keywords: []},
  {cardId: 991002, name: BANNERET, types: ["Creature"], subtypes: ["Merfolk", "Soldier"], power: 1, toughness: 1, keywords: []},
  {cardId: 991003, name: MDFC, types: ["Land"], subtypes: [], power: null, toughness: null, keywords: [], face: "back"},
];
const BIRD = 485;
let checks = 0, rev = 980000;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};

function view() {
  const v = structuredClone(sample);
  const mine = v.state.players[0].zones.Battlefield.cards;
  const template = mine.find((c) => c.cardId === BIRD);
  for (const c of CARDS) mine.push({...structuredClone(template), ...structuredClone(c), tapped: false, counters: {}, attachments: []});
  return v;
}

/* Each run answers the picture requests its own way: `answer(url, n)` gets the address and how many times it has been asked
   for, and returns a status. */
async function open(mode, answer) {
  const context = await browser.newContext({viewport: {width: 1440, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript((m) => {localStorage.setItem("cm-board-view", m); localStorage.setItem("crankmagic-audio-muted", "true");}, mode);
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [], asked = new Map();
  page.on("pageerror", (e) => errors.push(e.message));
  let sock = null;
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.route(/^https:\/\/(api\.scryfall\.com|cards\.scryfall\.io)\//, (r) => {
    const url = r.request().url(), n = (asked.get(url) || 0) + 1;
    asked.set(url, n);
    const status = answer(url, n);
    return status === 200 ? r.fulfill({contentType: "image/png", body: PIXEL}) : r.fulfill({status, contentType: "text/html", body: "Offline for Maintenance"});
  });
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {sock = ws; ws.send(JSON.stringify({type: "view", view: view()}));});
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  await page.locator("#cm-board").waitFor({timeout: 20000});
  await page.waitForTimeout(800);
  /* A fresh view after the picture map has surely arrived, as a table's first view always comes after the board's script loaded. */
  const v = view(); v.revision = ++rev;
  sock.send(JSON.stringify({type: "receipt", receipt: {}}));
  sock.send(JSON.stringify({type: "view", view: v}));
  await page.waitForTimeout(700);
  const sel = (id) => `#cm-board button.cm-bcard[data-card="${id}"]`;
  const img = (id) => page.$eval(`${sel(id)} img`, (i) => ({src: i.getAttribute("src"), shown: i.style.visibility !== "hidden" && i.complete && i.naturalWidth > 0})).catch(() => null);
  const apiAskedFor = (name) => [...asked.keys()].some((u) => u.startsWith("https://api.scryfall.com/") && decodeURIComponent(u).includes(name));
  return {context, page, errors, asked, img, sel, apiAskedFor};
}

try {
  for (const mode of ["table", "focus", "full"]) {
    /* ---- 1, 2: everything answers ---- */
    {
      const t = await open(mode, () => 200);
      ok((await t.img(991001))?.src === host(NIVAR), `${mode}: ${NIVAR} is drawn from the image host (${(await t.img(991001))?.src})`);
      ok((await t.img(991002))?.src === host(BANNERET), `${mode}: ${BANNERET} is drawn from the image host`);
      ok((await t.img(991003))?.src === host(MDFC, "back"), `${mode}: ${MDFC}, back face up, is drawn from its back's picture`);
      ok(![NIVAR, BANNERET, MDFC.split(" // ")[0]].some(t.apiAskedFor), `${mode}: none of them was a request to Scryfall's API`);
      ok(t.errors.length === 0, `${mode}: no page errors (${t.errors.join("; ")})`);
      await t.context.close();
    }

    /* ---- 3, 4, 5: the host fails the Banneret twice, Ni'Var always; the land fails everywhere ---- */
    {
      const t = await open(mode, (url, n) => {
        if (url === host(BANNERET)) return n <= 2 ? 503 : 200;
        if (url === host(NIVAR)) return 503;
        if (url === host(MDFC, "back")) return 503;
        if (url.startsWith("https://api.scryfall.com/") && decodeURIComponent(url).includes(MDFC.split(" // ")[0])) return 503;
        return 200;
      });
      await t.page.waitForTimeout(500);
      const waiting = await t.img(991002);
      ok(waiting && waiting.src === host(BANNERET), `${mode}: a picture that failed is still there, waiting to be asked for again`);
      await t.page.waitForTimeout(9000);
      const banneret = await t.img(991002), nivar = await t.img(991001), land = await t.img(991003);
      ok(banneret && banneret.src === host(BANNERET) && banneret.shown, `${mode}: the Banneret, failed twice, is drawn on the third asking`);
      ok(t.asked.get(host(BANNERET)) >= 3, `${mode}: ... asked for three times (${t.asked.get(host(BANNERET))})`);
      ok(nivar && decodeURIComponent(nivar.src) === `https://api.scryfall.com/cards/named?exact=${NIVAR}&format=image&version=normal`,
        `${mode}: Ni'Var, which the image host never gave, is asked of the API's address (${nivar && nivar.src})`);
      ok(nivar && nivar.shown, `${mode}: ... and drawn from it`);
      ok(land === null, `${mode}: a picture neither gives leaves the card's own frame`);
      const said = await t.page.$eval(t.sel(991003), (b) => `${b.textContent} ${b.getAttribute("aria-label") || ""}`);
      ok(MDFC.split(" // ").some((face) => said.includes(face)), `${mode}: ... which still names the card (${said.trim().slice(0, 80)})`);
      ok(t.errors.length === 0, `${mode}: no page errors (${t.errors.join("; ")})`);
      await t.context.close();
    }
  }
} finally {
  await close();
}
console.log(`board-card-art: ${checks} checks passed — Rob's two cards and a double-faced card's back drawn from the image host and never the API, a failed picture asked for again until it comes, then at the API, then the card's frame, in Table, Focus and 3D.`);
