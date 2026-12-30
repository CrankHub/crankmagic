/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* YOUR CARDS STAND WHERE YOU PUT THEM (ROB-770; Rob, 2026-12-28: "I want to be able to left-click and hold on a card on the battlefield
   to move it around on the battlefield. I'd like to have the option in Camera to Snap to Grid On/Off, to enable free form placement and
   movement or a controlled placement").

   A real mouse and a real browser, in Realm and Playmat, on a four-player game:

     1. A player who never drags has the layout the board makes, and a plain click does what it did; a drag presses nothing and sends nothing.
     2. Snap to grid On (as it starts): the place is drawn while the card is held, no large card pops up, and the card settles there, clear of every other card.
     3. Off: it stays under the pointer, over another card too, and the last one moved is on top.
     4. A stack of lands moves as one, a new one joins it, and when it splits the larger part keeps the place. Lands keep to their side of the divider, all else to the other.
        What is attached to a card moves with it.
     5. A placed card stays through a new turn, tapping, a card arriving, the camera, the Playable area, the divider, the window's size and a
        reload; a card arriving is not under it. One that left the battlefield comes back to its row.
     6. Escape, and a pointer the page lost, put the card back.
     7. The keyboard: M picks a card up, the arrows move it, Enter leaves it, Escape puts it back.
     8. Tidy my cards is the board's own layout again. Reset camera turns Snap to grid back On.
     9. In a fight, a blocker's hologram stands from where its card is.
    10. 1440x900, 1280x720 and 1366x640 at a Playable area of 100% and 200%, both views: a placed card is inside its zone and a mouse can press it.
    11. A finger held on a tablet moves a card; a phone, whose rows scroll, has neither the switch nor placed cards.
    12. In a fight in a small window (1366x640), where your board is drawn smaller, the place drawn is under the pointer and the card settles there, in
        the window; a fight that begins while a card is held changes the size of the place with the board; and after the fight each keeps its place.
    13. Beside a pile: a card let go on a pile goes back, and opens no list; a card placed against one leaves the pile's double click, its count's and
        its list's button to the pile, and keeps its own.
    14. With the chat open, and with both drawers open: a card is placed as ever; let go over the chat it goes back; a press begun in the chat takes no
        card; what is typed there moves none; and a line arriving, or the chat opened, while a card is held does not lose it.
    15. A pile whose quick Cast shows: a card let go on it, or on the mat's edge under it, goes back, casts nothing and leaves the mat's size.
    16. A drag begun on the tab that covers a small card (Tap; Undo on a stack of lands) lifts the card and never presses the tab, let go elsewhere or back on it; a press there that does not move presses it once.
    17. The arrows (after M, and with Shift + Alt) leave a card where a mouse reaches it, past the hand and never under it, snapped and free.
    18. With six cards in the hand the Line up button stands where a mouse reaches it, and a press on it puts the rows back.
    19. All of it with eight cards in the hand, moved aside in 3D for the open chat.

   GEOMETRY_REQUIRED=1 refuses a missing browser. PLACE_PART=focus|full|sizes|touch|fight|pile|chat|reach runs one part. UAT_SHOTS=<folder> keeps pictures. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const T0 = Date.now(), told = (m) => {checks += 1; if (process.env.UAT_TRACE) console.log(((Date.now() - T0) / 1000).toFixed(1), m.slice(0, 160));};
const ok = (c, m) => {assert.ok(c, m); told(m);};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); told(m);};
const near = (a, b, tol, m) => ok(a && b && Math.hypot(a.x - b.x, a.y - b.y) <= tol, `${m} (${JSON.stringify([a, b])})`);

const {browser, base, stub, close} = await openBrowser({name: "board-place-cards", flag: "GEOMETRY_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[30];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "place00001", ME = sample.seat;
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === ME ? "human" : "ai", you: p.playerId === ME, occupied: true}))};
const fieldOf = (v) => v.state.players.find((p) => p.playerId === ME).zones.Battlefield.cards;
const idOf = (name) => fieldOf(sample).find((c) => c.name.startsWith(name)).cardId;
const PROFT = idOf("Proft"), CHALICE = idOf("Everflowing"), PRISM = idOf("Prophetic"), EYE = idOf("Eye of"), ISLANDS = fieldOf(sample).filter((c) => c.name === "Island").map((c) => c.cardId);
let rev = sample.revision;
/* The game as it stands: your cards untapped, nothing asked; `change` makes the next moment of it. */
const game = (change = () => {}) => {
  const v = structuredClone(sample);
  v.revision = ++rev; v.decision = null; v.waitingOn = [1]; v.state.phase = "MAIN1"; v.state.combat = null; v.state.stack = [];
  for (const c of fieldOf(v)) c.tapped = false;
  change(v, fieldOf(v)); return v;
};
const copyOf = (name, id) => ({...structuredClone(fieldOf(sample).find((c) => c.name.startsWith(name))), cardId: id, tapped: false});

async function board(mode, {width = 1440, height = 900, keep = {}, touch = false, motion = false} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: motion ? "no-preference" : "reduce", serviceWorkers: "block", hasTouch: touch});
  await context.addInitScript((keep) => {
    if (localStorage.getItem("cm-board-view")) return;   /* a reload keeps what the player chose */
    for (const [k, v] of Object.entries(keep)) localStorage.setItem(k, v);
  }, {"cm-board-view": mode, "crankmagic-audio-muted": "true", "cm-stage-land-draw": "still", "cm-play-left-drawer": "shut", ...keep});
  const page = await context.newPage(), errors = [], sent = [];
  page.setDefaultTimeout(60000);
  let socket = null, now = game();
  if (stub) await stub(page);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "place@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => {socket = ws; ws.onMessage((m) => sent.push(JSON.parse(m))); ws.send(JSON.stringify({type: "view", view: now}));});
  /* Two frames, then until your cards stand still for four. */
  const settle = () => page.evaluate(() => new Promise((done, fail) => {
    let was = "", same = 0; const t0 = performance.now();
    const step = () => {
      const now = [...document.querySelectorAll("#cm-board .cm-mat.is-you .cm-bcard")].map((el) => {const r = el.getBoundingClientRect(); return `${el.dataset.card}:${r.x.toFixed(1)},${r.y.toFixed(1)}`;}).join();
      same = now === was ? same + 1 : 0; was = now;
      if (same >= 4) done(); else if (performance.now() - t0 > 20000) fail(new Error("the board never stood still")); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  const tools = () => page.evaluate(() => {
    const own = "#cm-board .cm-mat.is-you ", members = (el) => (el.dataset.landMembers || el.dataset.card).split(",");
    const cardEl = (id) => [...document.querySelectorAll(`${own}.cm-mat-grid .cm-bcard[data-card]`)].find((el) => members(el).includes(String(id)));
    const walk = (el, top) => {let l = 0, t = 0, at = el; while (at && at !== top) {l += at.offsetLeft - (at === el ? 0 : at.scrollLeft); t += at.offsetTop - (at === el ? 0 : at.scrollTop); at = at.offsetParent;} return {l, t, w: el.offsetWidth, h: el.offsetHeight};};
    const box = (el) => {const r = el.getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.x, t: r.y, w: r.width, h: r.height};};
    globalThis.__p = {
      card: (id) => {
        const el = cardEl(id); if (!el) return null;
        const grid = el.closest(".cm-mat-grid"), section = el.closest("[data-card-section]"), lands = /lands$/.test(section.dataset.cardSection), zone = grid.querySelector(lands ? ":scope>.cm-board-lands" : ":scope>.cm-board-field");
        const at = walk(el, grid), z = walk(zone, grid), H = parseFloat(grid.style.getPropertyValue(lands ? "--lands-px" : "--field-px")) || z.h, b = box(el), hit = document.elementFromPoint(b.x, b.y)?.closest(".cm-bcard");
        return {...b, section: section.dataset.cardSection.split(":")[1], placed: section.classList.contains("cm-board-placed"), snapped: !!el.closest(".cm-placed[data-snap]"), stands: members(el).map(Number), top: hit === el,
          share: {x: (at.l + at.w / 2 - z.l) / z.w, y: (at.t + at.h / 2 - z.t) / H}, cell: {x: at.w / z.w, y: at.h / H},
          inside: at.l >= z.l - 1 && at.t >= z.t - 1 && at.l + at.w <= z.l + z.w + 1 && at.t + at.h <= z.t + H + 1};
      },
      /* The most any other card of yours covers of it, as a share of it, as the mat is laid out. */
      covered: (id) => {
        const me = cardEl(id), grid = me.closest(".cm-mat-grid"), a = walk(me, grid);
        return Math.max(0, ...[...grid.querySelectorAll("[data-card-section] .cm-bcard[data-card]")].filter((el) => el !== me).map((el) => {const b = walk(el, grid); return Math.max(0, Math.min(a.l + a.w, b.l + b.w) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.t + a.h, b.t + b.h) - Math.max(a.t, b.t)) / (a.w * a.h);}));
      },
      layout: () => [...document.querySelectorAll(`${own}[data-card-section] .cm-bcard[data-card]`)].map((el) => {const r = el.getBoundingClientRect(); return [members(el).join(), el.closest("[data-card-section]").dataset.cardSection, Math.round(r.x), Math.round(r.y)].join(" ");}).sort(),
      zone: (lands) => box(document.querySelector(`${own}.cm-mat-grid>.cm-board-${lands ? "lands" : "field"}`)),
      held: () => {const g = document.querySelector(".cm-hand-ghost"), s = document.querySelector(".cm-spot-here"); return {held: !!g, landing: g?.dataset.landing ?? null, place: s && box(s), large: !!document.getElementById("cm-board-peek")};},
      open: () => [...document.querySelectorAll("#cm-card-inspector, #cm-card-menu, #cm-dialog[open], .cm-stage-rail.is-open")].map((el) => el.id || el.className).join(),
    };
    globalThis.__clicks ??= (addEventListener("load", () => {}), document.addEventListener("click", () => {globalThis.__clicks += 1;}), 0);
  });
  const ready = async () => {await page.locator("#cm-board .cm-mat.is-you .cm-bcard").first().waitFor(); await page.evaluate(() => document.fonts.ready); await tools(); await settle();};
  await page.goto(`${base}/index.html#table?id=${TABLE}`); await ready();
  const ask = (fn, ...args) => page.evaluate(([fn, args]) => globalThis.__p[fn](...args), [fn, args]);
  const b = {
    context, page, errors, sent, settle, ask, card: (id) => ask("card", id),
    frame: async (f) => {socket.send(JSON.stringify(f));},
    push: async (v) => {now = v; socket.send(JSON.stringify({type: "view", view: v}));},
    send: async (v) => {await b.push(v); await page.waitForTimeout(60); await settle();},
    reload: async () => {await page.reload(); await ready();},
    /* Hold a card and take it to (x, y); `up` lets it go. */
    hold: async (id, x, y, by = [0, 0]) => {const c = await b.card(id), px = c.x + c.w * by[0], py = c.y + c.h * by[1]; await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(px + 8, py - 4, {steps: 2}); await page.mouse.move(x, y, {steps: 5}); return ask("held");},
    up: async () => {await page.mouse.up(); await settle();},
    drag: async (id, x, y, by) => {const held = await b.hold(id, x, y, by); await b.up(); return held;},
    /* A point of a zone, by its shares; both zones are walked on the left of the hand. */
    spot: async (lands, fx, fy) => {const z = await ask("zone", lands); return [z.l + z.w * fx, z.t + z.h * fy];},
    menu: async () => {if (!await page.locator("#cm-board .cm-stage-camera .cm-drop").count()) await page.locator("#cm-board .cm-stage-camera>button").first().click(); await page.locator("#cm-board .cm-stage-camera .cm-drop").waitFor();},
    shut: async () => {await page.keyboard.press("Escape"); await page.locator("#cm-board .cm-stage-camera .cm-drop").waitFor({state: "detached"}); await settle();},
    snap: async (on) => {await b.menu(); const s = page.locator("#cm-board [data-action=board-snap]"); if (await s.getAttribute("aria-checked") !== String(on)) await s.click(); eq(await s.getAttribute("aria-checked"), String(on), `Snap to grid reads ${on ? "On" : "Off"}`); await b.shut();},
    /* Off the card, and the focus with it: a card pointed at or with the focus is raised over the others. */
    away: async () => {await page.mouse.move(700, 20); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(60);},
    shot: async (n) => {if (process.env.UAT_SHOTS) await page.screenshot({path: path.join(process.env.UAT_SHOTS, `place-${mode}-${n}.png`)});},
  };
  return b;
}

async function walk(mode) {
  const at = mode === "full" ? "Realm" : "Playmat", b = await board(mode), {page, card, ask, spot} = b;
  /* 1. untouched */
  const own = await ask("layout");
  eq(await page.locator("#cm-board .cm-placed, #cm-board [data-stepped]").count(), 0, `${at}: nothing is placed, and no card of a row has stepped aside, before a card is moved`);
  await b.menu();
  const tidy = page.locator("#cm-board .cm-stage-camera [data-action=board-line-up]"), sw = page.locator("#cm-board [data-action=board-snap]");
  eq([await sw.getAttribute("role"), await sw.getAttribute("aria-checked"), await tidy.isDisabled()], ["switch", "true", true], `${at}: Camera has the switch, On, and Tidy my cards with nothing to tidy`);
  await b.shut();
  const p = await card(PRISM); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + 3, p.y + 2);
  eq((await ask("held")).held, false, `${at}: a press that slips three pixels is not a drag`);
  await page.mouse.up(); await page.waitForTimeout(150);
  ok(await page.evaluate(() => globalThis.__clicks) > 0 && await ask("open") !== "", `${at}: and is the click it was (${await ask("open")})`);
  await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  if (await page.locator("#cm-board .cm-stage-rail.is-open").count()) await page.locator("#cm-board [data-action=board-stage-rail]").first().click();
  await b.settle(); eq(await ask("layout"), own, `${at}: and moved nothing`);

  /* 2. snapped */
  await page.evaluate(() => {globalThis.__clicks = 0;}); const opened = await ask("open");
  const still = await card(PROFT); await b.hold(PROFT, still.x + 20, still.y); await page.mouse.move(still.x, still.y, {steps: 3}); eq((await ask("held")).landing, "stay", `${at}: taken and brought back to its own place`);
  await b.up(); eq([await page.evaluate(() => globalThis.__clicks), await ask("open"), (await card(PROFT)).section], [0, opened, "creatures"], `${at}: it is not pressed, nor moved`); await b.away();
  let [x, y] = await spot(false, .5, .5), held = await b.hold(PROFT, x, y); await b.shot("held");
  eq([held.landing, held.large], ["spot", false], `${at}: held over bare battlefield, it would stand there, and no large card pops up`);
  ok(held.place && Math.abs(held.place.x - x) <= held.place.w * .62 && Math.abs(held.place.y - y) <= held.place.h * .75, `${at}: the place drawn is the nearest one (${JSON.stringify([held.place, x, y])})`);
  await b.up(); await b.away(); let proft = await card(PROFT);
  near(proft, held.place, 1.5, `${at}: it settles in the place that was drawn`);
  eq([proft.section, proft.snapped, proft.top, proft.inside], ["placed", true, true, true], `${at}: placed, snapped, and on top where a mouse presses it`);
  ok(await ask("covered", PROFT) < .1, `${at}: clear of every other card`);
  await b.hold(EYE, proft.x + 3, proft.y + 2); await page.waitForTimeout(650); eq((await ask("held")).large, false, `${at}: a card held still over another does not show that one large`);
  const drawn = (await ask("held")).place; await b.up(); await b.away();
  near(await card(EYE), drawn, 1.5, `${at}: the next one goes to the place that was drawn`);
  ok(await ask("covered", EYE) < .1 && await ask("covered", PROFT) < .1, `${at}: let go on a placed card, the next one takes the nearest free place instead`);
  near(await card(PROFT), proft, .6, `${at}: and the card it was let go on has not moved`);
  eq([await page.evaluate(() => globalThis.__clicks), await ask("open")], [0, opened], `${at}: letting go pressed nothing`);

  /* 4. lands */
  [x, y] = await spot(true, .3, .8); held = await b.hold(ISLANDS[0], x, y); await b.up(); await b.away();
  let island = await card(ISLANDS[0]);
  eq([held.landing, island.section, [...island.stands].sort(), ISLANDS.length > 2], ["spot", "placed-lands", [...ISLANDS].sort(), true], `${at}: a stack of Islands moves as one`);
  near(island, held.place, 1.5, `${at}: to the place that was drawn`);
  await b.send(game((v, field) => field.push(copyOf("Island", 99001))));
  let grown = await card(ISLANDS[0]); eq(grown.stands.length, ISLANDS.length + 1, `${at}: a new Island joins the stack where it stands`); near(grown, island, .6, `${at}: which does not move`);
  await b.send(game((v, field) => {field.push(copyOf("Island", 99001)); field.find((c) => c.cardId === ISLANDS[0]).counters = {CHARGE: 1};}));
  const split = await card(ISLANDS[0]), rest = await card(99001);
  eq([split.section, rest.section, rest.stands.length], ["lands", "placed-lands", ISLANDS.length], `${at}: an Island with a counter leaves the stack for the row, and the rest keep the place`); near(rest, island, .6, `${at}: exactly`);
  await b.send(game());
  [x, y] = await spot(false, .85, .25); held = await b.drag(ISLANDS[0], x, y);
  eq([held.landing, (await card(ISLANDS[0])).section], ["off", "placed-lands"], `${at}: a land let go on the battlefield's side goes back to its place`);
  const before = await card(CHALICE); [x, y] = await spot(true, .28, .4); held = await b.drag(CHALICE, x, y); await b.away();
  eq(held.landing, "off", `${at}: nor does an artifact stand among the lands`); near(await card(CHALICE), before, .6, `${at}: it is back where it was`);

  /* 3. free */
  await b.snap(false); proft = await card(PROFT);
  await b.drag(CHALICE, proft.x + 14, proft.y + 9); await b.away(); let chalice = await card(CHALICE); await b.shot("free");
  near(chalice, {x: proft.x + 14, y: proft.y + 9}, 1.5, `${at}: with Snap to grid Off it stays exactly where it was let go`);
  eq([chalice.top, chalice.snapped, chalice.inside], [true, false, true], `${at}: over the other card`); ok(await ask("covered", CHALICE) > .4, `${at}: which it covers (${await ask("covered", CHALICE)}, ${JSON.stringify([chalice, proft])})`);
  near(await card(PROFT), proft, .6, `${at}: and which has not moved`);
  await b.drag(PROFT, chalice.x - 16, chalice.y - 7, [-.4, -.4]); await b.away();   /* by the corner the other leaves bare */
  const over = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".cm-bcard")?.dataset.card, [chalice.x - 8, chalice.y - 4]);
  eq(over, String(PROFT), `${at}: moved again, that one is on top`);

  await page.evaluate(() => {globalThis.__clicks = 0;});
  proft = await card(PROFT); await b.drag(PROFT, proft.x + 9, proft.y - 7, [-.2, -.2]); await b.away(); near(await card(PROFT), {x: proft.x + 9, y: proft.y - 7}, 1.5, `${at}: and it can be moved by a few pixels, over its own place`);
  eq([await page.evaluate(() => globalThis.__clicks), await ask("open")], [0, opened], `${at}: and a drag that ends on the card itself does not press it`);

  /* 4b. what is attached moves with its card */
  await b.send(game((v, field) => {field.push(copyOf("Eye of", 99010)); field.find((c) => c.cardId === PROFT).attachments = [99010];}));
  const rider = () => page.evaluate((id) => {const a = document.querySelector(`#cm-board .cm-attach-group[data-attach-host="${id}"] .cm-attached[data-attached="99010"]`), r = a?.getBoundingClientRect(); return r ? {x: r.x, y: r.y, placed: !!a.closest(".cm-placed")} : null;}, PROFT);
  let host = await card(PROFT); const ride = await rider(); eq([host.placed, ride?.placed], [true, true], `${at}: an artifact attached to a placed card stands with it`);
  await b.drag(PROFT, host.x + 60, host.y + 22, [-.2, .3]); await b.away(); const moved = await card(PROFT), rode = await rider();
  ok(Math.hypot(moved.x - host.x, moved.y - host.y) > 30, `${at}: moved, it is somewhere else`);
  const grew = moved.w / host.w; near({x: moved.x - rode.x, y: moved.y - rode.y}, {x: (host.x - ride.x) * grew, y: (host.y - ride.y) * grew}, 2.5, `${at}: and what is attached came with it`);
  await b.send(game());

  /* 6. put back */
  proft = await card(PROFT); [x, y] = await spot(false, .75, .3);
  await b.hold(PROFT, x, y); await page.keyboard.press("Escape"); eq((await ask("held")).held, false, `${at}: Escape lets go of the card`); await b.up(); await b.away(); near(await card(PROFT), proft, .6, `${at}: and it is back`);
  await b.hold(PROFT, x, y); await page.evaluate(() => dispatchEvent(new Event("blur"))); eq((await ask("held")).held, false, `${at}: so does a window that lost the pointer`); await b.up(); await b.away(); near(await card(PROFT), proft, .6, `${at}: and it is back`);
  await b.hold(PROFT, x, y); await page.evaluate(([x, y]) => window.dispatchEvent(new PointerEvent("pointermove", {pointerId: 1, pointerType: "mouse", isPrimary: true, buttons: 0, clientX: x, clientY: y, bubbles: true})), [x, y]);
  eq((await ask("held")).held, false, `${at}: so does a button let go where the page could not hear it`); await b.up(); await b.away(); near(await card(PROFT), proft, .6, `${at}: and it is back`);

  /* 5. it stays */
  const shares = async () => Object.fromEntries(await Promise.all([PROFT, CHALICE, EYE, ISLANDS[1]].map(async (id) => {const c = await card(id); return [id, {...c.share, placed: c.placed, inside: c.inside, cell: c.cell, snapped: c.snapped}];})));
  const was = await shares();
  const stays = async (what) => {
    const now = await shares();
    for (const [id, a] of Object.entries(was)) {
      const c = now[id], tol = a.snapped ? {x: c.cell.x * 1.05, y: c.cell.y * 1.05} : {x: .004, y: .006};
      /* A free card's middle is the same share of its zone, but where the zone's edge holds it whole. */
      const want = a.snapped ? a : {x: Math.min(1 - c.cell.x / 2, Math.max(c.cell.x / 2, a.x)), y: Math.min(1 - c.cell.y / 2, Math.max(c.cell.y / 2, a.y))};
      ok(c.placed && c.inside && Math.abs(c.x - want.x) <= tol.x && Math.abs(c.y - want.y) <= tol.y, `${at}: ${what}: card ${id} stays (${JSON.stringify([a, c])})`);
    }
  };
  await b.send(game((v, field) => {for (const c of field) c.tapped = true; v.state.turn += 1; field.push(copyOf("Eye of", 99002), copyOf("Proft", 99003));}));
  await stays("a new turn, every card tapped and two more arriving");
  for (const id of [99002, 99003]) eq([(await card(id)).placed, await ask("covered", id) < .4], [false, true], `${at}: a card arriving goes to its row, and not under a placed one`);
  await b.send(game()); eq(await shares(), was, `${at}: untapped again, each is exactly where it was`);
  await page.setViewportSize({width: 1280, height: 720}); await page.waitForTimeout(150); await b.settle(); await stays("a smaller window");
  await page.setViewportSize({width: 1440, height: 900}); await page.waitForTimeout(150); await b.settle(); eq(await shares(), was, `${at}: and at the first size again, exactly where it was`);
  await b.menu();
  const slide = async (sel, value) => {const s = page.locator(`#cm-board .cm-stage-camera ${sel}`); if (await s.count()) await s.evaluate((el, value) => {el.value = value; el.dispatchEvent(new Event("input", {bubbles: true})); el.dispatchEvent(new Event("change", {bubbles: true}));}, String(value)); return s.count();};
  ok(await slide(mode === "full" ? "[data-stage-area]" : '[data-mat-size="width"]', mode === "full" ? 200 : 80), `${at}: Camera's size of the board`);
  await b.shut(); await stays("the board made larger");
  const zoom = await b.menu().then(() => page.locator("#cm-board .cm-stage-camera input[type=range]").first().evaluate((el) => {el.value = "120"; el.dispatchEvent(new Event("input", {bubbles: true})); return el.value;})); await b.shut(); await stays(`the camera at ${zoom}%`);
  const grip = await page.evaluate(() => {const r = document.querySelector("#cm-board .cm-mat.is-you [data-drag=zones]")?.getBoundingClientRect(); return r && {x: r.x + r.width * .4, y: r.y + r.height / 2};});
  ok(grip, `${at}: the divider is there`); await page.mouse.move(grip.x, grip.y); await page.mouse.down(); await page.mouse.move(grip.x, grip.y - 30, {steps: 4}); await b.up(); await b.away(); await stays("the divider moved");
  await b.reload(); await b.away(); await b.settle(); await stays("a reload");
  await b.send(game((v, field) => field.splice(field.findIndex((c) => c.cardId === PROFT), 1))); await b.send(game());
  eq((await card(PROFT)).section, "creatures", `${at}: a card that left the battlefield comes back to its row, as a new card does`);

  /* 7. the keyboard */
  await b.snap(true);
  const focus = (id) => page.evaluate((id) => document.querySelector(`#cm-board .cm-mat.is-you .cm-bcard[data-card="${id}"]`).focus(), id);
  const row = await ask("layout"); await focus(PROFT); await page.keyboard.press("m"); await b.settle();
  let c0 = await card(PROFT); eq(c0.section, "placed", `${at}: M picks up the card with the focus`);
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); await b.settle(); let c1 = await card(PROFT);
  ok(c1.share.x > c0.share.x + c0.cell.x && await ask("covered", PROFT) < .1, `${at}: the arrows move it, place by place`);
  await page.keyboard.press("Escape"); await b.settle(); eq(await ask("layout"), row, `${at}: Escape puts it back as it was`);
  eq(await page.evaluate(() => document.activeElement?.dataset?.card), String(PROFT), `${at}: with the focus still on it`);
  await page.keyboard.press("m"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("Enter"); await b.settle(); c1 = await card(PROFT);
  await page.keyboard.press("ArrowRight"); await b.settle(); near(await card(PROFT), c1, .6, `${at}: Enter leaves it there, and the arrows are the page's again`); eq(c1.section, "placed", `${at}: placed`);

  /* 9. the fight */
  if (mode === "full") {
    const home = await card(PROFT);
    await b.send(game((v) => {v.state.phase = "COMBAT_DECLARE_BLOCKERS"; v.state.combat = {attacks: [{attacker: 549, defender: 0, blocked: true, blockers: [PROFT]}]};}));
    await page.locator("#cm-board .cm-combat").first().waitFor(); await b.settle(); await b.shot("fight");
    const now = await card(PROFT), holo = await page.evaluate((id) => {
      const st = CrankHolo.diagnostics().standees.find((s) => s.card === id), r = document.querySelector("#cm-board .cm-stage-region").getBoundingClientRect(), c = globalThis.__p.card(id);
      const on = CrankStage.geometryNow().unproject(c.x - r.x, c.y - r.y); return st && {role: st.role, off: Math.hypot(st.home.x - on.x, st.home.y - on.y), card: st.home, on};
    }, PROFT);
    ok(now.placed && now.inside && Math.abs(now.share.x - home.share.x) < home.cell.x * .6 && Math.abs(now.share.y - home.share.y) < home.cell.y * .6, `${at}: in the fight, where the cards are smaller, the blocker's card keeps its place (${JSON.stringify([home, now])})`);
    ok(holo && holo.off < 6, `${at}: and its hologram rises from there (${JSON.stringify(holo)})`);
    await b.send(game()); near(await card(PROFT), home, .6, `${at}: and after it`);
  }

  /* 5b. a card arriving, where a placed one stands in the very place it would have taken */
  const arrives = () => game((v, field) => field.push(copyOf("Proft", 99020))); await b.send(arrives()); const natural = await card(99020); await b.send(game());
  await b.snap(false); await b.drag(CHALICE, natural.x, natural.y); await b.away(); near(await card(CHALICE), natural, 1.5, `${at}: a card placed where the next creature would go`);
  await b.send(arrives()); eq([(await card(99020)).section, await ask("covered", 99020) < .4], ["creatures", true], `${at}: the next creature steps past it`); await b.send(game());

  /* 8. tidy, and the camera's reset */
  await b.menu(); eq(await tidy.isDisabled(), false, `${at}: there is something to tidy`); await tidy.click(); await b.shut();
  eq(await page.locator("#cm-board .cm-placed, #cm-board [data-stepped]").count(), 0, `${at}: Tidy my cards leaves nothing placed`);
  await b.snap(false); await b.menu(); await page.locator("#cm-board [data-action=board-camera-reset]").click(); await b.settle();
  await b.menu(); eq(await sw.getAttribute("aria-checked"), "true", `${at}: Reset camera turns Snap to grid On`); await b.shut();
  await page.evaluate(() => {for (const k of Object.keys(localStorage)) if (k.startsWith("cm-board-zone-split")) localStorage.removeItem(k);}); await b.reload(); await b.settle();
  eq(await ask("layout"), own, `${at}: and the layout is the board's own again`);
  eq([b.errors, b.sent.filter((f) => !["check", "hello", "ping"].includes(f.type))], [[], []], `${at}: no page error, and nothing sent to the game`);
  await b.context.close();
}

/* The lands' own ground right beside the hand. */
const handEdge = (page) => page.evaluate(() => {
  const z = globalThis.__p.zone(true), y = z.t + z.h * .7, mat = document.querySelector("#cm-board .cm-mat.is-you .cm-mat-grid"), hand = (x) => document.elementFromPoint(x, y)?.closest(".cm-hand-slot, .cm-stage-fan-slot, .cm-stage-fan");
  for (let x = z.l + z.w * .3; x < z.l + z.w; x += 3) if (!mat.contains(document.elementFromPoint(x, y))) return hand(x) ? [x - 4, y] : null;
  return null;
});
/* 10. */
async function sized(mode, width, height, area) {
  const at = `${mode === "full" ? "Realm" : "Playmat"} ${width}x${height} at ${area}%`, b = await board(mode, {width, height, keep: {"cm-board-area-v1": String(area)}}), {card, spot} = b;
  /* Let go right beside the hand, a snapped land keeps its middle in reach. */
  if (mode === "full" && area === 100) {
    await b.snap(true);
    const edge = await handEdge(b.page);
    ok(edge, `${at}: the hand lies over part of the lands`);
    const held = await b.drag(ISLANDS[0], ...edge); await b.away(); const c = await card(ISLANDS[0]);
    eq([held.landing, c.placed, c.top], ["spot", true, true], `${at}: a land let go beside the hand settles where a mouse still reaches it (${JSON.stringify([edge, held, c])})`);
  }
  for (const snap of [true, false]) {
    await b.snap(snap);
    for (const [id, lands, fx, fy] of [[PROFT, false, snap ? .8 : .65, snap ? .3 : .35], [ISLANDS[0], true, .3, snap ? .8 : .65]]) {
      const [x, y] = await spot(lands, fx, fy), held = await b.drag(id, x, y); await b.away();
      const c = await card(id);
      ok(held.landing === "spot" && c.placed && c.inside && c.top && c.w > 10, `${at}, snap ${snap ? "On" : "Off"}: card ${id} stands inside its zone where a mouse can press it (${JSON.stringify([held, c])})`);
      near(c, held.place, 1.5, `${at}: at the place drawn`);
    }
  }
  eq(b.errors, [], `${at}: no page errors`); await b.shot(`${width}x${height}-${area}`); await b.context.close();
}

/* 11. */
async function touched() {
  const finger = async (b, id, to, hold) => {
    const cdp = await b.context.newCDPSession(b.page), c = await b.card(id), send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", {type, touchPoints: type === "touchEnd" ? [] : [{x, y}]});
    await send("touchStart", c.x, c.y); if (hold) await b.page.locator(".cm-hand-ghost").waitFor({timeout: 10000}).catch(() => {/* never lifted: the check below says so */}); for (let i = 1; i <= 5; i += 1) await send("touchMove", c.x + (to[0] - c.x) * i / 5, c.y + (to[1] - c.y) * i / 5);
    const held = await b.ask("held"); await send("touchEnd"); await b.settle(); return held;
  };
  const tablet = await board("focus", {width: 1024, height: 768, touch: true});
  let to = await tablet.spot(false, .8, .3), held = await finger(tablet, PROFT, to, true);
  eq([held.landing, (await tablet.card(PROFT)).section], ["spot", "placed"], "tablet: a finger held on a card, then moved, places it");
  held = await finger(tablet, EYE, to, false); eq([held.held, (await tablet.card(EYE)).placed], [false, false], "tablet: a swipe moves no card"); await tablet.context.close();
  const phone = await board("focus", {width: 390, height: 844, touch: true, keep: {}});
  eq(await phone.page.locator("#cm-board .cm-placed").count(), 0, "phone: its rows hold no placed card");
  await phone.page.locator("#cm-board [data-action=board-camera], #cm-board .cm-stage-camera>button").first().click(); await phone.page.locator("#cm-board .cm-drop").first().waitFor();
  eq(await phone.page.locator("#cm-board [data-action=board-snap]").count(), 0, "phone: and its Camera menu has no switch for one"); eq([...tablet.errors, ...phone.errors], [], "touch: no page errors"); await phone.context.close();
}

/* 12. The camera moves in for a fight here, so a drag is begun once it has stopped, or held through all of it. */
const FIGHTS = [["their attack", "COMBAT_DECLARE_BLOCKERS", [{attacker: 549, defender: 0, blocked: true, blockers: [PROFT]}, {attacker: 642, defender: 3, blocked: false, blockers: []}]],
  ["your attack", "COMBAT_DECLARE_ATTACKERS", [{attacker: PROFT, defender: 1, blocked: false, blockers: []}]]];
/* A computer whose fonts draw the numbers and captions wider and taller: there your board has not the room it needs in a fight, and is drawn smaller. */
const WIDER = "#matrix-v2 .cm-board .cm-board-pile figcaption{line-height:1.8!important}#matrix-v2 .cm-board :is(.cm-bcard-pt,.cm-bcard-count,.cm-bcard-tax){letter-spacing:3px!important}";
async function fought(foes, wider = false) {
  const at = `Realm 1366x640 in a fight, opponents at ${foes}%${wider ? ", wider fonts" : ""}`, b = await board("full", {width: 1366, height: 640, motion: true, keep: {"cm-board-opponents-v1": String(foes), "cm-board-opponent-cards-v1": String(foes)}}), {page, card, spot} = b;
  if (wider) {await page.addStyleTag({content: WIDER}); for (const width of [1360, 1366]) {await page.setViewportSize({width, height: 640}); await page.waitForTimeout(250);} await b.settle();}
  const camera = () => page.evaluate(() => new Promise((done, fail) => {
    let was = "", same = 0; const t0 = performance.now();
    const step = () => {const g = CrankStage.geometryNow(), now = JSON.stringify([g.angle, g.sx, g.pan, g.height, g.front.drawn]); same = now === was ? same + 1 : 0; was = now; if (same >= 12) done(g.front.drawn || 1); else if (performance.now() - t0 > 20000) fail(new Error("the camera never stopped")); else requestAnimationFrame(step);};
    requestAnimationFrame(step);
  }));
  const fight = async ([, phase, attacks], during = async () => {}) => {await b.push(game((v) => {v.state.phase = phase; v.state.combat = {attacks};})); await page.locator("#cm-board .cm-combat").first().waitFor(); await during(); await page.waitForTimeout(150); const drawn = await camera(); await b.settle(); return drawn;};
  const peace = async () => {await b.send(game()); await page.locator("#cm-board .cm-combat").first().waitFor({state: "detached"}); await page.waitForTimeout(150); await camera(); await b.settle();};
  const stood = (c, held, what) => {
    near(c, held.place, 1.5, `${what}: it settles in the place that was drawn`);
    ok(Math.abs(c.w - held.place.w) <= 1.5 && Math.abs(c.h - held.place.h) <= 1.5, `${what}: which was as large as the card (${JSON.stringify([held.place, c])})`);
    ok(c.placed && c.inside && c.top && c.l >= 0 && c.t >= 0 && c.l + c.w <= 1366 && c.t + c.h <= 640, `${what}: inside its zone and the window, where a mouse can press it (${JSON.stringify(c)})`);
  };
  for (const snap of [true, false]) {
    await b.snap(snap); const size = (await card(EYE)).w;
    for (const f of FIGHTS) {
      const said = `${at}, ${f[0]}, snap ${snap ? "On" : "Off"}`; await fight(f); const placed = [];
      for (const [id, lands, fx, fy] of [[EYE, false, .3, .3], [ISLANDS[0], true, .25, .6]]) {
        const [x, y] = await spot(lands, fx, fy), held = await b.drag(id, x, y); await b.away();
        eq(held.landing, "spot", `${said}: card ${id} held over its zone would stand there`);
        ok(held.place && Math.abs(held.place.x - x) <= held.place.w * (snap ? .75 : .05) + 1 && Math.abs(held.place.y - y) <= held.place.h * (snap ? .9 : .05) + 1, `${said}: the place is under the pointer (${JSON.stringify([held.place, x, y])})`);
        const c = await card(id); stood(c, held, `${said}: card ${id}`); placed.push([id, c]);
      }
      await peace();
      for (const [id, a] of placed) {const c = await card(id); ok(c.placed && c.inside && c.top && Math.abs(c.share.x - a.share.x) <= c.cell.x * (snap ? 1.05 : .3) && Math.abs(c.share.y - a.share.y) <= c.cell.y * (snap ? 1.05 : .3), `${said}: after the fight card ${id} keeps its place (${JSON.stringify([a, c])})`);}
      /* held while the fight begins: the board under it changes size */
      const [x, y] = await spot(false, .15, .5); await b.hold(CHALICE, x, y); const early = [];
      /* the pointer goes on moving while the camera does, so a place is looked for before the board has its size for the fight */
      const drawn = await fight(f, async () => {const [x, y] = await spot(false, .15, .5); for (let i = 0; i < 4; i += 1) {await page.mouse.move(x + i, y); early.push((await b.ask("held")).place);}}), [x2, y2] = await spot(false, .15, .5);
      await page.mouse.move(x2, y2, {steps: 3}); const held = await b.ask("held"); await b.up(); await b.away();
      if (process.env.UAT_TRACE) console.log("  early", JSON.stringify([early, held.place, [x2, y2]]));
      if (wider) ok(drawn < .9, `${said}: your board is drawn smaller (${Math.round(drawn * 100)}%)`);
      eq(held.landing, "spot", `${said}: a card held since before the fight would stand where it is held`);
      ok(Math.abs(held.place.x - x2) <= held.place.w * (snap ? .75 : .05) + 1 && Math.abs(held.place.y - y2) <= held.place.h * (snap ? .9 : .05) + 1, `${said}: and the place is under the pointer once the camera has stopped (${JSON.stringify([early, held.place, x2, y2])})`);
      stood(await card(CHALICE), held, `${said}: held since before it (your board at ${Math.round(drawn * 100)}%)`);
      await peace();
      if (snap) {   /* what the hand covers is asked again when the camera has moved */
        const [x, y] = await spot(true, .5, .5); await b.hold(ISLANDS[0], x, y);
        await fight(f, async () => {const [x, y] = await spot(true, .2, .5); for (let i = 0; i < 4; i += 1) await page.mouse.move(x + i, y);});
        const edge = await handEdge(page); ok(edge, `${said}: the hand lies over part of the lands`);
        await page.mouse.move(...edge, {steps: 3}); const held = await b.ask("held"); await b.up(); await b.away();
        stood(await card(ISLANDS[0]), held, `${said}: a land held since before it, let go beside the hand`); await peace();
      }
      await b.menu(); await page.locator("#cm-board .cm-stage-camera [data-action=board-line-up]").click(); await b.shut();
      ok(Math.abs((await card(EYE)).w - size) < 1, `${said}: and tidied after it, the cards are as large as before it`);
    }
  }
  eq(b.errors, [], `${at}: no page errors`); await b.shot(`fight-${foes}`); await b.context.close();
}

/* 13. */
async function piled(mode, width, height) {
  const at = `${mode === "full" ? "Realm" : "Playmat"} ${width}x${height} beside a pile`, b = await board(mode, {width, height}), {page, card} = b;
  const PILE = "#cm-board .cm-mat.is-you .cm-board-pile[data-zone=graveyard]", LIST = "#cm-pile-list", listed = () => page.locator(LIST).count();
  const where = (sel) => page.locator(sel).first().evaluate((el) => {const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return {x, y, l: r.x, hit: el.contains(document.elementFromPoint(x, y))};});
  const twice = async (x, y) => {await page.mouse.move(x, y, {steps: 3}); await page.waitForTimeout(250); for (const clickCount of [1, 2]) {await page.mouse.down({clickCount}); await page.mouse.up({clickCount}); await page.waitForTimeout(60);} await page.waitForTimeout(250);};
  const shut = async () => {await page.keyboard.press("Escape"); await page.locator(LIST).waitFor({state: "detached"}); await b.away();};
  for (const snap of [true, false]) {
    await b.snap(snap); const said = `${at}, snap ${snap ? "On" : "Off"}`;
    for (const id of [EYE, ISLANDS[0]]) {
      const home = await card(id), pile = await where(PILE), held = await b.drag(id, pile.x, pile.y); await page.waitForTimeout(250); await b.away();
      eq([held.landing, held.place, await listed()], ["off", null, 0], `${said}: card ${id} let go on the graveyard would stand nowhere, and opens no list`);
      near(await card(id), home, .6, `${said}: and goes back`);
    }
    /* as near the piles as the lands go */
    const edge = await page.evaluate((id) => {const z = globalThis.__p.zone(true), c = globalThis.__p.card(id), mat = document.querySelector("#cm-board .cm-mat.is-you .cm-mat-grid"); for (let x = z.l + z.w - 3; x > z.l + c.w; x -= 3) if (mat.contains(document.elementFromPoint(x, z.t + z.h * .5)?.closest(".cm-board-lands, .is-lands") || document)) return [x, z.t + z.h * .5]; return null;}, ISLANDS[0]);
    const held = await b.drag(ISLANDS[0], ...edge); await b.away(); await b.shot(`pile-${width}-${snap ? "snap" : "free"}`);
    let c = await card(ISLANDS[0]); eq([held.landing, c.placed, c.inside, c.top], ["spot", true, true, true], `${said}: a land let go at the lands' edge stands there, inside its zone (${JSON.stringify([edge, c])})`);
    for (const [what, sel] of [["card", `${PILE} .cm-bcard[data-card]`], ["count", `${PILE} figcaption b`]]) {
      const p = await where(sel); await twice(p.x, p.y); eq(await listed(), 1, `${said}: a double click on the pile's ${what} opens its list`); await shut();
    }
    near(await card(ISLANDS[0]), c, .6, `${said}: and moves no card`);
    await twice(c.x, c.y); eq(await listed(), 0, `${said}: a double click on the card beside it opens no list`); await page.keyboard.press("Escape"); await page.waitForTimeout(150); await page.keyboard.press("Escape"); await b.away();
    if (await page.locator("#cm-board .cm-stage-rail.is-open").count()) await page.locator("#cm-board [data-action=board-stage-rail]").first().click();
    /* and from beside the pile, dragged across it and back out */
    c = await card(ISLANDS[0]); const pile = await where(PILE), [x, y] = await b.spot(true, .3, .5); await b.hold(ISLANDS[0], pile.x, pile.y); await page.mouse.move(x, y, {steps: 4}); const back = await b.ask("held"); await b.up(); await b.away();
    near(await card(ISLANDS[0]), back.place, 1.5, `${said}: taken across the pile and back over the lands, it settles in the place drawn`); eq(await listed(), 0, `${said}: with no list opened`);
  }
  eq([b.errors, b.sent.filter((f) => !["check", "hello", "ping"].includes(f.type))], [[], []], `${at}: no page error, and nothing sent to the game`); await b.context.close();
}

/* 14 and 15. */
async function chatted(mode, width, height) {
  const at = `${mode === "full" ? "Realm" : "Playmat"} ${width}x${height} with the chat open`, b = await board(mode, {width, height}), {page, card, spot} = b, INPUT = "#cm-chat-panel .cm-chat-input";
  const press = async (action) => {const p = await page.locator(`#cm-board [data-action="${action}"].cm-drawer-tab`).first().evaluate((el) => {const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return {x, y, hit: el.contains(document.elementFromPoint(x, y))};}); ok(p.hit, `${at}: ${action} is on top where it is pressed`); await page.mouse.click(p.x, p.y); await page.waitForTimeout(200); await b.settle();};
  const line = (id) => b.frame({type: "chat", message: {id, seatId: 1, name: "Maya", text: `Line ${id}`, at: Date.now()}});
  const middle = (sel) => page.locator(sel).first().evaluate((el) => {const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];});
  await press("board-chat"); await page.locator("#cm-chat-panel").waitFor(); await b.away();
  for (const drawers of ["the chat", "both drawers"]) {
    if (drawers !== "the chat") {await press("board-stage-rail"); await b.away();}
    for (const snap of [true, false]) {
      await press("board-chat"); await b.snap(snap); await press("board-chat"); await page.locator("#cm-chat-panel").waitFor(); await b.away(); const said = `${at}, ${drawers}, snap ${snap ? "On" : "Off"}`;
      for (const [id, lands, fx, fy] of [[EYE, false, .3, .3], [ISLANDS[0], true, .3, .6]]) {
        const [x, y] = await spot(lands, fx, fy), held = await b.drag(id, x, y); await b.away(); const c = await card(id);
        eq([held.landing, c.placed, c.inside, c.top], ["spot", true, true, true], `${said}: card ${id} stands where a mouse can press it (${JSON.stringify([[x, y], held, c])})`); near(c, held.place, 1.5, `${said}: in the place drawn`);
        const panel = await middle("#cm-chat-panel .cm-chat-list"), over = await b.drag(id, ...panel); await b.away();
        eq([over.landing, over.place, await page.locator("#cm-chat-panel").isVisible()], ["off", null, true], `${said}: let go over the chat it would stand nowhere, and the chat stays`); near(await card(id), c, .6, `${said}: and it goes back`);
      }
    }
  }
  /* begun in the chat */
  const before = await ask(b, "layout"), panel = await middle("#cm-chat-panel .cm-chat-list"), [x, y] = await spot(false, .3, .3);
  await page.mouse.move(...panel); await page.mouse.down(); await page.mouse.move(x, y, {steps: 5}); eq((await b.ask("held")).held, false, `${at}: a press begun in the chat takes no card`); await b.up(); await b.away(); eq(await ask(b, "layout"), before, `${at}: and moves none`);
  /* typed */
  await page.locator(INPUT).click(); await page.keyboard.type("Mmm"); await page.keyboard.press("ArrowLeft"); await b.settle();
  eq([await page.locator(INPUT).inputValue(), await ask(b, "layout"), await page.locator("#cm-board .is-carried").count()], ["Mmm", before, 0], `${at}: M and the arrows typed in the chat are the chat's`);
  await page.evaluate((id) => document.querySelector(`#cm-board .cm-mat.is-you .cm-bcard[data-card="${id}"]`).focus(), PROFT); await page.keyboard.press("m"); await page.keyboard.press("ArrowRight"); await b.settle(); const carried = await card(PROFT);
  await page.locator(INPUT).focus(); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("m"); await b.settle(); near(await card(PROFT), carried, .6, `${at}: a card the keyboard was moving stays where it is when the chat is written in`);
  await press("board-stage-rail"); await b.away(); ok((await card(CHALICE)).top, `${at}: the left drawer shut, the next card is in reach`);
  /* a line arrives while a card is held */
  const to = await spot(false, .24, .35); await b.hold(CHALICE, ...to); await line(901); await line(902); await page.waitForTimeout(100); await page.mouse.move(to[0] + 1, to[1]); let held = await b.ask("held"); await b.up(); await b.away();
  eq(held.landing, "spot", `${at}: a line that arrives does not lose the held card`); near(await card(CHALICE), held.place, 1.5, `${at}: which settles in the place drawn`);
  ok((await page.locator("#cm-chat-panel .cm-chat-list").innerText()).includes("Line 902"), `${at}: and the line is there`);
  /* the board changes its room under a held card: the chat shut, then opened */
  for (const shown of [false, true]) {
    const p = await spot(false, .24, .35); await b.hold(CHALICE, ...p); await page.evaluate(() => document.querySelector("#cm-board .cm-stage-chat").click()); await page.waitForTimeout(150); await b.settle();
    const q = await spot(false, .26, .4); await page.mouse.move(...q, {steps: 3}); held = await b.ask("held"); await b.up(); await b.away(); const c = await card(CHALICE);
    eq([held.landing, c.placed, c.inside, c.top, await page.locator("#cm-chat-panel").isVisible()], ["spot", true, true, true, shown], `${at}: the chat ${shown ? "opened" : "shut"} under a held card`); near(c, held.place, 1.5, `${at}: which settles in the place drawn`);
  }
  await b.shot(`chat-${width}`); eq([b.errors, b.sent.filter((f) => !["check", "hello", "ping", "typing"].includes(f.type))], [[], []], `${at}: no page error, and nothing sent to the game`); await b.context.close();
}
const ask = (b, what) => b.ask(what);
async function casting(mode) {
  const at = `${mode === "full" ? "Realm" : "Playmat"}, a pile with its Cast showing`, b = await board(mode), {page, card} = b, PILE = "#cm-board .cm-mat.is-you .cm-board-pile[data-zone=graveyard]";
  await b.send(game((v) => {const c = v.state.players.find((p) => p.playerId === ME).zones.Graveyard.cards.at(-1); v.waitingOn = [ME]; v.decision = {id: `priority:${v.revision}`, title: "Your priority", kind: "priority", mode: "one", min: 1, max: 1, options: [{index: 0, label: "Pass", act: "pass"}, {index: 1, label: `Cast ${c.name}`, act: "cast", cardId: c.cardId}]};}));
  const box = (sel) => page.locator(sel).first().evaluate((el) => {const r = el.getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2, t: r.y, b: r.bottom};});
  const pile = await box(`${PILE} .cm-bcard[data-card]`), quick = `${PILE} .cm-quick-do`; ok(await page.locator(quick).count(), `${at}: it has one`);
  await page.mouse.move(pile.x, pile.y, {steps: 4}); await page.waitForTimeout(300); const cast = await box(quick), size = await box("#cm-board .cm-mat.is-you"); await b.away();
  for (const [what, to] of [["the pile", pile], ["its Cast", cast], ["the mat's edge under it", {x: pile.x, y: size.b - 1}]]) for (const id of [EYE, ISLANDS[0]]) {
    const home = await card(id), held = await b.drag(id, to.x, to.y); await page.waitForTimeout(200); await b.away();
    eq([held.landing, held.place, await page.locator("#cm-pile-list, #cm-card-menu, .cm-required-popup .v-button.primary").count()], ["off", null, 0], `${at}: card ${id} let go on ${what} stands nowhere and opens nothing`);
    near(await card(id), home, .6, `${at}: and goes back`); eq(await box("#cm-board .cm-mat.is-you"), size, `${at}: the mat is as large as it was`);
  }
  eq([b.errors, b.sent.filter((f) => !["check", "hello", "ping"].includes(f.type))], [[], []], `${at}: no page error, and nothing cast`); await b.shot("cast"); await b.context.close();
}

/* 16 to 18: found in real games on staging, 2026-12-30. */
const inHand = (n) => (v) => {const hand = v.state.players.find((p) => p.playerId === ME).zones.Hand; while (hand.cards.length < n) hand.cards.push({...structuredClone(hand.cards[0]), cardId: 9100 + hand.cards.length}); hand.cards.length = n; hand.count = n;};
/* A point of a zone with no card under it, that a mouse reaches. */
const bare = async (b, lands) => {const z = await b.ask("zone", lands), at = await b.page.evaluate(([z, own]) => {
  for (const fy of [.35, .2, .5, .65, .8]) for (let fx = .3; fx < 1.28; fx += .05) {const x = z.l + z.w * (fx % 1), y = z.t + z.h * fy, hit = document.elementFromPoint(x, y); if (hit?.closest(".cm-mat.is-you .cm-board-" + own) && ![[0, 0], [30, 0], [-30, 0], [0, 20], [0, -20]].some(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.closest(".cm-bcard, button"))) return [x, y];}
  return null;}, [z, lands ? "lands" : "field"]); ok(at, "a bare place is found"); return at;};
async function tabbed(mode) {
  const at = `${mode === "full" ? "Realm" : "Playmat"} 1366x640, dragged by the tab under a card`, b = await board(mode, {width: 1366, height: 640}), {page, card} = b, LAND = idOf("Command"), STACK = ISLANDS[0];
  const asked = () => game((v) => {v.waitingOn = [ME]; v.decision = {id: `priority:${v.revision}`, title: "Your priority", kind: "priority", mode: "one", min: 1, max: 1, options: [{index: 0, label: "Pass", act: "pass"}, ...[CHALICE, LAND, STACK].map((cardId, i) => ({index: i + 1, label: cardId === STACK ? "Undo the land" : "Tap for mana", act: cardId === STACK ? "undo-land" : "activate-mana", cardId}))]};});
  const acts = () => b.sent.filter((f) => f.type === "act"), point = async (id) => {await b.away(); const c = await card(id); await page.mouse.move(c.x - c.w * .3, c.y - c.h * .3); await page.mouse.move(c.x, c.y, {steps: 3}); await page.waitForTimeout(350); 
    const tab = await page.evaluate((id) => {const card = [...document.querySelectorAll("#cm-board .cm-mat.is-you .cm-bcard[data-arrange-card]")].find((x) => (x.dataset.landMembers || x.dataset.card).split(",").includes(String(id))), el = (card.closest(".cm-land-stack")?.closest(".cm-card-slot") || card.closest(".cm-land-stack, .cm-card-slot")).querySelector(".cm-quick-do, button.cm-undo-drawer"), r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return {x, y, on: document.elementFromPoint(x, y)?.closest("button") === el ? el.textContent : null};}, id);
    await page.mouse.move(tab.x, tab.y); return {c: tab, on: tab.on};};
  await b.send(asked());
  for (const [id, lands, word] of [[CHALICE, false, "Tap"], [LAND, true, "Tap"], [STACK, true, "↶ Undo"]]) {
    const said = `${at}, card ${id}`; let {c, on} = await point(id); eq(on, word, `${said}: the tab is there`);
    await page.mouse.down(); await page.mouse.move(c.x + 9, c.y - 5, {steps: 3}); eq((await b.ask("held")).held, true, `${said}: a drag begun on it lifts the card`);
    await page.mouse.move(c.x + 40, c.y - 20, {steps: 3}); await page.mouse.move(c.x, c.y, {steps: 3}); await b.up(); await page.waitForTimeout(150); eq(acts(), [], `${said}: let go back on it taps nothing`);
    ({c, on} = await point(id)); eq(on, word, `${said}: and it is there again`); const to = await bare(b, lands), held = await b.drag(id, ...to); await b.away(); const now = await card(id);
    eq([held.landing, now.placed, acts().length], ["spot", true, 0], `${said}: dragged by it, the card is placed and nothing taps`); near(now, held.place, 1.5, `${said}: in the place drawn`);
  }
  for (const [n, id, word] of [[1, CHALICE, "Tap"], [2, LAND, "Tap"], [3, STACK, "↶ Undo"]]) {
    await b.send(asked()); const {c, on} = await point(id); eq(on, word, `${at}: card ${id}, placed, has it`);
    await page.mouse.down(); await page.mouse.move(c.x + 2, c.y + 1); await page.mouse.up(); await page.waitForTimeout(150);
    eq([acts().length, (await b.ask("held")).held], [n, false], `${at}: a press on it that does not move presses it for card ${id}, once`);
  }
  eq(b.errors, [], `${at}: no page error`); await b.context.close();
}
/* Of nine points of a card of yours, those a mouse reaches it at, as shares from its middle. */
const reached = (b, id) => b.page.evaluate((id) => {const el = [...document.querySelectorAll("#cm-board .cm-mat.is-you .cm-bcard[data-arrange-card]")].find((x) => (x.dataset.landMembers || x.dataset.card).split(",").includes(String(id))), r = el.getBoundingClientRect(); return [0, -.25, .25].flatMap((x) => [0, -.25, .25].map((y) => [x, y])).filter(([x, y]) => document.elementFromPoint(r.x + r.width * (.5 + x), r.y + r.height * (.5 + y))?.closest(".cm-bcard") === el);}, id);
async function keyed(cards) {
  const at = `Realm 1440x900 with ${cards} in the hand, moved by the keyboard`, b = await board("full"), {page, card} = b; await b.send(game(inHand(cards)));
  const own = (id) => page.evaluate((id) => {const el = [...document.querySelectorAll("#cm-board .cm-mat.is-you .cm-bcard[data-arrange-card]")].find((x) => (x.dataset.landMembers || x.dataset.card).split(",").includes(String(id))); el.focus({preventScroll: true}); return document.activeElement === el;}, id);
  for (const snap of [true, false]) {
    await b.snap(snap);
    for (const [id, keys] of [[ISLANDS[0], ["ArrowRight", "ArrowDown", "ArrowLeft"]], [EYE, ["ArrowDown", "ArrowRight", "ArrowDown", "ArrowLeft"]]]) for (const alt of [false, true]) {
      const said = `${at}, snap ${snap ? "On" : "Off"}, card ${id}, ${alt ? "Shift + Alt" : "M"}`; ok(await own(id), `${said}: it has the focus`);
      if (!alt) await page.keyboard.press("m"); await b.settle(); eq((await card(id)).placed, true, `${said}: it stands on its own`);
      const lost = [], seen = new Set();
      for (const key of keys) for (let k = 0; k < 9; k += 1) {
        if (alt) await own(id); await page.keyboard.press(alt ? `Shift+Alt+${key}` : key); await b.settle(); const c = await card(id); seen.add(`${Math.round(c.x)},${Math.round(c.y)}`);
        if (!c.inside || (await reached(b, id)).length < 3) lost.push([key, k + 1, Math.round(c.x), Math.round(c.y)]);
      }
      if (!alt) await page.keyboard.press("Enter"); eq(lost, [], `${said}: never where a mouse cannot reach it`); ok(seen.size > 1, `${said}: and it moves (${seen.size} places)`);
    }
  }
  eq(b.errors, [], `${at}: no page error`); await b.shot(`keys-${cards}`); await b.context.close();
}
async function lined(mode, width, height) {
  const at = `${mode === "full" ? "Realm" : "Playmat"} ${width}x${height} with six cards in the hand`, b = await board(mode, {width, height}), {page, card} = b, RESET = "#cm-board .cm-mat.is-you .cm-placed-reset"; await b.send(game(inHand(6)));
  for (const [id, lands] of [[EYE, false], [ISLANDS[0], true]]) {
    await b.drag(id, ...await bare(b, lands), lands ? [-.35, 0] : [0, 0]); await b.away(); eq((await card(id)).placed, true, `${at}: card ${id} is placed`);
    const all = await page.locator(RESET).evaluateAll((els) => els.map((el) => {const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return {x, y, hit: el.contains(document.elementFromPoint(x, y))};}));
    ok(all.length && all.every((r) => r.hit), `${at}: Line up is where a mouse reaches it (${JSON.stringify(all)})`);
    await b.shot(`lineup-${width}-${lands ? "lands" : "cards"}`); await page.mouse.click(all[0].x, all[0].y); await b.settle(); eq(await page.locator("#cm-board .cm-placed").count(), 0, `${at}: and a press puts the rows back`);
  }
  eq(b.errors, [], `${at}: no page error`); await b.context.close();
}

/* In 3D the hand moves aside for the open chat: a hand of eight, cards dragged and carried beside it, and the way back. */
async function handful(width, height) {
  const at = `Realm ${width}x${height}, eight cards in the hand and the chat open`, b = await board("full", {width, height}), {page, card} = b, RESET = "#cm-board .cm-mat.is-you .cm-placed-reset", HANDS = "#cm-board .cm-stage-fan .cm-bcard[data-card]";
  await b.send(game(inHand(8))); await page.locator('#cm-board [data-action="board-chat"].cm-drawer-tab').first().click(); await page.locator("#cm-chat-panel").waitFor(); await b.away(); await b.settle();
  const clear = () => page.locator(HANDS).evaluateAll((els) => els.map((el) => {const r = el.getBoundingClientRect(); for (let y = .15; y < .9; y += .1) for (let x = .1; x < .95; x += .1) {const at = [r.x + r.width * x, r.y + r.height * y]; if (document.elementFromPoint(...at)?.closest(".cm-bcard") === el) return at;} return null;}));
  const order = () => page.locator(HANDS).evaluateAll((els) => els.map((el) => el.dataset.card)), was = await order(), hand = await clear();
  ok(hand.length > 6 && hand.every(Boolean), `${at}: each of the ${hand.length} cards shown can be taken`);
  await page.mouse.move(...hand[0]); await page.waitForTimeout(250); await page.mouse.down(); await page.mouse.move(hand[0][0] + 12, hand[0][1], {steps: 3}); await page.mouse.move(...hand[4], {steps: 6});
  eq([(await b.ask("held")).held, (await b.ask("held")).landing], [true, "hand"], `${at}: a card of the hand is dragged along it`); await b.up(); await b.away(); const now = await order();
  ok(now.join() !== was.join() && now[0] !== was[0] && [...now].sort().join() === [...was].sort().join(), `${at}: and takes its place there (${was} to ${now})`);
  for (const snap of [true, false]) {
    await page.locator('#cm-board [data-action="board-chat"].cm-drawer-tab').first().click(); await b.snap(snap); await page.locator('#cm-board [data-action="board-chat"].cm-drawer-tab').first().click(); await page.locator("#cm-chat-panel").waitFor(); await b.away(); await b.settle();
    /* At 640 a hand of eight covers the whole row of lands: it is folded away to reach them. */
    for (const [id, lands] of [[PROFT, false], ...(height > 800 ? [[idOf("Access"), true]] : [])]) {
      const said = `${at}, snap ${snap ? "On" : "Off"}, card ${id}`, [by] = await reached(b, id); ok(by, `${said}: a mouse can take it`);
      const held = await b.drag(id, ...await bare(b, lands), by); await b.away(); const c = await card(id);
      eq([held.landing, c.placed, c.inside, (await reached(b, id)).length > 2], ["spot", true, true, true], `${said}: it stands where a mouse reaches it`); near(c, held.place, 1.5, `${said}: in the place drawn`);
      await page.evaluate((id) => [...document.querySelectorAll("#cm-board .cm-placed .cm-bcard")].find((x) => (x.dataset.landMembers || x.dataset.card).split(",").includes(String(id))).focus({preventScroll: true}), id); await page.keyboard.press("m"); const lost = [];
      for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft"]) for (let k = 0; k < 8; k += 1) {await page.keyboard.press(key); await b.settle(); if ((await reached(b, id)).length < 3) lost.push([key, k + 1]);}
      await page.keyboard.press("Enter"); eq(lost, [], `${said}: nor do the arrows leave it out of reach`); await b.away();
      const tidy = await page.locator(RESET).evaluateAll((els) => els.map((el) => {const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return {x, y, hit: el.contains(document.elementFromPoint(x, y))};}));
      ok(tidy.length && tidy.every((t) => t.hit), `${said}: Line up is where a mouse reaches it (${JSON.stringify(tidy)})`); await b.shot(`eight-${width}-${snap}-${id}`);
      await page.mouse.click(tidy[0].x, tidy[0].y); await b.settle(); eq(await page.locator("#cm-board .cm-placed").count(), 0, `${said}: and a press puts the rows back`); await b.away();
    }
  }
  eq(b.errors, [], `${at}: no page error`); await b.context.close();
}

const part = (name) => !process.env.PLACE_PART || process.env.PLACE_PART === name;
const jobs = [];
if (part("full")) jobs.push(() => walk("full"));
if (part("focus")) jobs.push(() => walk("focus"));
if (part("touch")) jobs.push(touched);
if (part("fight")) for (const [foes, wider] of [[500, false], [100, true]]) jobs.push(() => fought(foes, wider));
if (part("pile")) for (const mode of ["full", "focus"]) for (const [w, h] of [[1440, 900], [1366, 640]]) jobs.push(() => piled(mode, w, h));
if (part("chat")) {for (const mode of ["full", "focus"]) {for (const [w, h] of [[1440, 900], [1366, 640]]) jobs.push(() => chatted(mode, w, h)); jobs.push(() => casting(mode));}}
if (part("reach")) {for (const mode of ["full", "focus"]) {jobs.push(() => tabbed(mode)); for (const [w, h] of [[1440, 900], [1366, 640]]) jobs.push(() => lined(mode, w, h));} for (const n of [2, 6]) jobs.push(() => keyed(n)); for (const [w, h] of [[1440, 900], [1366, 640]]) jobs.push(() => handful(w, h));}
if (part("sizes")) for (const [w, h] of [[1440, 900], [1280, 720], [1366, 640]]) for (const area of [100, 200]) for (const mode of ["full", "focus"]) jobs.push(() => sized(mode, w, h, area));
try {await Promise.all(Array.from({length: 4}, async () => {while (jobs.length) await jobs.shift()();}));}
finally {await close();}
console.log(`board-place-cards: ${checks} checks passed -- a card of yours stands where you let it go, snapped or free, in Realm and Playmat, and stays there; a stack of lands moves as one; Tidy my cards is the board's own layout.`);
