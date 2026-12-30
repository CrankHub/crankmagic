/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* THE CHAT HOLDS STILL UNDER A GAME (ROB-784's follow-up; what a real game on staging found, 2026-12-30). Two people over the real front door:
 *   send   Send pressed by the pointer leaves the caret in the box, in the lobby, Focus, 3D, a phone's width and the drawer's Chat: what is typed next
 *          is the next line, and no key of it is the game's. On a touch screen a keyboard that was shut stays shut.
 *   hand   in 3D with the chat open every card of your hand can be pressed.
 *   asked  a line half written while a large question comes: none of its buttons is covered, and the line and its caret stay.
 *   menus  Camera, Battlefield and History opened over the chat are whole: every control in them can be pressed, and the chat is whole again after.
 *   wheel  a real mouse wheel, and on a touch screen a finger, scrolls Camera and a long History where they lie over the chat, and the chat's own list beside them.
 *   slow   a line on its way is seen, and says "Sending"; the next one waits its turn, is not lost and not joined to it; a refused one can be sent again.
 * Run: node tests/table-chat-steady.mjs [send|slow|hand|menus|wheel|asked] (all when unsaid) */
import {people} from "./helpers/table-people.mjs";
import {MAYA, SAM, ok, eq, count} from "./helpers/lounge-harness.mjs";

const p = await people({name: "table-chat-steady"}), guests = [{name: "Sam", email: SAM}], part = (name) => !process.argv[2] || process.argv[2] === name;
const BOX = "#cm-chat-panel [data-part=input]", SEND = "#cm-chat-panel [data-part=send]";
const reads = (x, text) => x.page.waitForFunction((t) => [...document.querySelectorAll("#cm-chat-panel [data-part=list] .cm-chat-line:not(.is-sending,.is-failed)>span")].some((s) => s.textContent === t), text, {timeout: 10000});
/* A press where the thing is, never one that scrolls it into reach first. */
const press = async (x, selector) => {
  const at = await x.page.evaluate((q) => {const el = document.querySelector(q), r = el?.getBoundingClientRect(); if (!r?.width) return null;
    const a = [r.x + r.width / 2, r.y + r.height / 2], hit = document.elementFromPoint(...a); return {a, hit: !!hit && (el === hit || el.contains(hit)), over: String(hit?.className)};}, selector);
  ok(at?.hit, `${selector} is under the pointer (${JSON.stringify(at)})`);
  await x.page.mouse.click(...at.a);
};
const at = (x, box = BOX) => x.page.evaluate((q) => {const el = document.activeElement; return [el?.matches?.(q) === true, document.querySelector(q)?.value];}, box);
const game = (x) => x.page.evaluate(() => [document.querySelector("#cm-board #cm-board-decision")?.dataset.choiceId ?? null, document.querySelectorAll("#cm-board :is(.cm-hand-held,.cm-hand-show)").length]);
const acts = (x) => x.sockets().filter((s) => !s.url.includes("lobby")).flatMap((s) => s.sent).filter((f) => !/"typing"/.test(f)).length;
/* Every time the focus is outside the chat while the box is being used, as the page itself sees it. */
const watchFocus = (x) => x.page.evaluate(() => {window.__out = []; clearInterval(window.__w); const look = () => {if (!document.activeElement?.closest?.("[data-chat]")) window.__out.push(document.activeElement?.tagName);};
  window.__w = setInterval(look, 4); if (!window.__f) {window.__f = true; document.addEventListener("focusout", () => queueMicrotask(look));}});
const strayed = (x) => x.page.evaluate(() => {clearInterval(window.__w); return window.__out;});

/* Send pressed by the pointer, then the next line typed with keys the game would take: Space fans the hand, 1 picks a card, Enter plays it. */
async function sendByPointer(x, where, {box = BOX, send = SEND, list = "#cm-chat-panel"} = {}) {
  p.w.clock.t += 60000;
  await press(x, box); await watchFocus(x);
  const before = [await game(x), acts(x)], one = `nice ${where}`, two = `go 1 ${where}`;
  await x.page.keyboard.type(one); await press(x, send);
  eq(await at(x, box), [true, ""], `${where}: after a press on Send the caret is in the empty box`);
  await press(x, send); eq((await at(x, box))[0], true, `${where}: and a second press, with nothing to send, leaves it there`);
  await x.page.keyboard.type(two); p.w.clock.t += 60000; await x.page.keyboard.press("Enter");
  await x.page.waitForFunction(([q, t]) => t.every((w) => [...document.querySelectorAll(`${q} .cm-chat-line:not(.is-sending,.is-failed)>span`)].some((s) => s.textContent === w)), [list, [one, two]], {timeout: 10000});
  eq([await strayed(x), await game(x), acts(x)], [[], ...before], `${where}: at no moment did the focus leave the chat, and no key was the game's`);
}
/* Each card of the hand has a place where a press reaches it; a longer hand is turned to with its arrows. */
const reach = (x) => x.page.evaluate(() => [...document.querySelectorAll("#cm-board .cm-stage-fan-slot")].filter((slot) => {
  const r = slot.getBoundingClientRect(); for (let i = 1; i < 20; i += 1) for (const f of [.2, .5, .8]) {const hit = document.elementFromPoint(r.left + r.width * i / 20, r.top + r.height * f); if (hit && slot.contains(hit)) return true;} return false;}).map((slot) => Number(slot.dataset.handIndex)));
/* And its middle is in the open: a sliver beside a drawer is not a card that can be read. */
const covered = (x) => x.page.evaluate(() => [...document.querySelectorAll("#cm-board .cm-stage-fan-slot")].filter((slot) => {
  const r = slot.getBoundingClientRect(); return !slot.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));}).map((slot) => Number(slot.dataset.handIndex)));
const view = (x) => structuredClone(x.sockets().at(-1).frames.filter((f) => f.type === "view").at(-1));
let turned = 100000;   /* each frame of the test's own is later than any before it */
const show = async (x, v) => {v.view.revision = turned += 1; x.sockets().at(-1).push(v); await x.page.waitForTimeout(500);};
const setView = async (x, v, width, height) => {await x.page.setViewportSize({width, height}); await x.page.evaluate((m) => globalThis.__cm.actions["board-view"]({dataset: {view: m}}), v);
  await x.page.waitForFunction((m) => document.getElementById("cm-board").dataset.view === m, v); await x.page.waitForTimeout(500);};
const openChat = async (x) => {if (await x.page.locator("#cm-chat-panel").isHidden()) await press(x, "#cm-board .cm-stage-chat"); await x.page.locator("#cm-chat-panel").waitFor();};

try {
  const id = await p.lobby(MAYA, guests);
  const [maya, sam] = await Promise.all([p.person(MAYA), p.person(SAM, {width: 390, height: 844, touch: true})]);
  await Promise.all([maya.open(id), sam.open(id)]);
  await maya.page.locator(BOX).waitFor({timeout: 60000}); await sam.page.locator(".cm-chat-tab").waitFor({timeout: 60000});
  if (part("send")) await sendByPointer(maya, "lobby");

  /* SLOW: the table's answer held back. */
  if (part("slow")) {
  await press(maya, BOX);
  let hold = null; const held = [];
  await maya.page.route("**/api/tables/*/chat", async (r) => {if (hold) {held.push(JSON.parse(r.request().postData()).text); await hold.promise;} await r.fallback();});
  const wait = () => {let go; const promise = new Promise((r) => {go = r;}); return {promise, go};};
  const out = () => maya.page.evaluate(() => [...document.querySelectorAll("#cm-chat-panel :is(.is-sending,.is-failed)")].map((li) => [li.querySelector("span").textContent, li.querySelector(".cm-chat-state").textContent]));
  hold = wait(); p.w.clock.t += 60000;
  for (const line of ["quick 1", "quick 2", "same", "same"]) {await maya.page.keyboard.type(line); await maya.page.keyboard.press("Enter");}
  await maya.page.keyboard.type("half");
  await maya.page.waitForFunction(() => {const s = document.querySelector("#cm-chat-panel .is-sending .cm-chat-state"); return s && getComputedStyle(s).opacity === "1";}, null, {timeout: 4000});
  eq([await out(), await at(maya), held], [[["quick 1", "Sending…"], ["quick 2", "Sending…"], ["same", "Sending…"], ["same", "Sending…"]], [true, "half"], ["quick 1"]], "lines on their way are seen and say so, each its own, while the next is written");
  hold.go(); hold = null; const tick = setInterval(() => {p.w.clock.t += 5000;}, 20);
  await maya.page.waitForFunction(() => !document.querySelector("#cm-chat-panel :is(.is-sending,.is-failed)"), null, {timeout: 10000}); clearInterval(tick);
  const said = await maya.page.evaluate(() => [...document.querySelectorAll("#cm-chat-panel .cm-chat-line>span")].map((s) => s.textContent).slice(-4));
  eq([said, await at(maya)], [["quick 1", "quick 2", "same", "same"], [true, "half"]], "each arrives once, by itself and in order, and the line being written stays");
  await maya.page.keyboard.press("Control+A"); await maya.page.keyboard.press("Backspace");
  /* Refused while another line is being written: kept, and sent again by a press. */
  hold = wait(); await maya.page.keyboard.type("too soon"); await maya.page.keyboard.press("Enter"); await maya.page.keyboard.type("next");
  for (let i = 0; i < 4; i += 1) await p.api("POST", `/api/tables/${id}/chat`, MAYA, {text: `other ${i}`});
  hold.go(); hold = null; await maya.page.locator("#cm-chat-panel .cm-chat-again").waitFor({timeout: 9000});
  eq([await out(), await at(maya)], [[["too soon", "Not sent"]], [true, "next"]], "a refused line does not vanish, and is not joined to the one being written");
  p.w.clock.t += 60000; await watchFocus(maya); await press(maya, "#cm-chat-panel .cm-chat-again"); await reads(maya, "too soon");
  eq([await out(), await at(maya), await strayed(maya)], [[], [true, "next"], []], "sent again by a press, the caret still in the box");
  await maya.page.keyboard.press("Control+A"); await maya.page.keyboard.press("Backspace");
  /* The answer first and the table's own word of it never: only the answer says which of two like lines it was. */
  p.w.clock.t += 60000; const real = (await p.api("POST", `/api/tables/${id}/chat`, MAYA, {text: "twins next"})).json.message, posted = [];
  await maya.page.route("**/api/tables/*/chat", async (r) => {posted.push(JSON.parse(r.request().postData()).text); await new Promise((go) => setTimeout(go, 300)); await r.fulfill({json: {message: {...real, id: real.id + posted.length / 10, text: posted.at(-1)}}});});
  for (let i = 0; i < 2; i += 1) {await maya.page.keyboard.type("twin"); await maya.page.keyboard.press("Enter");}
  await maya.page.waitForFunction(() => !document.querySelector("#cm-chat-panel :is(.is-sending,.is-failed)"), null, {timeout: 5000}); await maya.page.waitForTimeout(500);
  eq([posted, await maya.page.evaluate(() => [...document.querySelectorAll("#cm-chat-panel .cm-chat-line>span")].filter((s) => s.textContent === "twin").length)], [["twin", "twin"], 2], "the same words said twice are two lines, both sent");
  await maya.page.unroute("**/api/tables/*/chat");

  }

  /* TOUCH: the box in use keeps its keyboard; one that was shut stays shut. */
  if (part("send")) {
  await press(sam, ".cm-chat-tab"); await press(sam, BOX); await sam.page.keyboard.type("one"); p.w.clock.t += 60000; await press(sam, SEND); await reads(sam, "one");
  eq(await at(sam), [true, ""], "touch: Send with the keyboard up leaves it up");
  await sam.page.keyboard.type("two"); await sam.page.evaluate(() => document.activeElement.blur()); p.w.clock.t += 60000; await press(sam, SEND); await reads(sam, "two");
  eq(await sam.page.evaluate(() => [document.activeElement?.tagName === "INPUT", !!document.activeElement?.closest("#cm-chat-panel")]), [false, true], "touch: with the keyboard shut, Send does not throw it up");
  }

  await p.begin(id, MAYA, guests);
  await maya.page.locator("#cm-board .cm-required-popup button").first().waitFor({timeout: 30000});
  for (const [v, w, h] of [["focus", 1440, 900], ["full", 1440, 900], ["full", 1366, 640], ["focus", 390, 844]]) {
    await setView(maya, v, w, h); await openChat(maya);
    if (v === "focus" && w > 1000 && part("hand")) eq(await reach(maya), [0, 1, 2, 3, 4, 5, 6], `Focus ${w}x${h}: the chat open, every card of the opening hand can be pressed`);
    if (v === "full" && part("hand")) {
      eq(await reach(maya), [0, 1, 2, 3, 4, 5, 6], `3D ${w}x${h}: the chat open, every card of the opening hand can be pressed`);
      const real = view(maya), long = view(maya), hand = long.view.state.players[long.view.seat].zones.Hand; hand.cards.push({...hand.cards[0], cardId: 99001}); hand.count = hand.cards.length;
      await show(maya, long); const seen = new Set(await reach(maya));
      if (seen.size < 8) {await press(maya, "#cm-board .cm-stage-hand-arrow[data-by='1']"); await maya.page.waitForTimeout(300); for (const n of await reach(maya)) seen.add(n);}
      eq([...seen].sort(), [0, 1, 2, 3, 4, 5, 6, 7], `3D ${w}x${h}: and every card of a hand of eight`);
      /* A hand the chat does not reach stays where it was: moved over, it would cover places a card can be put. */
      const few = view(maya), three = few.view.state.players[few.view.seat].zones.Hand; three.cards = three.cards.slice(0, 3); three.count = 3; await show(maya, few);
      const beside = () => maya.page.evaluate(() => [...document.querySelectorAll("#cm-board .cm-stage-fan-slot")].map((el) => Math.round(el.getBoundingClientRect().left)));
      const open = await beside(); eq((await reach(maya)).length, 3, `3D ${w}x${h}: and of a hand of three`);
      await press(maya, "#cm-chat-panel header button"); await maya.page.waitForTimeout(400); eq(open, await beside(), `3D ${w}x${h}: which has not moved for the chat`); await openChat(maya);
      await show(maya, real);
    }
    if (part("send")) await sendByPointer(maya, `${v} ${w}x${h}`);
  }

  /* MENUS over the open chat. No question is up, so nothing else is in their way. */
  if (part("menus")) {
    const calm = view(maya); calm.view.decision = null; calm.view.waitingOn = null; await show(maya, calm);
    const free = (sel) => maya.page.evaluate((q) => {const m = document.querySelector(q), b = m?.getBoundingClientRect(), c = document.getElementById("cm-chat-panel").getBoundingClientRect(); if (!b?.width) return null;
      const all = [...m.querySelectorAll("button,input,select,h3,li,span,b")].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.top >= b.top && r.bottom <= b.bottom), over = (x, y) => !!document.elementFromPoint(x, y)?.closest("#cm-chat-panel");
      const l = Math.max(b.left, c.left) + 3, r = Math.min(b.right, c.right) - 3, t = Math.max(b.top, c.top) + 3, d = Math.min(b.bottom, c.bottom) - 3;
      return {n: all.length, meets: r > l && d > t, at: [(l + r) / 2, (t + d) / 2], under: all.filter((k) => over(k.left + 2, k.top + k.height / 2) || over(k.left + k.width / 2, k.top + k.height / 2) || over(k.right - 2, k.top + k.height / 2)).length + [[l, t], [r, t], [l, d], [r, d]].filter(([x, y]) => r > l && d > t && over(x, y)).length};}, sel);
    for (const [v, w, h] of [["focus", 1440, 900], ["full", 1440, 900], ["full", 1366, 640], ["focus", 390, 844]]) {
      await setView(maya, v, w, h); await openChat(maya);
      if (v === "full") {
        if (!await maya.page.locator("#cm-actions-drawer.is-open").count()) await press(maya, "#cm-board .cm-stage-left"); await maya.page.waitForTimeout(400);
        eq(await reach(maya), [0, 1, 2, 3, 4, 5, 6], `3D ${w}x${h}: with Actions open on the other side too, every card can be pressed`);
        eq(await covered(maya), [], `3D ${w}x${h}: and no drawer lies over the middle of one`);
      }
      for (const [name, button, menu] of [["Camera", "[data-action=board-camera]", ".cm-stage-camera .cm-drop"], ["Battlefield", "[data-action=board-table-menu]", "#cm-table-menu"], ["History", null, "#cm-board-history"]]) {
        if (button) await press(maya, `#cm-board ${button}`); else {await press(maya, "#cm-board [data-action=board-table-menu]"); await press(maya, "#cm-table-menu [data-action=board-history]");}
        await maya.page.locator(`#cm-board ${menu}`).waitFor({timeout: 5000}); await maya.page.waitForTimeout(200);
        const m = await free(`#cm-board ${menu}`), where = `${name}, ${v} ${w}x${h}`;
        ok(m.n > 1 && m.under === 0, `${where}: the chat lies over nothing in it (${JSON.stringify(m)})`);
        if (w > 1000 && name !== "Battlefield") ok(m.meets, `${where}: and the two do meet there`);
        if (name === "Camera") {await maya.page.evaluate(() => {const m = document.querySelector("#cm-board .cm-stage-camera .cm-drop"); m.scrollTop = m.scrollHeight;}); await press(maya, "#cm-board .cm-stage-camera-reset"); await press(maya, `#cm-board ${button}`);} else if (button) await press(maya, `#cm-board ${button}`); else await maya.page.evaluate(() => globalThis.__cm.actions["board-history"](null));
        await maya.page.waitForTimeout(250);
        if (m.meets) ok(await maya.page.evaluate(([x, y]) => !document.querySelector("#cm-board :is(.cm-drop,#cm-board-history)") && !!document.elementFromPoint(x, y)?.closest("#cm-chat-panel"), m.at), `${where}: shut again, the chat is whole`);
      }
    }
    /* Shut by a press elsewhere, the menu is taken out and nothing else is drawn: the chat is whole all the same. */
    await setView(maya, "focus", 390, 844); await openChat(maya); await press(maya, "#cm-board [data-action=board-table-menu]"); await maya.page.locator("#cm-table-menu").waitFor(); await maya.page.waitForTimeout(200);
    const m = await free("#cm-table-menu"); ok(m.meets && m.under === 0, `the menu lies over the chat (${JSON.stringify(m)})`);
    await press(maya, BOX); await maya.page.waitForTimeout(250);
    ok(await maya.page.evaluate(([x, y]) => !document.querySelector("#cm-table-menu") && !!document.elementFromPoint(x, y)?.closest("#cm-chat-panel"), m.at), "a press in the chat shuts the menu, and leaves no hole where it was");
    turned += 1; await show(maya, view(maya));
  }

  /* WHEEL: a long History and Camera over the open chat, whose own list is long as well. */
  if (part("wheel")) {
    const LIST = "#cm-chat-panel [data-part=list]", tops = (x, menu) => x.page.evaluate(([q, l]) => {const all = [...document.querySelectorAll(`#cm-board ${q}, #cm-board ${q} *`)]; return [all.length ? Math.round(Math.max(...all.map((el) => el.scrollTop))) : "shut", Math.round(document.querySelector(l).scrollTop)];}, [menu, LIST]);
    /* Where the menu and the chat's list meet, a place of the list with no menu on it, and what is on top at each. */
    const places = (x, menu) => x.page.evaluate(([q, l]) => {const m = document.querySelector(`#cm-board ${q}`), b = m.getBoundingClientRect(), c = document.querySelector(l).getBoundingClientRect(), beside = [];
      for (let y = c.top + 6; y < c.bottom - 6; y += 8) for (let px = c.left + 6; px < c.right - 6; px += 8) if (document.elementFromPoint(px, y)?.closest(l)) beside.push([px, y]);
      const over = [(Math.max(b.left, c.left) + Math.min(b.right, c.right)) / 2, (Math.max(b.top, c.top) + Math.min(b.bottom, c.bottom)) / 2];
      let bare = 0; for (let y = b.top + 4; y < b.bottom - 4; y += 10) if (!m.contains(document.elementFromPoint((b.left + b.right) / 2, y))) bare += 1;
      return {over, beside: beside[Math.floor(beside.length / 2)], meets: b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top, bare};}, [menu, LIST]);
    const roll = async (x, at, dy) => {await x.page.mouse.move(...at); await x.page.mouse.wheel(0, dy); await x.page.waitForTimeout(350);};
    const swipe = async (x, [px, py], dy) => {const cdp = x.cdp ??= await x.page.context().newCDPSession(x.page), send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", {type, touchPoints});
      await send("touchStart", [{x: px, y: py}]); for (let n = 1; n <= 10; n += 1) {await send("touchMove", [{x: px, y: py - dy * n / 10}]); await x.page.waitForTimeout(16);} await send("touchEnd", []); await x.page.waitForTimeout(500);};
    for (const [x, turn, sizes] of [[maya, roll, [["full", 1440, 900], ["focus", 1366, 640], ["full", 1366, 640]]], [sam, swipe, [["focus", 390, 844]]]]) {
      const long = view(x); long.view.decision = null; long.view.waitingOn = null; const like = long.view.history.at(-1);
      long.view.history = [...long.view.history, ...Array.from({length: 90}, (_, i) => ({...like, seq: like.seq + 1 + i, text: `Line ${i} of a long game`}))]; await show(x, long);
      let besides = 0; const last = Date.now(); for (let i = 0; i < 40; i += 1) x.sockets().at(-1).push({type: "chat", message: {id: 50000 + i, seatId: 1, name: "Sam", text: `long ago ${i}`, at: last}});
      for (const [v, w, h] of sizes) {
        await setView(x, v, w, h); await openChat(x);
        for (const [name, menu] of [["History", "#cm-board-history"], ["Camera", ".cm-stage-camera .cm-drop"]]) {
          if (name === "Camera") await press(x, "#cm-board [data-action=board-camera]"); else {await press(x, "#cm-board [data-action=board-table-menu]"); await press(x, "#cm-table-menu [data-action=board-history]");}
          await x.page.locator(`#cm-board ${menu}`).waitFor({timeout: 5000}); await x.page.waitForTimeout(250);
          const where = `${name}, ${v} ${w}x${h}`, at = await places(x, menu), before = await tops(x, menu), room = await x.page.evaluate((q) => Math.max(...[...document.querySelectorAll(`#cm-board ${q}, #cm-board ${q} *`)].filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY)).map((el) => el.scrollHeight - el.clientHeight)), menu);
          eq([at.meets, at.bare], [true, 0], `${where}: it lies over the chat, and nothing over it`);
          if (name === "History" || h === 640) {
            ok(room > 40, `${where}: it is longer than its place (${room})`);
            await turn(x, at.over, 90); const down = await tops(x, menu);
            ok(before[0] === 0 && down[0] > 30 && down[1] === before[1], `${where}: turned over the chat it scrolls, and the chat does not (${JSON.stringify([before, down])})`);
            for (let i = 0; i < (name === "Camera" ? 4 : 0); i += 1) await turn(x, at.over, 90);
            if (name === "Camera") {eq((await tops(x, menu))[1], before[1], `${where}: nor at the menu's end`); ok(await x.page.evaluate(() => {const el = document.querySelector("#cm-board .cm-stage-camera-reset"), r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));}), `${where}: and Reset camera has come into sight`);}
          }
          if (at.beside) {
          besides += 1; const still = await tops(x, menu); await turn(x, at.beside, -120); const own = await tops(x, menu);
          ok((x === sam ? ["shut", still[0]].includes(own[0]) : own[0] === still[0]) && own[1] < still[1] - 4, `${where}: over the chat's own list only the chat scrolls (${JSON.stringify([still, own])})`);   /* a finger outside History shuts it */
          await x.page.evaluate((l) => {const el = document.querySelector(l); el.scrollTop = el.scrollHeight;}, LIST);
          }
          if (await x.page.locator(`#cm-board ${menu}`).count()) {if (name === "Camera") await press(x, "#cm-board [data-action=board-camera]"); else await x.page.evaluate(() => globalThis.__cm.actions["board-history"](null));}
          await x.page.waitForTimeout(250);
        }
      }
      ok(besides > 0, `the chat's own list was turned beside a menu (${besides})`);
      turned += 1; await show(x, view(x));
    }
  }

  /* ASKED: a large question comes while a line is half written. */
  const real = view(maya), pool = (v) => v.view.state.players, me = real.view.seat, other = pool(real).find((x) => x.playerId !== me).playerId;
  const creature = (cardId, owner) => ({cardId, name: "Goblin", owner, controller: owner, faceDown: false, tapped: false, damage: 0, counters: {}, types: ["Creature"], power: 1, toughness: 1, keywords: [], commander: false});
  const ask = (kind) => {
    const v = structuredClone(real), mine = Array.from({length: 9}, (_, i) => creature(82001 + i, me)), theirs = Array.from({length: 6}, (_, i) => creature(83001 + i, other));
    pool(v).find((x) => x.playerId === me).zones.Battlefield.cards.push(...mine); pool(v).find((x) => x.playerId === other).zones.Battlefield.cards.push(...theirs);
    v.view.waitingOn = v.view.seatId;
    if (kind === "attack") {v.view.state.activePlayer = me; v.view.state.phase = "COMBAT_DECLARE_ATTACKERS";
      v.view.decision = {id: "declare-attackers:9", kind: "declare-attackers", title: "Declare attackers", mode: "many", min: 0, max: 9, exclusiveBy: "cardId", options: mine.map((c, index) => ({index, label: `Goblin → Sam`, cardId: c.cardId, defenderId: other}))};
    } else {v.view.state.activePlayer = other; v.view.state.phase = "COMBAT_DECLARE_BLOCKERS"; v.view.state.combat = {attackingPlayerId: other, defenders: [me], attacks: theirs.map((c) => ({attacker: c.cardId, defender: me, blocked: false, blockers: []}))};
      const legal = mine.map((b) => ({blocker: b.cardId, attackers: theirs.map((a) => a.cardId)}));
      v.view.decision = {id: "declare-blockers:9:1", kind: "declare-blockers", title: "Declare blockers", mode: "many", min: 0, max: 9, legalBlocks: legal, options: legal.flatMap((l) => l.attackers.map((attackerId) => ({cardId: l.blocker, attackerId, label: `Block #${attackerId} with #${l.blocker}`}))).map((o, index) => ({index, ...o}))};}
    return v;
  };
  /* The question's own buttons that are in sight, and which of them something of the chat's lies over. */
  const buttons = () => maya.page.evaluate(() => {const pop = document.querySelector("#cm-board .cm-required-popup"), box = pop.getBoundingClientRect(), c = document.getElementById("cm-chat-panel").getBoundingClientRect();
    const all = [...pop.querySelectorAll("button")].map((b) => b.getBoundingClientRect()).filter((r) => r.width && r.left >= box.left && r.right <= box.right + 1 && r.top >= box.top && r.bottom <= box.bottom + 1);
    return {n: all.length, under: all.filter((r) => [r.left + 2, r.left + r.width / 2, r.right - 2].some((x) => document.elementFromPoint(x, r.top + r.height / 2)?.closest("#cm-chat-panel"))).length,
      apart: c.left >= box.right || c.right <= box.left || c.top >= box.bottom || c.bottom <= box.top, c: [c.left, c.top, c.width, c.height].map(Math.round), box: [box.left, box.top, box.right, box.bottom].map(Math.round)};});
  if (part("asked")) for (const [v, w, h] of [["full", 1440, 900], ["full", 1366, 640], ["focus", 1366, 640], ["focus", 390, 844]]) for (const kind of ["attack", "block"]) {
    const name = `${kind}, ${v} ${w}x${h}`; let bump = structuredClone(real); await show(maya, bump);
    await setView(maya, v, w, h); await openChat(maya); await press(maya, BOX); await maya.page.keyboard.type("half a line"); for (let i = 0; i < 4; i += 1) await maya.page.keyboard.press("ArrowLeft");
    await watchFocus(maya); await show(maya, ask(kind)); await maya.page.locator(kind === "attack" ? ".is-attacking" : ".is-blocking").first().waitFor({timeout: 5000});
    const b = await buttons();
    ok(b.n >= 2 && b.under === 0 && b.apart, `${name}: the chat lies over none of the question's buttons (${JSON.stringify(b)})`);
    const before = [await game(maya), acts(maya)]; await maya.page.keyboard.type("1 ");
    eq([await at(maya), await strayed(maya), await game(maya), acts(maya)], [[true, "half a 1 line"], [], ...before], `${name}: the line goes on at its caret, and no key is the question's`);
    const place = await maya.page.evaluate((q) => {const r = document.querySelector(q).getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.matches(q) && r.width > 80;}, BOX);
    ok(place, `${name}: and the line can be seen`);
    ok(await maya.page.evaluate(() => {const l = document.querySelector("#cm-chat-panel [data-part=list]"); return !l.clientHeight || l.scrollHeight - l.scrollTop - l.clientHeight < 40;}), `${name}: what messages still fit are the newest`);
    bump = structuredClone(real); await show(maya, bump);
    ok(await maya.page.evaluate(() => {const l = document.querySelector("#cm-chat-panel [data-part=list]"); return l.clientHeight > 100 && l.scrollHeight - l.scrollTop - l.clientHeight < 40;}), `${name}: the question gone, the messages are back, at the newest`);
    await maya.page.keyboard.press("Control+A"); await maya.page.keyboard.press("Backspace"); await press(maya, "#cm-chat-panel [data-chat-act=close]");
  }

  /* THE DRAWER'S CHAT, which the board draws again with itself. */
  if (part("send")) {
  await setView(maya, "focus", 1440, 900); await press(maya, "#cm-board .cm-stage-right");
  await maya.page.locator("#cm-board .cm-module-body .cm-chat-input").first().waitFor({timeout: 5000}).catch(() => {});
  await maya.page.evaluate(() => document.querySelector("#cm-board .cm-module-body .cm-chat-form").scrollIntoView({block: "center"})); await maya.page.waitForTimeout(300);   /* a person turns the drawer to it */
  if (await maya.page.locator("#cm-board .cm-module-body .cm-chat-input").count()) await sendByPointer(maya, "drawer", {box: "#cm-board .cm-module-body .cm-chat-input", send: "#cm-board .cm-module-body .cm-chat-form button", list: "#cm-board .cm-module-body"});
  else ok(false, "the drawer has its Chat");
  }
  eq([maya.errors.filter((x) => !/localStorage/.test(x)), sam.errors.filter((x) => !/localStorage/.test(x))], [[], []], "no page error");
  console.log(`table-chat-steady: ${count()} checks passed — Send by the pointer keeps the caret everywhere, a slow line is seen and never lost or joined, every card is in reach beside the chat, and no question's button is covered.`);
} finally {await p.close();}
