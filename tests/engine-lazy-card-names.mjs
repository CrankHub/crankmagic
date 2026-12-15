/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* engine-lazy-card-names (ROB-634): the card names a player may choose (game/engine/cards/card-names.mjs, 32,642 names,
 * 642 KB) are loaded for a game that holds a card naming a card (Tamiyo, Collector of Tales; ROB-586), and for no other.
 *
 * - Nothing the table runs imports them statically: effects/asking.mjs loads them (`loadCardNames`).
 * - The engine and the room load without them; a room whose game holds no such card never loads them.
 * - A room whose game holds one loads them as it starts, and again as it is restored in a process that never had them.
 * - A game that holds one and begins without them is refused as it begins (beginMulligans, beginGame), with what to do;
 *   loaded, the same game begins.
 *
 * Each check that needs the names unloaded runs in a fresh Node process: a module, once loaded, stays loaded. The tools'
 * card directory (game/tools/engine-cards.mjs) and the scenario runner load the names as they are imported, so the
 * children read definitions from game/engine/cards/definitions.mjs, as the cloud table does.
 *
 *   node tests/engine-lazy-card-names.mjs */

import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync, readdirSync, statSync} from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };

/* ---- nothing the table runs imports the card names statically ---- */
{
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) { if (!["tools", "tests", ".local", "node_modules"].includes(name)) walk(p); }
      else if (/\.(mjs|js)$/.test(name)) files.push(p);
    }
  };
  for (const dir of ["game", "cloud"]) walk(path.join(REPO, dir));
  const statically = files.filter((f) => /^\s*import\b[^;]*["'][^"']*card-names\.mjs["']/m.test(readFileSync(f, "utf8")));
  eq(statically.map((f) => path.relative(REPO, f)), [], "no module the table runs imports card-names.mjs statically");
  const asking = readFileSync(path.join(REPO, "game/engine/script/effects/asking.mjs"), "utf8");
  ok(asking.includes('await import("../../cards/card-names.mjs")'), "effects/asking.mjs loads them when asked (loadCardNames)");
}

/* A fresh process: `body` runs as a module with `R(p)`, the URL of a repository file, in scope; its stdout, as JSON. The
   repository's URL reaches it in the environment, never spliced into the code it runs. */
const REPO_URL = pathToFileURL(REPO + "/").href;
const PRELUDE = "const R = (p) => new URL(p, process.env.REPO_URL).href;\n";
function fresh(body, input = "") {
  const out = execFileSync(process.execPath, ["--stack-size=4000", "--input-type=module", "-e", PRELUDE + body],
    {cwd: REPO, input, encoding: "utf8", env: {...process.env, REPO_URL}, maxBuffer: 256 * 1024 * 1024});
  return JSON.parse(out.trim().split("\n").at(-1));
}

/* A room's storage as JSON, so a second process can restore the room the first started. */
const STORAGE = `
const map = new Map(Object.entries(JSON.parse(process.env.SAVED ?? "{}")));
const storage = {kind: "memory",
  async get(k) { return map.has(k) ? map.get(k) : null; }, async put(k, v) { map.set(k, v); },
  async delete(k) { return map.delete(k); }, async list(prefix = "") { return [...map.keys()].filter((k) => k.startsWith(prefix)).sort(); }};
const {tableDefinition} = await import(R("game/engine/cards/definitions.mjs"));
const {basicCards} = await import(R("game/room/room.mjs"));
const cards = (name) => tableDefinition(name) ?? basicCards(name);
const asking = await import(R("game/engine/script/effects/asking.mjs"));
`;
const seats = (withTamiyo) => JSON.stringify([
  {seatId: "rob", name: "Rob", pilot: "human", commander: [], cards: [...Array(withTamiyo ? 19 : 20).fill("Island"), ...(withTamiyo ? ["Tamiyo, Collector of Tales"] : [])]},
  {seatId: "maya", name: "Maya", pilot: "human", commander: [], cards: Array(20).fill("Swamp")}]);

/* ---- the engine and the room load without the names; a game holding no card that names one never loads them ---- */
{
  const r = fresh(`${STORAGE}
const before = asking.cardNamesLoaded();
const {startRoom} = await import(R("game/room/room.mjs"));
await import(R("game/engine/rules/turn.mjs"));
const room = await startRoom({storage, matchId: "lazy-none", cards, pod: {seats: ${seats(false)}}, seed: "lazy"});
console.log(JSON.stringify({before, after: asking.cardNamesLoaded(), waiting: room.waitingOn}));`);
  eq(r.before, false, "the engine loads without the card names");
  eq(r.after, false, "a room whose game holds no card that names a card never loads them");
  ok(typeof r.waiting === "string", "and that room's game is under way (a seat is asked)");
}

/* ---- a room whose game holds Tamiyo loads them as it starts; restored in a fresh process, it loads them again ---- */
{
  const started = fresh(`${STORAGE}
const {startRoom} = await import(R("game/room/room.mjs"));
const room = await startRoom({storage, matchId: "lazy-tamiyo", cards, pod: {seats: ${seats(true)}}, seed: "lazy"});
console.log(JSON.stringify({loaded: asking.cardNamesLoaded(), waiting: room.waitingOn, saved: Object.fromEntries(map)}));`);
  eq(started.loaded, true, "a room whose game holds Tamiyo loads the card names as it starts");
  ok(typeof started.waiting === "string", "and its game is under way");
  const saved = JSON.stringify(started.saved);
  const restored = JSON.parse(execFileSync(process.execPath, ["--stack-size=4000", "--input-type=module", "-e",
    `${PRELUDE}${STORAGE}
const before = asking.cardNamesLoaded();
const {openRoom} = await import(R("game/room/room.mjs"));
const room = await openRoom({storage, matchId: "lazy-tamiyo", cards});
console.log(JSON.stringify({before, after: asking.cardNamesLoaded(), waiting: room.waitingOn}));`],
  {cwd: REPO, encoding: "utf8", env: {...process.env, REPO_URL, SAVED: saved}, maxBuffer: 256 * 1024 * 1024}).trim().split("\n").at(-1));
  eq(restored.before, false, "the restoring process starts without the card names");
  eq(restored.after, true, "restored, the room whose game holds Tamiyo loads them again");
  eq(restored.waiting, started.waiting, "and the same seat is asked as when it was saved");
}

/* ---- a game holding Tamiyo that begins without the names is refused as it begins, with what to do ---- */
{
  const r = fresh(`
const {tableDefinition} = await import(R("game/engine/cards/definitions.mjs"));
const {createState, addObject} = await import(R("game/engine/state/index.mjs"));
const {beginGame} = await import(R("game/engine/rules/turn.mjs"));
const {beginMulligans} = await import(R("game/engine/rules/mulligan.mjs"));
const {createRng} = await import(R("game/engine/rng.mjs"));
const asking = await import(R("game/engine/script/effects/asking.mjs"));
const game = () => { const s = createState({matchId: "lazy", seed: "lazy", players: [{name: "Rob"}, {name: "Maya"}]});
  addObject(s, {...tableDefinition("Tamiyo, Collector of Tales"), card: "Tamiyo, Collector of Tales", owner: 0, controller: 0}, "library", 0); return s; };
const plain = () => { const s = createState({matchId: "lazy", seed: "lazy", players: [{name: "Rob"}, {name: "Maya"}]});
  addObject(s, {...tableDefinition("Llanowar Elves"), card: "Llanowar Elves", owner: 0, controller: 0}, "library", 0); return s; };
const refusal = (f) => { try { f(); return null; } catch (e) { return e.message; } };
const out = {
  plainGame: refusal(() => beginGame(plain())),
  game: refusal(() => beginGame(game())),
  mulligans: refusal(() => beginMulligans(game(), createRng("lazy"))),
  asked: refusal(() => asking.cardNamesAllowed({nonTypes: ["Land"]})),
};
await asking.loadCardNames();
out.loadedGame = refusal(() => beginGame(game()));
out.loadedMulligans = refusal(() => beginMulligans(game(), createRng("lazy")));
console.log(JSON.stringify(out));`);
  eq(r.plainGame, null, "a game holding no card that names a card begins without the names");
  ok(/names a card/.test(r.game ?? "") && /loadCardNames/.test(r.game ?? ""), `beginGame refuses a game holding Tamiyo without the names, saying what to do: ${r.game}`);
  ok(/names a card/.test(r.mulligans ?? "") && /loadCardNames/.test(r.mulligans ?? ""), `beginMulligans refuses it the same way: ${r.mulligans}`);
  ok(/not loaded/.test(r.asked ?? ""), `asked for names before they are loaded, the engine says so: ${r.asked}`);
  eq(r.loadedGame, null, "loaded, the same game begins");
  eq(r.loadedMulligans, null, "and its mulligans begin");
}

console.log(`engine-lazy-card-names: ${checks} checks passed -- the card names load for a game that names a card (ROB-634): not with the engine or the room, as a room holding Tamiyo starts and is restored, and a game that needs them and begins without them is refused as it begins`);
