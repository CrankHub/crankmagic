/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */
/* CHAT BETWEEN CONNECTED PEOPLE, IN THE LOBBY AND AT THE TABLE (docs/ui-lane/lounge-contract.md §5; Rob, 2026-12-29: "we need to get the chat
 * function working in the lobby and in the game", and "it shows their name and then the word typing ... animated in its fill").
 * Two people, each in their own browser (one a phone), over the real front door and table object, with real presses and keys:
 *   lobby  each reads the other at once; the typing line and its three dots; plain text; a caret kept through the lobby's redraw; unread; removal.
 *   start  the lobby's chat goes on into the game, and so does a line half written, with its caret.
 *   table  the Chat tab under real pointers in Focus and 3D at 1440, 1366 and on a phone; a question open: no key of the chat reaches it, no redraw
 *          takes the caret, and the panel never lies over it; unread kept through a reload.
 * Run: node tests/table-chat-live.mjs [lobby|table] (both when unsaid) */
import {people} from "./helpers/table-people.mjs";
import {MAYA, SAM, ok, eq, count} from "./helpers/lounge-harness.mjs";

const p = await people({name: "table-chat-live"}), only = process.argv[2];
const guests = [{name: "Sam", email: SAM}];
const box = (x) => x.page.locator("#cm-chat-panel [data-part=input]"), list = (x) => x.page.locator("#cm-chat-panel [data-part=list]"), typing = (x) => x.page.locator("#cm-chat-panel [data-part=typing]");
const reads = (x, text) => x.page.waitForFunction((t) => document.querySelector("#cm-chat-panel [data-part=list]")?.textContent.includes(t), text, {timeout: 10000});
const typingSays = (x, words, timeout = 9000) => x.page.waitForFunction((t) => (document.querySelector("#cm-chat-panel [data-part=typing]")?.textContent ?? "") === t, words, {timeout});
const now = (x) => x.page.evaluate(() => {const el = document.activeElement; return {box: el?.matches?.("#cm-chat-panel [data-part=input]") === true, value: el?.value, caret: el?.selectionStart};});
/* A press where the thing is, never one that scrolls it into reach first: the middle of it must be it. */
const press = async (x, selector) => {
  const at = await x.page.evaluate((q) => {const el = document.querySelector(q), r = el?.getBoundingClientRect(); if (!r?.width) return null;
    const a = [r.x + r.width / 2, r.y + r.height / 2], hit = document.elementFromPoint(...a); return {a, hit: !!hit && (el === hit || el.contains(hit)), over: hit?.className};}, selector);
  ok(at?.hit, `${selector} is under the pointer (${JSON.stringify(at)})`);
  await x.page.mouse.click(...at.a);
};
const covers = (x) => x.page.evaluate(() => {const r = (q) => {const el = document.querySelector(q); return el && getComputedStyle(el).visibility !== "hidden" && !el.hidden ? el.getBoundingClientRect() : null;};
  const c = r("#cm-chat-panel"), a = r("#cm-board .cm-required-popup"); return !!(c?.width && a?.width && c.left < a.right && c.right > a.left && c.top < a.bottom && c.bottom > a.top);});

/* The Chat tab, measured as tests/board-r5-visual.mjs measures Actions and Stack: its word and its count inside it, apart from each other; and its
   words clear, as tests/board-tab-words-clear.mjs asks: with the word's own ink gone, one flat color is left where it stood. */
const colorsAt = async (x, clip) => x.page.evaluate(async (b64) => {
  const bits = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], {type: "image/png"})), c = new OffscreenCanvas(bits.width, bits.height).getContext("2d"); c.drawImage(bits, 0, 0);
  const d = c.getImageData(0, 0, bits.width, bits.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 4) seen.add(d.slice(i, i + 3).join()); return seen.size;
}, (await x.page.screenshot({clip})).toString("base64"));
const tabClear = async (x, at, unread) => {
  await x.page.mouse.move(700, 5);
  const m = await x.page.evaluate(() => {const q = (s) => document.querySelector(`#cm-board ${s}`), R = (el) => {if (!el) return null; const r = el.getBoundingClientRect(); return {l: r.left, r: r.right, t: r.top, b: r.bottom};};
    return {tab: R(q(".cm-stage-chat")), label: R(q(".cm-stage-chat .cm-tab-label")), count: R(q(".cm-stage-chat .cm-tab-count, .cm-stage-chat .cm-chat-count")), stack: R(q(".cm-stage-right")), word: q(".cm-stage-chat .cm-tab-label").innerText, n: q(".cm-stage-chat .cm-tab-count, .cm-stage-chat .cm-chat-count")?.textContent ?? null};});
  const inside = (a) => a.l >= m.tab.l - 1 && a.r <= m.tab.r + 1 && a.t >= m.tab.t - 1 && a.b <= m.tab.b + 1, apart = (a, b) => a.r <= b.l + .5 || b.r <= a.l + .5 || a.b <= b.t + .5 || b.b <= a.t + .5;
  eq([m.word, m.n], ["Chat", unread], `${at}: the tab says Chat, and its count`);
  ok(inside(m.label) && m.tab.r - m.tab.l <= 44, `${at}: the word is inside a narrow tab (${JSON.stringify(m)})`);
  if (unread) ok(inside(m.count) && apart(m.label, m.count), `${at}: the count is inside it, clear of the word (${JSON.stringify(m)})`);
  ok(apart(m.tab, m.stack), `${at}: the tab is clear of Stack's (${JSON.stringify(m)})`);
  const clip = {x: Math.ceil(m.label.l), y: Math.ceil(m.label.t), width: Math.floor(m.label.r - m.label.l) - 1, height: Math.floor(m.label.b - m.label.t) - 1};
  ok(clip.width > 8 && clip.height > 8 && await colorsAt(x, clip) > 1, `${at}: the picture of Chat holds the word`);
  /* Hidden by a rule of the page's, not on the word itself: the tab brought up to date in between (a line read, typing ended) would draw it again. */
  const rule = await x.page.addStyleTag({content: "#matrix-v2 #cm-board .cm-stage-chat .cm-tab-label{color:transparent!important;transition:none!important}"});
  eq(await colorsAt(x, clip), 1, `${at}: nothing but Chat is drawn where Chat stands`); await rule.evaluate((el) => el.remove());
};

async function inLobby() {
  const id = await p.lobby(MAYA, guests);
  const [maya, sam] = await Promise.all([p.person(MAYA), p.person(SAM, {width: 390, height: 844, touch: true})]);
  await Promise.all([maya.open(id), sam.open(id)]);
  await box(maya).waitFor({timeout: 60000}); await sam.page.locator(".cm-chat-tab").waitFor({timeout: 60000});
  ok(await sam.page.locator("#cm-chat-panel").isHidden(), "on a phone the lobby's chat starts as a tab, not over the seats");
  await press(sam, ".cm-chat-tab");
  await maya.page.waitForFunction(() => true);
  /* What one says, the other reads: and well inside the lobby's two-second read, so it came by the chat's own line. */
  await press(maya, "#cm-chat-panel [data-part=input]");
  await maya.page.keyboard.type("hello <b>Sam</b><img src=x onerror=window.__ran=1>"); await maya.page.keyboard.press("Enter");
  await reads(sam, "hello <b>Sam</b>");
  eq(await sam.page.evaluate(() => [document.querySelectorAll("#cm-chat-panel [data-part=list] :is(img,li b b,span b)").length, window.__ran ?? null]), [0, null], "what is written is text, never HTML");
  ok(/Maya/.test(await list(sam).locator("b").first().innerText()), "and says who wrote it");
  eq(await box(maya).inputValue(), "", "the box is empty once sent");
  /* Typing: the name, the words, and the dots, moving one after another. */
  p.w.clock.t += 5000;
  await press(sam, "#cm-chat-panel [data-part=input]"); await sam.page.keyboard.type("on my way");
  await typingSays(maya, "Sam is typing");
  const dots = await maya.page.evaluate(() => [...document.querySelectorAll("#cm-chat-panel .cm-chat-dots i")].map((i) => {const s = getComputedStyle(i); return [s.animationName, s.animationIterationCount, s.animationDelay];}));
  eq(dots, [["cm-chat-dot", "infinite", "0s"], ["cm-chat-dot", "infinite", "0.2s"], ["cm-chat-dot", "infinite", "0.4s"]], "three dots, each starting after the one before it");
  const fills = await maya.page.evaluate(async () => {const all = [...document.querySelectorAll("#cm-chat-panel .cm-chat-dots i")], seen = all.map(() => []);
    for (let n = 0; n < 24; n += 1) {all.forEach((i, k) => seen[k].push(Number(getComputedStyle(i).opacity))); await new Promise((r) => setTimeout(r, 60));} return seen.map((s) => Math.max(...s) - Math.min(...s));});
  ok(fills.every((d) => d > .4), `each dot dims out and comes back (${fills.map((d) => d.toFixed(2))})`);
  eq(await typing(sam).textContent(), "", "the one typing is not told so");
  await sam.page.keyboard.press("Enter"); await reads(maya, "on my way"); await typingSays(maya, "");
  p.w.clock.t += 5000; await sam.page.keyboard.type("x"); await typingSays(maya, "Sam is typing");
  await sam.page.keyboard.press("Backspace"); await typingSays(maya, "", 3500);   /* at once, not when a pause (4 s) or silence (6 s) would end it */
  ok(true, "typing ends when the line is sent, and when it is emptied");
  /* The lobby drawn again under a half-written line: the same box, the same caret. */
  await press(maya, "#cm-chat-panel [data-part=input]"); await maya.page.keyboard.type("half a thought"); for (let i = 0; i < 7; i += 1) await maya.page.keyboard.press("ArrowLeft");
  await maya.page.evaluate(() => {document.querySelector("#cm-chat-panel [data-part=input]").dataset.same = "1"; document.querySelector(".cm-lb").dataset.old = "1";});
  await p.api("POST", `/api/tables/${id}/mat`, SAM, {mat: "felt"}); await p.api("POST", `/api/tables/${id}/rules`, MAYA, {startingLife: 30});
  await maya.page.waitForFunction(() => !document.querySelector(".cm-lb").dataset.old, null, {timeout: 9000});
  eq([await now(maya), await maya.page.evaluate(() => document.activeElement.dataset.same)], [{box: true, value: "half a thought", caret: 7}, "1"], "the lobby redrawn leaves the line, the caret and the box alone");
  /* A key pressed elsewhere in the lobby is not the chat's: it reaches the page, and Escape there does not shut the chat. */
  const elsewhere = await maya.page.evaluate(() => {window.__keys = []; document.addEventListener("keydown", (e) => window.__keys.push(e.key)); document.querySelector(".cm-lb-leave").focus(); return !document.activeElement.closest("#cm-chat-panel");});
  await maya.page.keyboard.press("Escape");
  eq([elsewhere, await maya.page.evaluate(() => window.__keys), await maya.page.locator("#cm-chat-panel").isVisible()], [true, ["Escape"], true], "a key pressed in the lobby outside the chat is the lobby's");
  await press(maya, "#cm-chat-panel [data-part=input]"); await maya.page.keyboard.press("Home"); for (let i = 0; i < 7; i += 1) await maya.page.keyboard.press("ArrowRight");
  /* Shut: a count on the tab. */
  await press(maya, "#cm-chat-panel [data-chat-act=close]");
  await p.say(id, SAM, "still there?");
  await maya.page.waitForFunction(() => /^Open chat, 1 new message$/.test(document.querySelector(".cm-chat-tab").getAttribute("aria-label")), null, {timeout: 9000});
  eq(await maya.page.evaluate(() => [document.activeElement.className, document.getElementById("cm-chat-said").textContent]), ["cm-chat-tab", "Sam says: still there?"], "a line that arrives is counted and said, and takes no focus");
  await maya.page.keyboard.press("Enter");
  eq([await now(maya), await maya.page.locator(".cm-chat-count").count()], [{box: true, value: "half a thought", caret: 7}, 0], "the tab opens by the keyboard, with the line as it was left, and the count is gone");
  /* A refusal gives the line back and says why. */
  for (let i = 0; i < 4; i += 1) await p.api("POST", `/api/tables/${id}/chat`, MAYA, {text: `quick ${i}`});
  await maya.page.keyboard.press("Enter");
  await maya.page.locator("#cm-chat-panel [data-part=error]:not([hidden])").waitFor({timeout: 9000});
  eq([await box(maya).inputValue(), /^Not sent\. .*Wait a moment/.test(await maya.page.locator("#cm-chat-panel [data-part=error]").innerText())], ["half a thought", true], "a line the table refuses comes back to be sent again, with the reason");
  /* The line dropped: the chat goes on by itself. */
  await maya.sockets().at(-1).drop(); await p.say(id, SAM, "after the tunnel"); await reads(maya, "after the tunnel");
  ok(true, "a dropped connection misses nothing");
  eq([maya.errors.filter((x) => !/localStorage/.test(x)), sam.errors.filter((x) => !/localStorage/.test(x))], [[], []], "no page error");
  await Promise.all([maya.context.close(), sam.context.close()]);
}

async function atTable() {
  const id = await p.lobby(MAYA, guests);
  const [maya, sam] = await Promise.all([p.person(MAYA, {width: 1366, height: 640}), p.person(SAM, {width: 390, height: 844, touch: true})]);
  await Promise.all([maya.open(id), sam.open(id)]);
  await box(maya).waitFor({timeout: 60000}); await sam.page.locator(".cm-chat-tab").waitFor({timeout: 60000});
  await p.say(id, SAM, "said in the lobby");
  await press(maya, "#cm-chat-panel [data-part=input]"); await maya.page.keyboard.type("good luck"); for (let i = 0; i < 4; i += 1) await maya.page.keyboard.press("ArrowLeft");
  await p.begin(id, MAYA, guests);
  /* START: the first thing the game does is ask Maya about her hand, as she writes. */
  await maya.page.locator("#cm-board .cm-required-popup button").first().waitFor({timeout: 30000}); await sam.page.locator("#cm-board .cm-stage-chat").waitFor({timeout: 30000});
  eq(await now(maya), {box: true, value: "good luck", caret: 5}, "the game takes the page, and asks, and the line being written goes on with its caret");
  await reads(maya, "said in the lobby");
  eq(await covers(maya), false, "the chat does not lie over the question");
  /* No key of the chat's is the game's: Escape would cancel the question, Tab would jump into it, 1 to 9 hold a card. */
  const asked = () => maya.page.evaluate(() => [document.querySelector("#cm-board .cm-required-popup #cm-board-decision")?.dataset.choiceId ?? null, !!document.querySelector("#cm-board .cm-required-popup"), document.querySelectorAll("#cm-board .cm-hand-held").length]);
  const before = await asked(), sentBefore = maya.sockets().at(-1).sent.length;
  await maya.page.keyboard.press("End"); await maya.page.keyboard.type(" 1 2 3  all"); await maya.page.keyboard.press("Tab");
  eq(await maya.page.evaluate(() => document.activeElement.dataset.part), "send", "Tab goes to Send, not into the question");
  await maya.page.keyboard.press("Shift+Tab");
  p.w.clock.t += 4000; await p.serial(() => p.w.objects.get(id).broadcast(p.w.objects.get(id).wake("test"))); await p.say(id, SAM, "you too"); await reads(maya, "you too");
  eq(await maya.page.locator(".cm-stage-chat").getAttribute("aria-label"), "Close chat", "a line read as it comes is not counted as new");
  eq([(await now(maya)).box, await asked()], [true, before], "the board drawn again and a line arriving leave the caret in the box and the question open");
  await maya.page.keyboard.press("Enter"); await reads(maya, "good luck 1 2 3  all");
  eq([await asked(), maya.sockets().at(-1).sent.slice(sentBefore).filter((f) => !/"typing"/.test(f))], [before, []], "Enter sends the line, and nothing is sent to the game");
  await maya.page.keyboard.press("Escape");
  eq([await maya.page.locator("#cm-chat-panel").isHidden(), await asked(), await maya.page.evaluate(() => document.activeElement?.dataset.action)], [true, before, "board-chat"], "Escape closes the chat, back to its tab, and not the question");
  /* The phone: the sheet, its count, and the way in and out. */
  eq(await sam.page.locator(".cm-stage-chat").getAttribute("aria-label"), "Open chat, 1 new message", "on the phone the tab counts what was not read");
  await press(sam, "#cm-board .cm-stage-chat"); await reads(sam, "good luck 1 2 3  all"); await reads(sam, "said in the lobby");
  await press(sam, "#cm-chat-panel [data-part=input]"); p.w.clock.t += 5000; await sam.page.keyboard.type("hm");
  await press(sam, "#cm-chat-panel [data-part=send]"); await press(sam, "#cm-chat-panel [data-chat-act=close]");
  ok(await sam.page.locator("#cm-chat-panel").isHidden(), "the phone's sheet closes");
  /* Unread outlives a reload. */
  await p.say(id, SAM, "read me");
  await maya.page.waitForFunction(() => /2 new messages$/.test(document.querySelector(".cm-stage-chat")?.getAttribute("aria-label")), null, {timeout: 9000});
  await maya.page.reload(); await maya.page.locator("#cm-board .cm-stage-chat").waitFor({timeout: 60000});
  eq(await maya.page.locator(".cm-stage-chat").getAttribute("aria-label"), "Open chat, 2 new messages", "a reload keeps what was unread, and only that");
  for (const [width, height] of [[1280, 800], [1440, 900]]) {await maya.page.setViewportSize({width, height}); await maya.page.waitForTimeout(400); await tabClear(maya, `${width}x${height}, chat shut, unread`, "2");}
  /* Both views, both computer sizes. */
  for (const [view, width, height] of [["focus", 1440, 900], ["full", 1440, 900], ["full", 1366, 640]]) {
    await maya.page.setViewportSize({width, height}); await maya.page.evaluate((v) => globalThis.__cm.actions["board-view"]({dataset: {view: v}}), view);
    await maya.page.waitForFunction((v) => document.getElementById("cm-board").dataset.view === v, view); await maya.page.waitForTimeout(400);
    await press(maya, "#cm-board .cm-stage-chat"); await press(maya, "#cm-chat-panel [data-part=input]"); await tabClear(maya, `${view} at ${width}x${height}, chat open`, null);
    eq(await covers(maya), false, `${view} at ${width}x${height}: the chat opens clear of the question`);
    await press(maya, "#cm-board .cm-stage-right"); ok(await maya.page.locator("#cm-chat-panel").isHidden() && await maya.page.locator(".cm-stage-side.is-open .cm-module-stack, .cm-stage-side.is-open .cm-stage-module").first().isVisible(), `${view} at ${width}x${height}: Stack's tab takes the drawer back`);
    await press(maya, "#cm-board .cm-stage-right"); await tabClear(maya, `${view} at ${width}x${height}, chat shut`, null);
  }
  eq([maya.errors.filter((x) => !/localStorage/.test(x)), sam.errors.filter((x) => !/localStorage/.test(x))], [[], []], "no page error");
}
try {
  if (only !== "table") await inLobby();
  if (only !== "lobby") await atTable();
  console.log(`table-chat-live: ${count()} checks passed — two connected people in the lobby and at the table, on a computer and a phone: each line at once and as text, who is typing with its dots, the line and caret kept through redraws and the game's start, unread, and no key of the chat's reaching the game.`);
} finally {await p.close();}
