/* THE CHAIN MODEL (ROB-621, phase 1 of the chain canvas) held to Rob's nine decks.
 *
 * The decks are the fixture tests/fixtures/chain-decks-2026-12-08.json: D1 to D9 as Rob's
 * Master held them on December 8, 2026 (the committed live state predates them). Each card
 * name is looked up in the committed graph, so relate() is the canvas's own scoring and
 * every expectation below is today's classifier's. An assertion that moves says which.
 *
 * TST-1 of the requirements: shape, determinism, budget, the D6 and D7 expectations, name
 * uniqueness on D1 to D9, every loop back "unknown", and the commander blink rule. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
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

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const fold = (s) => String(s).toLowerCase().replace(/[’']/g, "");
const byName = new Map(graph.cards.map((c) => [fold(c.name), c]));
const rowOf = (name) => byName.get(fold(name)) || byName.get(fold(String(name).split(" // ")[0]));
const decks = new Map(fixture.decks.map((d) => {
  const rows = [...new Map(d.cards.map((c) => rowOf(c.name)).filter(Boolean).map((r) => [r.id, r])).values()];
  const commander = rowOf(d.commander);
  return [d.id, {id: d.id, rows, commander, missing: d.cards.filter((c) => !rowOf(c.name)).length}];
}));
const opts = (d) => ({S, loops: L, commanders: d.commander ? [d.commander.id] : []});
const run = (id) => { const d = decks.get(id); return C.find(d.rows, G.relate, opts(d)); };
const results = new Map([...decks.keys()].map((id) => [id, run(id)]));
const nameOf = (id) => graph.cards.find((c) => c.id === id).name;
const names = (chain) => chain.nodes.map((n) => n.name);
const chainsOf = (id, type) => results.get(id).chains.filter((c) => c.type === type);

eq(fixture.decks.map((d) => d.id), ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9"], "the fixture holds D1 to D9");
ok(fixture.decks.every((d) => d.cards.reduce((n, c) => n + c.qty, 0) === 100), "every fixture deck counts 100");

/* CHN-3, CHN-5, LOOP-1, LOOP-2: the shape. */
const EVENT_ID = /\b(creature-etb|creature-dies|draw-card|life-loss|life-gain|counter-placed|graveyard-entry|land-drop|combat-begin)\b/;
for (const [id, res] of results) {
  ok(Array.isArray(res.chains) && typeof res.budgetHit === "boolean" && Number.isInteger(res.steps) && Number.isInteger(res.dropped), `${id}: the result says chains, budgetHit, steps and dropped`);
  eq(res.budgetHit, false, `${id}: the default budget is never hit on a real deck`);
  for (const c of res.chains) {
    for (const k of ["id", "type", "label", "anchor", "nodes", "edges", "returns", "deadEnds"]) ok(k in c, `${id} ${c.label}: has ${k}`);
    ok(C.typesOf(S).includes(c.type), `${c.label}: its type is a strategy id, or a chain-only type (life gain, Rob 2026-12-08)`);
    const ids = new Set(c.nodes.map((n) => n.id));
    ok(ids.has(c.anchor), `${c.label}: the anchor is a node`);
    eq(c.size, c.nodes.length);
    for (const n of c.nodes) ok(C.LANES.includes(n.lane) && Number.isInteger(n.order) && Number.isInteger(n.depth) && typeof n.commander === "boolean", `${c.label}: ${n.name} has a lane, an order, a depth and a commander flag`);
    for (const e of [...c.edges, ...c.returns]) {
      ok(ids.has(e.from) && ids.has(e.to) && e.from !== e.to, `${c.label}: an edge joins two of its own cards`);
      ok(C.KINDS.includes(e.kind) && typeof e.term === "string" && typeof e.serves === "boolean", `${c.label}: an edge carries kind, term and serves`);
      ok(typeof e.says === "string" && e.says.length > 2 && !EVENT_ID.test(e.says), `${c.label}: the edge reads as English, never an event id ("${e.says}")`);
    }
    ok(c.edges.some((e) => e.serves) || c.returns.some((e) => e.serves), `${c.label}: at least one edge serves the chain's own type`);
    for (const r of c.returns) {
      eq(r.state, "unknown", `${c.label}: every loop back is unknown in this work (LOOP-1)`);
      ok(C.STATES.includes(r.state));
      ok(r.limit === null && r.count === null, `${c.label}: limit and count are reserved and null (LOOP-2)`);
      ok(typeof r.closed === "boolean", `${c.label}: a loop back says whether its cycle is closed`);
    }
    /* A dead end is a card with nowhere to go inside its chain (CAN-6). */
    const leaves = c.nodes.filter((n) => ![...c.edges, ...c.returns].some((e) => e.from === n.id)).map((n) => n.id).sort();
    eq([...c.deadEnds].sort(), leaves, `${c.label}: the dead ends are the cards with no edge out`);
    /* Lanes (CAN-3): a Starter has no forward edge in, a Payoff none out, a Multiplier
       is the far end of a multiplies edge. */
    for (const n of c.nodes) {
      const fin = c.edges.filter((e) => e.to === n.id).length, fout = c.edges.filter((e) => e.from === n.id).length;
      if (n.lane === "Starter") ok(fin === 0 && fout > 0, `${c.label}: ${n.name} starts`);
      if (n.lane === "Payoff") ok(fout === 0 && fin > 0, `${c.label}: ${n.name} is only fed`);
      if (n.lane === "Multiplier") ok([...c.edges, ...c.returns].some((e) => e.kind === "multiplies" && e.to === n.id), `${c.label}: ${n.name} multiplies`);
    }
  }
}

/* LOOP-1 and LOOP-4 in the source: nothing sets a verdict yet, and the rule is written down. */
{ const src = readFileSync(path.join(ROOT, "crankmagic-chains.js"), "utf8");
  ok(!/state:\s*"(infinite|finite)"/.test(src), "no code path sets infinite or finite");
  ok(/spends a limited resource is\s+\*?\s*finite/.test(src.replace(/\n \*/g, " ")) && /regenerates what it spends, or spends nothing, is infinite/.test(src.replace(/\n \*/g, " ")), "Rob's finite and infinite rule is in the header (LOOP-4)"); }

/* CHN-4 and CHN-7: names, anchors, sizes, the cap and the order. */
for (const [id, res] of results) {
  const d = decks.get(id);
  const labels = res.chains.map((c) => c.label);
  eq(new Set(labels).size, labels.length, `${id}: no two chains share a name (${labels.join(" | ")})`);
  ok(res.chains.length <= C.MAX_CHAINS, `${id}: at most twelve chains`);
  ok(res.chains.every((c, i, a) => i === 0 || a[i - 1].size >= c.size), `${id}: largest first`);
  for (const c of res.chains) {
    eq(c.label, C.shortOf(c.type) + " · " + nameOf(c.anchor), `${c.label}: the name is the short type and the anchor`);
    ok(c.size >= C.MIN_CARDS || c.nodes.some((n) => n.commander), `${c.label}: three cards or more, or the commander`);
    if (d.commander && c.nodes.some((n) => n.id === d.commander.id)) eq(c.anchor, d.commander.id, `${c.label}: the commander anchors a chain it is in`);
    else {
      const deg = (n) => [...c.edges, ...c.returns].filter((e) => e.from === n.id || e.to === n.id).length;
      const top = Math.max(...c.nodes.map(deg));
      ok(deg(c.nodes.find((n) => n.id === c.anchor)) === top, `${c.label}: otherwise the anchor has the most edges`);
    }
    ok(c.nodes.filter((n) => n.commander).every((n) => d.commander && n.id === d.commander.id), `${c.label}: only the commander is flagged commander`);
  }
}
eq(C.shortOf("counters"), "Proliferate"); eq(C.shortOf("sacrifice-supply"), "Token gen"); eq(C.shortOf("blink-loop"), "Blink"); eq(C.shortOf("landfall"), "Landfall");
ok(S.ids().every((s) => C.SHORT[s]), "every strategy has a short name");

/* CHN-2 and CHN-6: D6 Krenko. Rob's reading (requirements, section 6): Krenko to Impact
   Tremors and Purphoros (a creature entering); Krenko to Skirk Prospector and Goblin
   Bombardment (feeds tokens); Thornbite Staff to Krenko (untaps) as a loop back. The graph
   types the first as an enter payoff and the second as a token supply, so they are two
   chains that meet at Krenko (a bridge in phase 4), not one. */
{ const krenko = decks.get("D6").commander;
  const tokens = chainsOf("D6", "sacrifice-supply").find((c) => c.nodes.some((n) => n.id === krenko.id));
  ok(tokens, "D6 has a Token gen chain through Krenko");
  eq(tokens.label, "Token gen · Krenko, Mob Boss");
  for (const n of ["Goblin Bombardment", "Skirk Prospector"]) ok(names(tokens).includes(n), `${n} is in Krenko's Token gen chain`);
  ok(tokens.edges.some((e) => e.from === krenko.id && nameOf(e.to) === "Goblin Bombardment" && e.kind === "feeds" && e.says === "feeds tokens"), "Krenko feeds tokens to Goblin Bombardment");
  const enters = chainsOf("D6", "etb-payoff").find((c) => c.nodes.some((n) => n.id === krenko.id));
  ok(enters, "D6 has an Enter payoff chain through Krenko");
  for (const n of ["Impact Tremors", "Purphoros, God of the Forge"]) ok(names(enters).includes(n), `${n} is in Krenko's Enter payoff chain`);
  ok(enters.edges.some((e) => e.from === krenko.id && nameOf(e.to) === "Impact Tremors" && e.says === "fires on a creature entering"), "Krenko fires Impact Tremors on a creature entering");
  const untap = chainsOf("D6", "untap-loop").find((c) => c.nodes.some((n) => n.id === krenko.id));
  ok(untap, "D6 has an Untap chain through Krenko");
  const staff = untap.returns.find((r) => nameOf(r.from) === "Thornbite Staff" && r.to === krenko.id);
  ok(staff && staff.kind === "resets" && staff.says === "untaps", "Thornbite Staff untapping Krenko is a loop back");
  ok(staff.closed && staff.state === "unknown", "a closed loop, not verified: closed, and its state unknown");
  eq(untap.returns.filter((r) => nameOf(r.from) === "Thornbite Staff" && r.to === krenko.id).length, 1, "one return arc for the Staff cycle (CAN-7)");
  const withKrenko = results.get("D6").chains.filter((c) => c.nodes.some((n) => n.id === krenko.id));
  ok(withKrenko.length >= 3, `Krenko appears in each chain he joins (${withKrenko.length})`);
  ok(withKrenko.every((c) => c.nodes.find((n) => n.id === krenko.id).commander && c.anchor === krenko.id), "flagged commander and anchoring each one");
  ok(withKrenko.every((c) => { const k = c.nodes.find((n) => n.id === krenko.id); return c.nodes.filter((n) => n.lane === k.lane)[0].id === krenko.id; }), "and leftmost in his lane");
  for (const n of ["Sol Ring", "Arcane Signet"]) ok(!results.get("D6").chains.some((c) => names(c).includes(n)), `${n} is in no chain`); }

/* CHN-2: D7 Queza. */
{ const queza = decks.get("D7").commander;
  const draw = chainsOf("D7", "draw-payoff").find((c) => c.nodes.some((n) => n.id === queza.id));
  ok(draw, "D7 has a draw-payoff chain containing Queza");
  eq(draw.label, "Draw payoff · Queza, Augur of Agonies");
  ok(draw.edges.concat(draw.returns).some((e) => e.to === queza.id && e.says === "fires on a draw"), "a draw fires Queza"); }

/* Life gain (Rob, 2026-12-08 on ROB-624: "add a life-gain chain"): a chain-only type. In D7,
   Queza's life gain fires Vito and Sanguine Bond; D4 gets one anchored on Dawn of Hope. */
{ const queza = decks.get("D7").commander;
  const life = chainsOf("D7", "life-gain").find((c) => c.nodes.some((n) => n.id === queza.id));
  ok(life, "D7 has a life-gain chain containing Queza");
  eq(life.label, "Life gain · Queza, Augur of Agonies");
  eq(life.strategy, "Life gain payoff", "named by its chain-only label");
  for (const n of ["Vito, Thorn of the Dusk Rose", "Sanguine Bond"]) {
    const v = life.nodes.find((x) => x.name === n);
    ok(v, n + " is in Queza's life-gain chain");
    ok(life.edges.concat(life.returns).some((e) => e.from === queza.id && e.to === v.id && e.says === "fires on life gain"), "Queza's life gain fires " + n);
  }
  ok(chainsOf("D4", "life-gain").some((c) => c.label === "Life gain · Dawn of Hope"), "D4 has a life-gain chain on Dawn of Hope");
  ok(!S.ids().includes("life-gain"), "the deck vocabulary, and so Trace, is unchanged"); }

/* THE ENGINE DECIDES WHAT A LOOP ENGINE RESETS (ROB-624; Rob on the 2026-12-09 walk: "you can't
   copy legendary Krenko with copy spells that say nonlegendary", then "use the engine"). The
   facts file is generated from game/engine/cards and must match it. */
{ const run = spawnSync(process.execPath, [path.join(ROOT, "tools/build-chain-engine.mjs"), "--check"], {encoding: "utf8"});
  ok(run.status === 0, `crankmagic-chain-engine.js matches the engine's card scripts: ${run.stdout}${run.stderr}`);
  const card = (name) => rowOf(name);
  const drives = (a, b) => { const r = G.relate(card(a), card(b)); return r ? r.drives : []; };
  eq(drives("Kiki-Jiki, Mirror Breaker", "Krenko, Mob Boss"), [], "Kiki-Jiki cannot copy Krenko: the engine's target is a nonlegendary creature");
  eq(drives("Kiki-Jiki, Mirror Breaker", "Mind Stone"), [], "nor Mind Stone, which is not a creature");
  eq(drives("Kiki-Jiki, Mirror Breaker", "Splinter Twin"), [], "nor Splinter Twin, an Aura");
  eq(drives("Kiki-Jiki, Mirror Breaker", "Hobgoblin Bandit Lord"), ["copy"], "but he copies Hobgoblin Bandit Lord");
  eq(drives("Kiki-Jiki, Mirror Breaker", "Fable of the Mirror-Breaker // Reflection of Kiki-Jiki"), ["copy"], "and the Reflection, a nonlegendary creature once Fable transforms");
  eq(drives("Splinter Twin", "Krenko, Mob Boss"), [], "a copy of legendary Krenko meets the legend rule at once, so Splinter Twin gives no second go");
  eq(drives("Thornbite Staff", "Krenko, Mob Boss"), ["untap"], "Thornbite Staff untaps the creature it equips: Krenko");
  eq(drives("Thornbite Staff", "Mind Stone"), [], "but cannot equip Mind Stone");
  eq(drives("Helm of the Host", "Krenko, Mob Boss"), ["copy"], "Helm of the Host's copy isn't legendary, so it can copy Krenko");
  eq(drives("Caretaker's Talent", "Steel Overseer"), [], "Caretaker's Talent copies tokens only");
  ok(drives("Ghostly Flicker", "Resonating Lute").includes("blink"), "the engine finds blinks the role missed: Ghostly Flicker blinks an artifact");
  const D6 = results.get("D6").chains.flatMap((c) => [...c.edges, ...c.returns]);
  const krenko = decks.get("D6").commander;
  ok(!D6.some((e) => e.to === krenko.id && e.term === "copy"), "no D6 chain draws a copy of Krenko"); }

/* CHN-9: the commander's blink edges come from its enter trigger only. */
{ const chulane = decks.get("D2").commander;
  ok(!C.entersForValue(chulane), "Chulane triggers on casting, not on entering");
  for (const c of results.get("D2").chains) ok(![...c.edges, ...c.returns].some((e) => e.to === chulane.id && e.kind === "resets" && e.term === "blink"), `${c.label}: nothing blinks Chulane`);
  const inalla = decks.get("D9").commander;
  ok(C.entersForValue(inalla), "Inalla triggers on a Wizard entering, herself included");
  const blink = chainsOf("D9", "blink-loop").find((c) => c.nodes.some((n) => n.id === inalla.id));
  ok(blink, "D9's blink chain holds Inalla");
  const node = blink.nodes.find((n) => n.id === inalla.id);
  ok(node.commander && node.blinkTarget === true, "flagged both commander and blink target");
  const inbound = [...blink.edges, ...blink.returns].filter((e) => e.to === inalla.id && e.kind === "resets" && e.term === "blink");
  ok(inbound.length >= 1 && inbound.every((e) => e.says === "blinks"), `her blink engines blink her (${inbound.map((e) => nameOf(e.from)).join(", ")})`);
  /* Since ROB-624 the engine's scripts say who blinks: Ghostly Flicker has no blink role and blinks her. */
  const E = sandbox.CrankChainEngine;
  ok(inbound.every((e) => (E.cards[E.fold(nameOf(e.from))] || []).some((f) => f.verb === "blink")), "and only cards whose engine script blinks do");
  ok(results.get("D9").chains.filter((c) => c.type !== "blink-loop").every((c) => !c.nodes.some((n) => n.blinkTarget)), "the blink-target flag is only ever in a blink chain"); }

/* CHN-8: determinism, order independence, the budget and the time. */
for (const id of decks.keys()) {
  const d = decks.get(id);
  eq(JSON.stringify(run(id)), JSON.stringify(results.get(id)), `${id}: two runs give byte-identical JSON`);
  eq(JSON.stringify(C.find([...d.rows].reverse(), G.relate, opts(d))), JSON.stringify(results.get(id)), `${id}: the order the cards arrive in changes nothing`);
}
{ const d = decks.get("D6");
  const tiny = C.find(d.rows, G.relate, {...opts(d), budget: 50});
  ok(tiny.budgetHit === true && tiny.steps <= 51, "a tiny budget stops the work and says so");
  eq(JSON.stringify(C.find(d.rows, G.relate, {...opts(d), budget: 50})), JSON.stringify(tiny), "and stops in the same place every time");
  ok(C.BUDGET >= 20000, "the default budget is a real search");
  const edges = C.edgesAmong(d.rows, G.relate, opts(d));
  eq(JSON.stringify(C.find(d.rows, G.relate, {...opts(d), edges})), JSON.stringify(results.get("D6")), "a cached edge list gives the same chains"); }
{ let worst = 0, worstDeck = "";
  for (const id of decks.keys()) {
    const d = decks.get(id); let best = Infinity;
    for (let i = 0; i < 3; i++) { const t = performance.now(); C.find(d.rows, G.relate, opts(d)); best = Math.min(best, performance.now() - t); }
    if (best > worst) { worst = best; worstDeck = id; }
  }
  ok(worst < 300, `the worst deck computes in under 300 ms (${worstDeck}, ${worst.toFixed(0)} ms)`); }

/* Edge cases. */
eq(C.find([], G.relate, {S, loops: L}).chains, [], "no cards, no chains");
{ const sol = rowOf("Sol Ring"), signet = rowOf("Arcane Signet");
  eq(C.find([sol, signet], G.relate, {S, loops: L}).chains, [], "two mana rocks make no chain"); }

const total = [...results.values()].reduce((n, r) => n + r.chains.length, 0);
console.log(`crankmagic-chains: ${checks} checks passed — ${total} chains over D1 to D9 (${[...results].map(([id, r]) => `${id} ${r.chains.length}`).join(", ")}); ${[...decks.values()].reduce((n, d) => n + d.missing, 0)} fixture names not in the graph.`);
