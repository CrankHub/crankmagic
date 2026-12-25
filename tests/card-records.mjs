/* ONE CARD RECORD, MANY LENSES. data/cards.json is the record set and tools/build-card-records.mjs
 * its one producer; data/card-facts.json and the graph's card block are lenses over it. This
 * suite pins what "derives from" means: the facts table is a projection of the records, the
 * graph's price, body and terms equal the record's for every card the bake knows, every
 * record has one identity and one dated price, a body sits only on a creature, and every
 * name the library and the guides use resolves to a record. The builder's own --check
 * (run by tests/generators.mjs) proves the committed files are what a rebuild would write;
 * this suite proves the rebuild is the right one. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {ROOT} from "../schema/index.mjs";

const require = createRequire(import.meta.url);
const Payload = require(path.join(ROOT, "graph-payload.js"));
const read = (f) => JSON.parse(readFileSync(path.join(ROOT, f), "utf8"));
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const cards = read("data/cards.json"), facts = read("data/card-facts.json").cards, graph = Payload.unpack(read("data/graph.json"));
const records = cards.cards;
const byName = new Map(records.map((r) => [r.name, r]));
for (const r of records) if (r.name.includes(" // ") && !byName.has(r.name.split(" // ")[0])) byName.set(r.name.split(" // ")[0], r);
const TERMS = ["roles", "requires", "causes", "triggers", "produces", "multiplies", "grants", "extends", "mechanics", "tribes", "wants", "makes", "wantsStat", "offersStat"];
const sorted = (a) => JSON.stringify([...(a || [])].sort());

/* Identity: one record per name, one oracle id per record, no two records one oracle id. */
ok(new Set(records.map((r) => r.name)).size === records.length, "one record per name");
ok(records.every((r) => /^[0-9a-f-]{36}$/.test(r.oracleId)), "every record carries an oracle id");
ok(new Set(records.map((r) => r.oracleId)).size === records.length, "no two records share an oracle id");
ok(records.every((r) => r.priceUpdated === "" ? r.price === null : /^\d{4}-\d{2}-\d{2}/.test(r.priceUpdated)), "a price carries its date, and a missing price no date");
ok(records.every((r) => /Creature|Vehicle/.test(r.typeLine) || (r.power === null && r.toughness === null)), "a body sits only on a creature or a vehicle");
const creatures = records.filter((r) => /Creature/.test(r.typeLine));
ok(creatures.every((r) => r.power !== null && r.toughness !== null), `every creature has its printed body (${creatures.length} creatures)`);

/* The facts table is a projection: same facts, same price, same pictures, keyed as the
   archive master names the card. */
let projected = 0;
for (const [name, f] of Object.entries(facts)) {
  const r = byName.get(name);
  ok(r, `facts table names ${name}, which is not a record`);
  for (const k of ["manaCost", "typeLine", "power", "toughness", "loyalty", "oracleText", "rarity", "setName", "setCode", "price"]) assert.deepEqual(f[k] ?? null, r[k] ?? null, `${name}.${k} in the facts table equals the record`);
  assert.deepEqual([f.small, f.normal, f.url], [r.imageSmall, r.image, r.tcgplayerUrl], `${name}: the facts table's pictures and link are the record's`);
  projected += 1;
}
checks += 2;

/* The graph's card block agrees with the record wherever the bake knows the card. */
const graphById = new Map(graph.cards.map((c) => [c.id, c]));
let aligned = 0, priced = 0;
for (const r of records) {
  const g = graphById.get(r.oracleId); if (!g) continue;
  aligned += 1;
  for (const field of TERMS) assert.equal(sorted(g[field]), sorted(r[field]), `${r.name}.${field}: the graph's terms equal the record's`);
  if (g.price != null) { priced += 1; assert.equal(g.price, r.price, `${r.name}: one price in the graph and the record`); }
  if (r.power !== null) assert.equal(String(g.pow), String(r.power), `${r.name}: the graph's power is the record's`);
}
ok(aligned > records.length * 0.95, `the bake knows nearly every record (${aligned} of ${records.length})`);
ok(priced > aligned * 0.9, `the bake prices nearly every record it knows (${priced} of ${aligned})`);
checks += 2;

/* Every name the library and the guides use resolves to a record. */
const live = read("data/live-load.json");
const named = new Set();
for (const d of live.decks) { named.add(d.commander); for (const c of Array.isArray(d.cards) ? d.cards : Object.keys(d.cards)) named.add(typeof c === "string" ? c : c.name); }
for (const g of read("data/deck-guides.json").decks) named.add(g.commander);
const strays = [...named].filter((n) => n && !byName.get(n));
ok(strays.length === 0, `every deck and guide name resolves to a record (missing: ${strays.slice(0, 5).join(", ")})`);

/* Every card the library holds anywhere -- in a box, on the bench, ordered, on the buy list, paid for, on the upgrade path --
   resolves too, not only the deck lists (ROB-626, 2026-12-09: 173 bench and upgrade cards had no record, Ghalta the
   Unstoppable and Ghalta the Immovable among them, because a refresh re-read only the records it held). */
{
  const held = new Set();
  const rows = (list) => (Array.isArray(list) ? list : []).forEach((row) => held.add(Array.isArray(row) ? row[0] : row && (row.name || row.card)));
  for (const list of Object.values((live.owned && live.owned.inDeck) || {})) rows(list);
  rows(live.owned && live.owned.bench); rows(live.ordered); rows(live.buy);
  for (const keyed of [live.paid, live.metadata, live.prints]) Object.keys(keyed || {}).forEach((n) => held.add(n));
  for (const u of live.upgrades || []) { held.add(u.card); held.add(u.replaces); }
  const bare = [...held].filter((n) => typeof n === "string" && n && !byName.get(n));
  ok(bare.length === 0, `every card the library holds resolves to a record (${held.size} names; missing ${bare.length}: ${bare.slice(0, 5).join(", ")})`);
  const source = readFileSync(path.join(ROOT, "tools/build-card-records.mjs"), "utf8");
  ok(/libraryNames/.test(source.slice(source.indexOf("const wanted"), source.indexOf("const fetched"))), "a refresh reads the library's names, so a card added to the library gets a record on the next refresh");
}

/* The commanders of New from Wizards have records, and so pictures: the strip's hover draws them from the record set, not from
   a live Scryfall address (ROB-548: the Star Trek decks' commanders had none, and tests/precons.mjs could not draw the hover). */
{
  const latest = read("data/precons-latest.json");
  const commanders = [...new Set(latest.decks.flatMap((d) => d.commander.map((x) => x.name)))];
  ok(commanders.length > 0, "precons-latest.json names commanders");
  const bare = commanders.filter((n) => !(byName.get(n) && byName.get(n).image));
  ok(bare.length === 0, `every New from Wizards commander has a record with a picture (missing: ${bare.join(", ")})`);
}

/* The producer's Scryfall call sends its body to curl on stdin. As an argument ("-d", body) it passes through Windows' ANSI code
   page, "Dáin, Lord of the Iron Hills" arrives as invalid UTF-8 and Scryfall answers 400, so the records step of a refresh failed
   on Personal-HP (ROB-548, 2026-11-24; the same batch is 200 on stdin). The 2,372 names carry accented ones today. */
{
  const source = readFileSync(path.join(ROOT, "tools/build-card-records.mjs"), "utf8");
  const call = source.slice(source.indexOf("function fetchRecords"), source.indexOf("MANA VALUE BELONGS IN THE RECORD"));
  ok(/"--data-binary", "@-"/.test(call) && /input: body/.test(call), "the records call sends its body to curl on stdin (--data-binary @-)");
  ok(!/"-d", body/.test(call), "the records call never passes the body as a command-line argument");
  ok(records.some((r) => /[^\x00-\x7f]/.test(r.name)), "the record set does carry accented names, so the stdin rule is not idle");
}

console.log(`card-records: ${checks} checks passed —${records.length} records, ${projected} projected into the facts table, ${aligned} aligned with the graph (${priced} priced), ${named.size} library and guide names resolved.`);
