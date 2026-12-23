// Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
/* THE LOOK OF A BOARD AFTER PIECE B (ROB-674; the plan is docs/play-overhaul/ROB-671-BOARD-UPDATE.md, section 4).
   Rob, 2026-12-21, four of his nine asks: a card on the battlefield "cut just below its type line"; "I want the default
   angle in the 3D view to be the angle observed in the screenshot provided"; "The history font is too big"; "remove all
   of the labeling that you put on the map, such as no permanence yet, your hand, and similar. But just those that are
   static there".

   What this suite holds, in Focus and 3D at 1920x1080 and 1280x720 and on the phone board at 390x844, on a real game
   (view 30 of docs/reference/replit-sample-views.json, the one tools/board-shots.mjs draws):

     1. SHORT CARDS. Every card in a battlefield or a lands row, on every mat, is .889 of its width tall (1.4 x the
        .635 kept: --card-keep, crankmagic-stage.css), its picture held to the top so what is cut is the rules text. A
        stack of lands is one land tall. A card in a pile or in the hand is whole, 1.4. Your battlefield and your lands are
        each tall enough for a row of turned cards and neither clips nor scrolls one (a turned card's corners may lie
        over a zone's edge, as on a table: Rob, 2026-10-28); the selected mat and the board do not scroll. Hovering a
        short card shows the whole card.
     2. A MARK NEVER SITS ON POWER AND TOUGHNESS. Where a card has both, the two boxes do not touch, and the power and
        toughness is the one drawn on top.
     3. THE ANGLE. With no angle kept 3D opens at Tilt 52; an angle kept under the old key (v4) is not read; one kept
        under the new key (v5) is; Reset returns to 52 and clears both.
     4. HISTORY ON THE MAT. Its lines are 11px at 1920x1080, never under 10px; up to twelve are drawn and the ones in
        sight are the ones the band has room for, none cut.
     5. STATIC WORDS ARE SAID, NOT SHOWN. No zone name, row heading, pile name, empty-zone sentence, "Your hand" or
        "History" is seen on a mat or the hand; each zone, row, pile, the hand's tab and the History still has its whole
        accessible name, and an empty zone's sentence is still in the page to be read.

   Each is watched going red by game/tools/batch/breaks-board-short-cards.py. A browser suite: skipped where Playwright
   is not installed, required with GEOMETRY_REQUIRED=1 (CI always runs it). */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

const KEEP = .635, SHORT = 1.4 * KEEP, WHOLE = 1.4, TOL = .01;

const {browser, base, stub, close} = await openBrowser({name: "board-short-cards", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "shortcards01";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true}))};
const you = sample.state.players.find((p) => p.playerId === sample.seat);

async function board({view, width, height, keep = {}, game = sample}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block"});
  await context.addInitScript(([v, kept]) => {
    if (sessionStorage.getItem("seeded")) return;   /* a reload keeps what the page itself kept */
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("cm-board-view", v); localStorage.setItem("crankmagic-audio-muted", "true");
    for (const [k, value] of Object.entries(kept)) localStorage.setItem(k, value);
  }, [view, keep]);
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.route(/\/assets\/environments\/[^/?]+\.webm(\?.*)?$/, (r) => r.abort());
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {ws.send(JSON.stringify({type: "view", view: game}));});
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  await page.locator("#cm-board .cm-mat [data-card-section] .cm-bcard").first().waitFor({timeout: 60000});
  await page.evaluate(async () => {await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));});
  await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();});
  /* The board fits itself after it is drawn, and again when its pictures arrive: measure once it has held still. */
  await page.waitForTimeout(600);
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  await page.waitForFunction(() => new Promise((resolve) => {
    const read = () => [...document.querySelectorAll("#cm-board .cm-mat [data-card-section] .cm-bcard")].map((c) => `${c.offsetWidth}x${c.offsetHeight}@${c.offsetLeft},${c.offsetTop}`).join(" ");
    const was = read(); setTimeout(() => resolve(read() === was), 400);
  }), null, {timeout: 30000, polling: 100});
  return {page, context, errors};
}

/* What a person sees, and what the layout is, read in the page. */
const look = (page) => page.evaluate(() => {
  const host = document.getElementById("cm-board");
  const shown = (el) => el.getClientRects().length > 0;
  const seen = (el) => {const s = getComputedStyle(el), b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 2 && b.height > 2;};
  const tall = (el) => {const s = getComputedStyle(el); return parseFloat(s.height) / parseFloat(s.width);};
  const box = (el) => ({x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight});
  const front = document.querySelector(".cm-stage-big, .cm-stage-front, .cm-phone-battlefield"), mat = front?.querySelector(".cm-mat");
  const field = [...host.querySelectorAll(".cm-mat [data-card-section] .cm-bcard")].filter(shown);
  const where = (c) => `${c.closest(".cm-mat")?.dataset.fit || "?"}/${c.closest("[data-zone]")?.dataset.zone || "?"}`;
  return {
    view: host.dataset.view, fit: mat?.dataset.fit ?? null,
    field: field.map((c) => {
      const img = c.querySelector(":scope > img"), is = img && getComputedStyle(img);
      const marks = c.querySelector(":scope > .cm-bcard-marks"), pt = c.querySelector(":scope > .cm-bcard-pt"), z = (el) => Number(getComputedStyle(el).zIndex) || 0;
      return {where: where(c), front: front.contains(c), tall: tall(c), tapped: c.classList.contains("is-tapped"),
        fit: is ? `${is.objectFit} ${is.objectPosition}` : null,
        marks: marks && seen(marks) ? box(marks) : null, pt: pt && seen(pt) ? box(pt) : null, over: marks && pt ? z(pt) - z(marks) : null, name: c.getAttribute("aria-label") || ""};
    }),
    /* Your two card zones: how tall each is against a card's width, and whether it, a row in it or a group of rows clips
       what runs past it (anything but "visible": a zone or a row clips only while it scrolls its cards). */
    zones: [...front.querySelectorAll(".cm-board-field, .cm-board-lands")].map((z) => ({zone: z.dataset.zone, tall: z.clientHeight, card: z.querySelector("[data-card-section] .cm-bcard")?.offsetWidth ?? 0,
      clips: [z, ...z.querySelectorAll(".cm-board-group, [data-card-section]")].map((el) => getComputedStyle(el).overflowY).filter((o) => o !== "visible")})),
    stacks: [...host.querySelectorAll(".cm-mat .cm-land-stack")].filter(shown).map((s) => ({front: front.contains(s), stack: s.offsetHeight, card: s.querySelector(".cm-bcard")?.offsetHeight ?? null})),
    piles: [...front.querySelectorAll(".cm-board-pile .cm-bcard")].filter(shown).map(tall),
    hand: [...host.querySelectorAll(".cm-stage-hand .cm-bcard, .cm-phone-hand .cm-bcard")].filter(shown).map(tall),
    scroll: {board: host.scrollHeight - host.clientHeight, mat: mat ? mat.scrollHeight - mat.clientHeight : null},
    history: (() => {
      const band = front.querySelector(".cm-board-band:not([data-whole])"); if (!band || !shown(band)) return null;
      const lines = [...band.querySelectorAll("ol > li")].filter(seen), foot = band.querySelector("ol").getBoundingClientRect().bottom;
      return {name: band.getAttribute("aria-label"), heading: band.querySelector("h3")?.textContent.trim().replace(/\s+/g, " ") ?? null, button: band.querySelector("h3 button")?.getAttribute("aria-label") ?? null,
        lines: lines.length, drawn: band.querySelectorAll("ol > li").length, cut: lines.filter((l) => l.getBoundingClientRect().bottom > foot + 1).length, sizes: [...new Set(lines.map((l) => getComputedStyle(l.querySelector("span") || l).fontSize))]};
    })(),
    /* The static words a person can see where such words stood (tools/board-shots.mjs prints the same list). */
    words: [...host.querySelectorAll(".cm-mat-label, .cm-board-empty, .cm-board-group > h3, .cm-board-pile figcaption em, .cm-stage-hand-label, .cm-stage-hand-empty, .cm-board-band h3, .cm-board-band li.cm-muted")]
      .filter(seen).map((el) => [...el.childNodes].filter((n) => n.nodeType === 3 || (!n.matches?.("button") && seen(n))).map((n) => n.textContent).join("").trim().replace(/\s+/g, " "))
      .filter((text) => /\p{L}/u.test(text) && text !== "Out of the game."),
    names: {
      battlefield: [...host.querySelectorAll('.cm-mat [data-zone="battlefield"]')].map((z) => `${z.getAttribute("role")}:${z.getAttribute("aria-label")}`),
      lands: [...host.querySelectorAll('.cm-mat [data-zone="lands"]')].map((z) => `${z.getAttribute("role")}:${z.getAttribute("aria-label")}`),
      rows: [...front.querySelectorAll(".cm-board-group")].map((g) => `${g.getAttribute("role")}:${g.getAttribute("aria-label")}`),
      piles: [...front.querySelectorAll(".cm-board-pile")].map((p) => ({name: p.getAttribute("aria-label"), title: p.getAttribute("title"), shows: p.querySelector("figcaption")?.textContent.trim() ?? null})),
      hand: (() => {const tab = host.querySelector(".cm-stage-hand-label"); return tab ? {name: tab.getAttribute("aria-label"), shows: tab.textContent.trim().replace(/\s+/g, " ")} : null;})(),
    },
  };
});

const VIEWS = [
  {view: "focus", width: 1920, height: 1080}, {view: "focus", width: 1280, height: 720},
  {view: "full", width: 1920, height: 1080}, {view: "full", width: 1280, height: 720},
  {view: "focus", width: 390, height: 844, phone: true},
];
const yourLands = you.zones.Battlefield.cards.filter((c) => (c.types || []).includes("Land")).length, yourHand = you.zones.Hand.count;

for (const v of VIEWS) {
  const at = `${v.phone ? "phone" : v.view} ${v.width}x${v.height}`, b = await board(v), s = await look(b.page);
  if (v.phone) eq(s.fit, "phone", `${at}: the phone board is what is drawn`);
  else eq(s.view, v.view, `${at}: the view asked for is what is drawn`);

  /* 1. Short cards. */
  ok(s.field.length >= 8 && s.field.some((c) => c.front && c.tapped) && s.field.some((c) => c.front && !c.tapped), `${at}: the game has cards on the battlefields, turned and not (${s.field.length})`);
  for (const c of s.field) ok(Math.abs(c.tall - SHORT) <= TOL, `${at}: "${c.name}" (${c.where}) is ${SHORT.toFixed(3)} of its width tall, cut under its type line (${c.tall.toFixed(3)})`);
  eq([...new Set(s.field.filter((c) => c.fit).map((c) => c.fit.replace(/ 0(px|%)$/, " top")))], ["cover 50% top"], `${at}: every battlefield picture fills its card from the top, so what is cut is below the type line`);
  ok(s.stacks.some((k) => k.front), `${at}: your lands stand in a stack`);
  for (const k of s.stacks) ok(Math.abs(k.stack - k.card) <= 1, `${at}: a stack of lands is one land tall (${k.stack} against ${k.card})`);
  ok(s.piles.length >= 2, `${at}: there are piles to measure (${s.piles.length})`);
  /* A pile's card fills its pile's cell, which a pixel of rounding takes off 5:7: whole within .03, nowhere near the cut. */
  for (const t of s.piles) ok(Math.abs(t - WHOLE) <= .03, `${at}: a card in a pile is whole, 1.4 of its width (${t.toFixed(3)})`);
  if (!v.phone) ok(s.hand.length >= 1, `${at}: the hand is on screen`);
  for (const t of s.hand) ok(Math.abs(t - WHOLE) <= TOL, `${at}: a card in the hand is whole, 1.4 of its width (${t.toFixed(3)})`);
  eq(s.zones.map((z) => z.zone), ["battlefield", "lands"], `${at}: your battlefield and your lands are there`);
  for (const z of s.zones) {
    eq(z.clips, [], `${at}: your ${z.zone} and its rows clip nothing: no card is cut, and none is scrolled out of sight`);
    /* The phone board's zones are as tall as their cards: the board's one frame scrolls. */
    if (!v.phone) ok(z.tall >= z.card * (.5 + .866 * SHORT) - 1, `${at}: your ${z.zone} is tall enough for a row of turned cards (${z.tall}px for ${z.card}px cards)`);
  }
  ok(s.scroll.mat <= 1, `${at}: the selected mat does not scroll (${s.scroll.mat})`);
  if (!v.phone) ok(s.scroll.board <= 1, `${at}: the board does not scroll (${s.scroll.board})`);

  /* 2. A mark never sits on power and toughness. */
  const both = s.field.filter((c) => c.marks && c.pt);
  if (!v.phone || both.length) ok(both.some((c) => c.front), `${at}: a card of yours has a mark and a power and toughness`);
  for (const c of both) {
    const apart = c.marks.x + c.marks.w <= c.pt.x + .5 || c.pt.x + c.pt.w <= c.marks.x + .5 || c.marks.y + c.marks.h <= c.pt.y + .5 || c.pt.y + c.pt.h <= c.marks.y + .5;
    ok(apart, `${at}: the mark on "${c.name}" (${c.where}) does not sit on its power and toughness (${JSON.stringify(c.marks)} against ${JSON.stringify(c.pt)})`);
    ok(c.marks.x >= 0 && c.marks.y >= 0 && c.marks.x + c.marks.w <= c.pt.x + c.pt.w + 8, `${at}: the mark on "${c.name}" stays on the card (${JSON.stringify(c.marks)})`);
    ok(c.over > 0, `${at}: and were a card too short to lift a mark clear, the power and toughness is the one drawn on top`);
  }

  /* 4. History on the mat. */
  if (v.view === "focus" && !v.phone) {
    ok(s.history, `${at}: the selected mat has its History`);
    eq(s.history.sizes, [v.width === 1920 ? "11px" : "10px"], `${at}: the History's lines are ${v.width === 1920 ? "11px" : "10px, the floor"}`);
    ok(s.history.drawn > 6 && s.history.drawn <= 12, `${at}: more than the six lines there were are drawn, and no more than twelve (${s.history.drawn})`);
    if (v.width === 1920) ok(s.history.lines > 6, `${at}: and more than six are in sight (${s.history.lines})`);
    ok(s.history.lines >= 1 && s.history.cut === 0, `${at}: the lines in sight are the ones the band has room for, none cut by its foot (${s.history.lines} in sight, ${s.history.cut} cut)`);
    eq([s.history.name, s.history.heading, s.history.button], ["History", "History", "Open the history"], `${at}: the History is named, its heading read, its clock button named`);
  }

  /* 5. Static words are said, not shown. */
  eq(s.words, [], `${at}: no static word stands on a mat or the hand`);
  /* A small board whose battlefield scrolls is named for that instead, by its player (markScrollingZones). */
  ok(s.names.battlefield.includes("group:Battlefield") && s.names.battlefield.every((n) => n === "group:Battlefield" || /^region:.+: battlefield; scroll to explore$/.test(n)), `${at}: every battlefield is named, yours "Battlefield" (${s.names.battlefield.join(" | ")})`);
  ok(s.names.lands.length >= 1 && s.names.lands.every((n) => /^group:Lands, \d+$/.test(n)), `${at}: every lands row is a group named with its count (${s.names.lands.join(" | ")})`);
  ok(s.names.lands.includes(`group:Lands, ${yourLands}`), `${at}: your lands row says how many lands you have (${yourLands})`);
  ok(s.names.rows.length >= 1 && s.names.rows.every((n) => /^group:(Creatures|Creatures & planeswalkers|Artifacts & enchantments), \d+(, \d+ with other players)?$/.test(n)), `${at}: every row of permanents is a group named with its kind and count (${s.names.rows.join(" | ")})`);
  ok(s.names.piles.length >= 2, `${at}: your piles are there`);
  for (const p of s.names.piles) {
    ok(/^(Command|Exile|Library|Graveyard)\b.*\d/.test(p.name || "") && p.title, `${at}: a pile says its name and count ("${p.name}")`);
    ok(/^\d+$/.test(p.shows || ""), `${at}: a pile shows its count alone ("${p.shows}" under "${p.name}")`);
  }
  if (!v.phone) {
    eq(s.names.hand.name, `Hide your hand, ${yourHand} ${yourHand === 1 ? "card" : "cards"}`, `${at}: the hand's tab says what it does and how many cards`);
    ok(new RegExp(`^\\S ?${yourHand}$`).test(s.names.hand.shows), `${at}: the hand's tab shows a chevron and the count ("${s.names.hand.shows}")`);
  }

  /* Hovering a short card shows the whole card. */
  if (v.view === "focus" && !v.phone) {
    await b.page.locator(".cm-stage-big .cm-mat [data-card-section] .cm-bcard:not(.is-tapped)").first().hover();
    await b.page.locator("#cm-board-peek .cm-bcard").waitFor({timeout: 10000});
    const peek = await b.page.evaluate(() => {const c = document.querySelector("#cm-board-peek .cm-bcard"), cs = getComputedStyle(c), is = getComputedStyle(c.querySelector("img")); return {tall: parseFloat(cs.height) / parseFloat(cs.width), wide: parseFloat(cs.width), fit: is.objectPosition};});
    ok(Math.abs(peek.tall - WHOLE) <= TOL && peek.wide >= 150, `${at}: hovering a short card shows the whole card, large (${peek.tall.toFixed(3)} tall per width, ${Math.round(peek.wide)}px wide)`);
    await b.page.mouse.move(2, 2);
  }
  eq(b.errors, [], `${at}: no script error on the way`);
  await b.context.close();
}

/* 5, the sentences of empty zones: a game where you have no permanent, no card in hand, and nothing has happened yet. */
{
  const bare = structuredClone(sample), mine = bare.state.players.find((p) => p.playerId === bare.seat);
  for (const zone of ["Battlefield", "Hand"]) Object.assign(mine.zones[zone], {count: 0, hiddenCount: 0, cards: []});
  bare.history = [];
  const b = await board({view: "focus", width: 1440, height: 900, game: bare}), s = await look(b.page);
  eq(s.words, [], "empty zones: no static word stands on a mat or the hand");
  const said = await b.page.evaluate(() => {
    const seen = (el) => {const st = getComputedStyle(el), r = el.getBoundingClientRect(); return st.display !== "none" && st.visibility !== "hidden" && r.width > 2 && r.height > 2;};
    const read = (sel) => [...document.querySelectorAll(`#cm-board ${sel}`)].map((el) => ({text: el.textContent.trim(), seen: seen(el), hidden: !!el.closest("[hidden],[aria-hidden=true]")}));
    return {field: read(".cm-stage-big .cm-board-empty"), hand: read(".cm-stage-hand-empty"), history: read(".cm-stage-big .cm-board-band li.cm-muted"), tab: document.querySelector("#cm-board .cm-stage-hand-label")?.getAttribute("aria-label")};
  });
  eq(said.field, [{text: "No permanents yet.", seen: false, hidden: false}], "empty zones: \"No permanents yet.\" is in the page to be read, and not seen");
  eq(said.hand, [{text: "No cards in hand", seen: false, hidden: false}], "empty zones: \"No cards in hand\" is in the page to be read, and not seen");
  eq(said.history, [{text: "Nothing yet.", seen: false, hidden: false}], "empty zones: the History's \"Nothing yet.\" is in the page to be read, and not seen");
  eq(said.tab, "Hide your hand, 0 cards", "empty zones: the hand's tab says there are no cards");
  eq(b.errors, [], "empty zones: no script error on the way");
  await b.context.close();
}

/* 3. The angle 3D opens at. */
{
  const tilt = async (keep) => {
    const b = await board({view: "full", width: 1440, height: 900, keep});
    await b.page.getByRole("button", {name: "Camera", exact: false}).click();
    return {...b, slider: b.page.getByRole("slider", {name: "Table tilt", exact: true})};
  };
  let b = await tilt({});
  eq(await b.slider.inputValue(), "52", "with no angle kept, 3D opens at Tilt 52");
  await b.context.close();

  b = await tilt({"cm-board-tilt-v4": "30"});
  eq(await b.slider.inputValue(), "52", "an angle kept before the default changed (v4) is not read: 3D opens at 52");
  await b.context.close();

  b = await tilt({"cm-board-tilt-v5": "30", "cm-board-tilt-v4": "70"});
  eq(await b.slider.inputValue(), "30", "an angle kept under the new key is the one 3D opens at");
  await b.page.locator('[data-action="board-camera-reset"]').click();
  eq(await b.page.getByRole("slider", {name: "Table tilt", exact: true}).inputValue(), "52", "Reset returns the angle to 52");
  eq(await b.page.evaluate(() => [localStorage.getItem("cm-board-tilt-v5"), localStorage.getItem("cm-board-tilt-v4")]), [null, null], "Reset keeps no angle, under either key");
  await b.page.reload();
  await b.page.locator("#cm-board .cm-mat [data-card-section] .cm-bcard").first().waitFor({timeout: 60000});
  await b.page.getByRole("button", {name: "Camera", exact: false}).click();
  eq(await b.page.getByRole("slider", {name: "Table tilt", exact: true}).inputValue(), "52", "and 3D opens at 52 the next time");
  eq(b.errors, [], "no script error on the way");
  await b.context.close();
}

await close();
console.log(`board-short-cards: ${checks} checks passed -- in Focus, 3D and on the phone a battlefield card ends under its type line while piles, the hand and the hover keep the whole card; a mark stays off power and toughness; 3D opens at Tilt 52 and drops an angle kept before; the mat's History is 11px at most; no static word stands on a mat or the hand, and every one is still said.`);
