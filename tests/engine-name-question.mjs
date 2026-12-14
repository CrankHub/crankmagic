/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* engine-name-question (ROB-635): naming a card (CR 201.3; Tamiyo, Collector of Tales, ROB-586) never offers a player
 * hundreds of names in one question. The board asks a one-choice question as one button per option, and a letter held up
 * to a thousand names (L: about 980), so under a letter the question offers ranges of names until they fit
 * (effects/asking.mjs, NAMES_PER_STEP), with "Back" one step up.
 *
 * - Every step of the question, for every selector Tamiyo or the schema allows, offers at most NAMES_PER_STEP choices
 *   and "Back"; the letters step at most 27.
 * - Every name the selector allows is reached by exactly one path, and no other name is.
 * - Each range's label starts its first and last names, the labels of a step are distinct and in order, and each step has
 *   its own question id.
 * - "Back" goes up one step: out of a range, and from a letter's first step to the letters.
 * - The scenario runner's `name` step reaches a name by the same answers a player gives (stepTowardName), and refuses a
 *   name the selector does not allow.
 *
 *   node tests/engine-name-question.mjs */

import assert from "node:assert/strict";
import {ASKING, NAMES_PER_STEP, cardNamesAllowed, loadCardNames, nameCut, nameRanges, stepTowardName} from "../game/engine/script/effects/asking.mjs";

await loadCardNames();
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks += 1; };
const Q = ASKING.chooseCardName;
const fold = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const stateFor = () => ({turn: 3, objects: {}, awaiting: null});

/* ---- the ranges a list splits into ---- */
for (const n of [31, 60, 61, 979, 900, 901, 5000]) {
  const r = nameRanges(n);
  ok(r.length <= NAMES_PER_STEP && r[0][0] === 0 && r.at(-1)[1] === n && r.every(([a, b], i) => b > a && (i === 0 || r[i - 1][1] === a)),
    `${n} names: at most ${NAMES_PER_STEP} ranges, in order, covering all of them`);
  const sizes = r.map(([a, b]) => b - a);
  ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${n} names: the ranges differ by one name at most`);
}

eq(nameRanges(979).length, 10, "979 names (L): ten ranges of about 98, then ten of about ten, then the names -- three even steps");
eq(nameRanges(33).length, 6, "33 names: six ranges of five or six, not two of sixteen");

/* ---- a label's part: told from its neighbor without accents or case, shown in the name's own letters ---- */
eq(nameCut("Lim-Dûl the Necromancer", "Lim-Dûl's Vault"), "Lim-Dûl", "a label keeps the name's accents (Lim-Dûl, not Lim-Dul)");
eq(nameCut("Leonin Relic-Warder", "Leonin Lookout"), "Leonin R", "the shortest start that tells a name from its neighbor");
eq(nameCut("Lava Axe", null), "Lav", "at least three letters");
eq(nameCut("Éowyn, Fearless Knight", "Eowyn, Lady of Rohan"), "Éowyn, F", "an accent alone does not tell two names apart");

/* ---- every step bounded; every name reached once; labels and ids sound ---- */
for (const selector of [{nonTypes: ["Land"]}, {}]) {
  const allowed = cardNamesAllowed(selector);
  const s = stateFor();
  ok(Q.open(s, {selector}, {controller: 0, source: null}), "the question opens");
  const reached = [];
  let steps = 0, widest = 0, deepest = 0;
  const ids = new Set();
  const walk = (awaiting, depth) => {
    s.awaiting = structuredClone(awaiting);
    const d = Q.choice(s, s.awaiting);
    steps += 1; widest = Math.max(widest, d.options.length); deepest = Math.max(deepest, depth);
    ok(!ids.has(d.id), `each step has its own question id: ${d.id}`);
    ids.add(d.id);
    const labels = d.options.map((o) => o.label);
    if (labels.length !== new Set(labels).size) assert.fail(`a step's labels are distinct: ${d.title}`);
    if (awaiting.letter !== null && labels.at(-1) !== "Back") assert.fail(`each step under a letter ends with Back: ${d.title}`);
    const choices = awaiting.letter === null ? d.options : d.options.slice(0, -1);
    if (choices.length > (awaiting.letter === null ? 27 : NAMES_PER_STEP)) assert.fail(`${d.title} offers ${choices.length}`);
    /* The steps down to the names are even: a step of ranges is never a step of two (ROB-635, nameRanges). */
    if (awaiting.letter !== null && choices.length < 3 && (() => { const t = {...s, awaiting: structuredClone(awaiting)}; return Q.apply(t, t.awaiting, [0]).chosenName === undefined; })())
      assert.fail(`${d.title} offers only ${choices.length} ranges`);
    for (const option of choices) {
      s.awaiting = structuredClone(awaiting);
      const out = Q.apply(s, s.awaiting, [option.index]);
      if (out.chosenName !== undefined) { if (out.chosenName !== option.label) assert.fail("the name chosen is the one offered"); reached.push(out.chosenName); continue; }
      const next = s.awaiting;
      if (next.ranges?.length > (awaiting.ranges?.length ?? 0)) {
        /* A range: its label starts its first and its last names. */
        const all = cardNamesAllowed(selector).filter((n) => fold(n).charAt(0).toUpperCase() === next.letter || (next.letter === "#" && !/^[a-z]/.test(fold(n))));
        const [lo, hi] = next.ranges.at(-1);
        const [a, b = a] = option.label.split("–");
        if (!(fold(all[lo] ?? "").startsWith(fold(a)) && fold(all[hi - 1] ?? "").startsWith(fold(b)))) assert.fail(`${option.label} starts ${all[lo]} and ${all[hi - 1]}`);
      }
      walk(next, depth + 1);
    }
  };
  walk(s.awaiting, 0);
  checks += 4;
  const what = selector.nonTypes ? "nonland names (Tamiyo)" : "every name";
  eq(reached.length, allowed.length, `${what}: every name reached once (${allowed.length} names, ${steps} steps)`);
  eq([...reached].sort(), [...allowed].sort(), `${what}: exactly the names the selector allows`);
  ok(widest <= NAMES_PER_STEP + 1, `${what}: the widest step offers ${widest} options (${NAMES_PER_STEP} and Back at most)`);
  ok(deepest <= 4, `${what}: no name is more than ${deepest} steps below the letters`);
}

/* ---- Back: one step up ---- */
{
  const s = stateFor();
  Q.open(s, {selector: {nonTypes: ["Land"]}}, {controller: 0, source: null});
  const pick = (label) => { const d = Q.choice(s, s.awaiting); const o = d.options.find((x) => x.label === label); assert.ok(o, `${label} offered`); Q.apply(s, s.awaiting, [o.index]); return d; };
  pick("L");
  const first = Q.choice(s, s.awaiting);
  ok(first.options.length === 11 && first.title.endsWith("(L)"), `under L, ten ranges and Back: ${first.title}`);
  const range = first.options[3].label;
  pick(range);
  const inside = Q.choice(s, s.awaiting);
  ok(inside.title.endsWith(`(${range})`) && !inside.options.some((o) => o.label === range), `a range chosen, its own ranges: ${inside.title}`);
  pick(inside.options[2].label);
  const deeper = Q.choice(s, s.awaiting);
  ok(deeper.options.length >= 3 && deeper.options.every((o) => o.label !== inside.options[2].label), `and a range in it, its names: ${deeper.title}`);
  pick("Back");
  eq(Q.choice(s, s.awaiting).options.map((o) => o.label), inside.options.map((o) => o.label), "Back out of a range: up one step, the range it was in");
  pick("Back");
  eq(Q.choice(s, s.awaiting).options.map((o) => o.label), first.options.map((o) => o.label), "Back again: the letter's ranges");
  pick("Back");
  ok(s.awaiting.letter === null && Q.choice(s, s.awaiting).options.some((o) => o.label === "L"), "Back from the letter's first step: the letters");
  const q = stateFor();
  Q.open(q, {selector: {nonTypes: ["Land"]}}, {controller: 0, source: null});
  const letter = Q.choice(q, q.awaiting).options.find((o) => o.label === "Q");
  Q.apply(q, q.awaiting, [letter.index]);
  const few = Q.choice(q, q.awaiting);
  ok(few.options.length <= NAMES_PER_STEP + 1 && few.options.some((o) => /^Q/.test(o.label)), `a letter with few names offers them at once: ${few.options.length - 1} under Q`);
}

/* ---- the scenario runner's way to a name ---- */
{
  const s = stateFor();
  Q.open(s, {selector: {nonTypes: ["Land"]}}, {controller: 0, source: null});
  let chosen = null;
  for (let n = 0; n < 8 && chosen === null; n += 1) {
    const out = Q.apply(s, s.awaiting, [stepTowardName(s.awaiting, "Lightning Bolt")]);
    if (out.chosenName !== undefined) chosen = out.chosenName;
  }
  eq(chosen, "Lightning Bolt", "stepTowardName walks the question to the name");
  const t = stateFor();
  Q.open(t, {selector: {nonTypes: ["Land"]}}, {controller: 0, source: null});
  Q.apply(t, t.awaiting, [stepTowardName(t.awaiting, "Forest")]);
  eq(stepTowardName(t.awaiting, "Forest"), -1, "and finds no way to a land's name when the selector says nonland");
}

console.log(`engine-name-question: ${checks} checks passed -- naming a card offers at most ${NAMES_PER_STEP} names or ranges and Back at each step (ROB-635): every name reached by exactly one path, ranges labeled by their first and last names, Back one step up`);
