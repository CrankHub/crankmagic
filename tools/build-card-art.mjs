/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE CARD PICTURES (ROB-660): which picture on Scryfall's image host draws each card the game can play.
 *
 * Rob, 2026-12-17: "Some card images aren't loading in the game." The board drew a card from its catalog record when
 * data/cards.json had one (2,548 cards, every one a cards.scryfall.io link) and otherwise from
 * api.scryfall.com/cards/named?exact=<name>&format=image: one API request per card on the table. Three in four of the
 * engine's cards (5,494 of 7,322 on 2026-12-17, Ni'Var Science Academy and Stonybrook Banneret among them) had no record.
 * Scryfall's API answers some of those with a 503 (its "Offline for Maintenance" page, seen the same day), and a picture
 * that failed once was never asked for again.
 *
 * cards.scryfall.io is Scryfall's image host, served apart from the API. This writes data/card-art.json: for every card in
 * game/engine/cards/, its picture as data/graph.json already carries it -- the Scryfall printing id and image timestamp,
 * "<id>?<ts>", the form graph-payload.js turns into https://cards.scryfall.io/normal/front/<i>/<d>/<id>.jpg?<ts> -- and the
 * names of the cards whose back face is a picture of its own (a transforming or modal double-faced card), whose back is
 * the same path under back/. The board asks the image host directly, and the API is off the play path.
 *
 * WHERE THE PICTURE COMES FROM. data/graph.json, by oracle id: no network, and the same printing the rest of the app shows.
 * A card the graph does not hold yet (one loaded before the graph's next refresh) is asked of Scryfall's /cards/collection
 * by oracle id; a card neither knows fails the run by name.
 *
 *   node tools/build-card-art.mjs            write data/card-art.json (network only for cards data/graph.json lacks)
 *   node tools/build-card-art.mjs --check    no network: exit 1 if a card the engine plays has no picture in the file, the
 *                                            file names a card the engine no longer has, or an entry is not "<id>?<ts>"
 *
 * curl, not fetch(): the same host-allowlist note graph/ingest/01-fetch.mjs carries.
 */

import {readFileSync, writeFileSync, existsSync} from "node:fs";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {loadCardScripts} from "../game/tools/engine-cards.mjs";
import {stamp} from "./lib/envelope.mjs";

const run = promisify(execFile);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "card-art.json");
const SCHEMA = "card-art@1", GENERATOR = "tools/build-card-art.mjs";
export const BASE = "https://cards.scryfall.io/normal/";
/* The layouts whose back face Scryfall pictures on its own (image_uris per face). An adventure, a split card, a flip card
   and a preparation card are one picture; a meld card's back is another card. */
export const TWO_PICTURES = new Set(["transform", "modal_dfc", "reversible_card", "double_faced_token"]);
export const IMG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\?\d+$/;
const BATCH = 75;   // Scryfall's /cards/collection limit
const read = (file) => JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));

/** Every card the engine plays, as {name, oracleId}. */
export function engineCards() {
  const cards = new Map();
  for (const {script} of loadCardScripts()) {
    const {name, oracleId} = script.identity || {};
    if (name && !cards.has(name)) cards.set(name, oracleId || null);
  }
  return cards;
}

/** A Scryfall image URL on the host -> "<id>?<ts>", or null. */
export function imgOf(url) {
  const m = typeof url === "string" && url.match(/^https:\/\/cards\.scryfall\.io\/normal\/(?:front|back)\/[0-9a-f]\/[0-9a-f]\/([0-9a-f-]{36})\.jpg\?(\d+)$/);
  return m ? `${m[1]}?${m[2]}` : null;
}

async function collection(oracleIds) {
  const body = JSON.stringify({identifiers: oracleIds.map((id) => ({oracle_id: id}))});
  for (let attempt = 0; ; attempt++) {
    try {
      const {stdout} = await run("curl", ["-sS", "--fail", "--max-time", "60", "-X", "POST",
        "-H", "Content-Type: application/json", "-H", "Accept: application/json",
        "-H", "User-Agent: CrankMagic/1.0 (personal Commander workshop)",
        "--data-binary", body, "https://api.scryfall.com/cards/collection"], {maxBuffer: 64 * 1024 * 1024});
      return JSON.parse(stdout).data || [];
    } catch (error) {
      if (attempt >= 4) throw error;   // a 429 or 503: wait longer each time, and give up after five
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    }
  }
}

function check(cards) {
  if (!existsSync(OUT)) { console.log("data/card-art.json does not exist. Run: node tools/build-card-art.mjs"); process.exit(1); }
  const file = read("data/card-art.json"), held = file.cards || {};
  const missing = [...cards.keys()].filter((n) => !held[n]);
  const stale = Object.keys(held).filter((n) => !cards.has(n));
  const malformed = Object.entries(held).filter(([, v]) => !IMG.test(v)).map(([n]) => n);
  const strayBacks = (file.backs || []).filter((n) => !held[n]);
  const problems = [
    missing.length && `${missing.length} engine cards have no picture: ${missing.slice(0, 10).join(", ")}${missing.length > 10 ? ", …" : ""}`,
    stale.length && `${stale.length} entries name a card the engine no longer has: ${stale.slice(0, 10).join(", ")}`,
    malformed.length && `${malformed.length} entries are not "<id>?<ts>": ${malformed.slice(0, 5).join(", ")}`,
    strayBacks.length && `${strayBacks.length} backs name a card with no picture: ${strayBacks.slice(0, 5).join(", ")}`,
    file.base !== BASE && `base is ${file.base}, not ${BASE}`,
    file.count !== Object.keys(held).length && `count is ${file.count}, but the file holds ${Object.keys(held).length}`
  ].filter(Boolean);
  if (problems.length) { problems.forEach((p) => console.log(p)); console.log("Run: node tools/build-card-art.mjs"); process.exit(1); }
  console.log(`data/card-art.json: every one of the engine's ${cards.size} cards has a picture on the image host (${(file.backs || []).length} with a back)`);
}

async function main() {
  const cards = engineCards();
  if (process.argv.includes("--check")) return check(cards);

  const graph = new Map(read("data/graph.json").cards.filter((c) => c.img).map((c) => [c.id, c.img]));
  const layout = new Map(read("data/engine/oracle.json").cards.map((c) => [c.id, c.layout]));
  const out = {}, backs = [], ask = [];
  for (const [name, oracle] of cards) {
    const img = graph.get(oracle);
    if (img && IMG.test(img)) out[name] = img; else ask.push([name, oracle]);
    if (TWO_PICTURES.has(layout.get(oracle))) backs.push(name);
  }
  console.log(`${cards.size} engine cards; ${cards.size - ask.length} from data/graph.json; asking Scryfall for ${ask.length}`);

  const unmatched = [];
  for (let i = 0; i < ask.length; i += BATCH) {
    const slice = ask.slice(i, i + BATCH);
    const found = new Map((await collection(slice.map(([, o]) => o).filter(Boolean))).map((c) => [c.oracle_id, c]));
    for (const [name, oracle] of slice) {
      const card = found.get(oracle);
      const img = card && imgOf((card.image_uris && card.image_uris.normal) || (card.card_faces && card.card_faces[0].image_uris && card.card_faces[0].image_uris.normal));
      if (img) out[name] = img; else unmatched.push(name);
    }
    await new Promise((r) => setTimeout(r, 120));   // Scryfall asks for 50-100ms between calls
  }

  const names = Object.keys(out).sort((a, b) => a.localeCompare(b));
  const head = stamp(SCHEMA, GENERATOR, {
    source: "data/graph.json img by oracle id (Scryfall's printing id and image timestamp); Scryfall /cards/collection for a card the graph lacks",
    base: BASE,
    backs: backs.filter((n) => out[n]).sort((a, b) => a.localeCompare(b)),
    cards: "@CARDS@"
  }, {count: names.length});
  // One card to a line, so a card load's diff is its new cards and nothing else.
  const body = names.map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(out[n])}`).join(",\n");
  writeFileSync(OUT, JSON.stringify(head, null, 1).replace('"@CARDS@"', `{\n${body}\n }`) + "\n", "utf8");
  console.log(`wrote data/card-art.json: ${names.length} cards, ${head.backs.length} with a back`);
  if (unmatched.length) { console.log(`no picture found for ${unmatched.length}: ${unmatched.join(", ")}`); process.exitCode = 1; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
