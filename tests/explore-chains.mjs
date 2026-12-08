/* EXPLORE'S CHAINS MODE (ROB-622, phase 2 of the chain canvas), in a real page with the
 * committed library restored.
 *
 *   1. CAN-1: Chains is a fourth mode beside Navigate, Inspect and Select, hidden until a deck is
 *      picked. With D6 picked it shows; pressed, the chain canvas takes the radial canvas's place.
 *   2. CAN-2: the picker lists the deck's chains by name with a card count, and the largest is
 *      drawn first. "No chain" leaves an empty canvas.
 *   3. CAN-3 to CAN-7: four lane heads, card tiles with their names, labeled lines and a legend;
 *      "typed from card text, not simulated" stays in view; the words "infinite" and "finite"
 *      are nowhere in the mode.
 *   4. CAN-4: a tap on a tile opens the card inspector; a drag that ends on a tile does not, and
 *      pans. The wheel zooms (CAN-8).
 *   5. Back to Inspect, the radial canvas returns.
 * The geometry itself is tests/crankmagic-chain-canvas.mjs.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {openBrowser, loadLiveState} from "./uat/browser-runner.mjs";

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };

const {browser, base, stub, close} = await openBrowser({name: "explore-chains", flag: "GEOMETRY_REQUIRED"});
const D6 = "deck:live:D6";

try {
  const context = await browser.newContext({viewport: {width: 1400, height: 900}, serviceWorkers: "block"});
  const page = await context.newPage();
  if (stub) await stub(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await loadLiveState(page, base);

  /* 1. Hidden without a deck: Explore opened on a commander, no deck picked. */
  await page.goto(`${base}/index.html#discover?commander=${encodeURIComponent("Krenko, Mob Boss")}`);
  await page.locator("[data-action=graph-mode][data-mode=inspect]").waitFor({timeout: 60000});
  const chainsButton = page.locator("[data-action=graph-mode][data-mode=chains]");
  eq(await chainsButton.count(), 1, "the Chains mode button exists");
  ok(!(await chainsButton.isVisible()), "CAN-1: with no deck picked, Chains is hidden");

  await page.goto(`${base}/index.html#discover?deck=${encodeURIComponent(D6)}`);
  await page.locator(".cm-card-view-buy [data-action=add-buy]").waitFor({timeout: 60000});
  await chainsButton.waitFor({state: "visible"});
  eq(await page.$$eval(".cm-graph-modes [data-action=graph-mode]:not([hidden])", (bs) => bs.map((b) => b.textContent.trim())), ["Navigate", "Inspect", "Select", "Chains"], "CAN-1: with D6 picked, Chains is the fourth mode");
  await chainsButton.click();
  await page.locator(".cm-chains-tile").first().waitFor({timeout: 30000});
  eq(await chainsButton.getAttribute("aria-pressed"), "true", "Chains is pressed");
  ok(!(await page.locator("#cm-graph").isVisible()), "the radial canvas steps aside");
  ok(await page.locator("#cm-chain-host").isVisible(), "the chain canvas takes its place");

  /* 2. The picker. */
  const options = await page.$$eval(".cm-chains-pick option", (os) => os.map((o) => ({value: o.value, text: o.textContent})));
  ok(options.length >= 3, "CAN-2: D6 has chains to pick");
  eq(options[0].value, "", "CAN-2: the first choice is no chain");
  ok(options.slice(1).every((o) => / · .+ \(\d+ cards\)$/.test(o.text)), "CAN-2: every chain is named by its type and anchor, with a card count");
  const sizes = options.slice(1).map((o) => Number(o.text.match(/\((\d+) cards\)$/)[1]));
  eq(sizes, [...sizes].sort((a, b) => b - a), "the chains are listed largest first");
  eq(await page.locator(".cm-chains-pick").inputValue(), options[1].value, "the largest chain is drawn first");

  /* 3. What is drawn. */
  eq(await page.$$eval(".cm-chains-lane h3", (hs) => hs.map((h) => h.textContent)), ["Starter", "Engine", "Multiplier", "Payoff"], "CAN-3: four lane heads, left to right");
  ok(await page.locator(".cm-chains-tile .cm-chains-name", {hasText: "Krenko, Mob Boss"}).count() === 1, "CAN-4: Krenko is a tile");
  ok(await page.locator(".cm-chains-label").count() > 0, "CAN-5: the lines carry labels");
  ok(await page.locator(".cm-chains-legend").isVisible(), "CAN-5: a legend names the line styles");
  ok(await page.locator(".cm-chains-note", {hasText: "Typed from card text, not simulated"}).isVisible(), "risk 1: typed from card text, not simulated, in view");
  const words = await page.locator(".cm-chains").evaluate((el) => el.textContent + " " + [...el.querySelectorAll("[aria-label]")].map((x) => x.getAttribute("aria-label")).join(" "));
  ok(!/\b(in)?finite\b/i.test(words), "LOOP-3: neither 'infinite' nor 'finite' appears in the mode");
  const untap = options.find((o) => o.text.startsWith("Untap · "));
  ok(untap, "D6 has an Untap chain");
  await page.locator(".cm-chains-pick").selectOption(untap.value);
  await page.locator(".cm-chains-label.is-return").first().waitFor();
  ok(await page.locator(".cm-chains-label.is-return", {hasText: "untaps · closed loop, not verified"}).count() >= 1, "CAN-7: the Thornbite Staff loop back reads 'untaps · closed loop, not verified'");
  /* Rob, 2026-12-08: loop backs inside one lane are hooks on its left side, not lines over the top. */
  const returns = await page.$$eval(".cm-chains-return[data-from]", (ps) => ps.map((p) => {
    const lane = (id) => document.querySelector(`.cm-chains-tile[data-chain-node="${CSS.escape(id)}"]`).style.left;
    return {hook: p.classList.contains("is-hook"), same: lane(p.dataset.from) === lane(p.dataset.to)};
  }));
  ok(returns.some((r) => r.hook), "CAN-7: D6's Untap chain draws loop backs as hooks");
  ok(returns.every((r) => r.hook === r.same), "CAN-7: a loop back inside one lane is a hook beside it; one between lanes goes over the top");
  await page.locator(".cm-chains-pick").selectOption("");
  eq(await page.locator(".cm-chains-tile").count(), 0, "CAN-2: no chain, an empty canvas");
  await page.locator(".cm-chains-pick").selectOption(untap.value);
  await page.locator(".cm-chains-tile").first().waitFor();

  /* 4. Tap opens the inspector; a drag pans and opens nothing; the wheel zooms. */
  const world = page.locator(".cm-chains-world");
  const transform = () => world.evaluate((el) => el.style.transform);
  const tile = page.locator(".cm-chains-tile[data-action=card]", {hasText: "Krenko, Mob Boss"});
  const box = await tile.boundingBox();
  const before = await transform();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 30, {steps: 6});
  await page.mouse.up();
  await page.waitForTimeout(200);
  ok(!(await page.locator("#cm-dialog[open]").count()), "CAN-8: a drag that ends on a tile opens nothing");
  ok((await transform()) !== before, "CAN-8: the drag panned the canvas");
  const panned = await transform();
  const view = await page.locator(".cm-chains-view").boundingBox();
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(100);
  ok((await transform()) !== panned, "CAN-8: the wheel zooms");
  await page.locator(".cm-chains-view").focus();
  await page.keyboard.press("0");
  const fitted = await page.locator(".cm-chains-world").evaluate((el) => { const w = el.getBoundingClientRect(), v = el.parentElement.getBoundingClientRect(); return w.left >= v.left - 1 && w.right <= v.right + 1 && w.top >= v.top - 1 && w.bottom <= v.bottom + 1; });
  ok(fitted, "CAN-8: zero fits the whole chain in view");
  await tile.click();
  await page.waitForFunction(() => document.querySelector("#cm-dialog[open]"));
  ok((await page.locator("#cm-dialog").textContent()).includes("Krenko, Mob Boss"), "CAN-4: a tap on a tile opens that card in the inspector");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));

  /* 5. Back to Inspect. */
  await page.locator("[data-action=graph-mode][data-mode=inspect]").click();
  ok(await page.locator("#cm-graph").isVisible(), "back in Inspect, the radial canvas returns");
  ok(!(await page.locator("#cm-chain-host").isVisible()), "and the chain canvas goes");
  eq(errors, [], "no page errors");
  await context.close();
} finally {
  await close();
}
console.log(`explore-chains: ${checks} checks passed — D6's chains in Explore's fourth mode, picked, read, tapped, dragged and zoomed.`);
