/* WHAT SETTINGS HOLDS, AND THE MENU IT SLIMMED (R3.3a; ROB-724, one window for every setting).
 *
 * In a real page with the committed library restored:
 *
 *   1. The Menu holds who you are, Settings, Help & glossary and Send feedback, and no setting.
 *   2. Settings has the approved tabs in order (docs/design/2026-12-27-unified-settings/), with everything that left the
 *      Menu and the old page; AI Coach (AI-6) opens on its defaults and Save keeps its choices with the preferences.
 *   3. The theme is chosen here, shown at once, kept by Save.
 *   4. Reduce motion stills transitions and the rail's animation, survives a reload, and turns off again. So does Play's
 *      Stop at every step of my turn (Rob, 2026-10-11), with the preferences the board tells the room (tests/table-board.mjs).
 *   5. Budgets (Rob, 2026-10-18): a deck with no budget of its own has none; the account's budget is set here,
 *      set against what the decks plan, and said again under the Decks page's tiles; empty is none.
 *   6. About names the card data's ages, and on a phone the window fits the screen.
 *
 * The window itself -- one home per setting, the save rule, the pane, the addresses -- is tests/settings-window.mjs.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {openBrowser, loadLiveState, openSettings, closeSettings, ROOT} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };

const {browser, base, stub, close} = await openBrowser({name: "settings-r3", flag: "GEOMETRY_REQUIRED"});
const openMenu = async (page) => { await page.getByRole("button", {name: "Menu", exact: true}).click(); await page.locator("#cm-user-menu:popover-open").waitFor(); };
const saveSettings = async (page) => { await page.locator("[data-action=settings-save]").click(); await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"), null, {timeout: 10000}); };
const dialogGone = (page) => page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"), null, {timeout: 10000});
const entries = (page) => page.$$eval("#cm-user-menu button, #cm-user-menu a", (els) => els.map((el) => el.textContent.replace(/^[^\p{L}]+/u, "").trim()));

try {
  const context = await browser.newContext({viewport: {width: 1400, height: 900}, serviceWorkers: "block"});
  const page = await context.newPage();
  if (stub) await stub(page);
  await loadLiveState(page, base);

  /* 1. The Menu, slimmed. */
  await openMenu(page);
  /* ROB-724: who you are, Settings, Help & glossary, Send feedback; no setting of its own (tests/account-menu-r4.mjs). */
  eq(await entries(page), ["Settings", "Help & glossary", "Send feedback"], "the Menu holds Settings, Help & glossary and Send feedback");
  for (const moved of ["Share CrankMagic by email", "Export as Excel", "Email the export…", "See every change…", "Undo last change", "Confirmations…", "Clear all data", "Reset comparison picks", "Publish your To Trade list"])
    ok(!(await entries(page)).includes(moved), `${moved} has left the Menu`);
  ok(!(await page.$("#cm-user-menu #cm-data-dates")), "and so have the card data ages");
  await page.keyboard.press("Escape");

  /* 2. Settings, with everything that left the Menu and the old page. */
  await openMenu(page);
  await page.locator("#cm-user-menu [data-action=open-settings]").click();
  const win = page.locator("#cm-dialog.cm-set-dialog[open]");
  await win.waitFor();
  eq(await win.locator("[role=tab]").evaluateAll((ts) => ts.map((t) => t.dataset.tab)), ["account", "appearance", "gameplay", "video", "audio", "ai-coach", "library-data", "about"], "Settings has the approved tabs, in order (Admin is the owner's alone)");
  /* AI COACH SETTINGS (AI-6): five controls, their defaults, saved with the preferences; the meter from the door. */
  await page.route(`${base}/api/ai-meter`, (r) => r.fulfill({json: {open: true, spentCents: 0.4, capCents: 25}}));
  const aiValues = () => page.evaluate(() => {const on = (id) => document.getElementById(`cm-set-ai-${id}`).getAttribute("aria-checked") === "true", pick = (id) => document.querySelector(`#cm-dialog [data-set=ai-${id}][aria-pressed=true]`).dataset.value; return {suggestUnowned: on("unowned"), preferOwned: on("owned"), inBracket: on("bracket"), length: pick("length"), coachSees: pick("sees")};});
  await openSettings(page, "ai-coach");
  eq(await aiValues(), {suggestUnowned: false, preferOwned: true, inBracket: true, length: "short", coachSees: "hand"}, "AI Coach opens on its defaults: no cards not owned, own first, inside the bracket, short, the Coach sees the hand");
  await page.waitForFunction(() => /0\.4¢ of your 25¢/.test(document.getElementById("cm-ai-meter")?.textContent || ""), null, {timeout: 10000});
  eq(await win.locator("a[href='privacy.html#ai-features']").count(), 1, "with the person's spending against their cap, and the privacy page's AI section");
  await page.locator("#cm-set-ai-unowned").click();
  await page.locator("#cm-set-ai-length-detailed").click();
  await page.locator("#cm-set-ai-sees-board").click();
  await saveSettings(page);
  eq(await page.evaluate(async () => {const r = await CrankRepository.open(); try {return (await r.getState()).preferences.aiCoach;} finally {r.close();}}),
    {suggestUnowned: true, preferOwned: true, inBracket: true, length: "detailed", coachSees: "board"}, "Save keeps them with the library's preferences, which sync with the account");
  await openSettings(page, "ai-coach");
  eq(await aiValues(), {suggestUnowned: true, preferOwned: true, inBracket: true, length: "detailed", coachSees: "board"}, "and the tab opens on them again");
  for (const [tab, actions] of [["library-data", ["backup", "restore", "export-excel", "share-export", "history", "undo", "app-refresh", "apply-writeups", "reset-all", "clear"]], ["about", ["menu-help", "send-feedback"]]]) {
    await openSettings(page, tab);
    const inside = await win.locator(`[data-tab-panel="${tab}"] [data-action]`).evaluateAll((bs) => bs.map((b) => b.dataset.action));
    for (const action of actions) ok(inside.includes(action), `Settings › ${tab} has ${action}`);
  }
  await openSettings(page, "account");
  ok(/Signing in is not offered on this copy/.test(await win.locator("[data-tab-panel=account]").innerText()), "without accounts, Account says so rather than offering a sign-in that cannot work");
  eq(await win.getByRole("button", {name: "Delete account…"}).count(), 0, "and there is no Delete account to offer");
  await closeSettings(page);
  await page.goto(`${base}/index.html#cards`);
  await page.locator("[data-action=band-more]").click();
  ok(await page.getByRole("button", {name: "Publish your To Trade list"}).isVisible(), "Publish your To Trade list is in the Library's More menu");
  await page.keyboard.press("Escape");

  await openSettings(page, "library-data");
  await win.locator("[data-action=clear]").click();
  ok(await page.locator('#cm-dialog form.cm-destructive').count() === 1, 'Clear all data has the same danger-fill confirmation as deletion');
  ok(await page.getByLabel('Type CLEAR to confirm').count() === 1, 'clearing still requires typed confirmation');
  await openSettings(page, "gameplay");
  await win.locator("#cm-set-confirmations").click();
  eq(await win.locator(".cm-set-pane [role=switch]").count(), 2, "the two steps that may be told not to ask are switches");
  eq(await win.locator(".cm-set-pane .cm-set-value").allTextContents(), ["Always", "Always", "Always"], "and the ones always asked say so, without fake switches");

  /* PLAY › OVERLAY (2026-10-12): the callouts' loudness is a slider, 60% until moved, saved with the Play preferences. */
  await openSettings(page, "gameplay");
  const overlay = win.locator("#cm-set-callouts");
  eq([await overlay.getAttribute("type"), await overlay.inputValue(), (await win.locator("#cm-set-callouts + output").innerText()).trim()], ["range", "60", "60%"], "Gameplay has the callouts slider, at 60% until moved");
  await overlay.fill("0");
  eq([await overlay.getAttribute("aria-valuetext"), (await win.locator("#cm-set-callouts + output").innerText()).trim()], ["Off", "Off"], "at the left it reads Off, to the eye and to a screen reader");
  await saveSettings(page);
  await openSettings(page, "gameplay");
  eq(await overlay.inputValue(), "0", "moved to the left it is off, and saved: Settings opened again shows it off");
  await overlay.fill("60");
  await saveSettings(page);

  /* 3. The theme (A1): a swatch card per skin, drawn in its own colors, wearing the mode chosen beside it. */
  await openSettings(page, "appearance");
  const cards = () => page.$$eval("#cm-dialog .cm-theme-card", (bs) => bs.map((b) => b.getAttribute("aria-label")));
  const grounds = () => page.$$eval("#cm-dialog .cm-theme-swatch", (ss) => ss.map((x) => getComputedStyle(x).backgroundColor));
  eq(await cards(), ["Sapphire & Obsidian", "Bronze & Basalt", "Chalk & Coal"], "Settings shows the three skins as swatch cards");
  const dark = await grounds();
  await page.locator("#cm-set-mode-light").click();
  await page.waitForFunction(() => document.getElementById("matrix-v2").dataset.theme === "light");
  const light = await grounds();
  eq(new Set([...dark, ...light]).size, 6, `each swatch is drawn in its own ground, in both modes (${[...dark, ...light].join(", ")})`);
  eq(await page.$eval("#cm-set-skin-sapphire-obsidian strong", (el) => [getComputedStyle(el).fontFamily.includes("Lato"), getComputedStyle(el).textTransform]), [true, "none"], "skin names use the shared Lato component type");
  eq(await page.$$eval("#cm-dialog :is([data-set=skin],[data-set=mode])[aria-pressed=true]", (bs) => bs.map((b) => b.dataset.value)), ["sapphire-obsidian", "light"], "Settings marks the chosen skin and mode");
  await page.locator("#cm-set-mode-dark").click();
  await page.waitForFunction(() => document.getElementById("matrix-v2").dataset.theme === "dark");

  /* 4. Reduce motion. */
  eq(await page.getByRole("switch", {name: "Reduce motion", exact: true, checked: false}).count(), 1, "the motion switch is a named switch, and off");
  const motion = () => page.evaluate(() => ({attr: document.documentElement.dataset.motion || null, reduced: globalThis.CrankMotion.reduced(),
    pressed: document.querySelector('#cm-set-motion').getAttribute("aria-checked"), aether: document.querySelector(".v-aether")?.dataset.motion,
    transition: document.querySelector("[data-motion-probe]") ? getComputedStyle(document.querySelector("[data-motion-probe]")).transitionDuration : "no probe after a reload"}));
  /* The probe is an element that really transitions before the switch; one that never did would read
     0s either way and prove nothing. */
  ok(await page.evaluate(() => { const el = [...document.querySelectorAll("#matrix-v2 *")].find((n) => getComputedStyle(n).transitionDuration.split(",").some((d) => parseFloat(d) > 0)); if (el) el.dataset.motionProbe = ""; return Boolean(el); }), "the page has an element that transitions, to measure");
  const before = await motion();
  ok(before.attr === null && !before.reduced && before.pressed === "false" && before.aether === "running" && before.transition.split(",").some((d) => parseFloat(d) > 0), `motion is on by default: ${JSON.stringify(before)}`);
  await page.getByRole("switch", {name: /Reduce motion/}).click();
  await page.waitForFunction(() => document.documentElement.dataset.motion === "reduce");
  const still = await motion();
  ok(still.reduced && still.pressed === "true" && still.aether === "still" && still.transition.split(",").every((d) => parseFloat(d) === 0),
    `Reduce motion stills the transitions and the rail's animation: ${JSON.stringify(still)}`);
  await saveSettings(page);
  await page.reload();
  await page.locator("#cm-main h1").first().waitFor({timeout: 60000});
  await openSettings(page, "appearance");
  await page.waitForFunction(() => document.documentElement.dataset.motion === "reduce", null, {timeout: 15000});
  ok((await motion()).pressed === "true", "it is saved: after a reload the page is still and the switch still pressed");
  await page.getByRole("switch", {name: /Reduce motion/}).click();
  await page.waitForFunction(() => !document.documentElement.dataset.motion);
  ok((await motion()).aether === "running", "and turning it off sets the rail moving again");
  await saveSettings(page);
  await openSettings(page, "gameplay");
  /* Play's Stop at every step of my turn: off by default, saved with the preferences, kept through a reload. */
  const steps = () => page.evaluate(async () => ({pressed: document.querySelector('#cm-set-step-by-step').getAttribute("aria-checked"),
    saved: await (async () => {const r = await CrankRepository.open(); try {return ((await r.getState()).preferences.play || {}).stepByStep ?? null;} finally {r.close();}})()}));
  eq(await steps(), {pressed: "false", saved: null}, "Stop at every step of my turn is off by default");
  ok(/never ends without you/.test(await win.locator("[data-tab-panel=gameplay]").innerText()), "and it says your turn never ends without you, either way");
  await page.getByRole("switch", {name: /Stop at every step of my turn/}).click();
  await page.waitForFunction(() => document.querySelector('#cm-set-step-by-step')?.getAttribute("aria-checked") === "true");
  eq(await steps(), {pressed: "true", saved: null}, "pressed, it is on in the window and not yet saved");
  await saveSettings(page); await openSettings(page, "gameplay");
  eq(await steps(), {pressed: "true", saved: true}, "Save keeps it with the preferences (play.stepByStep), which the board tells the room");
  await page.reload();
  await page.locator("#cm-main h1").first().waitFor({timeout: 60000});
  await openSettings(page, "gameplay");
  eq(await steps(), {pressed: "true", saved: true}, "and kept through a reload");
  await page.getByRole("switch", {name: /Stop at every step of my turn/}).click();
  await page.waitForFunction(() => document.querySelector('#cm-set-step-by-step')?.getAttribute("aria-checked") === "false");
  await saveSettings(page); await openSettings(page, "gameplay");
  eq(await steps(), {pressed: "false", saved: false}, "and off again");

  /* 5. Budgets (Rob, 2026-10-18; docs/budgets.md). A deck's budget is its own and inherits nothing; the account's is
     set here and set against what the decks plan to spend, and the Decks page under its tiles says the same. */
  const deck = "deck:live:D6";
  const budgetOnDeck = async () => {await page.goto(`${base}/index.html#decks?deck=${encodeURIComponent(deck)}`); await page.locator(".cm-bento").waitFor({timeout: 30000}); return (await page.locator("#cm-main .cm-bento-cost").innerText()).match(/No budget|Budget \$[\d,.]+/)?.[0];};
  eq(await budgetOnDeck(), "No budget", "a deck with no budget of its own has none: it takes neither the account's nor the pod's");
  const model = () => page.evaluate(async () => { const r = await CrankRepository.open(); try { const a = CrankCollection.budgets(await r.getState()); return {budget: a.budget, planned: a.planned, left: a.left, decks: a.decks.length}; } finally { r.close(); } });
  const money = (n) => "$" + n.toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
  await openSettings(page, "library-data");
  const atFirst = await model();
  ok(atFirst.budget === null && atFirst.planned > 0, `no account budget yet, and the decks plan ${money(atFirst.planned)}`);
  const perDeck = win.locator("#cm-set-budgets");
  ok((await perDeck.innerText()).includes(`${money(atFirst.planned)} planned`), "Per deck says what the decks plan");
  await perDeck.click();
  ok((await win.locator(".cm-set-pane").innerText()).includes(`Your decks plan ${money(atFirst.planned)} together`), "and so does its pane");
  eq(await win.locator(".cm-set-table tbody tr").count(), atFirst.decks, "which lists every live deck, with its budget, cost and what it counts at");
  await page.keyboard.press("Escape");
  const field = page.getByLabel("Account budget", {exact: true});
  await field.fill("1,000");
  await field.press("Enter");
  await dialogGone(page);
  const after = await model();
  eq([after.budget, after.left], [1000, Math.round((1000 - atFirst.planned) * 100) / 100], "Enter saves the account budget, and the model sets it against the decks");
  await openSettings(page, "library-data");
  eq(await field.inputValue(), "$1,000", "the field says it in US dollars");
  ok((await perDeck.innerText()).includes(`${money(Math.abs(after.left))} ${after.left < 0 ? "over" : "left"}`), "and Settings says what is left of it");
  eq(await budgetOnDeck(), "No budget", "the deck still has no budget: the account's is never inherited");
  await page.goto(`${base}/index.html#decks`);
  await page.locator(".cm-deck-grid").waitFor({timeout: 30000});
  const line = await page.locator(".cm-decks-budget").innerText();
  ok(line.includes(`of your $${(1000).toFixed(2)} account budget`) && line.includes(`$${atFirst.planned.toFixed(2)}`), `the Decks page says the same under its tiles: ${line}`);
  await openSettings(page, "library-data");
  await field.fill("-5");
  await win.locator("[data-action=settings-save]").click();
  ok(/above zero/.test(await win.locator(".cm-set-error").innerText()) && await field.evaluate((el) => el === document.activeElement), "a budget below zero is refused in the window, with a reason, and the field has the focus");
  eq((await model()).budget, 1000, "and nothing was saved");
  await field.fill("");
  await saveSettings(page);
  eq((await model()).budget, null, "an empty box is no account budget");

  /* 6. About, and a phone. */
  await openSettings(page, "about");
  await win.locator("#cm-data-dates p").first().waitFor();
  const about = await win.locator("[data-tab-panel=about]").innerText();
  ok(/Card catalog/.test(about) && /Prices/.test(about) && /Library revision \d+/.test(about), `About names the card data's ages and the library's revision: ${about.replace(/\s+/g, " ").slice(0, 160)}`);
  await context.close();

  /* Signed in: Settings › Account says who, offers Sync now, and Sign out beside it. The page is served
     from disk with accounts on, and the account API answered here, as in tests/shell-r3.mjs. */
  const signed = await browser.newContext({viewport: {width: 1400, height: 900}, serviceWorkers: "block"});
  const p = await signed.newPage();
  if (stub) await stub(p);
  const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"></head>');
  await p.route(`${base}/index.html*`, (route) => route.fulfill({contentType: "text/html; charset=utf-8", body: html}));
  await p.route(`${base}/api/me`, (route) => route.fulfill({json: {email: "reader@example.test"}}));
  await p.route(`${base}/api/library`, (route) => route.fulfill({json: {head: null}}));
  await p.goto(`${base}/index.html#settings?tab=account`);
  const who = p.locator("#cm-dialog .cm-set-group[aria-label='Signed in']");
  await who.getByText("reader@example.test", {exact: true}).waitFor({timeout: 30000});
  await who.getByRole("button", {name: "Sync now", exact: true}).waitFor();
  eq(await who.getByRole("button").allTextContents(), ["Sync now", "Sign out"], "signed in, Settings › Account says who, with Sync now and Sign out");

  /* R3.3b: Delete account, in the danger zone, only when signed in. */
  let sent = null, signedOut = false;
  await p.route(`${base}/api/account`, (route) => { sent = {method: route.request().method(), body: route.request().postDataJSON(), header: route.request().headers()["x-crankmagic"]}; return route.fulfill({json: {deleted: {email: "reader@example.test", versions: 3}}}); });
  await p.route(`${base}/cdn-cgi/access/logout`, (route) => { signedOut = true; return route.fulfill({contentType: "text/html", body: "<p>signed out</p>"}); });
  /* Opened after the account is already known (the everyday path), not only while it is being checked. */
  await closeSettings(p);
  await openSettings(p, "account");
  const dangerZone = p.locator("#cm-dialog .cm-set-group[aria-label='Danger zone']");
  ok(await dangerZone.getByRole("button", {name: "Delete account…"}).isVisible(), "signed in, the danger zone offers Delete account… when Settings is opened later too");
  await dangerZone.getByRole("button", {name: "Delete account…"}).click();
  const confirm = p.getByLabel("Type your address to confirm");
  await confirm.waitFor();
  ok(/every earlier one/.test(await p.locator("#cm-dialog").innerText()) && /stays/.test(await p.locator("#cm-dialog").innerText()), "the dialog says what goes (every version) and what stays (this device's library)");
  ok(await p.evaluate(() => { const b = document.querySelector("#cm-dialog form.cm-destructive [type=submit]"); if (!b) return false; const probe = document.createElement("span"); probe.style.color = "var(--st-remove)"; document.getElementById("matrix-v2").append(probe); const want = getComputedStyle(probe).color; probe.remove(); return getComputedStyle(b).backgroundColor === want; }), "and its Delete account button is red, as a delete should be");
  await confirm.fill("someone@else.test");
  await p.locator("#cm-dialog [type=submit]").click();
  await p.locator("#cm-dialog .cm-error:not([hidden])").waitFor();
  ok(/Type the address exactly/.test(await p.locator("#cm-dialog .cm-error").innerText()) && sent === null, "another address is refused in the page, and nothing is sent");
  await confirm.fill("Reader@Example.test");
  await p.locator("#cm-dialog [type=submit]").click();
  await p.waitForFunction(() => /Deleted your account and 3 saved versions/.test(document.getElementById("cm-notice").textContent));
  eq(sent, {method: "DELETE", body: {confirm: "Reader@Example.test"}, header: "sync"}, "the address, typed in any case, is sent to DELETE /api/account from the app");
  await p.waitForURL(/cdn-cgi\/access\/logout/, {timeout: 10000});
  ok(signedOut, "and the page signs out, so nothing uploads the library straight back");
  await signed.close();

  /* THE UNITED STATES, ALWAYS: a reader whose browser is set to German still reads US numbers and US dates. */
  const german = await browser.newContext({viewport: {width: 1400, height: 900}, locale: "de-DE", serviceWorkers: "block"});
  const g = await german.newPage();
  if (stub) await stub(g);
  await loadLiveState(g, base);
  ok(await g.evaluate(() => (1400).toLocaleString() === "1.400"), "the browser really is German: its own locale writes 1,400 as 1.400");
  await g.goto(`${base}/index.html#cards`);
  await g.locator("#cm-roster-table").waitFor({timeout: 60000});
  await g.locator("[data-action=group-menu]").click();
  const summary = (await g.locator(".cm-band").innerText()) + " " + (await g.locator(".cm-row-menu").innerText());
  ok(/1,158/.test(summary) && /All 1,718/.test(summary.replace(/\s+/g, " ")) && !/1\.158|1\.718/.test(summary), `the Library still says 1,158 records and 1,718 copies, the US way: ${summary.replace(/\s+/g, " ").slice(0, 80)}`);
  await g.keyboard.press("Escape");
  await openSettings(g, "library-data");
  await g.locator("#cm-dialog [data-action=history]").click();
  await g.locator("#cm-history-rows article").first().waitFor();
  const stamp = (await g.locator("#cm-history-rows article .cm-muted").first().innerText()).split(" · ")[0];
  ok(/^[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{1,2}:\d{2}\s?[AP]M$/.test(stamp), `History dates a change the US way, not as ISO or German: "${stamp}"`);
  await german.close();

  const phone = await browser.newContext({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, serviceWorkers: "block"});
  const small = await phone.newPage();
  if (stub) await stub(small);
  await small.goto(`${base}/index.html#settings?tab=library-data`);
  await small.locator("#cm-dialog .cm-set-card").first().waitFor({timeout: 60000});
  const boxes = await small.$$eval("#cm-dialog .cm-set-card", (cs) => cs.map((c) => c.getBoundingClientRect()).filter((r) => r.width).map((r) => ({x: Math.round(r.x), right: Math.round(r.right)})));
  ok(boxes.length === 5 && boxes.every((b) => b.x === boxes[0].x && b.right <= 390), `on a phone the groups stack in one column inside the screen: ${JSON.stringify(boxes)}`);
  ok(await small.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "with no sideways scroll");
  await phone.close();
} finally {
  await close();
}
console.log(`settings-r3: ${checks} checks passed — the Menu holds no setting, Settings holds them all, Reduce motion (which stills the page) and Stop at every step are saved, and the account's budget is set against the decks' while no deck inherits it.`);
