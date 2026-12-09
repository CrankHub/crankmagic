/* SEVERAL CHAINS AT ONCE (ROB-624, phase 4 of the chain canvas), held to Rob's nine decks.
 *
 * Over every pair of chains in D1 to D9 (tests/fixtures/chain-decks-2026-12-08.json), and the
 * first four of each deck together:
 *
 *   CAN-9   one band per chain, stacked top to bottom without overlap; every tile inside its
 *           band; no two tiles overlap. One chain alone is drawn exactly as phase 2 drew it.
 *   CAN-11  the commander drawn once, on the left, as tall as every band it belongs to, and
 *           every one of its lines in those bands drawn from or into that tile; in a blink
 *           chain where it is a blink target (CHN-9) it is also a tile in that band, linked.
 *   MUL-1   a card's badges name exactly the other bands that trigger it, through cards not
 *           in its own band, even when it is in that band too (Rob, 2026-12-08: "Yes, badge it
 *           too"), worked out here pair by pair.
 *   MUL-2   an open badge draws its joins, each named; closed, they go.
 *   MUL-3   a card in two bands is a tile in each, linked once per extra copy.
 *   ADD-5, ADD-6  a candidate's chips are the other chains it joins, worked out here; the list
 *           runs chains touched, then strength, then name. Rob's exit test on D6: Untap with
 *           Death payoff has bridges, and the top card that could follow Krenko touches both.
 * The page itself is tests/explore-chains.mjs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import path from "node:path";
import {ROOT} from "../schema/index.mjs";

const require = createRequire(import.meta.url);
const S = require(path.join(ROOT, "crankmagic-strategies.js"));
const Lp = require(path.join(ROOT, "crankmagic-loops.js"));
const C = require(path.join(ROOT, "crankmagic-chains.js"));
const V = require(path.join(ROOT, "crankmagic-chain-canvas.js"));
const graph = require(path.join(ROOT, "graph-payload.js")).unpack(JSON.parse(readFileSync(path.join(ROOT, "data/graph.json"), "utf8")));
/* The engine's word on what each loop engine resets (ROB-624), as the page loads it before the graph. */
const sandbox = {CrankRules: require(path.join(ROOT, "crankmagic-rules.js")), CrankLoops: Lp, CrankStrategies: S, CrankChainEngine: require(path.join(ROOT, "crankmagic-chain-engine.js"))};
new Function("globalThis", "window", readFileSync(path.join(ROOT, "crankmagic-graph.js"), "utf8"))(sandbox, sandbox);
globalThis.CrankGraph = sandbox.CrankGraph;
const G = sandbox.CrankGraph;
const fixture = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/chain-decks-2026-12-08.json"), "utf8"));

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const fold = (s) => String(s).toLowerCase().replace(/[’']/g, "");
const byName = new Map(graph.cards.map((c) => [fold(c.name), c]));
const byId = new Map(graph.cards.map((c) => [c.id, c]));
const rowOf = (name) => byName.get(fold(name)) || byName.get(fold(String(name).split(" // ")[0]));
const decks = fixture.decks.map((d) => {
  const rows = [...new Map(d.cards.map((c) => rowOf(c.name)).filter(Boolean).map((r) => [r.id, r])).values()];
  const commander = rowOf(d.commander);
  const model = {S, loops: Lp, commanders: commander ? [commander.id] : []};
  return {id: d.id, rows, commander, model, chains: C.find(rows, G.relate, model).chains};
});
const membersOf = (chain) => chain.nodes.map((n) => byId.get(n.id));
const joined = (d, x, y) => C.edgesAmong([x, y], G.relate, d.model).some((e) => e.from === x.id && e.to === y.id);
const loopJoins = (a, b) => { const r = G.relate(a, b); return r ? Lp.edgesOf(r).length + (r.multiplied || []).length : 0; };
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const startsAt = (p) => p.match(/^M(-?[0-9.]+),(-?[0-9.]+)/).slice(1).map(Number);
const endsAt = (p) => p.match(/(-?[0-9.]+),(-?[0-9.]+)$/).slice(1).map(Number);

/* MUL-1 by hand: every ordered pair x in A and not B, y in B and not A, with a loop join x to y. */
function expectedBridges(d, list) {
  const out = [];
  for (const A of list) for (const B of list) {
    if (A === B) continue;
    const inA = new Set(A.nodes.map((n) => n.id));
    for (const y of membersOf(B)) for (const x of membersOf(A)) if (x.id !== y.id && !inA.has(y.id) && joined(d, y, x)) out.push([y.id, x.id, B.id, A.id].join("|"));
  }
  return out.sort();
}

let combos = 0, bridgeCount = 0, badgeCount = 0, linkCount = 0, spans = 0, fanned = 0;
const check = (d, list) => {
  const tag = `${d.id} ${list.map((c) => c.label).join(" + ")}`;
  const bridges = C.bridges(list.map((c) => ({id: c.id, members: membersOf(c)})), G.relate, d.model);
  eq(bridges.map((b) => [b.from, b.to, b.fromChain, b.toChain].join("|")).sort(), expectedBridges(d, list), `${tag}: MUL-1, the bridges are exactly the loop joins from a chain's own cards into the other's`);
  bridgeCount += bridges.length;
  const L = V.stack(list, {bridges});
  eq(JSON.stringify(V.stack(list, {bridges})), JSON.stringify(L), `${tag}: the same picture twice`);
  combos++;

  /* CAN-9: bands, stacked. */
  eq(L.bands.length, list.length, `${tag}: a band per chain`);
  const cmdId = d.commander ? d.commander.id : "";
  const hasCmd = (c) => c.nodes.some((n) => n.id === cmdId);
  eq(L.bands.map((b) => b.id), [...list.filter(hasCmd), ...list.filter((c) => !hasCmd(c))].map((c) => c.id), `${tag}: the commander's bands come first, then the rest in the order picked`);
  for (let i = 1; i < L.bands.length; i++) ok(L.bands[i].y >= L.bands[i - 1].y + L.bands[i - 1].h, `${tag}: band ${i + 1} sits below band ${i}`);
  ok(new Set(L.bands.map((b) => b.index)).size === L.bands.length, `${tag}: each band its own color`);
  for (const t of L.tiles) {
    if (t.span) continue;
    const b = L.bands.find((x) => x.id === t.band);
    ok(t.x >= b.x && t.x + t.w <= b.x + b.w && t.y >= b.y && t.y + t.h <= b.y + b.h, `${tag}: ${t.id} sits inside its band`);
  }
  for (let i = 0; i < L.tiles.length; i++) for (let j = i + 1; j < L.tiles.length; j++) ok(!overlaps(L.tiles[i], L.tiles[j]), `${tag}: ${L.tiles[i].key} and ${L.tiles[j].key} do not overlap`);
  for (const c of list) for (const n of c.nodes) {
    if (n.id === cmdId && !n.blinkTarget) continue;
    ok(L.tiles.some((t) => t.band === c.id && (t.id === n.id || (t.more && t.lane === n.lane))), `${tag}: ${n.name} is drawn in ${c.label}, or folded in its lane`);
  }

  /* CAN-11: the commander once, as tall as its bands, every line of its drawn from or into it. */
  const cmdBands = L.bands.filter((b) => list.find((c) => c.id === b.id).nodes.some((n) => n.id === cmdId));
  if (cmdBands.length) {
    const span = L.span;
    ok(span && span.id === cmdId, `${tag}: the commander is the tall tile`);
    const inside = list.filter((c) => c.nodes.some((n) => n.id === cmdId && n.blinkTarget)).length;
    eq(L.tiles.filter((t) => t.id === cmdId).length, 1 + inside, `${tag}: the commander is drawn once, and again only inside a blink chain where it is a blink target`);
    ok(span.x + span.w < Math.min(...L.tiles.filter((t) => !t.span).map((t) => t.x)), `${tag}: the commander stands left of every band`);
    ok(span.y <= cmdBands[0].top && span.y + span.h >= cmdBands[cmdBands.length - 1].bottom - 1, `${tag}: the commander spans every band it belongs to`);
    const right = span.x + span.w;
    for (const c of list) {
      const n = c.nodes.find((x) => x.id === cmdId);
      if (!n || n.blinkTarget) continue;
      const drawn = [...L.edges, ...L.arcs].filter((x) => x.band === c.id && (x.from === cmdId || x.to === cmdId));
      for (const e of [...c.edges, ...(c.returns || [])]) {
        if ((e.from !== cmdId && e.to !== cmdId) || e.from === e.to) continue;
        const other = e.from === cmdId ? e.to : e.from;
        const t = L.tiles.find((x) => x.band === c.id && (x.id === other || (x.more && x.lane === c.nodes.find((m) => m.id === other).lane)));
        ok(drawn.some((x) => x.says === e.says && (e.from === cmdId ? x.to === t.id : x.from === t.id)), `${tag}: ${e.from === cmdId ? "Krenko-side" : "into-commander"} line '${e.says}' with ${other} in ${c.label} is drawn`);
      }
      for (const x of drawn) {
        if (x.from === cmdId) eq(startsAt(x.path)[0], right, `${tag}: a line from the commander leaves its right edge`);
        else eq(endsAt(x.path)[0], right, `${tag}: a line into the commander lands on its right edge`);
        fanned++;
      }
    }
    spans++;
  } else ok(!L.span, `${tag}: no commander, no tall tile`);

  /* MUL-3: the copies of a card, linked. */
  const copies = new Map();
  for (const t of L.tiles) if (t.node) copies.set(t.id, (copies.get(t.id) || 0) + 1);
  const extra = [...copies.values()].reduce((s, k) => s + k - 1, 0);
  eq(L.links.length, extra, `${tag}: one link per extra copy of a card`);
  linkCount += extra;

  /* MUL-1: badges, from the bridges by hand. */
  for (const t of L.tiles) {
    if (!t.node) continue;
    const mine = t.span ? t.bands : [t.band];
    const want = new Set();
    for (const c of list) {
      if (mine.includes(c.id)) continue;
      const own = c.nodes.filter((n) => !mine.some((b) => list.find((x) => x.id === b).nodes.some((m) => m.id === n.id))).map((n) => byId.get(n.id));
      const x = byId.get(t.id);
      if (own.some((y) => joined(d, y, x))) want.add(c.id);
    }
    eq(L.badges.filter((b) => b.tile === t.key).map((b) => b.to).sort(), [...want].sort(), `${tag}: ${t.node.name}'s badges are the bands it bridges to`);
    badgeCount += want.size;
  }
  for (const b of L.badges) eq(b.toIndex, L.bands.find((x) => x.id === b.to).index, `${tag}: a badge wears its band's color`);

  /* MUL-2: open every badge, every line named; none open, none drawn. */
  eq(L.bridges.length, 0, `${tag}: no badge open, no bridge line`);
  if (L.badges.length) {
    const open = V.stack(list, {bridges, open: new Set(L.badges.map((b) => b.key))});
    ok(open.bridges.length >= L.badges.length, `${tag}: every open badge draws at least one line`);
    ok(open.bridges.every((b) => b.label.text === b.says && b.says), `${tag}: every bridge line is named by its event`);
    ok(open.bridges.every((b) => bridges.some((x) => x.from === b.from && x.to === b.to)), `${tag}: every bridge line is a bridge the model found`);
  }
};

for (const d of decks) {
  for (let i = 0; i < d.chains.length; i++) for (let j = i + 1; j < d.chains.length; j++) check(d, [d.chains[i], d.chains[j]]);
  if (d.chains.length >= 3) check(d, d.chains.slice(0, Math.min(4, d.chains.length)));
  /* One chain alone is phase 2's picture. */
  for (const c of d.chains.slice(0, 2)) {
    const one = V.stack([c], {}), lay = V.layout(c, {});
    eq(one.tiles.map((t) => [t.id, t.x, t.y]), lay.tiles.map((t) => [t.id, t.x, t.y]), `${d.id} ${c.label}: alone, drawn as before`);
    ok(!one.multi && !one.span && !one.badges.length, `${d.id} ${c.label}: alone, no tall commander and no badges`);
  }
}

/* CHN-9 inside a band: a blink chain where the commander is a blink target keeps it there too. */
const d6 = decks.find((d) => d.id === "D6");
const untap = d6.chains.find((c) => c.type === "untap-loop"), death = d6.chains.find((c) => c.type === "death-payoff");
const krenko = d6.commander.id;
const blink = {...untap, id: "blink-loop:test", type: "blink-loop", label: "Blink · test", nodes: untap.nodes.map((n) => (n.id === krenko ? {...n, blinkTarget: true} : n))};
const withBlink = V.stack([untap, blink], {});
eq(withBlink.tiles.filter((t) => t.id === krenko).length, 2, "CAN-11: a blink target commander is the tall tile and a tile in its blink band");
ok(withBlink.links.some((k) => k.from === krenko), "MUL-3: the two Krenkos are linked");
ok(![...withBlink.edges, ...withBlink.arcs].some((x) => x.band === blink.id && (x.route === "fan" || x.route === "into")), "CAN-11: nothing fans into the band where the commander stands itself");

/* Rob's exit test on D6: two chains with a bridge, the top candidate touching both. */
const pair = [untap, death];
const pairBridges = C.bridges(pair.map((c) => ({id: c.id, members: membersOf(c)})), G.relate, d6.model);
ok(pairBridges.length > 0, "exit test: D6's Untap and Death payoff chains have a bridge");
const identity = new Set(String(d6.commander.ci).split(""));
const inDeck = new Set(d6.rows.map((r) => r.id));
const universe = graph.cards.filter((c) => !inDeck.has(c.id) && String(c.ci || "").split("").every((x) => !x || identity.has(x)));
const cands = C.candidates(G.relate, {...d6.model, type: untap.type, chain: untap.id, members: membersOf(untap), pool: universe, after: krenko, others: [{id: death.id, members: membersOf(death)}]});
ok(cands.length > 0 && cands[0].chains.includes(death.id), `exit test: the top card that could follow Krenko in Untap, ${cands[0] && cands[0].name}, touches Death payoff too`);
const onUntap = new Set(untap.nodes.map((n) => n.id));
const deathOwn = membersOf(death).filter((m) => !onUntap.has(m.id));
for (const c of cands.slice(0, 40)) {
  const row = byId.get(c.id);
  eq(c.chains, deathOwn.some((m) => loopJoins(m, row) || loopJoins(row, m)) ? [death.id] : [], `ADD-5: ${c.name}'s chips are the other chains it joins through their own cards`);
}
for (let i = 1; i < cands.length; i++) {
  const p = cands[i - 1], q = cands[i];
  ok(p.chains.length > q.chains.length || (p.chains.length === q.chains.length && (p.strength > q.strength || (p.strength === q.strength && p.name <= q.name))), "ADD-6: chains touched, then strength, then name");
}
ok(cands.every((c) => !c.chains.includes(untap.id)), "ADD-5: no chip for the chain being extended");

console.log(`crankmagic-chain-bands: ${checks} checks passed — ${combos} sets of chains stacked, ${spans} with the commander drawn once and ${fanned} of its lines fanned; ${bridgeCount} bridges, ${badgeCount} badges, ${linkCount} linked copies; after Krenko in Untap with Death payoff shown, ${cands.filter((c) => c.chains.length).length} of ${cands.length} candidates touch both, ${cands[0].name} first.`);
