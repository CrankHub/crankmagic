#!/usr/bin/env node
/* The chain model's output for a reader: D1 to D9's chains as JSON, cards by name.
 *
 *   node tools/chain-dump.mjs [out.json]
 *
 * Phase 1's exit test (ROB-621): Rob reads what crankmagic-chains.js finds in his nine decks
 * before the canvas draws any of it. The decks are tests/fixtures/chain-decks-2026-12-08.json
 * and the joins are the committed graph's, exactly as tests/crankmagic-chains.mjs reads them.
 * `handChecks` answers the reference cases in section 6 of Rob's requirements from the output:
 * his reading of the cards, not ground truth, so a miss is a finding to read, not an error.
 * Without an argument the JSON goes to standard output. Deterministic: no clock in the output. */
import {readFileSync, writeFileSync} from "node:fs";
import {createRequire} from "node:module";
import path from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const S = require(path.join(ROOT, "crankmagic-strategies.js"));
const L = require(path.join(ROOT, "crankmagic-loops.js"));
const C = require(path.join(ROOT, "crankmagic-chains.js"));
const graph = require(path.join(ROOT, "graph-payload.js")).unpack(JSON.parse(readFileSync(path.join(ROOT, "data/graph.json"), "utf8")));
/* The engine's word on what each loop engine resets (ROB-624), as the page loads it before the graph. */
const sandbox = {CrankRules: require(path.join(ROOT, "crankmagic-rules.js")), CrankLoops: L, CrankStrategies: S, CrankChainEngine: require(path.join(ROOT, "crankmagic-chain-engine.js"))};
new Function("globalThis", "window", readFileSync(path.join(ROOT, "crankmagic-graph.js"), "utf8"))(sandbox, sandbox);
const G = sandbox.CrankGraph;
globalThis.CrankGraph = G;
const FIXTURE = "tests/fixtures/chain-decks-2026-12-08.json";
const fixture = JSON.parse(readFileSync(path.join(ROOT, FIXTURE), "utf8"));

const fold = (s) => String(s).toLowerCase().replace(/[’']/g, "");
const byName = new Map(graph.cards.map((c) => [fold(c.name), c]));
const rowOf = (name) => byName.get(fold(name)) || byName.get(fold(String(name).split(" // ")[0]));
const nameById = new Map(graph.cards.map((c) => [c.id, c.name]));

const decks = fixture.decks.map((d) => {
  const rows = [...new Map(d.cards.map((c) => rowOf(c.name)).filter(Boolean).map((r) => [r.id, r])).values()];
  const commander = rowOf(d.commander);
  const res = C.find(rows, G.relate, {S, loops: L, commanders: commander ? [commander.id] : []});
  const edge = (e) => ({from: nameById.get(e.from), says: e.says, to: nameById.get(e.to), kind: e.kind, servesChain: e.serves});
  return {
    deck: d.id,
    commander: d.commander,
    commanderInGraph: Boolean(commander),
    cardsNotInGraph: d.cards.filter((c) => !rowOf(c.name)).map((c) => c.name),
    chains: res.chains.map((c) => ({
      name: c.label,
      type: c.type,
      strategy: c.strategy,
      cards: c.size,
      lanes: Object.fromEntries(C.LANES.map((l) => [l, c.nodes.filter((n) => n.lane === l).map((n) => n.name + (n.commander ? " (commander)" : "") + (n.blinkTarget ? " (blink target)" : ""))]).filter(([, list]) => list.length)),
      edges: c.edges.map(edge),
      loopBacks: c.returns.map((r) => ({...edge(r), state: r.state, shownAs: r.closed ? "Closed loop, not verified" : "Loop back"})),
      deadEnds: c.deadEnds.map((id) => nameById.get(id))
    })),
    budgetHit: res.budgetHit,
    chainsDropped: res.dropped
  };
});

/* Section 6 of the requirements, answered from the chains above. */
const deckOf = (id) => decks.find((d) => d.deck === id);
const chainsWith = (id, ...cards) => deckOf(id).chains.filter((c) => cards.every((n) => Object.values(c.lanes).flat().some((x) => x.startsWith(n)))).map((c) => c.name);
const joined = (id, from, to) => deckOf(id).chains.flatMap((c) => [...c.edges, ...c.loopBacks].filter((e) => e.from === from && e.to === to).map((e) => `${c.name}: ${e.says}${e.state ? " (loop back)" : ""}`));
const handChecks = [
  {deck: "D6", rob: "Krenko to Impact Tremors and Purphoros (a creature entering)", found: [...joined("D6", "Krenko, Mob Boss", "Impact Tremors"), ...joined("D6", "Krenko, Mob Boss", "Purphoros, God of the Forge")]},
  {deck: "D6", rob: "Krenko to Skirk Prospector and Goblin Bombardment (feeds tokens)", found: [...joined("D6", "Krenko, Mob Boss", "Skirk Prospector"), ...joined("D6", "Krenko, Mob Boss", "Goblin Bombardment")]},
  {deck: "D6", rob: "Thornbite Staff to Krenko (untaps) as a loop back", found: joined("D6", "Thornbite Staff", "Krenko, Mob Boss")},
  {deck: "D7", rob: "Draw spells to Queza (a draw)", found: deckOf("D7").chains.flatMap((c) => [...c.edges, ...c.loopBacks].filter((e) => e.to === "Queza, Augur of Agonies").map((e) => `${c.name}: ${e.from} ${e.says}`))},
  {deck: "D7", rob: "Queza to Vito and Sanguine Bond (life gain)", found: [...joined("D7", "Queza, Augur of Agonies", "Vito, Thorn of the Dusk Rose"), ...joined("D7", "Queza, Augur of Agonies", "Sanguine Bond")]},
  {deck: "D7", rob: "Drogskol Reaver and Queza as a two-card loop back", found: [...joined("D7", "Drogskol Reaver", "Queza, Augur of Agonies"), ...joined("D7", "Queza, Augur of Agonies", "Drogskol Reaver")]},
  {deck: "D5", rob: "Jan to Academy Manufactor, Mayhem Devil, Disciple of the Vault", found: ["Academy Manufactor", "Mayhem Devil", "Disciple of the Vault"].flatMap((n) => joined("D5", "Jan Jansen, Chaos Crafter", n).map((s) => `${n}: ${s}`))},
  {deck: "D5", rob: "Thornbite Staff to Jan as a loop back", found: joined("D5", "Thornbite Staff", "Jan Jansen, Chaos Crafter")},
  {deck: "D1", rob: "Evolution Sage, Flux Channeler, Inexorable Tide in one counters chain with planeswalkers as payoffs", found: chainsWith("D1", "Evolution Sage", "Flux Channeler", "Inexorable Tide")},
  {deck: "D9", rob: "Azami and Niv-Mizzet, Parun in a draw-payoff chain", found: chainsWith("D9", "Azami, Lady of Scrolls", "Niv-Mizzet, Parun")},
  {deck: "D9", rob: "Naban as a multiplier", found: deckOf("D9").chains.filter((c) => (c.lanes.Multiplier || []).some((n) => n.startsWith("Naban"))).map((c) => c.name)}
].map((h) => ({...h, seen: h.found.length > 0}));

const out = {
  note: "What crankmagic-chains.js finds in D1 to D9 (Linear ROB-621). Typed from card text by the graph's joins, not simulated. Every loop back's state is unknown in this work.",
  decks: FIXTURE,
  handChecks,
  byDeck: decks
};
const text = JSON.stringify(out, null, 1) + "\n";
if (process.argv[2]) { writeFileSync(process.argv[2], text); console.log(`chain-dump: ${decks.reduce((n, d) => n + d.chains.length, 0)} chains over ${decks.length} decks, ${handChecks.filter((h) => h.seen).length} of ${handChecks.length} hand checks seen -> ${process.argv[2]}`); }
else process.stdout.write(text);
