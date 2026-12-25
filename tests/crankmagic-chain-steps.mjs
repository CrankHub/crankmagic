#!/usr/bin/env node
/* A chain read start to end (crankmagic-chain-steps.js, and the canvas's stepsHtml).
 *
 * Rob, 2026-12-09, after walking phase 4: "We are essentially chaining the build up and
 * resolution of the stack linearly with branching out, but it moves from start of a turn to
 * end of a turn, so it should have a start and end." He approved the shape (a Start, numbered
 * steps in stack order with the ability's own text, alternatives folded into a step, one Repeat
 * arrow, an End) and "use the engine": every step comes from the game engine's card scripts.
 * Held here on the D1 to D9 fixture, where the cards are known. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import path from "node:path";
import {ROOT} from "../schema/index.mjs";

const require = createRequire(import.meta.url);
const S = require(path.join(ROOT, "crankmagic-strategies.js"));
const L = require(path.join(ROOT, "crankmagic-loops.js"));
const C = require(path.join(ROOT, "crankmagic-chains.js"));
const E = require(path.join(ROOT, "crankmagic-chain-engine.js"));
globalThis.CrankChainEngine = E;
const ST = require(path.join(ROOT, "crankmagic-chain-steps.js"));
const Canvas = require(path.join(ROOT, "crankmagic-chain-canvas.js"));
const graph = require(path.join(ROOT, "graph-payload.js")).unpack(JSON.parse(readFileSync(path.join(ROOT, "data/graph.json"), "utf8")));
const sandbox = {CrankRules: require(path.join(ROOT, "crankmagic-rules.js")), CrankLoops: L, CrankStrategies: S, CrankChainEngine: E};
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
const started = Date.now();
const decks = new Map(fixture.decks.map((d) => {
  const rows = [...new Map(d.cards.map((c) => rowOf(c.name)).filter(Boolean).map((r) => [r.id, r])).values()];
  const commander = rowOf(d.commander);
  const commanders = commander ? [commander.id] : [];
  const chains = C.find(rows, G.relate, {S, loops: L, commanders}).chains;
  const deck = ST.prepare(rows, new Set(commanders));
  const loops = ST.loopsIn(deck, ST.BUDGET);
  const reads = new Map(chains.map((c) => [c.id, ST.read(c, rows, {commanders, deck, loops})]));
  return [d.id, {rows, commanders, chains, deck, loops, reads}];
}));
const ms = Date.now() - started;
const chainOf = (id, label) => decks.get(id).chains.find((c) => c.label.startsWith(label));
const readOf = (id, label) => decks.get(id).reads.get(chainOf(id, label).id);
const stepNames = (r) => r.steps.map((s) => s.name);

/* THE SHAPE, for every chain of every deck. */
const WORDS = /\b(in)?finite\b/i;
for (const [id, d] of decks) {
  eq(d.loops.budgetHit, false, `${id}: the loop search ends inside its budget`);
  for (const c of d.chains) {
    const r = d.reads.get(c.id);
    ok(["loop", "pass", "none"].includes(r.kind), `${id} ${c.label}: read as a loop, a pass or none`);
    ok(Array.isArray(r.unscripted) && Array.isArray(r.unplaced), `${id} ${c.label}: names the cards it could not place`);
    for (const x of r.readings) {
      ok(x.start.length >= 1 && x.steps.length >= 1 && x.end.stops.length >= 1, `${id} ${c.label}: a Start, steps and an End`);
      eq(x.steps.map((s) => s.n), x.steps.map((_, i) => i + 1), `${id} ${c.label}: the steps are numbered 1, 2, 3 in stack order`);
      ok(x.steps.length <= ST.MAX_STEPS, `${id} ${c.label}: at most ${ST.MAX_STEPS} steps`);
      eq(x.repeat, x.kind === "loop" ? 1 : null, `${id} ${c.label}: a Repeat arrow only on a loop, and it goes back to step 1`);
      for (const s of x.steps) {
        ok(s.tag && s.note, `${id} ${c.label} ${s.name}: says how it goes on the stack`);
        ok(!s.alts.some((a) => a.card === s.card && a.holder === s.holder), `${id} ${c.label} ${s.name}: an alternative is another card`);
        eq(new Set(s.alts.map((a) => a.card + "@" + a.holder)).size, s.alts.length, `${id} ${c.label} ${s.name}: each alternative once`);
      }
      ok(!WORDS.test(JSON.stringify(x)), `${id} ${c.label}: LOOP-3, neither "infinite" nor "finite"`);
    }
    for (const name of r.unscripted) ok(!E.known.has(E.fold(name)), `${id}: ${name} is named as not in the engine only when it is not`);
  }
}

/* DETERMINISTIC (CHN-8): the same deck reads the same, byte for byte. */
{ const d = decks.get("D6");
  for (const c of d.chains) eq(JSON.stringify(ST.read(c, d.rows, {commanders: d.commanders})), JSON.stringify(d.reads.get(c.id)), `D6 ${c.label}: the same reading every time`); }

/* KRENKO'S UNTAP LOOP, the shape Rob approved on the 2026-12-09 mock. */
{ const r = readOf("D6", "Untap · Krenko");
  eq(r.kind, "loop", "D6 Untap: a loop");
  const x = r.readings[0];
  eq(stepNames(x), ["Krenko, Mob Boss", "Goblin Bombardment", "Thornbite Staff"], "Krenko taps for Goblins, a Goblin is sacrificed, the Staff untaps him");
  eq(x.steps.map((s) => s.tag), ["Activate", "Cost", "Trigger"], "an activation, a cost paid at once, a trigger on the stack");
  eq(x.steps[2].holderName, "Krenko, Mob Boss", "the Staff's untap is on the creature it equips: Krenko");
  ok(x.steps[0].text.startsWith("{T}: Create X 1/1 red Goblin"), "each step shows its ability's own text");
  const outlets = x.steps[1].alts.map((a) => a.name);
  for (const n of ["Barrage of Expendables", "Skirk Prospector", "Goblin Chirurgeon"]) ok(outlets.includes(n), `the other ways to sacrifice fold into step 2: ${n}`);
  ok(x.start.some((l) => l === "Thornbite Staff equips Krenko, Mob Boss."), "the Start says the Staff equips Krenko");
  ok(x.start.some((l) => /Krenko, Mob Boss untapped/.test(l)), "and that Krenko starts untapped, able to tap");
  eq(x.turn, ["Main phase"], "a turn step only where a card names one: Equip is sorcery speed");
  ok(x.end.stops.some((l) => /You choose when to stop/.test(l)), "the End: nothing outside the loop is spent, so you choose when to stop");
  ok(x.end.stops.some((l) => /{R} for Barrage of Expendables/.test(l)), "the End: Barrage of Expendables, folded in, would cost {R} a pass");
  ok(x.end.left.some((l) => /Goblin tokens and spends one/.test(l)), "the End: each pass makes Goblins and spends one");
  for (const n of ["Impact Tremors", "Purphoros, God of the Forge"]) ok(x.steps[0].also.some((a) => a.name === n), `the Goblins entering also trigger ${n}`);
  ok(x.steps[1].also.some((a) => a.name === "Rundvelt Hordemaster"), "the Goblin dying also triggers Rundvelt Hordemaster");
  eq(x.extras.map((e) => [e.name, e.when]), [["Sting, the Glinting Dagger", "Beginning of combat"]], "Sting's untap at the beginning of combat is named apart: once a combat");
  ok(!r.unplaced.includes("Sting, the Glinting Dagger"), "so Sting is placed");
  for (const c of decks.get("D6").chains) for (const y of decks.get("D6").reads.get(c.id).readings) for (const s of y.steps) {
    ok(!(s.copies || []).includes("Krenko, Mob Boss"), `D6 ${c.label}: nothing copies legendary Krenko (Rob, 2026-12-09)`);
  } }

/* THE LEGEND RULE AND THE FACE: Kiki-Jiki copies the Reflection, never the Saga. */
{ const r = readOf("D6", "Copy · ");
  eq(r.kind, "loop", "D6 Copy: a loop");
  for (const x of r.readings) for (const s of x.steps) ok(!/^I — /.test(s.text), "no step is Fable's chapter I: a copy of the Reflection is the creature face");
  const kiki = r.readings.find((x) => x.steps[0].name === "Kiki-Jiki, Mirror Breaker");
  if (kiki) ok(kiki.steps[0].copies.every((n) => n !== "Krenko, Mob Boss"), "Kiki-Jiki copies only nonlegendary creatures");
  /* Rob, 2026-12-09, reading the cards against the view: the Staff equips the creature face; a
     Shaman gets it for free; an "Or" card that costs mana says so. */
  const twin = r.readings.find((x) => x.steps[0].name === "Splinter Twin");
  ok(twin, "D6 Copy: Splinter Twin's way");
  eq(twin.steps.map((s) => s.holderName), ["Reflection of Kiki-Jiki", "Goblin Bombardment", "Reflection of Kiki-Jiki"], "the Aura and the Equipment are on Reflection of Kiki-Jiki, the creature face, never the Saga");
  ok(!JSON.stringify(r.readings).includes("equips Fable"), "nothing equips Fable of the Mirror-Breaker");
  ok(twin.start.includes("Fable of the Mirror-Breaker has transformed into Reflection of Kiki-Jiki."), "the Start says Fable has transformed");
  ok(twin.start.some((l) => l.startsWith("Thornbite Staff equips Reflection of Kiki-Jiki, at no cost if it is out first: \"Whenever a Shaman creature enters, you may attach this Equipment to it.\"")), "the Staff attaches to the Reflection, a Shaman, for free");
  eq(twin.turn, [], "so no Equip and no Main phase");
  eq(twin.steps[0].alts.map((a) => [a.name, a.mana]), [["Reflection of Kiki-Jiki", "{1}"]], "the Reflection's own copy ability folds into step 1, with its {1}");
  ok(twin.end.stops.includes("You choose when to stop: nothing outside the loop is spent with the cards drawn here."), "nothing is spent with Splinter Twin");
  ok(twin.end.stops.some((l) => l.startsWith("With a card from \"Or\" in a step instead, each pass also costs {1} for Reflection of Kiki-Jiki")), "and the End says what the Reflection's way costs");
  if (kiki) ok(kiki.start.some((l) => l.startsWith("Thornbite Staff equips Kiki-Jiki, Mirror Breaker, at no cost")) && !kiki.turn.length, "Kiki-Jiki is a Shaman too: the Staff attaches for free"); }

/* ONCE A TURN NEVER LOOPS: Oni-Cult Anvil "triggers only once each turn". */
for (const [id, d] of decks) for (const p of d.loops.found) ok(!p.some((x) => x.u.act.once), `${id}: no loop repeats a once-a-turn ability`);
{ const r = readOf("D5", "Untap · Jan");
  ok(r.kind !== "loop" || !r.readings.some((x) => stepNames(x).includes("Oni-Cult Anvil")), "D5: Jan's untap never loops through Oni-Cult Anvil");
  const x = r.readings[0];
  ok(x && x.end.stops.some((l) => /Jan Jansen, Chaos Crafter untaps and can go again, if you have another artifact creature to sacrifice/.test(l)), "D5: the Staff untaps Jan, and the End says what a second go needs"); }

/* A LOOP THAT COSTS MANA SAYS SO: Roon blinks, Intruder Alarm untaps all creatures. */
{ const r = readOf("D2", "Untap · ");
  eq(r.kind, "loop", "D2 Untap: a loop");
  eq(stepNames(r.readings[0]), ["Roon of the Hidden Realm", "Intruder Alarm"], "D2: Roon blinks a creature, Intruder Alarm untaps Roon");
  ok(r.readings[0].end.stops.some((l) => /\{2\} for Roon of the Hidden Realm\. It stops when you can no longer pay/.test(l)), "D2: each pass costs {2}, and the End says that is what stops it"); }

/* A PASS: a land drop starts landfall, and runs once a turn. */
{ const r = readOf("D8", "Landfall · ");
  eq(r.kind, "pass", "D8 Landfall: a pass, not a loop");
  const x = r.readings[0];
  eq(x.steps[0].tag, "Play a land", "it starts from the turn's land drop");
  ok(x.end.stops.some((l) => /one land a turn/.test(l)), "and says it runs once a turn"); }

/* NOT IN THE ENGINE YET: named, never placed. */
{ const r = readOf("D7", "Draw payoff · ");
  for (const n of ["Sphinx's Revelation", "Thought Reflection"]) ok(!r.unscripted.includes(n) && E.known.has(E.fold(n)), `D7: ${n} is in the engine since the ROB-629 load, and no longer named as missing`);
  /* Dr. Beverly Crusher was the last real example, and the engine scripts it now: no chain of
     these decks names a card as missing. So the path is proved on a copy of D7 in which that
     card is marked unscripted: it is named, and never placed as a step. */
  ok(E.known.has(E.fold("Dr. Beverly Crusher")), "Dr. Beverly Crusher is in the engine now");
  eq([...decks].flatMap(([id, d]) => [...d.reads.values()].flatMap((x) => x.unscripted.map((n) => `${id}: ${n}`))), [], "and no chain of these decks names a card as not in the engine");
  const d7 = decks.get("D7"), crusher = "Dr. Beverly Crusher";
  const bare = {...d7.deck, cards: d7.deck.cards.map((c) => (c.name === crusher ? {...c, scripted: false} : c))};
  const named = d7.chains.map((c) => ST.read(c, d7.rows, {commanders: d7.commanders, deck: bare, loops: d7.loops})).filter((x) => x.unscripted.includes(crusher));
  ok(named.length > 0, "D7, with Dr. Beverly Crusher marked unscripted: a chain names it as not in the engine yet");
  ok(named.every((x) => !(x.steps || []).some((s) => s.name === crusher)), "and never places it as a step"); }

/* THE HTML (stepsHtml), as the canvas draws it. */
{ const d = decks.get("D6");
  const chain = chainOf("D6", "Untap · Krenko");
  const html = Canvas.stepsHtml(chain, d.reads.get(chain.id), {others: d.chains});
  eq((html.match(/class="cm-steps-step"/g) || []).length, 3, "three step tiles");
  eq((html.match(/class="cm-steps-n"[^>]*>(\d)</g) || []).map((m) => m.slice(-2, -1)), ["1", "2", "3"], "numbered 1 to 3");
  ok(html.includes("cm-steps-cap is-start") && html.includes("cm-steps-cap is-end"), "a Start and an End");
  ok(html.includes("Repeat: back to 1"), "the Repeat arrow");
  ok(/data-chain-goto="[^"]+"/.test(html), "a step that hands off says which chain it continues in");
  ok(html.includes("Read from the game engine's card scripts"), "says where the steps come from");
  ok(!WORDS.test(html.replace(/<[^>]+>/g, " ")), "LOOP-3 in the HTML");
  const none = Canvas.stepsHtml({id: "x", label: "Blink · Nothing"}, {readings: [], unscripted: ["A Card"], unplaced: [], kind: "none"});
  ok(/links none of these cards step to step/.test(none) && /Not in the game engine yet/.test(none), "a chain the engine does not link says so, and names what is not loaded");
  ok(!Canvas.stepsHtml(chain, d.reads.get(chain.id), {others: d.chains, esc: (s) => String(s).replace(/</g, "&lt;")}).includes("<script"), "escaped"); }

const loops = [...decks.values()].reduce((n, d) => n + d.chains.filter((c) => d.reads.get(c.id).kind === "loop").length, 0);
const passes = [...decks.values()].reduce((n, d) => n + d.chains.filter((c) => d.reads.get(c.id).kind === "pass").length, 0);
const total = [...decks.values()].reduce((n, d) => n + d.chains.length, 0);
console.log(`crankmagic-chain-steps: ${checks} checks passed — ${total} chains over D1 to D9 read start to end (${loops} loops, ${passes} passes, ${total - loops - passes} the engine does not link), in ${ms} ms; Krenko taps, a Goblin is sacrificed, the Staff untaps him.`);
