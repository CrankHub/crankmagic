/* NEW DECK › LOAD (ROB-283). In a real page with the committed library restored: New deck › Load lists your decks;
 * Choose this Deck makes a copy, opens it, and closes the wizard for good. Before the fix the choice ran Load's Back
 * arrow, and New deck reopened over the copy just made.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {openBrowser, loadLiveState} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };
const {browser, base, stub, close} = await openBrowser({name: "new-deck-load", flag: "GEOMETRY_REQUIRED"});

try {
  const context = await browser.newContext({viewport: {width: 1400, height: 900}, serviceWorkers: "block"});
  const page = await context.newPage();
  if (stub) await stub(page);
  await page.addInitScript(() => (globalThis.CrankFeatures ||= []).push((C) => {globalThis.__cm = C;}));
  await loadLiveState(page, base);
  const decks = () => page.evaluate(() => globalThis.__cm.state.decks.filter((d) => !d.archived).map((d) => ({id: d.id, name: d.name, slots: d.slots.length})));
  const before = await decks();
  ok(before.length > 0, "the restored library has decks to load");

  await page.getByRole("button", {name: "New deck", exact: true}).first().click();
  await page.locator("#cm-dialog [data-action=wizard-load]").click();
  await page.locator("#cm-dialog .cm-load-item").first().waitFor({timeout: 30000});
  eq(await page.locator("#cm-dialog[open] #cm-dialog-title").textContent(), "Load a deck", "Load opens its list of decks");
  const source = await page.locator("#cm-dialog .cm-load-item.is-on").getAttribute("data-deck");
  await page.locator("#cm-dialog [data-action=load-choose]").click();
  await page.waitForFunction((n) => globalThis.__cm.state.decks.filter((d) => !d.archived).length === n, before.length + 1, {timeout: 30000});
  await page.waitForTimeout(300);

  const after = await decks(), made = after.find((d) => !before.some((b) => b.id === d.id));
  ok(made, "Choose this Deck makes a new deck");
  eq(made.slots, before.find((d) => d.id === source).slots, "the copy holds the chosen deck's seats");
  ok(page.url().includes(encodeURIComponent(made.id)), "the page opens the copy");
  eq(await page.evaluate(() => document.getElementById("cm-dialog").open), false, "no dialog is left open: New deck does not reopen over the copy");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  eq(await page.evaluate(() => document.getElementById("cm-dialog").open), false, "and Escape afterward reopens nothing");
  await context.close();
} finally {
  await close();
}
console.log(`new-deck-load: ${checks} checks passed — Load's Choose this Deck makes the copy, opens it, and closes the wizard for good.`);
