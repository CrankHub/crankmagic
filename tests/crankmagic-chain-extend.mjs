/* EXTENDING A CHAIN (ROB-623, phase 3 of the chain canvas), held to Rob's nine decks.
 *
 * crankmagic-chains.js gives the canvas three things for phase 3, all pure and checked here in
 * Node over D1 to D9 (tests/fixtures/chain-decks-2026-12-08.json):
 *
 *   rebuild(chain, cards)  ADD-8, ADD-9: the chain laid out again for exactly the cards shown.
 *                          With nothing changed it is the chain find() gave; a hidden card and
 *                          every line through it go; an added card comes in flagged `added`
 *                          with every join it has, drawn by the model, never by hand.
 *   candidates(...)        ADD-2: "add after X" offers a card off the canvas with a loop join
 *                          from X to it or from it to X that serves the chain's strategy.
 *                          ADD-3: "insert between A and B" needs a join from A and one to B, at
 *                          least one serving it. Sorted by how many canvas cards each joins,
 *                          then name (ADD-6's second and third keys; chains touched is phase 4).
 *   sentence(edge)         ADD-5: the join as a sentence.
 * Everything comes from relate; nothing is hand-listed, and the same input gives the same
 * output (REC-3). The page itself is tests/explore-chains.mjs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import path from "node:path";
import {ROOT} from "../schema/index.mjs";

const require = createRequire(import.meta.url);
const S = require(path.join(ROOT, "crankmagic-strategies.js"));
const L = require(path.join(ROOT, "crankmagic-loops.js"));
const C = require(path.join(ROOT, "crankmagic-chains.js"));
const graph = require(path.join(ROOT, "graph-payload.js")).unpack(JSON.parse(readFileSync(path.join(ROOT, "data/graph.json"), "utf8")));
/* The engine's word on what each loop engine resets (ROB-624), as the page loads it before the graph. */
const sandbox = {CrankRules: require(path.join(ROOT, "crankmagic-rules.js")), CrankLoops: L, CrankStrategies: S, CrankChainEngine: require(path.join(ROOT, "crankmagic-chain-engine.js"))};
new Function("globalThis", "window", readFileSync(path.join(ROOT, "crankmagic-graph.js"), "utf8"))(sandbox, sandbox);
globalThis.CrankGraph = sandbox.CrankGraph;
const G = sandbox.CrankGraph;
const fixture = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/chain-decks-2026-12-08.json"), "utf8"));
const source = readFileSync(path.join(ROOT, "crankmagic-chains.js"), "utf8");

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const fold = (s) => String(s).toLowerCase().replace(/[’']/g, "");
const byName = new Map(graph.cards.map((c) => [fold(c.name), c]));
const byId = new Map(graph.cards.map((c) => [c.id, c]));
const rowOf = (name) => byName.get(fold(name)) || byName.get(fold(String(name).split(" // ")[0]));
const nameOf = (id) => (byId.get(id) || {name: id}).name;
const decks = fixture.decks.map((d) => {
  const rows = [...new Map(d.cards.map((c) => rowOf(c.name)).filter(Boolean).map((r) => [r.id, r])).values()];
  const commander = rowOf(d.commander);
  const commanders = commander ? [commander.id] : [];
  const model = {S, loops: L, commanders};
  return {id: d.id, rows, commander, commanders, model, chains: C.find(rows, G.relate, model).chains};
});
/* A pool off every canvas: the other eight decks' cards that fit this deck's color identity.
   (The deck's own cards cannot extend a chain: one joined to it by a serving join is already in
   it, since a chain is every card its strategy's joins reach. "In this deck" offers back only
   what the reader hid.) */
const fitsDeck = (d) => { const id = new Set(String(d.commander ? d.commander.ci : "").split("")); return (c) => String(c.ci || "").split("").every((x) => !x || id.has(x)); };
const othersOf = (d) => { const mine = new Set(d.rows.map((r) => r.id)); return [...new Map(decks.filter((o) => o !== d).flatMap((o) => o.rows).filter((r) => !mine.has(r.id) && fitsDeck(d)(r)).map((r) => [r.id, r])).values()]; };
const loopJoins = (a, b) => { const r = G.relate(a, b); return r ? L.edgesOf(r).length + (r.multiplied || []).length : 0; };
const strip = (chain) => JSON.stringify({nodes: chain.nodes, edges: chain.edges, returns: chain.returns, deadEnds: chain.deadEnds});

ok(!/\b(fetch|XMLHttpRequest|anthropic|openai|model\s*call)\b/i.test(source), "REC-3: the chain model calls nothing outside itself");

let rebuilt = 0, afterLists = 0, offered = 0, betweenLists = 0, inserted = 0;
for (const d of decks) d.others = othersOf(d);
for (const d of decks) {
  /* The deck's own cards offer nothing a chain lacks: they are in it already. */
  for (const chain of d.chains) {
    const own = C.candidates(G.relate, {...d.model, type: chain.type, members: chain.nodes.map((n) => byId.get(n.id)), pool: d.rows, after: (chain.nodes.find((n) => n.commander) || chain.nodes[0]).id});
    eq(own, [], `${d.id} ${chain.label}: no card of the deck extends the chain it is not in`);
  }
  for (const chain of d.chains) {
    const tag = `${d.id} ${chain.label}`;
    const members = chain.nodes.map((n) => byId.get(n.id));
    const before = JSON.stringify(d.rows.map((r) => r.id));

    /* ADD-9: nothing changed, the same chain. */
    const same = C.rebuild(chain, members, G.relate, d.model);
    eq(strip(same), strip(chain), `${tag}: rebuilt for its own cards, the chain is unchanged`);
    eq([same.id, same.label, same.type, same.anchor], [chain.id, chain.label, chain.type, chain.anchor], `${tag}: a rebuilt chain keeps its id, name, type and anchor`);
    rebuilt++;

    /* ADD-8: hide a card that is not the commander; it and every line through it go. */
    const hide = chain.nodes.find((n) => !n.commander);
    if (hide && chain.nodes.length > 2) {
      const less = C.rebuild(chain, members.filter((m) => m.id !== hide.id), G.relate, d.model);
      ok(!less.nodes.some((n) => n.id === hide.id), `${tag}: hidden ${hide.name} is off the canvas`);
      ok(![...less.edges, ...less.returns].some((e) => e.from === hide.id || e.to === hide.id), `${tag}: no line runs through hidden ${hide.name}`);
    }
    eq(JSON.stringify(d.rows.map((r) => r.id)), before, `${tag}: the deck is the same after any canvas change`);

    /* ADD-2 over the other decks' cards: every candidate is off the canvas and joined to X by a
       loop join, in the direction given, that serves the chain's strategy. */
    const onCanvas = new Set(chain.nodes.map((n) => n.id));
    const x = chain.nodes.find((n) => n.commander) || chain.nodes[0];
    const after = C.candidates(G.relate, {...d.model, type: chain.type, members, pool: d.others, after: x.id});
    eq(JSON.stringify(C.candidates(G.relate, {...d.model, type: chain.type, members, pool: d.others, after: x.id})), JSON.stringify(after), `${tag}: the same candidates twice`);
    afterLists++;
    for (const c of after) {
      offered++;
      ok(!onCanvas.has(c.id), `${tag}: ${c.name} is not already on the canvas`);
      ok(c.via.length >= 1 && c.via.every((v) => (v.from === x.id && v.to === c.id) || (v.from === c.id && v.to === x.id)), `${tag}: ${c.name}'s join is with ${x.name}`);
      ok(c.via.every((v) => v.serves), `${tag}: ${c.name}'s join serves ${chain.type}`);
      for (const v of c.via) ok(loopJoins(byId.get(v.from), byId.get(v.to)) > 0, `${tag}: relate itself joins ${nameOf(v.from)} to ${nameOf(v.to)}`);
      eq(c.strength, members.filter((m) => loopJoins(m, byId.get(c.id)) || loopJoins(byId.get(c.id), m)).length, `${tag}: ${c.name}'s strength counts the canvas cards it joins`);
    }
    for (let i = 1; i < after.length; i++) ok(after[i - 1].strength > after[i].strength || (after[i - 1].strength === after[i].strength && after[i - 1].name <= after[i].name), `${tag}: candidates run strongest first, then by name`);

    /* ADD-9 on an add: the added card comes in flagged, with the joins the model finds. */
    if (after.length) {
      const c = byId.get(after[0].id);
      const more = C.rebuild(chain, [...members, c], G.relate, {...d.model, added: [c.id]});
      const node = more.nodes.find((n) => n.id === c.id);
      ok(node && node.added === true, `${tag}: added ${c.name} is on the canvas, flagged as added`);
      ok([...more.edges, ...more.returns].some((e) => (e.from === x.id && e.to === c.id) || (e.from === c.id && e.to === x.id)), `${tag}: ${c.name} is joined to ${x.name} on the canvas`);
      ok(!chain.nodes.some((n) => n.added), `${tag}: the chain from find() is untouched by an add`);
    }

    /* ADD-3 on the chain's first line: every candidate joins from A and to B, one serving. */
    const e = chain.edges[0];
    if (e) {
      const between = C.candidates(G.relate, {...d.model, type: chain.type, members, pool: d.others, between: [e.from, e.to]});
      betweenLists++;
      for (const c of between) {
        eq([c.via[0].from, c.via[0].to, c.via[1].from, c.via[1].to], [e.from, c.id, c.id, e.to], `${tag}: ${c.name} joins from ${nameOf(e.from)} and to ${nameOf(e.to)}`);
        ok(c.via.some((v) => v.serves), `${tag}: one of ${c.name}'s joins serves ${chain.type}`);
      }
      if (between.length) {
        const c = byId.get(between[0].id);
        const more = C.rebuild(chain, [...members, c], G.relate, {...d.model, added: [c.id]});
        const lines = [...more.edges, ...more.returns];
        ok(lines.some((l) => l.from === e.from && l.to === c.id) && lines.some((l) => l.from === c.id && l.to === e.to), `${tag}: inserting ${c.name} draws ${nameOf(e.from)} to it to ${nameOf(e.to)}`);
        ok(lines.some((l) => l.from === e.from && l.to === e.to), `${tag}: and keeps ${nameOf(e.from)} to ${nameOf(e.to)}, a join that still holds`);
        inserted++;
      }
    }
  }
}

/* The whole universe, as "Not owned" offers it, for D6's Untap chain: Rob's exit test deck. */
const d6 = decks.find((d) => d.id === "D6");
const untap = d6.chains.find((c) => c.type === "untap-loop");
const identity = new Set(String(d6.commander.ci).split(""));
const universe = graph.cards.filter((c) => String(c.ci || "").split("").every((x) => !x || identity.has(x)));
const krenko = d6.commander.id;
const members = untap.nodes.map((n) => byId.get(n.id));
const t0 = performance.now();
const wide = C.candidates(G.relate, {...d6.model, type: untap.type, members, pool: universe, after: krenko});
const ms = performance.now() - t0;
ok(wide.length > 20, "D6: Krenko's untap chain has cards to add from the universe");
ok(wide.every((c) => String(byId.get(c.id).ci || "").split("").every((x) => !x || identity.has(x))), "ADD-4: every candidate fits Krenko's color identity (the pool is filtered by the caller)");
const staff = untap.nodes.find((n) => n.name === "Thornbite Staff").id;
const between = C.candidates(G.relate, {...d6.model, type: untap.type, members, pool: universe, between: [staff, krenko]});
ok(between.length > 0, "ADD-3: something fits between Thornbite Staff and Krenko");
eq(C.candidates(G.relate, {...d6.model, type: untap.type, members, pool: universe, after: "no such card"}), [], "ADD-1: a card not on the canvas has no candidates, so no plus");

/* ADD-5: the join sentences. */
const nm = (id) => ({a: "Thornbite Staff", b: "Krenko, Mob Boss", c: "Impact Tremors", d: "Parallel Lives", e: "Skirk Prospector"}[id]);
eq(C.sentence({from: "a", to: "b", kind: "resets", says: "untaps"}, nm), "Thornbite Staff untaps Krenko, Mob Boss", "a reset reads subject, verb, object");
eq(C.sentence({from: "b", to: "c", kind: "fires", says: "fires on a creature entering"}, nm), "Impact Tremors fires on a creature entering from Krenko, Mob Boss", "a trigger reads from the card that fires");
eq(C.sentence({from: "b", to: "d", kind: "multiplies", says: "doubles tokens"}, nm), "Parallel Lives doubles tokens from Krenko, Mob Boss", "a multiplier reads from the card it doubles");
eq(C.sentence({from: "b", to: "e", kind: "feeds", says: "feeds tokens"}, nm), "Krenko, Mob Boss feeds tokens to Skirk Prospector", "a feed reads to the card it feeds");

ok(rebuilt > 40 && offered > 0 && inserted > 0, "the decks exercise rebuild, add and insert");
console.log(`crankmagic-chain-extend: ${checks} checks passed — ${rebuilt} chains rebuilt unchanged; ${offered} candidates over ${afterLists} add-after lists, ${betweenLists} insert-between lists, ${inserted} inserts drawn; ${wide.length} cards could follow Krenko in his Untap chain (${Math.round(ms)} ms over ${universe.length}).`);
