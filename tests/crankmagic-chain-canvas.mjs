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
 *   CAN-7  every loop back is drawn once: between two cards of one lane as a hook on the lane's
 *          left side, nested so no hook's leg crosses another's track, between lanes over the
 *          top (Rob, 2026-12-08). D6's Thornbite Staff loop back is a hook reading "untaps ·
 *          closed loop, not verified".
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
/* The engine's word on what each loop engine resets (ROB-624), as the page loads it before the graph. */
const sandbox = {CrankRules: require(path.join(ROOT, "crankmagic-rules.js")), CrankLoops: L, CrankStrategies: S, CrankChainEngine: require(path.join(ROOT, "crankmagic-chain-engine.js"))};
new Function("globalThis", "window", readFileSync(path.join(ROOT, "crankmagic-graph.js"), "utf8"))(sandbox, sandbox);
globalThis.CrankGraph = sandbox.CrankGraph;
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

let total = 0, under = 0, folded = 0, hooked = 0, legs = 0, crossings = 0;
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
    const drawnAs = (id) => (shown.has(id) ? id : "more:" + chain.nodes.find((n) => n.id === id).lane);
    for (const r of chain.returns) {
      const from = drawnAs(r.from), to = drawnAs(r.to);
      if (from === to && r.from !== r.to) continue;
      const same = tileOf.get(from).lane === tileOf.get(to).lane;
      ok((same ? Lc.hooks : Lc.arcs).some((a) => a.from === from && a.to === to && a.says === r.says && a.closed === (r.closed === true)), `${tag}: ${nameOf(r.from)} ${r.says} back to ${nameOf(r.to)} is drawn ${same ? "as a hook" : "over the top"}`);
    }
    eq(new Set([...Lc.arcs, ...Lc.hooks].map((a) => [a.from, a.to, a.says, a.closed].join("|"))).size, Lc.arcs.length + Lc.hooks.length, `${tag}: each loop back is drawn once`);
    for (const a of Lc.arcs) {
      ok(tileOf.get(a.from).lane !== tileOf.get(a.to).lane, `${tag}: only a loop back between lanes goes over the top`);
      ok(a.label.text.endsWith(a.closed ? "closed loop, not verified" : "loop back"), `${tag}: a loop back is labeled by whether it closes`);
      ok(a.label.y < Lc.top, `${tag}: loop-back labels sit over the chain`);
    }
    /* Hooks: on the lane's left side, in the room the lane keeps for them, nested. */
    const laneX = new Map(Lc.lanes.map((l, i) => [l.name, {x: l.x, prev: i ? Lc.lanes[i - 1].x + Lc.lanes[i - 1].w : 0}]));
    const coords = (p) => p.match(/-?[0-9.]+/g).map(Number);
    const hookX = (h) => Math.min(...coords(h.path).filter((_, i) => i % 2 === 0));
    for (const h of Lc.hooks) {
      const a = tileOf.get(h.from), b = tileOf.get(h.to), L0 = laneX.get(a.lane), xs = coords(h.path);
      const [sx, sy] = xs, ty = xs[xs.length - 1];
      eq([sx, xs[xs.length - 2]], [a.x, b.x], `${tag}: a hook leaves and lands on its cards' left edges`);
      ok(sy > a.y && sy < a.y + a.h && ty > b.y && ty < b.y + b.h, `${tag}: a hook meets each card along its edge`);
      ok(hookX(h) < a.x && hookX(h) > L0.prev + 180, `${tag}: a hook runs in its lane's left gutter, clear of the lane before`);
    }
    for (const h of Lc.hooks) for (const g of Lc.hooks) {
      if (h === g || tileOf.get(h.from).lane !== tileOf.get(g.from).lane) continue;
      if (h.track === g.track) { const [, ha] = coords(h.path), hb = coords(h.path).at(-1), [, ga] = coords(g.path), gb = coords(g.path).at(-1); ok(Math.max(ha, hb) < Math.min(ga, gb) || Math.max(ga, gb) < Math.min(ha, hb), `${tag}: two hooks on one track never overlap`); }
      if (g.track < h.track) {
        /* A hook inside another (its cards between the other's, or shared) is never crossed by
           the outer hook's legs; two hooks that only overlap must cross once, and are counted. */
        const hc = coords(h.path), gc = coords(g.path);
        const lo = Math.min(gc[1], gc.at(-1)), hi = Math.max(gc[1], gc.at(-1));
        const rows = (x) => [tileOf.get(x.from).y, tileOf.get(x.to).y].sort((p, q) => p - q);
        const [hl, hh] = rows(h), [gl, gh] = rows(g);
        const inside = gl >= hl && gh <= hh;
        for (const y of [hc[1], hc.at(-1)]) {
          legs++;
          const cross = y > lo && y < hi;
          if (cross) crossings++;
          if (inside) ok(!cross, `${tag}: ${nameOf(h.from)}'s hook does not cross the hook nested inside it`);
        }
      }
    }
    for (const l of Lc.hookLabels) ok(l.end && l.x < tileOf.get(l.from).x && l.text.endsWith(l.closed ? "closed loop, not verified" : "loop back"), `${tag}: a hook's label sits left of its tracks and says whether it closes`);
    const beside = new Map();
    for (const l of Lc.hookLabels) { if (!beside.has(l.from)) beside.set(l.from, []); beside.get(l.from).push(l.y); }
    for (const ys of beside.values()) { ys.sort((a, b) => a - b); for (let i = 1; i < ys.length; i++) ok(ys[i] - ys[i - 1] >= 20, `${tag}: hook labels beside one card never overlap`); }
    hooked += Lc.hooks.length;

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
const untapL = V.layout(untap);
const staffHooks = untapL.hooks.filter((a) => a.from === staff && a.to === krenko);
eq(staffHooks.length, 1, "CAN-7: D6's Thornbite Staff cycle shows one hook");
eq(untapL.hookLabels.filter((l) => l.from === staff).map((l) => l.text), ["untaps · closed loop, not verified"], "CAN-7: it reads 'untaps · closed loop, not verified'");
eq(untapL.arcs.length, 0, "D6's Untap chain loops back only within its Engine lane, so nothing goes over the top");
const tokens = chainsOf.get("D6").find((c) => c.type === "sacrifice-supply");
ok(V.layout(tokens).tiles.some((t) => t.more), "risk 2: D6's Token gen chain folds a lane past eight cards");
ok(total > 40 && under > 0 && folded > 0 && hooked > 0, "the decks exercise every route, the hooks and the fold");

eq(V.artCrop("https://cards.scryfall.io/normal/front/8/2/x.jpg?1"), "https://cards.scryfall.io/art_crop/front/8/2/x.jpg?1", "a tile shows the art crop");

console.log(`crankmagic-chain-canvas: ${checks} checks passed — ${total} chains laid out; ${under} lines run under the chain (a multiplier into an earlier lane); ${hooked} loop backs are hooks, ${crossings} of ${legs} legs cross an overlapping hook, none a nested one; ${folded} lanes fold.`);
