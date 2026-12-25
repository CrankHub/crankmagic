/* A SHUFFLED LIBRARY IS PURE CHANCE: NO LAND SMOOTHING, NO SPREADING, NO PATTERN (Linear ROB-685).
 *
 * Rob, 2026-12-23: "I want to ensure it is entirely random, that there is no intentional distribution of lands or
 * other patterns. It should be purely random." `engine-rng` holds that one seed is one stream and that a shuffle is a
 * permutation; this suite holds the statistics, measured on what a player is actually dealt.
 *
 * WHAT IS MEASURED. Four seats each shuffle a 99-card library of 37 lands and 62 spells, built SORTED (every land
 * first), through the game's own deal: `beginMulligans` (rules/mulligan.mjs), which shuffles with the game's stream
 * (rng.mjs) and draws the top seven. The order a seat would draw in -- its hand, then its library from the top -- is
 * then compared with what pure chance predicts:
 *
 *   - the land rate at each of the 99 positions is flat (a partial shuffle leaves the sorted lands near one end);
 *   - the lands in the opening seven follow the hypergeometric distribution (land smoothing, or a "best of N" deal,
 *     takes away the 0- and 1-land hands and the 5-, 6- and 7-land ones);
 *   - a land is followed directly by another land exactly as often as chance says (spreading lands out, as some
 *     online clients do, pushes this down; clumping pushes it up);
 *   - every one of the 99 cards is equally likely to be the top card.
 *
 * And below the deal, the shuffle itself: all 24 orders of a four-card list come up equally often (the classic
 * wrong Fisher-Yates, with a random index over the whole list at every step, fails this at once), and no engine file
 * calls `Math.random`, so no shuffle can go around the seeded stream.
 *
 * NEVER FLAKY. Every seed is fixed, so the numbers are the same on every run and every machine. The seeds have the
 * shape a live table's have (game/room/table.mjs: `${tableId}g${n}:${launchTime}`). Each check is a chi-square test
 * whose p-value must be above 1 in 10,000; pure chance lands far above that, and the breaks below land far under it.
 *
 * Breaks, each turned red and restored (ROB-685's PR): the upward Fisher-Yates in rng.mjs (every j from int(length));
 * a shuffle that stops halfway (`i > length / 2`); a deal that reshuffles until the top seven hold two lands; and a
 * deal that moves a land off the top of any land pair.
 */
import assert from "node:assert/strict";
import {readFileSync, readdirSync, statSync} from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createState, addObject, cardsIn} from "../game/engine/state/index.mjs";
import {beginMulligans} from "../game/engine/rules/mulligan.mjs";
import {createRng} from "../game/engine/rng.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks += 1; };
/* A statistical check says its numbers whether it passes or not, so a run shows how close to chance it came, and a
   failing one does not hide the others: every measure is taken, and the suite fails at the end naming each that missed. */
const missed = [];
const measured = (c, m) => { checks += 1; console.log(`  ${c ? "" : "FAILED: "}${m}`); if (!c) missed.push(m); };

/* ---- chi-square, by the Wilson-Hilferty approximation (good to well under 1% at these degrees of freedom) ---- */
function normalUpper(z) {
  /* 1 - Phi(z), from the complementary error function (Numerical Recipes' erfcc, a fractional error below 1.2e-7). */
  const x = z / Math.SQRT2, t = 1 / (1 + 0.5 * Math.abs(x));
  const y = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806
    + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return (x >= 0 ? y : 2 - y) / 2;
}
const chiSquareP = (stat, df) => {
  const v = 2 / (9 * df);
  return normalUpper((Math.cbrt(stat / df) - (1 - v)) / Math.sqrt(v));
};
const chiSquare = (observed, expected) => observed.reduce((sum, o, i) => sum + (o - expected[i]) ** 2 / expected[i], 0);
const P_FLOOR = 1e-4;
const pass = (p) => p > P_FLOOR;
const fmt = (p) => (p < 1e-6 ? p.toExponential(1) : p.toFixed(4));

/* ---- the deal: four seats, each 99 cards with 37 lands, sorted lands-first ---- */
const SEATS = 4, N = 99, LANDS = 37, HAND = 7, GAMES = 6000;
const isLand = (name) => name.startsWith("Land ");

function dealOne(seed) {
  const state = createState({matchId: "shuffle-audit", seed, players: Array.from({length: SEATS}, (_, i) => ({name: `Seat ${i + 1}`}))});
  for (let seat = 0; seat < SEATS; seat += 1)
    for (let i = 0; i < N; i += 1)
      addObject(state, {card: i < LANDS ? `Land ${i}` : `Spell ${i}`, owner: seat, controller: seat}, "library", seat);
  beginMulligans(state, createRng(seed), 0);
  /* What each seat would draw, in order: the seven it was dealt, then its library from the top. */
  return Array.from({length: SEATS}, (_, seat) => [...cardsIn(state, "hand", seat), ...cardsIn(state, "library", seat)]
    .map((id) => state.objects[id].card));
}

const posLand = new Array(N).fill(0);
const handLands = new Array(HAND + 1).fill(0);
const topCard = new Map();
let adjacent = 0, libraries = 0, whole = 0;

for (let g = 0; g < GAMES; g += 1) {
  const seed = `${(Math.imul(g + 1, 2654435761) >>> 0).toString(16).padStart(8, "0")}audit${g}g1:2026-12-23T00:00:00.000Z`;
  for (const order of dealOne(seed)) {
    libraries += 1;
    if (order.length === N && new Set(order).size === N) whole += 1;
    let inHand = 0;
    for (let p = 0; p < N; p += 1) {
      const land = isLand(order[p]);
      if (land) posLand[p] += 1;
      if (land && p < HAND) inHand += 1;
      if (land && p > 0 && isLand(order[p - 1])) adjacent += 1;
    }
    handLands[inHand] += 1;
    topCard.set(order[0], (topCard.get(order[0]) ?? 0) + 1);
  }
}

ok(whole === libraries, `every seat holds all 99 of its own cards, once each, between its hand and its library (${whole} of ${libraries})`);

/* The land rate at each position is flat. */
{
  const rate = LANDS / N, mean = libraries * rate, variance = libraries * rate * (1 - rate);
  const stat = posLand.reduce((sum, o) => sum + (o - mean) ** 2 / variance, 0), p = chiSquareP(stat, N - 1);
  measured(pass(p), `the land rate is the same at every one of the 99 positions (chi-square ${stat.toFixed(1)} on ${N - 1} df, p ${fmt(p)})`);
  console.log(`  land rate by position: lowest ${(Math.min(...posLand) / libraries * 100).toFixed(2)}%, highest ${(Math.max(...posLand) / libraries * 100).toFixed(2)}%, expected ${(rate * 100).toFixed(2)}%`);
}

/* The lands in the opening seven follow the hypergeometric distribution. */
{
  const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i += 1) r = r * (n - k + i) / i; return r; };
  const chance = (k) => choose(LANDS, k) * choose(N - LANDS, HAND - k) / choose(N, HAND);
  /* Six and seven lands are pooled: seven alone expects about 17 hands here, too few for a chi-square cell. */
  const observed = [...handLands.slice(0, 6), handLands[6] + handLands[7]];
  const expected = [0, 1, 2, 3, 4, 5].map((k) => libraries * chance(k)).concat(libraries * (chance(6) + chance(7)));
  const stat = chiSquare(observed, expected), p = chiSquareP(stat, observed.length - 1);
  measured(pass(p), `the lands in an opening seven are dealt as pure chance deals them (chi-square ${stat.toFixed(1)} on ${observed.length - 1} df, p ${fmt(p)})`);
  console.log(`  lands in the opening seven: ${handLands.map((n, k) => `${k}: ${(n / libraries * 100).toFixed(2)}% (chance ${(chance(k) * 100).toFixed(2)}%)`).join(", ")}`);
  ok(handLands[0] > 0 && handLands[1] > 0, "a hand of no land and a hand of one land both still happen: nothing smooths them away");
}

/* A land follows a land as often as chance says: neither spread out nor clumped. */
{
  const expected = libraries * (N - 1) * (LANDS / N) * ((LANDS - 1) / (N - 1));
  /* Its spread, for the 37-of-99 arrangement: the variance of the count of adjacent land pairs in a random order. */
  const q = LANDS * (LANDS - 1) / (N * (N - 1)), r = q * (LANDS - 2) / (N - 2), s = r * (LANDS - 3) / (N - 3);
  const pairs = N - 1, overlapping = 2 * (N - 2), apart = pairs * (pairs - 1) - overlapping;
  const variancePerLibrary = pairs * q + overlapping * r + apart * s - (pairs * q) ** 2;
  const z = (adjacent - expected) / Math.sqrt(libraries * variancePerLibrary), p = 2 * normalUpper(Math.abs(z));
  measured(pass(p), `a land is followed by a land as often as chance says: ${adjacent} against ${expected.toFixed(0)} expected (ratio ${(adjacent / expected).toFixed(4)}, z ${z.toFixed(2)}, p ${fmt(p)})`);
}

/* Every card is equally likely to be the top one. */
{
  const counts = Array.from({length: N}, (_, i) => topCard.get(i < LANDS ? `Land ${i}` : `Spell ${i}`) ?? 0);
  const stat = chiSquare(counts, counts.map(() => libraries / N)), p = chiSquareP(stat, N - 1);
  measured(pass(p), `each of the 99 cards is as likely as any other to be on top (chi-square ${stat.toFixed(1)} on ${N - 1} df, p ${fmt(p)})`);
}

/* ---- the shuffle itself: every order of a small list equally often ---- */
{
  const ROUNDS = 48000, seen = new Map();
  for (let i = 0; i < ROUNDS; i += 1) {
    const key = createRng(`orders-${i}`).shuffle([0, 1, 2, 3]).join("");
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const counts = [...seen.values()];
  ok(seen.size === 24, `all 24 orders of four cards come up (${seen.size})`);
  const stat = chiSquare(counts, counts.map(() => ROUNDS / 24)), p = chiSquareP(stat, 23);
  measured(pass(p), `and all 24 equally often (chi-square ${stat.toFixed(1)} on 23 df, p ${fmt(p)}; fewest ${Math.min(...counts)}, most ${Math.max(...counts)}, each expected ${ROUNDS / 24})`);
}

/* ---- and no engine file goes around the seeded stream ---- */
{
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (name.endsWith(".mjs")) files.push(full);
    }
  };
  walk(path.join(ROOT, "game", "engine"));
  ok(files.length > 50 && files.some((f) => f.endsWith("rng.mjs")), `the scan reads the engine's own files (${files.length})`);
  const calling = files.filter((f) => /Math\.random\s*\(/.test(readFileSync(f, "utf8"))).map((f) => path.relative(ROOT, f));
  ok(calling.length === 0, `no engine file calls Math.random, so every shuffle and draw comes from the game's seeded stream (${calling.join(", ") || "none"})`);
}

assert.equal(missed.length, 0, `${missed.length} measure(s) differ from pure chance:\n  ${missed.join("\n  ")}`);

console.log(`engine-shuffle-audit: ${checks} checks passed -- ${libraries} dealt libraries match pure chance at every position, in every opening seven and in every land pair, and a shuffle comes out in every order equally often.`);
