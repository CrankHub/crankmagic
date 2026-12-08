/* THE CHAIN CANVAS'S GEOMETRY (ROB-622, phase 2 of the chain canvas), held to Rob's nine decks.
 *
 * crankmagic-chain-canvas.js splits in two: layout(chain) says where every tile, line and label
 * goes, and mount() only paints that. This suite checks layout() over every chain the model finds
 * in D1 to D9 (tests/fixtures/chain-decks-2026-12-08.json, the same decks as
 * tests/crankmagic-chains.mjs) against Rob's requirements:
 *
 *   CAN-3  four lanes in order; a line runs left to right, or down its own lane; the commander
 *          heads its lane. A multiplier pointing back into an engine (the lane rule allows it)
 *          runs under the chain, never across tiles: that conflict is a question on ROB-622.
 *   CAN-5  every line leaves from a label that says what it does, one label per card and wording.
 *   CAN-6  every dead end is marked.
 *   CAN-7  D6's Thornbite Staff loop back is one line over the top, "closed loop, not verified".
 *   LOOP-3 the words "infinite" and "finite" are nowhere in the file.
 *   Risk 1 "typed from card text, not simulated" is in the file the mode draws.
 *   Risk 2 a lane shows at most eight tiles until it is opened; opened, it shows every card.
 * And: no two tiles overlap, nothing sits under the lane heads, and the same chain lays out the
 * same way twice. The page itself is tests/explore-chains.mjs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import path from "node:path";
import {ROOT} from "../schema/index.mjs";

const require = createRequire(import.meta.url);
const S = require(path.join(ROOT, "crankmagic-strategies.js"));
const L = require(path.join(ROOT, "crankmagic-loops.js"));
const C = require(path.join(ROOT, "crankmagic-chains.js"));
const V = require(path.join(ROOT, "crankmagic-chain-canvas.js"));
const graph = require(path.join(ROOT, "graph-payload.js")).unpack(JSON.parse(readFileSync(path.join(ROOT, "data/graph.json"), "utf8")));
const sandbox = {CrankRules: require(path.join(ROOT, "crankmagic-rules.js")), CrankLoops: L, CrankStrategies: S};
new Function("globalThis", "window", readFileSync(path.join(ROOT, "crankmagic-graph.js"), "utf8"))(sandbox, sandbox);
const G = sandbox.CrankGraph;
const fixture = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/chain-decks-2026-12-08.json"), "utf8"));
const source = readFileSync(path.join(ROOT, "crankmagic-chain-canvas.js"), "utf8");

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const fold = (s) => String(s).toLowerCase().replace(/[’']/g, "");
const byName = new Map(graph.cards.map((c) => [fold(c.name), c]));
const rowOf = (name) => byName.get(fold(name)) || byName.get(fold(String(name).split(" // ")[0]));
const chainsOf = new Map(fixture.decks.map((d) => {
  const rows = [...new Map(d.cards.map((c) => rowOf(c.name)).filter(Boolean).map((r) => [r.id, r])).values()];
  const commander = rowOf(d.commander);
  return [d.id, C.find(rows, G.relate, {S, loops: L, commanders: commander ? [commander.id] : []}).chains];
}));
const nameOf = (id) => (graph.cards.find((c) => c.id === id) || {name: id}).name;
const lane = (x) => V.LANES.indexOf(x);

/* The words. */
ok(!/\b(in)?finite\b/i.test(source), "LOOP-3: neither 'infinite' nor 'finite' appears in the canvas");
ok(source.includes("Typed from card text, not simulated"), "risk 1: the canvas says its lines are typed from card text, not simulated");
ok(source.includes("closed loop, not verified") && source.includes("loop back"), "LOOP-3: a closed return reads 'closed loop, not verified', any other 'loop back'");
eq(V.LANES, ["Starter", "Engine", "Multiplier", "Payoff"], "CAN-3: the lanes, left to right");
eq(V.CAP, 8, "risk 2: a lane shows eight tiles before it folds");

let total = 0, under = 0, folded = 0;
for (const [deck, chains] of chainsOf) {
  for (const chain of chains) {
    total++;
    const tag = `${deck} ${chain.label}`;
    const Lc = V.layout(chain);
    eq(JSON.stringify(V.layout(chain)), JSON.stringify(Lc), `${tag}: the same chain lays out the same way twice`);

    /* Lanes in order, left to right, never overlapping. */
    eq(Lc.lanes.map((l) => l.name), V.LANES, `${tag}: four lane heads in order`);
    for (let i = 1; i < Lc.lanes.length; i++) ok(Lc.lanes[i].x >= Lc.lanes[i - 1].x + Lc.lanes[i - 1].w, `${tag}: ${Lc.lanes[i].name} starts right of ${Lc.lanes[i - 1].name}`);

    /* Every card is a tile, or folded into its lane's "+N more"; eight tiles at most per lane. */
    const shown = new Set(Lc.tiles.filter((t) => t.node).map((t) => t.id));
    const more = Lc.tiles.filter((t) => t.more);
    for (const l of V.LANES) {
      const inLane = chain.nodes.filter((n) => n.lane === l).length;
      const tiles = Lc.tiles.filter((t) => t.lane === l);
      ok(tiles.length <= V.CAP, `${tag}: ${l} shows at most ${V.CAP} tiles`);
      const m = tiles.find((t) => t.more);
      eq(tiles.filter((t) => t.node).length + (m ? m.more : 0), inLane, `${tag}: ${l}'s tiles and its "+N more" count every card in the lane`);
      if (m) folded++;
    }
    for (const n of chain.nodes) ok(shown.has(n.id) || more.some((t) => t.lane === n.lane), `${tag}: ${n.name} is drawn`);
    for (const t of Lc.tiles) if (t.node) eq(t.lane, t.node.lane, `${tag}: ${t.node.name} sits in its own lane`);

    /* The commander heads its lane. */
    const cmd = Lc.tiles.find((t) => t.node && t.node.commander);
    if (cmd) eq(Lc.tiles.filter((t) => t.lane === cmd.lane)[0].id, cmd.id, `${tag}: the commander heads its lane`);

    /* No overlaps; nothing under the heads or the loop-back zone. */
    for (const t of Lc.tiles) ok(t.y >= Lc.top, `${tag}: a tile sits below the heads and the loop backs`);
    for (let i = 0; i < Lc.tiles.length; i++) for (let j = i + 1; j < Lc.tiles.length; j++) {
      const a = Lc.tiles[i], b = Lc.tiles[j];
      ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${tag}: tiles ${a.id} and ${b.id} do not overlap`);
    }
    ok(Lc.tiles.every((t) => t.x + t.w <= Lc.width && t.y + t.h <= Lc.height), `${tag}: the world holds every tile`);

    /* CAN-3: lines run left to right or down a lane; the rest run under, and only out of a multiplier. */
    const tileOf = new Map(Lc.tiles.map((t) => [t.id, t]));
    for (const d of Lc.edges) {
      const a = lane(tileOf.get(d.from).lane), b = lane(tileOf.get(d.to).lane);
      eq(d.route, b > a ? "across" : b === a ? "down" : "under", `${tag}: ${nameOf(d.from)} to ${nameOf(d.to)} is routed by its lanes`);
      if (d.route === "under") { under++; eq(tileOf.get(d.from).lane, "Multiplier", `${tag}: only a multiplier points back into an earlier lane`); }
      ok(/^M[\d.,\s-]+[CLQ]/.test(d.path), `${tag}: every line has a path`);
    }
    /* Every forward edge is drawn, folded onto the tiles it lands on. */
    for (const e of chain.edges) {
      const from = shown.has(e.from) ? e.from : "more:" + chain.nodes.find((n) => n.id === e.from).lane;
      const to = shown.has(e.to) ? e.to : "more:" + chain.nodes.find((n) => n.id === e.to).lane;
      if (from === to) continue;
      ok(Lc.edges.some((d) => d.from === from && d.to === to && d.says === e.says), `${tag}: ${nameOf(e.from)} ${e.says} ${nameOf(e.to)} is drawn`);
    }

    /* CAN-5: one label per card and wording, and every line leaves from one. */
    const groups = new Set(Lc.edges.map((d) => d.from + "|" + d.says));
    eq(Lc.labels.length, groups.size, `${tag}: one label per card and wording`);
    for (const d of Lc.edges) ok(Lc.labels.some((l) => l.from === d.from && l.text === d.says), `${tag}: '${d.says}' from ${nameOf(d.from)} is labeled`);
    ok(Lc.labels.every((l) => l.text && !/-/.test(l.text.replace(/\bcounter-/g, ""))), `${tag}: labels are words, not event ids`);

    /* CAN-6 and CAN-7. */
    const dead = new Set(chain.deadEnds);
    for (const t of Lc.tiles) if (t.node) eq(t.dead, dead.has(t.id), `${tag}: ${t.node.name} is marked a dead end exactly when it is one`);
    eq(Lc.arcs.length, chain.returns.length, `${tag}: one line over the top per loop back`);
    for (const a of Lc.arcs) {
      ok(a.label.text.endsWith(a.closed ? "closed loop, not verified" : "loop back"), `${tag}: a loop back is labeled by whether it closes`);
      ok(a.label.y < Lc.top, `${tag}: loop-back labels sit over the chain`);
    }

    /* Risk 2: opening a lane shows every card in it. */
    if (more.length) {
      const open = V.layout(chain, {expanded: new Set(V.LANES)});
      eq(open.tiles.filter((t) => t.node).length, chain.nodes.length, `${tag}: opened, every lane shows every card`);
      ok(!open.tiles.some((t) => t.more), `${tag}: opened, no "+N more" is left`);
    }
  }
}

/* D6, the exit test's deck: the Untap chain's Thornbite Staff loop back is one line over the top. */
const untap = chainsOf.get("D6").find((c) => c.type === "untap-loop");
const staff = graph.cards.find((c) => c.name === "Thornbite Staff").id, krenko = graph.cards.find((c) => c.name === "Krenko, Mob Boss").id;
const staffArcs = V.layout(untap).arcs.filter((a) => a.from === staff && a.to === krenko);
eq(staffArcs.length, 1, "CAN-7: D6's Thornbite Staff cycle shows one return arc");
eq(staffArcs[0].label.text, "untaps · closed loop, not verified", "CAN-7: it reads 'untaps · closed loop, not verified'");
const tokens = chainsOf.get("D6").find((c) => c.type === "sacrifice-supply");
ok(V.layout(tokens).tiles.some((t) => t.more), "risk 2: D6's Token gen chain folds a lane past eight cards");
ok(total > 40 && under > 0 && folded > 0, "the decks exercise every route and the fold");

eq(V.artCrop("https://cards.scryfall.io/normal/front/8/2/x.jpg?1"), "https://cards.scryfall.io/art_crop/front/8/2/x.jpg?1", "a tile shows the art crop");

console.log(`crankmagic-chain-canvas: ${checks} checks passed — ${total} chains laid out; ${under} lines run under the chain (a multiplier into an earlier lane); ${folded} lanes fold.`);
