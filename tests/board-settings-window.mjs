/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.

   ROB'S TWO PLAY NOTES OF OCT 25, 2026 (crankmagic-board.js, crankmagic-stage.css).

     1. Camera ▾ closes on a press anywhere outside it -- the board, the table, the header -- and stays open for a
        press inside it.
     2. Settings (⚙ in the header, ROB-724; Table ▾ › Play settings before it) is the app's own window: ✕ at its top right, its
        buttons at its bottom right, sized to the browser at every size and again when the window changes size. Save keeps
        what is set; Cancel, ✕ and Escape put back what was set when it opened, the sound, the mat and the land included.
     3. Its sections run down the left -- Gameplay, Video and Audio among them -- and the chosen one uses the window's whole
        width and fits it without scrolling on a desktop; on a phone they are the window's first screen.
     4. Callouts' Try plays one over the table with the window out of the way, and the next press only brings the window back.
     5. Restore Play defaults, at the table, takes the choice not yet saved with it.

   GEOMETRY_REQUIRED=1 refuses a missing browser.
     node tests/board-settings-window.mjs
*/
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, boardSettings, saveSettings, closeSettings, placeModules, ROOT} from "./uat/browser-runner.mjs";

const {browser, base, stub, close} = await openBrowser({name: "board-settings-window", flag: "GEOMETRY_REQUIRED"});
const views = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views, sample = views[13];
const opening = {...views[0], matchId: sample.matchId};
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const TABLE = "settings01";
const table = {tableId: TABLE, phase: "playing", matchId: sample.matchId, away: [], blockers: [], youAreHost: true, rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true, ready: true, mat: "felt"}))};

let checks = 0;
const ok = (c, m) => {assert.ok(c, m); checks += 1;};
const eq = (a, b, m) => {assert.deepEqual(a, b, m); checks += 1;};

async function board(mode, {width = 1440, height = 900, phone = false, view: shown = sample} = {}) {
  const context = await browser.newContext({viewport: {width, height}, reducedMotion: "reduce", serviceWorkers: "block", ...(phone ? {isMobile: true, hasTouch: true, deviceScaleFactor: 2} : {})});
  await context.addInitScript((m) => {localStorage.setItem("cm-board-view", m); localStorage.setItem("crankmagic-audio-muted", "true");}, mode);
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
  await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "rob@example.com"}}));
  await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
  /* The table keeps the mat it is sent, as the real one does: the board asks for the table every few seconds, and one that forgot
     put the old mat back whenever that answer came before the check. */
  let kept = table;
  await page.route(`${base}/api/tables**`, (r) => {
    if (r.request().method() === "POST" && /\/mat$/.test(r.request().url())) kept = {...table, seats: table.seats.map((x) => x.you ? {...x, mat: r.request().postDataJSON().mat} : x)};
    return r.fulfill({json: {table: kept, now: Date.now()}});
  });
  await page.routeWebSocket(new RegExp(`/api/tables/${TABLE}/connect$`), (ws) => ws.send(JSON.stringify({type: "view", view: shown})));
  await page.goto(`${base}/index.html#table?id=${TABLE}`);
  await page.locator("#cm-board [data-action=board-profile]").first().waitFor({timeout: 20000});
  await page.waitForTimeout(300);
  return {page, context, errors};
}
const cameraOpen = (page) => page.locator("#cm-board .cm-stage-camera>div").count();
const settingsOpen = (page) => page.evaluate(() => !!document.querySelector("#cm-dialog.cm-set-dialog[open]"));
const SECTIONS = ["gameplay", "video", "audio"];
/* Where the window and its parts are, against the browser's own size. */
const layout = (page) => page.evaluate(() => {
  const r = (el) => {const b = el.getBoundingClientRect(); return {l: b.left, t: b.top, r: b.right, b: b.bottom};};
  const d = document.getElementById("cm-dialog"), body = d.querySelector(".cm-tabbed-panels");
  const buttons = [...d.querySelectorAll(".cm-set-foot .v-button")];
  return {vw: innerWidth, vh: innerHeight, dialog: r(d), close: r(d.querySelector(".cm-dialog-close")), foot: buttons.map((el) => ({text: el.textContent.trim(), ...r(el)})),
    body: r(body), pageScroll: document.documentElement.scrollWidth > innerWidth + 1,
    tabs: [...d.querySelectorAll(".cm-tabbed-nav [role=tab]")].map((el) => ({tab: el.dataset.tab, selected: el.getAttribute("aria-selected"), ...r(el)})),
    panel: (() => {const p = d.querySelector(".cm-tabbed-panel:not([hidden])"), box = d.querySelector(".cm-tabbed-panels");
      return {tab: p?.dataset.tabPanel, ...r(box), scrolls: box.scrollHeight > box.clientHeight + 1, shown: d.querySelectorAll(".cm-tabbed-panel:not([hidden])").length};})()};
});

try {
  /* ---- 1. Camera ▾ closes on a press outside it ---- */
  for (const mode of ["focus", "full"]) {
    const {page, context, errors} = await board(mode);
    await page.locator("#cm-board [data-action=board-camera]").click();
    eq(await cameraOpen(page), 1, `${mode}: Camera ▾ opens`);
    await page.locator("#cm-board .cm-stage-camera>div input[type=range]").first().click();
    eq(await cameraOpen(page), 1, `${mode}: a press inside Camera keeps it open`);
    const spot = await page.evaluate(() => {
      const el = document.querySelector("#cm-board .cm-board-turn") || document.querySelector("#cm-board .cm-stage-top");
      const b = el.getBoundingClientRect(); return {x: b.left + 4, y: b.top + b.height / 2};
    });
    await page.mouse.click(spot.x, spot.y);
    await page.waitForTimeout(150);
    eq(await cameraOpen(page), 0, `${mode}: a press on the board outside Camera closes it`);
    eq(await page.locator("#cm-board [data-action=board-camera]").getAttribute("aria-expanded"), "false", `${mode}: and its button says it is closed`);
    await page.locator("#cm-board [data-action=board-camera]").click();
    eq(await cameraOpen(page), 1, `${mode}: it opens again after`);
    const far = await page.evaluate(() => {
      const el = document.querySelector("#cm-board .cm-stage-canvas, #cm-board .cm-stage-region, #cm-board .cm-mat") || document.getElementById("cm-board");
      const b = el.getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2};
    });
    await page.mouse.click(far.x, far.y);
    await page.waitForTimeout(150);
    eq(await cameraOpen(page), 0, `${mode}: a press on the table closes it too`);
    eq(errors, [], `${mode}: no page error (${errors.join(" | ")})`);
    await context.close();
  }

  /* ---- 2 and 3. Settings is the app's window, sized to the browser ---- */
  for (const [width, height] of [[1440, 900], [1024, 560]]) {
    const at = `${width}x${height}`;
    const {page, context, errors} = await board("focus", {width, height});
    await page.locator("#cm-board [data-action=board-camera]").click();
    await page.locator("#cm-board [data-action=board-settings]").click();
    ok(await settingsOpen(page), `${at}: ⚙ opens Settings`);
    eq(await page.locator("#cm-dialog [role=tab][aria-selected=true]").getAttribute("data-tab"), "gameplay", `${at}: on Gameplay`);
    eq(await cameraOpen(page), 0, `${at}: Camera closes behind the settings window`);
    const L = await layout(page);
    ok(L.dialog.l >= 0 && L.dialog.t >= 0 && L.dialog.r <= L.vw && L.dialog.b <= L.vh, `${at}: the window fits the browser (${JSON.stringify(L.dialog)})`);
    ok(!L.pageScroll, `${at}: no sideways scroll`);
    ok(L.close.r >= L.dialog.r - 40 && L.close.t <= L.dialog.t + 40, `${at}: ✕ at its top right (${JSON.stringify(L.close)})`);
    eq(L.foot.map((f) => f.text), ["Close"], `${at}: with nothing changed its foot has Close alone`);
    await page.locator("#cm-set-hold").click();
    const C = await layout(page);
    eq(C.foot.map((f) => f.text), ["Cancel", "Save"], `${at}: a choice made, Cancel and Save, Save last`);
    ok(C.foot.every((f) => f.b <= C.dialog.b && f.b >= C.dialog.b - 60 && f.b <= C.vh) && C.foot[1].r >= C.dialog.r - 40, `${at}: at its bottom right, in view (${JSON.stringify(C.foot)})`);
    await page.locator("#cm-set-hold").click();
    ok(SECTIONS.every((id) => L.tabs.some((t) => t.tab === id)) && L.tabs.every((t, i) => !i || (t.t > L.tabs[i - 1].t && Math.abs(t.l - L.tabs[0].l) < 2)) && L.tabs[0].l < L.panel.l, `${at}: the sections stacked down the left, beside the one shown (${JSON.stringify(L.tabs.map((t) => [t.tab, t.l, t.t]))})`);
    for (const id of SECTIONS) {
      await boardSettings(page, id);
      const P = (await layout(page)).panel;
      eq([P.tab, P.shown], [id, 1], `${at}: ${id} shows its own section and only that`);
      ok(P.r >= L.dialog.r - 40, `${at}: ${id} reaches the window's right side, not leaving it empty (${P.r} of ${L.dialog.r})`);
      if (height > 700) ok(!P.scrolls, `${at}: ${id} fits the window without scrolling`);
    }
    /* the last control is reachable */
    await boardSettings(page, "gameplay");
    await page.locator("#cm-set-confirmations").scrollIntoViewIfNeeded();
    const last = await page.evaluate(() => {
      const el = document.querySelector("#cm-set-confirmations"), b = el.getBoundingClientRect();
      return {inView: b.top >= 0 && b.bottom <= innerHeight, hit: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest("#cm-set-confirmations") === el};
    });
    ok(last.inView && last.hit, `${at}: the last row (Confirmations) is in view and can be pressed (${JSON.stringify(last)})`);
    /* the keyboard moves between the sections */
    const shownNow = () => page.evaluate(() => [document.activeElement?.dataset.tab, document.querySelector("#cm-dialog .cm-tabbed-panel:not([hidden])")?.dataset.tabPanel]);
    await page.locator("#cm-dialog [role=tab][data-tab=gameplay]").focus();
    await page.keyboard.press("ArrowDown");
    eq(await shownNow(), ["video", "video"], `${at}: the down arrow goes to Video and shows it`);
    await page.keyboard.press("Home");
    eq(await shownNow(), [L.tabs[0].tab, L.tabs[0].tab], `${at}: Home goes to the first section`);
    /* reactive: the browser grows smaller with the window open */
    await page.setViewportSize({width: Math.max(360, Math.round(width * 0.7)), height: Math.max(480, Math.round(height * 0.7))});
    await page.waitForTimeout(150);
    const S = await layout(page);
    ok(S.dialog.r <= S.vw && S.dialog.b <= S.vh && S.foot.every((f) => f.b <= S.vh && f.r <= S.vw), `${at}: made smaller while open, the window and its foot still fit (${S.vw}x${S.vh})`);
    eq(errors, [], `${at}: no page error (${errors.join(" | ")})`);
    await context.close();
  }
  /* every phone width: nothing in the header lies over anything else, so a tap anywhere on a button is that button's. A real
     phone's Table ▾ covered part of the account button, which holds Settings (found on staging, Dec 28, 2026). */
  {
    const {page, context, errors} = await board("focus", {width: 390, height: 844, phone: true});
    for (const width of [320, 344, 360, 375, 390, 393, 412, 430]) {
      await page.setViewportSize({width, height: 844});
      await page.waitForTimeout(250);
      const head = await page.evaluate(() => {
        const buttons = [...document.querySelectorAll("#cm-board .cm-phone-rail button, #cm-board [data-action=board-table-menu], #cm-board [data-action=board-camera]")].filter((el) => el.getClientRects().length);
        return buttons.map((el) => {
          const r = el.getBoundingClientRect(); let mine = 0;
          for (let i = 0; i < 40; i += 1) if (el.contains(document.elementFromPoint(r.left + r.width * (i + 0.5) / 40, r.top + r.height / 2))) mine += 1;
          return {is: el.dataset.action, l: Math.round(r.left), r: Math.round(r.right), taps: mine / 40};
        });
      });
      for (const need of ["board-show-hand", "board-history", "board-coach", "board-profile", "board-table-menu", "board-camera"])
        ok(head.some((b) => b.is === need), `${width} wide: the phone's header has ${need}`);
      const short = head.filter((b) => b.taps < 1 || b.l < 0 || b.r > width);
      eq(short, [], `${width} wide: every header button takes a tap across its whole width (${JSON.stringify(head)})`);
    }
    eq(errors, [], `phone header: no page error (${errors.join(" | ")})`);
    await context.close();
  }
  /* Table ▾ opened over a decision that is waiting: every one of its buttons is on top, before and after End game asks again. */
  {
    const {page, context, errors} = await board("focus", {width: 390, height: 844, phone: true, view: opening});
    await page.locator("#cm-board .cm-required-popup:not([hidden])").waitFor();
    const under = () => page.evaluate(() => [...document.querySelectorAll("#cm-table-menu button")].filter((el) => {
      const r = el.getBoundingClientRect();
      return ![0.1, 0.5, 0.9].every((f) => el.contains(document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2)));
    }).map((el) => el.textContent.trim()));
    await page.locator("#cm-board [data-action=board-table-menu]").tap();
    await page.locator("#cm-table-menu").waitFor();
    const meets = await page.evaluate(() => document.querySelector("#cm-table-menu").getBoundingClientRect().bottom > document.querySelector("#cm-board .cm-required-popup").getBoundingClientRect().top);
    ok(meets, "phone: the open Table menu and the waiting decision do share part of the screen, so this check means something");
    eq(await under(), [], "phone: no Table menu button is under the decision waiting on you");
    await page.locator("#cm-table-menu [data-action=board-end]").tap();
    await page.locator("#cm-table-menu [data-action=board-end][data-confirm='1']").waitFor();
    eq(await under(), [], "phone: nor once End game has asked a second time");
    await page.locator("#cm-table-menu [data-action=board-end-cancel]").tap();
    eq(errors, [], `phone Table menu: no page error (${errors.join(" | ")})`);
    await context.close();
  }
  /* a phone: the header has no room for ⚙, so Settings is in the account menu, and its sections are the first screen */
  {
    const {page, context, errors} = await board("focus", {width: 390, height: 700});
    eq(await page.locator("#cm-board [data-action=board-settings]").count(), 0, "390x700: no ⚙ in the phone's header");
    const top = await page.evaluate(() => {const r = (s) => {const b = document.querySelector(`#cm-board ${s}`).getBoundingClientRect(); return [b.left, b.right];}; return {avatar: r("[data-action=board-profile]"), table: r("[data-action=board-table-menu]")};});
    ok(top.avatar[1] <= top.table[0] + 1, `390x700: and the account button is clear of Table (${JSON.stringify(top)})`);
    await page.locator("#cm-board [data-action=board-profile]").first().click();
    await page.locator("#cm-user-menu [data-action=open-settings]").click();
    ok(await settingsOpen(page), "390x700: Settings opens from the account menu, over the game");
    for (const id of SECTIONS) {
      await page.locator(`#cm-dialog [role=tab][data-tab=${id}]`).click();
      const L = await layout(page);
      eq([L.panel.tab, L.panel.shown], [id, 1], `390x700: ${id} is a screen of its own`);
      ok(L.dialog.r <= L.vw && L.dialog.b <= L.vh && !L.pageScroll && L.foot.every((f) => f.b <= L.vh && f.r <= L.vw), `390x700: ${id} fits, its foot in view`);
      await page.locator("#cm-dialog [data-action=settings-list]").click();
    }
    await closeSettings(page);
    ok(await page.locator("#cm-board").count() === 1, "390x700: closed, the game is there");
    eq(errors, [], `390x700: no page error (${errors.join(" | ")})`);
    await context.close();
  }

  /* ---- Save keeps; Cancel, ✕ and Escape put back ---- */
  {
    const {page, context, errors} = await board("focus");
    const kept = () => page.evaluate(() => ["cm-board-hold", "cm-mat", "cm-stage-background", "crankmagic-audio-sfx"].map((k) => localStorage.getItem(k)));
    const mat = () => page.evaluate(() => document.querySelector("#cm-board .cm-mat.is-you").dataset.mat);
    const posted = []; page.on("request", (r) => {if (r.method() === "POST" && /\/mat$/.test(r.url())) posted.push(r.postDataJSON());});
    const before = await kept();
    for (const [how, leave] of [["Cancel", (p) => p.locator("#cm-dialog .cm-set-foot").getByRole("button", {name: "Cancel", exact: true}).click()],
      ["✕", (p) => p.locator("#cm-dialog .cm-dialog-close").click()], ["Escape", (p) => p.keyboard.press("Escape")]]) {
      await boardSettings(page);
      await page.locator("#cm-set-hold").click();
      await page.locator("#cm-set-mat").selectOption("sea");
      eq(await mat(), "sea", `${how}: the mat chosen is seen on the board at once`);
      await boardSettings(page, "video"); await page.locator("#cm-set-background").selectOption("island-land");
      await boardSettings(page, "audio"); await page.locator("#cm-set-sfx").fill("30");
      eq(await kept(), before, `${how}: and nothing is kept while it is being tried`);
      await leave(page);
      await page.waitForTimeout(150);
      ok(!(await settingsOpen(page)), `${how} closes the window`);
      eq([await kept(), await mat(), posted.length], [before, "felt", 0], `${how} puts the mat back, keeps nothing and tells the table nothing`);
      await boardSettings(page, "audio");
      eq(await page.locator("#cm-set-sfx").inputValue(), "50", `${how}: the Effects volume is as it was`);
      await boardSettings(page);
      eq(await page.locator("#cm-set-hold").getAttribute("aria-checked"), "false", `${how}: and so is Hold priority after I cast`);
      await closeSettings(page);
    }
    await boardSettings(page);
    await page.locator("#cm-set-hold").click();
    await page.locator("#cm-set-mat").selectOption("sea");
    await boardSettings(page, "video"); await page.locator("#cm-set-background").selectOption("island-land");
    await boardSettings(page, "audio"); await page.locator("#cm-set-sfx").fill("30");
    await saveSettings(page);
    await page.waitForFunction(() => localStorage.getItem("cm-mat") === "sea", null, {timeout: 5000});
    eq(await kept(), ["on", "sea", "island-land", "0.3"], "Save keeps all four, from three sections at once");
    eq([await mat(), posted], ["sea", [{mat: "sea"}]], "the mat stays on the board, and the table is told once, so everyone sees it");
    eq(await page.evaluate(() => document.activeElement?.dataset?.action), "board-settings", "closed, the focus goes back to ⚙");
    await boardSettings(page);
    eq([await page.locator("#cm-set-hold").getAttribute("aria-checked"), await page.locator("#cm-set-mat").inputValue()], ["true", "sea"], "opened again, it shows what was saved");

    /* ---- 4. Try ---- */
    await page.locator("#cm-set-callouts").fill("0");
    await page.locator("[data-action=board-callout-demo]").click();
    eq([await page.locator("#cm-dialog.is-peeking").count(), await page.locator(".cm-callout").count()], [0, 0], "with the callouts off there is nothing to try: the window stays and says so");
    ok(/Callouts are off/.test(await page.locator("#cm-notice").innerText()), "in words");
    await page.locator("#cm-set-callouts").fill("100");
    await page.locator("[data-action=board-callout-demo]").click();
    await page.locator(".cm-callout").waitFor({timeout: 3000});
    eq([await page.locator("#cm-dialog.is-peeking").count(), await page.locator(".cm-callout").evaluate((el) => el.style.getPropertyValue("--level"))], [1, "1"], "Try plays one callout as loud as the slider stands, before it is saved, with the window out of the way");
    const saveAt = await page.locator("#cm-dialog [data-action=settings-save]").boundingBox();
    await page.mouse.click(saveAt.x + 5, saveAt.y + 5);
    await page.waitForTimeout(400);   /* a Save would have closed the window by now */
    ok(await settingsOpen(page) && await page.locator("#cm-dialog.is-peeking").count() === 0 && await page.locator("#cm-dialog [data-action=settings-save]").count() === 1, "a press while it plays brings the window back and does nothing else: it lands on no button you cannot see");
    await closeSettings(page);

    /* ---- 5. Restore Play defaults, from the table ---- */
    await boardSettings(page);
    await page.locator("#cm-set-skip-empty").click();
    await page.locator("[data-action=restore-play-defaults]").click();
    await page.getByRole("button", {name: "Restore defaults", exact: true}).click();
    await page.waitForFunction(() => document.querySelector("#cm-set-hold")?.getAttribute("aria-checked") === "false", null, {timeout: 10000});
    eq([await page.locator("#cm-set-skip-empty").getAttribute("aria-checked"), await page.locator("#cm-dialog .cm-set-foot .v-button").allTextContents()], ["true", ["Close"]], "Restore Play defaults takes the choice not yet saved with it");
    eq((await kept()).slice(0, 1).concat((await kept()).slice(2)), [null, null, null], "and the device keeps none of them");
    await closeSettings(page);

    /* ---- the drawers' modules ---- */
    await boardSettings(page, "gameplay", "modules");
    const actionsRow = page.locator("#cm-dialog .cm-set-row[data-row=module-actions]");
    eq(await actionsRow.locator("button, input").count(), 0, "fixed Actions location is honest text rather than unexplained disabled choices");
    ok((await actionsRow.textContent()).includes("Always in the left drawer"), "fixed Actions row explains why the decision stays available");
    ok(!/Drag its handle/.test(await page.locator("#cm-dialog .cm-set-nested").textContent()), "drawer settings promise only the real arrow controls");
    await closeSettings(page);
    await placeModules(page, {history: "none"});
    eq(await page.locator(".cm-stage-module[data-module=history]").count(), 0, "Hidden removes the optional History module");
    eq(await page.locator(".cm-stage-module[data-module=actions]").count(), 1, "saving preserves the fixed Actions module");
    await placeModules(page, {resources: "left", chat: "left"});
    eq(await page.evaluate(() => ["resources", "chat"].map((id) => document.querySelector(`.cm-stage-module[data-module=${id}]`)?.closest("[data-module-side]")?.dataset.moduleSide)), ["left", "left"], "two modules moved in one Save both move");
    const stackToggle = page.locator("[data-action=board-stage-side][aria-controls=cm-stack-drawer]");
    if (await stackToggle.getAttribute("aria-expanded") !== "true") await stackToggle.click();
    /* Chat joined Stack and Coach as a default module of the right drawer (2026-10-28), so Coach is no longer second: the arrow's guarantee is that it moves
       Coach exactly one place up and leaves the others in their order. */
    const order = () => page.evaluate(() => [...document.querySelectorAll(".cm-stage-modules[data-module-side=right]>.cm-stage-module")].map((m) => m.dataset.module));
    const was = await order(), at = was.indexOf("coach");
    ok(at > 0, `Coach is below another module to begin with (${was})`);
    await page.locator('[data-action=board-module-move][data-module=coach][data-by="-1"]').click();
    await page.waitForFunction((i) => document.querySelector(`.cm-stage-modules[data-module-side=right]>.cm-stage-module:nth-child(${i})`)?.dataset.module === "coach", at);
    const now = await order(), expected = [...was]; expected.splice(at, 1); expected.splice(at - 1, 0, "coach");
    eq(now, expected, "real drawer arrow moves the saved module one place up and keeps the rest in order");
    await page.locator("[data-action=board-modules-choose]").first().click();
    ok(await page.locator("#cm-dialog .cm-set-row[data-row=module-history]").count() === 1, "Choose modules…, in a drawer being arranged, opens Settings on this pane");
    await closeSettings(page);
    eq(errors, [], `no page error (${errors.join(" | ")})`);
    await context.close();
  }
} finally {
  await close();
}
console.log(`board-settings-window: ${checks} checks passed -- Camera closes on a press outside it in Focus and 3D; ⚙ opens the one Settings window over the game at three sizes; what is tried is seen, Save keeps it, Cancel, ✕ and Escape put it back.`);
