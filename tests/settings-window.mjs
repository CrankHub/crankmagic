/* THE SETTINGS WINDOW ITSELF (ROB-724; crankmagic-settings-window.js; docs/design/2026-12-27-unified-settings/).
 *
 *   1. ONE HOME PER SETTING: the tab registry is walked, drilled-in rows too, and a second row with the same id, the same
 *      storage key or the same name fails. The walk itself is shown a duplicate, so a check that cannot fail is caught.
 *   2. The addresses: #settings and #settings?tab= open the window over the page that is there and leave its address.
 *   3. The save rule: Close until something changes, then a count, Cancel and Save, with a dot on the changed tab; a
 *      choice put back is no change; Cancel, the corner and Escape put back what was shown; Save keeps both kinds together.
 *   4. Nothing opens over it: a form is drawn in the pane, its Cancel comes back with the unsaved choices still there.
 *   5. A message is said on top of the window, not behind it.
 *   6. On a phone the sections are the first screen, a section the second, a pane the third, each with a way back.
 *   7. The sidebar has no Settings button: the username menu opens Settings, and the focus goes back to it.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {openBrowser, loadLiveState, openSettings, closeSettings} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };
/** Every id, storage key and setting name that two rows share. */
const SETTING = new Set(["switch", "slider", "seg", "cards", "select", "field"]);
const twice = (tabs) => {
  const seen = new Map(), out = [];
  for (const t of tabs) for (const r of t.rows) for (const [what, v] of [["id", r.id], ["key", r.key], ["name", SETTING.has(r.kind) ? r.title.toLowerCase() : null]]) {
    if (!v) continue;
    const at = `${what}:${v}`;
    if (seen.has(at)) out.push(`${at} in ${seen.get(at)} and ${t.id}`); else seen.set(at, t.id);
  }
  return out;
};

const {browser, base, stub, close} = await openBrowser({name: "settings-window", flag: "GEOMETRY_REQUIRED"});
const open = async (viewport, extra = {}) => {
  const context = await browser.newContext({viewport, serviceWorkers: "block", ...extra}), page = await context.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (stub) await stub(page);
  await page.addInitScript(() => (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__cm = C;}));
  return {context, page, errors};
};
const isOpen = (page) => page.evaluate(() => document.querySelector("#cm-dialog").open);
const foot = (page) => page.locator(".cm-set-foot button").allTextContents();
const dots = (page) => page.$$eval(".cm-set-dot", (ds) => ds.map((d) => d.closest("[role=tab]").dataset.tab));
const shown = (page) => page.evaluate(() => ({skin: document.documentElement.dataset.palette, face: document.documentElement.dataset.theme, still: document.documentElement.dataset.motion || null, scale: getComputedStyle(document.documentElement).getPropertyValue("--card-scale").trim()}));

try {
  const {context, page, errors} = await open({width: 1400, height: 900});
  await loadLiveState(page, base);

  /* 1. */
  const tabs = await page.evaluate(() => __cm.settingsRegistry());
  eq(twice(tabs), [], "no two rows share an id, a storage key or a name: one home per setting");
  ok(tabs.flatMap((t) => t.rows).filter((r) => SETTING.has(r.kind)).every((r) => r.key), "every setting says where it is kept");
  eq(twice([...tabs, {id: "second", rows: [tabs.flatMap((t) => t.rows).find((r) => r.id === "motion")]}]).length, 3, "and the walk does find a second Reduce motion when there is one");
  ok(tabs.find((t) => t.id === "gameplay").rows.some((r) => r.id === "ask-archive"), "the walk reaches the rows inside a drill-in");

  /* 2. */
  await page.evaluate(() => {location.hash = "#cards";});
  await page.locator("#cm-roster-table").waitFor({timeout: 30000});
  await page.evaluate(() => {location.hash = "#settings?tab=appearance";});
  await page.locator("#cm-set-motion").waitFor();
  eq(await page.evaluate(() => [location.hash, document.querySelector("#cm-main h1").textContent, document.querySelector("#cm-dialog-title").textContent]), ["#cards", "Library", "Settings"], "#settings?tab= opens the window on its tab, over the Library, whose address stays");
  await closeSettings(page);
  await page.evaluate(() => {location.hash = "#settings";});
  await page.locator("#cm-dialog.cm-set-dialog[open]").waitFor();
  eq(await page.locator("#cm-dialog [role=tab][aria-selected=true]").getAttribute("data-tab"), "appearance", "with no tab named, it opens on the last one used");
  await page.evaluate(() => {location.hash = "#settings?tab=no-such-tab";});
  ok(await isOpen(page), "and a tab nobody has leaves the window as it is");
  await closeSettings(page);

  /* 3. */
  await openSettings(page, "appearance");
  const kept = await shown(page);
  eq(await foot(page), ["Close"], "nothing changed: the foot is Close alone");
  await page.locator("#cm-set-motion").click();
  eq([await foot(page), await page.locator(".cm-set-changed").textContent(), await dots(page)], [["Cancel", "Save"], "1 change not saved", ["appearance"]], "one change: a count, Cancel, Save, and a dot on the tab");
  await page.locator("#cm-set-motion").click();
  eq([await foot(page), await dots(page)], [["Close"], []], "put back, there is nothing to save");
  await page.locator("#cm-set-skin-bronze-basalt").click();
  await page.locator("#cm-set-mode-light").click();
  await page.locator("#cm-set-motion").click();
  await page.locator("#cm-set-card-size").fill("130");
  await page.locator("#cm-dialog [role=tab][data-tab=library-data]").click();
  await page.locator("#cm-set-budget").fill("900");
  eq(await dots(page), ["appearance", "library-data"], "the choices of one tab wait while another is read");
  const preview = await shown(page);
  eq(preview, {skin: "bronze-basalt", face: "light", still: "reduce", scale: "1.3"}, "each choice shows at once");
  eq(await page.evaluate(() => [localStorage.getItem("cm-card-scale"), __cm.state.preferences.accountBudget ?? null]), [null, null], "and nothing is kept yet");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));
  eq(await shown(page), kept, "Escape is Cancel: everything shown goes back");
  for (const way of [".cm-dialog-close", ".cm-set-foot [data-action=settings-cancel]"]) {
    await openSettings(page, "appearance");
    await page.locator("#cm-set-skin-chalk-coal").click();
    await page.locator(`#cm-dialog ${way}`).click();
    await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));
    eq(await shown(page), kept, `${way} is Cancel too`);
  }
  await openSettings(page, "appearance");
  await page.locator("#cm-set-skin-chalk-coal").click();
  await page.locator("#cm-set-card-size").fill("90");
  await page.locator("#cm-dialog [role=tab][data-tab=gameplay]").click();
  await page.locator("#cm-set-confirmations").click();
  await page.locator("#cm-set-ask-archive").click();
  ok(await page.locator(".cm-set-pane #cm-set-ask-archive[aria-checked=false]").count() === 1, "a switch in a pane changes in its pane");
  const revision = await page.evaluate(() => __cm.state.revision);
  await page.locator("[data-action=settings-save]").click();
  await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));
  eq(await page.evaluate(() => [__cm.state.preferences.theme, __cm.state.preferences.confirmSkips, localStorage.getItem("cm-card-scale"), document.querySelector("#cm-notice .cm-toast-text").textContent]), ["chalk-coal", {archive: true}, "90", "Settings saved."], "Save keeps the account's and the device's together, and says so");
  eq(await page.evaluate(() => __cm.state.revision), revision + 1, "in one change to the library, not one a row");

  /* 4. */
  await openSettings(page, "appearance");
  await page.locator("#cm-set-motion").click();
  await page.locator("#cm-dialog [role=tab][data-tab=library-data]").click();
  await page.locator("#cm-dialog [data-action=reset-all]").click();
  eq(await page.evaluate(() => [document.querySelectorAll("dialog[open]").length, document.querySelector(".cm-set-crumb").innerText.replace(/\s+/g, " "), getComputedStyle(document.querySelector(".cm-set-foot")).display]), [1, "‹ Library & data › Reset All", "none"], "a confirmation is drawn in the pane, under its way back, with its own buttons and no second foot");
  await page.locator(".cm-set-pane").getByRole("button", {name: "Cancel", exact: true}).click();
  eq([await isOpen(page), await dots(page), await page.evaluate(() => document.activeElement.dataset.action)], [true, ["appearance"], "reset-all"], "its Cancel comes back to the tab, the unsaved choice still there, the focus on what opened it");
  await page.locator("#cm-dialog [data-action=history]").click();
  await page.locator("#cm-history-rows").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#cm-set-history").waitFor();
  ok(await isOpen(page), "Escape in a pane goes back one level, not out");
  await page.locator("#cm-dialog [data-action=reset-all]").click();
  await page.locator("#cm-dialog [role=tab][data-tab=about]").click();
  eq(await page.locator(".cm-set-pane").count(), 0, "leaving the tab leaves its pane: no hidden form stays behind");

  await page.locator("#cm-set-help").waitFor();
  await page.evaluate(() => {location.hash = "#decks";});
  await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));
  eq(await page.evaluate(() => [document.querySelector("#cm-main h1").textContent, document.documentElement.dataset.motion || null]), ["Decks", null], "going to another page closes the window, as Cancel");

  /* 5. */
  await openSettings(page, "about");
  await page.evaluate(() => __cm.notice("Said over the window."));
  ok(await page.evaluate(() => {const r = document.getElementById("cm-notice").getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), foot = document.querySelector(".cm-set-foot").getBoundingClientRect(); return !!at?.closest("#cm-notice") && r.bottom <= foot.top + 1;}), "a message is on top of the window, clear of its foot");
  await closeSettings(page);
  eq(await page.evaluate(() => document.getElementById("cm-notice").closest("dialog")), null, "and goes back to the page with it");

  /* 7. */
  eq(await page.locator(".cm-rail-foot [data-action=open-settings]").count(), 0, "the sidebar has no Settings button of its own: the username menu has Settings (Rob, 2026-12-28)");
  await page.locator("#cm-user-functions").click();
  await page.locator("#cm-user-menu [data-action=open-settings]").click();
  await page.locator("#cm-dialog.cm-set-dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.id === "cm-user-functions");
  eq(errors, [], "no page errors");
  await context.close();

  /* 6. */
  const phone = await open({width: 390, height: 844}, {isMobile: true, hasTouch: true}), p = phone.page;
  await p.goto(`${base}/index.html#decks`);
  await p.locator("#cm-main :is(h1,h2):not(.cm-starting *)").first().waitFor({timeout: 60000});
  await p.locator("#cm-user-functions").click();
  await p.locator("#cm-user-menu [data-action=open-settings]").click();
  const see = () => p.evaluate(() => ({list: !!document.querySelector("#cm-dialog .cm-tabbed-nav").getClientRects().length, pane: !!document.querySelector("#cm-dialog .cm-tabbed-panels").getClientRects().length, wide: document.querySelector("#cm-dialog").scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth}));
  await p.locator("#cm-dialog.cm-set-dialog[open]").waitFor();
  eq(await see(), {list: true, pane: false, wide: true}, "on a phone the sections are the first screen");
  eq(await p.evaluate(() => {const r = document.querySelector("#cm-dialog").getBoundingClientRect(); return [r.left, r.top, r.width, r.height];}), [0, 0, 390, 844], "and the window is the whole screen");
  ok((await p.$$eval("#cm-dialog [role=tab]", (ts) => ts.map((t) => t.getBoundingClientRect().height))).every((h) => h >= 44), "each a full-height row");
  await p.locator("#cm-dialog [role=tab][aria-selected=true]").tap();
  eq(await see(), {list: false, pane: true, wide: true}, "a section, even the one chosen last time, is the second");
  await p.locator("#cm-dialog [data-action=settings-list]").tap();
  await p.locator("#cm-dialog [role=tab][data-tab=gameplay]").tap();
  await p.locator("#cm-set-confirmations").tap();
  eq(await p.locator(".cm-set-crumb button").textContent(), "‹ Gameplay", "what it drills into is the third, with its way back");
  await p.locator(".cm-set-crumb button").tap();
  await p.locator("#cm-dialog [data-action=settings-list]").tap();
  eq(await see(), {list: true, pane: false, wide: true}, "and back to the sections");
  eq(phone.errors, [], "no page errors");
  await phone.context.close();
} finally {
  await close();
}
console.log(`settings-window: ${checks} checks passed — one home per setting, one save rule, panes in place of windows, and the sections first on a phone.`);
