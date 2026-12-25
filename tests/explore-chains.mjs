/* EXPLORE'S CHAINS MODE (ROB-622, phase 2 of the chain canvas), in a real page with the
 * committed library restored.
 *
 *   1. CAN-1: Chains is a fourth mode beside Navigate, Inspect and Select, hidden until a deck is
 *      picked. With D6 picked it shows; pressed, the chain canvas takes the radial canvas's place.
 *   2. CAN-2: the picker lists the deck's chains by name with a card count, and the largest is
 *      drawn first, alone (CAN-9). Unpicking every chain leaves an empty canvas.
 *   3. CAN-3 to CAN-7: four lane heads, card tiles with their names, labeled lines and a legend;
 *      "typed from card text, not simulated" stays in view; the words "infinite" and "finite"
 *      are nowhere in the mode.
 *   4. A tap picks a card (ROB-623 Q1): its plus, Open (the card inspector, CAN-4) and Hide show
 *      beside it. A drag that ends on a tile picks nothing, and pans. The wheel zooms (CAN-8).
 *   6. Phase 3 (ROB-623), Rob's exit test: add a card after Krenko from the list, insert one
 *      on a line, undo one, reload and find the canvas as it was, export the list and the
 *      table, save every canvas card to a new group, and the deck is unchanged throughout.
 *   7. Phase 4 (ROB-624), Rob's exit test: Untap and Death payoff together, two bands, Krenko
 *      drawn once; a bridge badge draws its lines and takes them away; Thornbite Staff, in both,
 *      lights in both; the top card that could follow Krenko carries a Death payoff chip. A
 *      fifth chain is refused by the picker, a phone keeps two, a reload keeps the chains.
 *   5. Back to Inspect, the radial canvas returns.
 * The geometry itself is tests/crankmagic-chain-canvas.mjs.
 *
 * Needs Playwright and Chromium; GEOMETRY_REQUIRED=1 (CI) turns a missing browser into a failure.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {openBrowser, loadLiveState} from "./uat/browser-runner.mjs";

const stateOf = (page) => page.evaluate(async () => { const r = await CrankRepository.open(); try { const s = await r.getState(); return {decks: s.decks, groups: s.groups}; } finally { r.close(); } });

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };

const {browser, base, stub, close} = await openBrowser({name: "explore-chains", flag: "GEOMETRY_REQUIRED"});
const D6 = "deck:live:D6";

try {
  const context = await browser.newContext({viewport: {width: 1400, height: 900}, serviceWorkers: "block", acceptDownloads: true});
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
  /* START TO END (Rob, 2026-12-09: "it should have a start and end"): a chain opens read as it
     plays, one at a time, from the game engine's card scripts; Lanes is one tap away. */
  await page.locator(".cm-steps").first().waitFor({timeout: 30000});
  eq(await page.locator("[data-chain-mode=steps]").getAttribute("aria-pressed"), "true", "a chain opens start to end");
  const stepPicks = await page.$$eval("[data-chain-pick]", (bs) => bs.map((b) => ({value: b.value, text: b.closest("label").textContent.trim()})));
  const untapPick = stepPicks.find((o) => o.text.startsWith("Untap · Krenko"));
  ok(untapPick, "D6 has Krenko's Untap chain");
  await page.locator(".cm-chains-pick").click();
  await page.locator(`[data-chain-pick][value="${untapPick.value}"]`).check();
  await page.locator(".cm-steps-head h3", {hasText: "Untap · Krenko"}).waitFor();
  eq(await page.$$eval("[data-chain-pick]:checked", (bs) => bs.length), 1, "start to end shows one chain at a time: a pick replaces it");
  eq(await page.$$eval(".cm-steps-step .cm-steps-name", (bs) => bs.map((b) => b.textContent)), ["Krenko, Mob Boss", "Goblin Bombardment", "Thornbite Staff"], "Krenko taps, a Goblin is sacrificed, the Staff untaps him: three numbered steps");
  eq(await page.$$eval(".cm-steps-n", (ns) => ns.map((n) => n.textContent)), ["1", "2", "3"], "the steps are numbered in stack order");
  ok(await page.locator(".cm-steps-cap.is-start", {hasText: "Thornbite Staff equips Krenko, Mob Boss"}).isVisible(), "the Start says what must be in place");
  ok(await page.locator(".cm-steps-cap.is-end", {hasText: "You choose when to stop"}).count() === 1, "the End says what stops it");
  ok(await page.locator(".cm-steps-repeat", {hasText: "Repeat: back to 1"}).isVisible(), "one Repeat arrow back to step 1");
  ok((await page.locator(".cm-steps-repeat path").getAttribute("d") || "").startsWith("M"), "and it is drawn");
  ok(await page.locator(".cm-steps-step[data-step='2'] .cm-steps-or", {hasText: "Skirk Prospector"}).count() === 1, "the other sacrifice outlets fold into step 2");
  ok(await page.locator(".cm-steps-turn", {hasText: "Main phase"}).count() === 1, "a turn step is named where a card names one (Equip)");
  ok(!(await page.locator(".cm-steps-name", {hasText: "Kiki-Jiki"}).count()), "nothing copies legendary Krenko");
  const stepWords = await page.locator(".cm-chains-steps").textContent();
  ok(!/\b(in)?finite\b/i.test(stepWords), "LOOP-3: neither 'infinite' nor 'finite' appears start to end");
  await page.locator(".cm-steps-next").first().click();
  await page.waitForTimeout(200);
  ok(!(await page.locator(".cm-steps-head h3", {hasText: "Untap · Krenko"}).count()), "Continues in opens the chain a step hands off to");
  await page.locator(".cm-chains-pick").click();
  await page.locator(`[data-chain-pick][value="${stepPicks[0].value}"]`).check();
  if (await page.locator(".cm-chains-pickmenu").evaluate((d) => d.open)) await page.locator(".cm-chains-pick").click();
  await page.locator("[data-chain-mode=lanes]").click();
  await page.locator(".cm-chains-tile").first().waitFor({timeout: 30000});
  eq(await chainsButton.getAttribute("aria-pressed"), "true", "Chains is pressed");
  ok(!(await page.locator("#cm-graph").isVisible()), "the radial canvas steps aside");
  ok(await page.locator("#cm-chain-host").isVisible(), "the chain canvas takes its place");

  /* 2. The picker: a box per chain, up to four on (CAN-9). */
  const options = await page.$$eval("[data-chain-pick]", (bs) => bs.map((b) => ({value: b.value, text: b.closest("label").textContent.trim()})));
  ok(options.length >= 3, "CAN-2: D6 has chains to pick");
  ok(options.every((o) => / · .+ \(\d+ cards\)$/.test(o.text)), "CAN-2: every chain is named by its type and anchor, with a card count");
  const sizes = options.map((o) => Number(o.text.match(/\((\d+) cards\)$/)[1]));
  eq(sizes, [...sizes].sort((a, b) => b - a), "the chains are listed largest first");
  const shownChains = () => page.$$eval("[data-chain-pick]:checked", (bs) => bs.map((b) => b.value));
  const showChains = async (ids) => {
    if (!(await page.locator(".cm-chains-pickmenu").evaluate((d) => d.open))) await page.locator(".cm-chains-pick").click();
    for (const box of await page.locator("[data-chain-pick]:checked").all()) if (!ids.includes(await box.getAttribute("value"))) await box.uncheck();
    for (const id of ids) await page.locator(`[data-chain-pick][value="${id}"]`).check();
    await page.locator(".cm-chains-pick").click();
  };
  eq(await shownChains(), [options[0].value], "CAN-9: the largest chain is drawn first, alone");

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
  await showChains([untap.value]);
  await page.locator(".cm-chains-label.is-return").first().waitFor();
  ok(await page.locator(".cm-chains-label.is-return", {hasText: "untaps · closed loop, not verified"}).count() >= 1, "CAN-7: the Thornbite Staff loop back reads 'untaps · closed loop, not verified'");
  /* Rob, 2026-12-08: loop backs inside one lane are hooks on its left side, not lines over the top. */
  const returns = await page.$$eval(".cm-chains-return[data-from]", (ps) => ps.map((p) => {
    const lane = (id) => document.querySelector(`.cm-chains-tile[data-chain-node="${CSS.escape(id)}"]`).style.left;
    return {hook: p.classList.contains("is-hook"), same: lane(p.dataset.from) === lane(p.dataset.to)};
  }));
  ok(returns.some((r) => r.hook), "CAN-7: D6's Untap chain draws loop backs as hooks");
  ok(returns.every((r) => r.hook === r.same), "CAN-7: a loop back inside one lane is a hook beside it; one between lanes goes over the top");
  await page.locator(".cm-chains-pick").click();
  await page.locator(`[data-chain-pick][value="${untap.value}"]`).uncheck();
  eq(await page.locator(".cm-chains-tile").count(), 0, "CAN-2: no chain, an empty canvas");
  ok(await page.locator(".cm-chains-pickmenu").evaluate((d) => d.open), "CAN-2: and the picker stays open for the next choice");
  await page.locator(`[data-chain-pick][value="${untap.value}"]`).check();
  await page.locator(".cm-chains-pick").click();
  await page.locator(".cm-chains-tile").first().waitFor();

  /* 4. A tap picks; a drag pans and picks nothing; the wheel zooms; Open is the inspector. */
  const world = page.locator(".cm-chains-world");
  const transform = () => world.evaluate((el) => el.style.transform);
  const tile = page.locator(".cm-chains-tile[data-chain-node]", {hasText: "Krenko, Mob Boss"});
  const box = await tile.boundingBox();
  const before = await transform();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 30, {steps: 6});
  await page.mouse.up();
  await page.waitForTimeout(200);
  ok(!(await page.locator("#cm-dialog[open]").count()) && !(await page.locator(".cm-chains-tile.is-picked").count()), "CAN-8: a drag that ends on a tile opens and picks nothing");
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
  eq(await tile.getAttribute("aria-pressed"), "true", "ROB-623 Q1: a tap picks the card");
  ok(!(await page.locator("#cm-dialog[open]").count()), "and opens nothing by itself");
  const tools = await page.locator(".cm-chains-tools button").allTextContents();
  ok(tools.includes("Open") && tools.includes("Hide"), "the picked card shows Open and Hide");
  await page.locator(".cm-chains-tools [data-action=card]").click();
  await page.waitForFunction(() => document.querySelector("#cm-dialog[open]"));
  ok((await page.locator("#cm-dialog").textContent()).includes("Krenko, Mob Boss"), "CAN-4: Open shows that card in the card inspector");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));

  /* 6. Extend and save (ROB-623). */
  const deckBefore = JSON.stringify((await stateOf(page)).decks.find((d) => d.id === D6).slots);
  const shownIds = () => page.$$eval(".cm-chains-tile[data-chain-node]:not(.cm-chains-more)", (ts) => ts.map((t) => t.dataset.chainNode));
  const startIds = await shownIds();
  const plus = page.locator(".cm-chains-tools [data-chain-do=plus]");
  ok(await plus.count() === 1, "ADD-1: Krenko has cards that could follow him, so a plus shows");
  await plus.click();
  const panel = page.locator(".cm-chains-panel:not([hidden])");
  await panel.waitFor();
  eq(await panel.locator("h4").textContent(), "Add before Krenko, Mob Boss", "ADD-2: every card that joins Krenko in Untap acts on him, so the list adds before him");
  eq(await panel.locator("[data-chain-scope]").allTextContents(), ["In this deck", "Owned, not in deck", "Not owned"], "ADD-4: three scopes");
  ok(await panel.locator("[data-chain-scope][aria-pressed=true]").count() === 1, "one scope is on");
  ok(await panel.locator(".cm-chains-cand").count() > 0, "the list opens on a scope with cards in it");
  await panel.locator("[data-chain-scope=unowned]").click();
  const rows = await panel.locator(".cm-chains-cand-text").evaluateAll((els) => els.map((el) => ({name: el.querySelector("b").textContent, says: el.querySelector("small").textContent, own: el.querySelector(".cm-chains-cand-own").textContent})));
  ok(rows.length > 0 && rows.every((r) => r.says.includes("Krenko, Mob Boss")), "ADD-5: each row says how the card joins Krenko");
  ok(rows.every((r) => r.own.startsWith("Not owned")) && rows.some((r) => /\$\d/.test(r.own)), "ADD-5: a card not owned shows its price");
  await panel.locator("[data-chain-scope=owned]").click();
  const ownedRows = await panel.locator(".cm-chains-cand-own").allTextContents();
  ok(ownedRows.every((t) => !/\$/.test(t)), "ADD-5: an owned card shows no price");
  if (!ownedRows.length) await panel.locator("[data-chain-scope=unowned]").click();
  const first = (await panel.locator(".cm-chains-cand-text b").first().textContent());
  await panel.locator(".cm-chains-cand-card").first().click();
  await page.waitForFunction(() => document.querySelector("#cm-dialog[open]"));
  ok((await page.locator("#cm-dialog").textContent()).includes(first), "ADD-7: tapping a row shows the card in the inspector");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));
  ok((await shownIds()).length === startIds.length, "ADD-7: previewing adds nothing");
  await panel.locator("[data-chain-add]").first().click();
  await page.locator(".cm-chains-tile.is-added").first().waitFor();
  eq(await page.locator(".cm-chains-tile.is-added .cm-chains-name").allTextContents(), [first], `ADD-7: Add placed ${first} on the canvas, marked as added`);
  ok(await page.locator(".cm-chains-tile.is-added").getAttribute("aria-pressed") === "true", "the added card is picked, ready to extend");
  ok(await page.locator(".cm-chains-tools [data-chain-do=remove]").count() === 1, "ADD-8: an added card can be removed");
  const addedId = await page.locator(".cm-chains-tile.is-added").getAttribute("data-chain-node");
  const krenko = await tile.getAttribute("data-chain-node");
  ok(await page.locator(`.cm-chains-world [data-from="${krenko}"][data-to="${addedId}"], .cm-chains-world [data-from="${addedId}"][data-to="${krenko}"]`).count() > 0, "ADD-9: the model drew the line between Krenko and the new card");

  /* Insert between: pick lines until one has a plus. */
  const hits = await page.$$eval(".cm-chains-hit", (ps) => ps.map((p) => [p.dataset.edgeFrom, p.dataset.edgeTo]));
  let between = null;
  for (const [a, b] of hits) {
    if (a === addedId || b === addedId) continue;
    await page.$$eval(".cm-chains-hit", (ps, [x, y]) => ps.find((p) => p.dataset.edgeFrom === x && p.dataset.edgeTo === y).dispatchEvent(new MouseEvent("click", {bubbles: true})), [a, b]);
    if (await page.locator(".cm-chains-plus").count()) { between = [a, b]; break; }
  }
  ok(between, "ADD-3: some line on D6's Untap chain has a card that fits between its ends");
  ok(await page.locator(`.cm-chains-world .is-picked[data-from="${between[0]}"][data-to="${between[1]}"]`).count() > 0, "the picked line is marked");
  await page.locator(".cm-chains-plus").click();
  await panel.waitFor();
  ok((await panel.locator("h4").textContent()).startsWith("Insert between "), "ADD-3: the list says it inserts between two cards");
  await panel.locator("[data-chain-add]").first().click();
  await page.waitForFunction(() => document.querySelectorAll(".cm-chains-tile.is-added").length === 2);
  const insertedId = await page.locator(".cm-chains-tile.is-picked").getAttribute("data-chain-node");
  ok(await page.locator(`.cm-chains-world [data-from="${between[0]}"][data-to="${insertedId}"]`).count() > 0 && await page.locator(`.cm-chains-world [data-from="${insertedId}"][data-to="${between[1]}"]`).count() > 0, "ADD-3: the inserted card is drawn from the first card and into the second");

  /* Undo one, then hide one, then undo the hide. */
  await page.locator("[data-chain-do=undo]").click();
  await page.waitForFunction(() => document.querySelectorAll(".cm-chains-tile.is-added").length === 1);
  ok(true, "ADD-7: Undo stepped back one change");
  const hideName = "Thornbite Staff";
  await page.locator(".cm-chains-tile", {hasText: hideName}).click();
  await page.locator(".cm-chains-tools [data-chain-do=hide]").click();
  eq(await page.locator(".cm-chains-tile", {hasText: hideName}).count(), 0, "ADD-8: a computed card can be hidden");
  await page.locator("[data-chain-do=undo]").click();
  eq(await page.locator(".cm-chains-tile", {hasText: hideName}).count(), 1, "and Undo brings it back");

  /* OUT-3: a reload shows the same canvas. */
  const shownBefore = (await shownIds()).sort();
  await page.reload();
  await page.locator(".cm-chains-tile").first().waitFor({timeout: 60000});
  ok(page.url().includes("mode=chains"), "OUT-3: the address keeps the Chains mode");
  eq(await shownChains(), [untap.value], "OUT-3: the same chain after a reload");
  eq((await shownIds()).sort(), shownBefore, "OUT-3: the same cards after a reload, the added one included");

  /* OUT-2: the plain list and the table. */
  const canvasNames = await page.$$eval(".cm-chains-tile[data-chain-node]:not(.cm-chains-more) .cm-chains-name", (ns) => ns.map((n) => n.textContent));
  const download = async (what) => {
    await page.locator(".cm-chains-export summary").click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator(`[data-chain-do=${what}]`).click()]);
    return {name: file.suggestedFilename(), text: readFileSync(await file.path(), "utf8")};
  };
  const txt = await download("export-text");
  ok(txt.name.endsWith(".txt"), "OUT-2: a plain text list downloads");
  eq(txt.text.trim().split("\n").sort(), canvasNames.map((n) => `1 ${n}`).sort(), "OUT-2: one '1 Card Name' line per canvas card");
  const csv = await download("export-csv");
  const lines = csv.text.trim().split("\n");
  eq(lines[0], "deck,chain,lane,card,owned,purpose", "OUT-2: the table's columns");
  eq(lines.length - 1, canvasNames.length, "OUT-2: a table row per canvas card");
  ok(lines.slice(1).every((l) => l.includes("Untap · Krenko") && /,(yes|no),/.test(l)), "OUT-2: each row names the chain and says whether the card is owned");

  /* OUT-1, OUT-4: every canvas card to a new group, planned entries, no chain recorded. */
  await page.locator("[data-chain-do=save]").click();
  await page.waitForFunction(() => document.querySelector("#cm-dialog[open]"));
  ok((await page.locator("#cm-dialog").textContent()).includes(`Add ${canvasNames.length} cards to a group`), "OUT-1: the existing Add to group dialog, with every canvas card");
  await page.locator("#cm-dialog [name=name]").fill("Krenko untap chain");
  await page.locator("#cm-dialog [type=submit]").click();
  await page.waitForFunction(() => !document.querySelector("#cm-dialog[open]"));
  await page.waitForTimeout(300);
  const after = await stateOf(page);
  const group = after.groups.find((g) => g.name === "Krenko untap chain");
  ok(group, "OUT-1: the new group exists");
  eq(group.entries.length, canvasNames.length, "OUT-1: the group holds exactly the canvas cards");
  ok(group.entries.every((x) => !("chain" in x)), "OUT-4: the entries carry no chain");
  eq(JSON.stringify(after.decks.find((d) => d.id === D6).slots), deckBefore, "ADD-8: the deck is the same before and after the canvas session");

  /* 7. Several chains (ROB-624). Rob's exit test: two chains with a bridge; the top candidate touches both. */
  const death = options.find((o) => o.text.startsWith("Death payoff · "));
  ok(death, "D6 has a Death payoff chain");
  await showChains([untap.value, death.value]);
  await page.locator(".cm-chains-band").nth(1).waitFor();
  eq(await page.$$eval(".cm-chains-band b", (bs) => bs.map((b) => b.textContent)), [untap, death].map((o) => o.text.replace(/ \(\d+ cards\)$/, "")), "CAN-9: two bands, top to bottom, each named");
  const bandColors = await page.$$eval(".cm-chains-band", (bs) => bs.map((b) => getComputedStyle(b).borderLeftColor));
  ok(bandColors[0] !== bandColors[1], "CAN-9: each band has its own color");
  eq(await page.locator(".cm-chains-tile .cm-chains-name", {hasText: "Krenko, Mob Boss"}).count(), 1, "CAN-11: Krenko is drawn once");
  const span = page.locator(".cm-chains-tile.is-span");
  ok((await span.textContent()).includes("Krenko, Mob Boss"), "CAN-11: as the tall tile on the left");
  const spanBox = await span.boundingBox(), untapBox = await page.locator(".cm-chains-band").first().boundingBox();
  ok(spanBox.x + spanBox.width < untapBox.x && spanBox.height > 200, "CAN-11: left of the bands, as tall as his band");
  const badges = page.locator(".cm-chains-badge");
  ok(await badges.count() > 0, "MUL-1: cards that bridge the two chains carry badges");
  const deathIndex = await page.locator(".cm-chains-band").nth(1).getAttribute("data-band-i");
  const untapBadge = page.locator(`.cm-chains-badge[data-band-i="${deathIndex}"]`).first();
  ok(await untapBadge.count() === 1 && /bridges to Death payoff/.test(await untapBadge.getAttribute("aria-label")), "MUL-1: a badge on an Untap card wears Death payoff's color and says so");
  await untapBadge.click();
  await page.locator(".cm-chains-bridge").first().waitFor();
  const bridgeLines = await page.locator(".cm-chains-bridge").count();
  ok(bridgeLines > 0 && (await page.locator(".cm-chains-label.is-bridge").count()) === bridgeLines, "MUL-2: the badge draws the bridging lines between the bands, each named");
  eq(await untapBadge.getAttribute("aria-pressed"), "true", "MUL-2: the badge shows it is open");
  await untapBadge.click();
  eq(await page.locator(".cm-chains-bridge").count(), 0, "MUL-2: tapped again, the lines go");
  const staffs = page.locator(".cm-chains-tile", {hasText: "Thornbite Staff"});
  eq(await staffs.count(), 2, "MUL-3: Thornbite Staff, in both chains, is drawn in each band");
  await staffs.first().click();
  eq(await page.$$eval(".cm-chains-tile.is-on", (ts) => ts.filter((t) => t.textContent.includes("Thornbite Staff")).length), 2, "MUL-3: picking one lights the other");
  ok(await page.locator(".cm-chains-link.is-on").count() === 1, "MUL-3: and the link between them shows");
  await span.click();
  await page.locator(".cm-chains-tools [data-chain-do=plus]").first().click();
  await panel.waitFor();
  ok((await panel.locator(".cm-chains-panel-band").textContent()).includes("Untap"), "the list says which chain it extends");
  await panel.locator("[data-chain-scope=unowned]").click();
  const chips = await panel.locator(".cm-chains-cand").evaluateAll((li) => li.map((x) => [...x.querySelectorAll(".cm-chains-chip")].map((c) => [c.textContent, c.dataset.bandI])));
  eq(chips[0], [["Death payoff", deathIndex]], "exit test, ADD-5: the top card that could follow Krenko touches Death payoff too, in its color");
  ok(chips.every((c, i) => i === 0 || c.length <= chips[i - 1].length), "ADD-6: cards touching more chains come first");
  await panel.locator(".cm-chains-close").click();

  /* CAN-9: a fifth is refused by the picker; a phone keeps two. */
  const four = [untap.value, death.value, ...options.map((o) => o.value).filter((v) => v !== untap.value && v !== death.value)].slice(0, 4);
  await showChains(four);
  eq((await shownChains()).length, 4, "CAN-9: four chains at once");
  eq(await page.locator("[data-chain-pick]:disabled").count(), options.length - 4, "CAN-9: the other boxes refuse a fifth");
  eq(await page.locator(".cm-chains-band").count(), 4, "CAN-9: four bands");
  await page.setViewportSize({width: 600, height: 900});
  await page.waitForFunction(() => document.querySelectorAll("[data-chain-pick]:checked").length === 2);
  eq(await page.locator(".cm-chains-band").count(), 2, "CAN-9: under 700 pixels wide, two chains");
  eq(await page.locator("[data-chain-pick]:disabled").count(), options.length - 2, "CAN-9: and a third is refused");
  await page.setViewportSize({width: 1400, height: 900});
  const kept = await shownChains();
  await page.reload();
  await page.locator(".cm-chains-band").first().waitFor({timeout: 60000});
  eq(await shownChains(), kept, "OUT-3: a reload keeps the chains shown");
  eq(errors, [], "no page errors with several chains");

  /* 5. Back to Inspect. */
  await page.locator("[data-action=graph-mode][data-mode=inspect]").click();
  ok(await page.locator("#cm-graph").isVisible(), "back in Inspect, the radial canvas returns");
  ok(!(await page.locator("#cm-chain-host").isVisible()), "and the chain canvas goes");
  eq(errors, [], "no page errors");

  /* 6. THE LIBRARY'S FOURTH VIEW (ROB-632; Rob, 2026-12-11: "a fourth view option within the library"). Chains sits
     beside List, Sheet and Table and mounts the same canvas for a deck (crankmagic-chains-view.js). */
  await page.goto(`${base}/index.html#cards?view=sheet`);
  const libSwitch = page.locator(".cm-view-switch").first();
  await libSwitch.waitFor({timeout: 60000});
  eq(await libSwitch.locator("button").allTextContents(), ["List", "Sheet", "Table", "Chains"], "ROB-632: the Library's views are List, Sheet, Table and Chains");
  await libSwitch.getByRole("button", {name: "Chains"}).click();
  await page.locator("[name=chainsDeck]").waitFor();
  eq(await page.locator(".cm-view-switch").first().getByRole("button", {name: "Chains"}).getAttribute("aria-pressed"), "true", "ROB-632: Chains is the view shown");
  ok(await page.locator(".cm-lib-chains-pick").isVisible() && !(await page.locator(".cm-chains").count()), "ROB-632: with no deck chosen, it asks for one and draws nothing");
  await page.locator("[name=chainsDeck]").selectOption(D6);
  await page.locator(".cm-lib-chains [data-chain-mode=lanes]").waitFor({timeout: 90000});
  eq(await page.locator(".cm-lib-chains [data-chain-mode=lanes]").getAttribute("aria-pressed"), "true", "ROB-632: the deck's saved state is shared with Explore: it left D6 in Lanes, and the Library opens it there");
  await page.locator(".cm-lib-chains [data-chain-mode=steps]").click();
  await page.locator(".cm-lib-chains .cm-steps-head h3").waitFor();
  ok((await page.evaluate(() => location.hash)).includes("view=chains") && (await page.evaluate(() => decodeURIComponent(location.hash))).includes(`deck=${D6}`), "ROB-632: the address keeps the view and the deck");
  eq(await page.$$eval(".cm-lib-chains [data-chain-pick]", (bs) => bs.map((b) => b.closest("label").textContent.trim())), options.map((o) => o.text), "ROB-632: the same chains as Explore's Chains mode for D6");
  const libUntap = options.find((o) => o.text.startsWith("Untap · Krenko"));
  await page.locator(".cm-lib-chains .cm-chains-pick").click();
  await page.locator(`.cm-lib-chains [data-chain-pick][value="${libUntap.value}"]`).check();
  if (await page.locator(".cm-lib-chains .cm-chains-pickmenu").evaluate((d) => d.open)) await page.locator(".cm-lib-chains .cm-chains-pick").click();
  await page.locator(".cm-lib-chains .cm-steps-head h3", {hasText: "Untap · Krenko"}).waitFor();
  eq(await page.$$eval(".cm-lib-chains .cm-steps-step .cm-steps-name", (bs) => bs.map((b) => b.textContent)), ["Krenko, Mob Boss", "Goblin Bombardment", "Thornbite Staff"], "ROB-632: Krenko's Untap chain reads start to end in the Library, as in Explore");
  const libBox = await page.locator(".cm-lib-chains .cm-chain-host").boundingBox();
  ok(libBox && libBox.height >= 520, "ROB-632: the canvas takes the window's height under the tabs");
  await page.locator(".cm-lib-chains [data-chain-mode=lanes]").click();
  await page.locator(".cm-lib-chains .cm-chains-tile").first().waitFor();
  eq(await page.$$eval(".cm-lib-chains .cm-chains-lane h3", (hs) => hs.map((h) => h.textContent)), ["Starter", "Engine", "Multiplier", "Payoff"], "ROB-632: Lanes too");
  await page.locator(".cm-lib-chains [data-chain-mode=steps]").click();
  await page.locator(".cm-view-switch").first().getByRole("button", {name: "List"}).click();
  await page.waitForFunction(() => !location.hash.includes("view=chains"));
  await page.locator(".cm-chains").first().waitFor({state: "detached", timeout: 10000}).catch(() => {});
  ok(!(await page.locator(".cm-chains").count()), "ROB-632: List leaves Chains, and the canvas goes with it");
  eq(errors, [], "no page errors in the Library's Chains view");
  await context.close();
} finally {
  await close();
}
console.log(`explore-chains: ${checks} checks passed — D6's chains in Explore's fourth mode, picked, read, dragged and zoomed, extended, undone, reloaded, exported and saved to a group, then shown with Death payoff, bridged and capped; and the same chains as the Library's fourth view, Chains (ROB-632).`);
