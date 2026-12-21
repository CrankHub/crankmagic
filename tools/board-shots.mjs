/* BOARD SHOTS: a screenshot and the measurements of the Play board, on a recorded mid-game view with real card pictures.
   For UI work on the board (ROB-671): the picture goes to Rob at each iteration, the numbers into the PR.

     node tools/board-shots.mjs --out <dir> [--name <file stem>] [--view focus|full] [--size 1920x1080]
                                [--index 30] [--tilt <0-90>] [--css <file>] [--drawers]

   --out    where the .png and .json go: a folder outside the repository (nothing here ignores a folder of shots)
   --size   the window; 390x844 and the like draw the phone board, whatever --view says

   --view   the board's view kept on the device (focus, or full for 3D)
   --index  which view of docs/reference/replit-sample-views.json is shown (30 is a busy battlefield, 5 an early turn)
   --tilt   Camera's Tilt, as its slider reads it (kept under every tilt key the board has had, so it applies)
   --css    a stylesheet injected after the board is drawn: a trial of a look before it is written into the app
   --drawers leaves the Actions and Stack drawers as they open; without it both are shut

   The card pictures come from the network as they do in the app, so `pictures` can differ from run to run. Nothing here
   is a test: it asserts nothing. A machine without Playwright is an error here, not a skip. */
import {readFileSync, writeFileSync, mkdirSync, existsSync} from "node:fs";
import path from "node:path";
import {openBrowser, ROOT} from "../tests/uat/browser-runner.mjs";

const args = process.argv.slice(2), opt = (name, fallback = "") => {const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1] ?? fallback;};
const OUT = opt("out") && path.resolve(opt("out")), VIEW = opt("view", "focus"), INDEX = Number(opt("index", "30")), TILT = opt("tilt"), CSS = opt("css");
const [W, H] = opt("size", "1920x1080").split("x").map(Number), NAME = opt("name", `${VIEW}-${W}x${H}`), DRAWERS = args.includes("--drawers");
if (!OUT || !["focus", "full"].includes(VIEW) || !W || !H) {console.error("usage: node tools/board-shots.mjs --out <dir> [--view focus|full] [--size WxH] [--index n] [--tilt n] [--css file]"); process.exit(2);}
if (CSS && !existsSync(CSS)) {console.error(`no such stylesheet: ${CSS}`); process.exit(2);}
mkdirSync(OUT, {recursive: true});

process.env.BOARD_SHOTS_REQUIRED = "1";
const {browser, base, close} = await openBrowser({name: "board-shots", flag: "BOARD_SHOTS_REQUIRED"});
const sample = JSON.parse(readFileSync(path.join(ROOT, "docs/reference/replit-sample-views.json"), "utf8")).views[INDEX];
const html = readFileSync(path.join(ROOT, "index.html"), "utf8").replace("</head>", '<meta name="crankmagic-accounts" content="on"><meta name="crankmagic-play" content="cloud"></head>');
const table = {tableId: "boardshots01", phase: "playing", matchId: sample.matchId, away: [], blockers: [], rules: {},
  seats: sample.state.players.map((p) => ({seatId: p.playerId, name: p.name, kind: p.playerId === sample.seat ? "human" : "ai", you: p.playerId === sample.seat, occupied: true}))};

const context = await browser.newContext({viewport: {width: W, height: H}, reducedMotion: "reduce", serviceWorkers: "block"});
await context.addInitScript(([view, tilt]) => {
  localStorage.setItem("cm-board-view", view); localStorage.setItem("crankmagic-audio-muted", "true");
  if (tilt) for (const key of ["cm-board-tilt-v4", "cm-board-tilt-v5"]) localStorage.setItem(key, tilt);
}, [VIEW, TILT]);
const page = await context.newPage();
await page.route(`${base}/index.html*`, (r) => r.fulfill({contentType: "text/html", body: html}));
await page.route(`${base}/api/me`, (r) => r.fulfill({json: {email: "shots@example.com"}}));
await page.route(`${base}/api/library**`, (r) => r.fulfill({json: {head: null}}));
await page.route(`${base}/api/tables**`, (r) => r.fulfill({json: {table, now: Date.now()}}));
await page.route(/\/assets\/environments\/[^/?]+\.webm(\?.*)?$/, (r) => r.abort());
await page.routeWebSocket(/\/api\/tables\/boardshots01\/connect$/, (ws) => {ws.send(JSON.stringify({type: "view", view: sample}));});
await page.goto(`${base}/index.html#table?id=boardshots01`);
await page.locator("#cm-board .cm-stage-top, #cm-board .cm-phone-rail").first().waitFor({timeout: 60000});   /* the desktop board's top bar, or the phone board's rail */
await page.waitForTimeout(1500);
if (!DRAWERS) await page.evaluate(() => {for (const sel of ['[data-action="board-stage-rail"][aria-expanded="true"]', '[data-action="board-stage-side"][aria-expanded="true"]']) document.querySelector(sel)?.click();});
if (CSS) await page.addStyleTag({content: readFileSync(CSS, "utf8")});
await page.waitForTimeout(6000);   /* the card pictures, and the 3D table's first frames */
await page.evaluate(() => dispatchEvent(new Event("resize")));
await page.waitForTimeout(2500);
await page.screenshot({path: path.join(OUT, `${NAME}.png`)});
const measured = await page.evaluate(() => {
  const rect = (el) => {if (!el) return null; const b = el.getBoundingClientRect(); return {x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height)};};
  const layout = (el) => el ? [el.offsetWidth, el.offsetHeight] : null, font = (el) => el ? getComputedStyle(el).fontSize : null;
  const board = document.getElementById("cm-board"), front = document.querySelector(".cm-stage-big, .cm-stage-front, .cm-phone-battlefield"), mat = front?.querySelector(".cm-mat");
  const cards = [...(front?.querySelectorAll(".cm-board-cards .cm-bcard") || [])], upright = cards.find((c) => !c.classList.contains("is-tapped")), pile = front?.querySelector(".cm-board-pile .cm-bcard");
  const seen = (el) => {const s = getComputedStyle(el), b = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && b.width > 2 && b.height > 2;};
  return {view: board?.dataset.view, tilt: document.querySelector('[data-stage-camera="tilt"]')?.value ?? null, selected: rect(front),
    cards: cards.length, pictures: cards.filter((c) => c.querySelector("img")?.naturalWidth > 0).length,
    card: rect(upright), cardLayout: layout(upright), pile: rect(pile), pileLayout: layout(pile),
    battlefield: rect(front?.querySelector(".cm-board-field")), lands: rect(front?.querySelector(".cm-board-lands")), history: rect(front?.querySelector(".cm-board-band")),
    historyLine: font(front?.querySelector(".cm-board-band li")), historyHead: font(front?.querySelector(".cm-board-band h3")),
    /* the static words standing on the mats and the hand, as a person sees them: text with a letter in it, in the places such words stand.
       "Out of the game." is a seat's state, not a label, and is left out. ROB-674 empties this list. */
    words: [...board.querySelectorAll(".cm-mat-label, .cm-board-empty, .cm-board-group > h3, .cm-board-pile figcaption em, .cm-stage-hand-label, .cm-stage-hand-empty, .cm-board-band h3, .cm-board-band li.cm-muted")]
      .filter(seen).map((el) => [...el.childNodes].filter((n) => n.nodeType === 3 || !n.matches?.("button")).map((n) => n.textContent).join("").trim().replace(/\s+/g, " "))
      .filter((text) => /\p{L}/u.test(text) && text !== "Out of the game."),
    /* the game fits the window: how far the board's content runs past the board (tests/board-flat-views.mjs's measure) and the selected mat's past
       the mat; neither should be over 1. `page` is how much taller the document is than the window and whether a person can scroll it
       (html / body overflow-y: "hidden" or "clip" means they cannot). */
    scroll: {board: board ? board.scrollHeight - board.clientHeight : null, mat: mat ? mat.scrollHeight - mat.clientHeight : null,
      page: document.documentElement.scrollHeight - innerHeight, pageOverflow: `${getComputedStyle(document.documentElement).overflowY} / ${getComputedStyle(document.body).overflowY}`}};
});
writeFileSync(path.join(OUT, `${NAME}.json`), JSON.stringify(measured, null, 1));
console.log(NAME, JSON.stringify(measured));
await context.close();
await close();
