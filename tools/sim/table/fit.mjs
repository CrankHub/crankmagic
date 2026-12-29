/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* FIT THE TREY PILOT'S CHOICE OF WHAT TO CAST (ROB-738, phase 2), from a capture of the person's own games and never
   from a held-out one. Each own-main-phase point where a card could be cast is one example: the candidates, and which
   the person took (or nothing). A multinomial logit with a ridge penalty; the penalty is picked, and the honest figure
   given, by leaving one game out at a time.

   Usage: node tools/sim/table/fit.mjs --in <capture dir> --holdout <holdout.json> --out <weights.json> */
import {createReadStream, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {createGunzip} from "node:zlib";
import {createInterface} from "node:readline";
import path from "node:path";
import {arg, mod, readRecords, shortId} from "./lib.mjs";
import {askPilot, fromSnapshot} from "./ask.mjs";
import {NAMES, kindOfCast, context, vectors, ranked} from "./features.mjs";

const {seatPilot} = await mod("game/room/room.mjs");

const dir = arg("in"), holdout = JSON.parse(readFileSync(String(arg("holdout")), "utf8"));
/* A held-out game in the fit would make the gate mean nothing, so this stops unless every one of them is a game it can
   see and leave out. */
const held = new Set(holdout.held.map((h) => (typeof h === "string" ? h : h.game)));
const present = new Set(readdirSync(dir).filter((f) => f.endsWith(".jsonl")).map((f) => f.slice(0, -6)));
const unseen = [...held].filter((g) => !present.has(g));
if (!held.size || unseen.length) throw new Error(`The held-out list does not match the capture: ${unseen.join(", ") || "it is empty"}`);
const records = Object.fromEntries(readRecords().map(({record}) => [shortId(record.matchId), record]));

/* The card facts the room hands a pilot, taken from a pilot made for this match. */
async function factsOf(game) {
  let facts = null;
  for await (const line of createInterface({input: createReadStream(path.join(dir, `${game}.snaps.gz`)).pipe(createGunzip()), crlfDelay: Infinity})) {
    const {keys} = JSON.parse(line);
    await askPilot({storage: await fromSnapshot(keys), matchId: records[game].matchId, makePilot: (given) => {if (given.seat === 0) facts = given.cards; return seatPilot(given);}});
    if (facts) break;
  }
  return facts;
}

const examples = [];
for (const file of readdirSync(dir).filter((f) => f.endsWith(".jsonl") && f !== "decisions.jsonl").sort()) {
  const game = file.slice(0, -6);
  if (held.has(game)) continue;
  const facts = await factsOf(game), commander = new Set(records[game].pod.seats[0].commander.flatMap((c) => [c, ...c.split(" // ")]));
  for (const line of readFileSync(path.join(dir, file), "utf8").split("\n").filter(Boolean)) {
    const row = JSON.parse(line);
    if (!row.choiceId.startsWith("priority:") || !row.ownTurn || !["MAIN1", "MAIN2"].includes(row.phase) || row.state.stack.length) continue;
    const took = row.options[row.rob.indices[0]];
    if (!took || !["cast", "pass", "resolve-all", "activate"].includes(took.act)) continue;
    const offers = row.options.filter((o) => o.act === "cast");
    if (!offers.length) continue;
    const cards = [...new Map(offers.map((o) => [o.label, o])).values()];
    const casts = cards.map((o) => ({label: o.label, kind: o.from === "command" || commander.has(o.label) ? "commander" : kindOfCast({kind: "cast", label: o.label, from: o.from}, facts, new Set()), manaValue: facts(o.label)?.manaValue ?? 0}));
    const mine = row.state.battlefield[0].map((n) => ({name: n.replace(/ \(T\)$/, ""), tapped: n.endsWith(" (T)")}));
    const at = context({facts, mine, theirs: row.state.battlefield.slice(1).map((b) => b.length), hand: row.state.hand, lands: row.state.lands[0]});
    const chosen = took.act === "cast" ? casts.findIndex((c) => c.label === took.label) : casts.length;
    examples.push({game, x: vectors(casts, at), chosen});
  }
}

function train(set, lambda, steps = 600, rate = 0.5) {
  const w = new Array(NAMES.length).fill(0);
  for (let step = 0; step < steps; step += 1) {
    const g = w.map((v) => -lambda * v);
    for (const e of set) {
      const s = e.x.map((v) => v.reduce((n, f, i) => n + f * w[i], 0)), top = Math.max(...s), p = s.map((v) => Math.exp(v - top)), z = p.reduce((a, b) => a + b, 0);
      for (let c = 0; c < e.x.length; c += 1) {
        const miss = (c === e.chosen ? 1 : 0) - p[c] / z;
        for (let i = 0; i < w.length; i += 1) g[i] += miss * e.x[c][i];
      }
    }
    for (let i = 0; i < w.length; i += 1) w[i] += (rate * g[i]) / set.length;
  }
  return Object.fromEntries(NAMES.map((n, i) => [n, Number(w[i].toFixed(3))]));
}
const right = (w, e) => (ranked(w, e.x)[0] ?? e.x.length - 1) === e.chosen;

const games = [...new Set(examples.map((e) => e.game))];
const tried = [0.1, 0.3, 1, 3].map((lambda) => {
  let hit = 0;
  for (const game of games) {
    const w = train(examples.filter((e) => e.game !== game), lambda);
    hit += examples.filter((e) => e.game === game && right(w, e)).length;
  }
  return {lambda, leftOut: hit / examples.length};
});
const best = tried.reduce((a, b) => (b.leftOut > a.leftOut ? b : a));
const weights = train(examples, best.lambda);
const took = (e) => (e.chosen === e.x.length - 1 ? "nothing" : "cast");
if (games.some((g) => held.has(g))) throw new Error("A held-out game reached the fit");
const result = {heldOut: [...held], games: games.length, examples: examples.length, tried, lambda: best.lambda, leftOutAgreement: best.leftOut,
  fitAgreement: examples.filter((e) => right(weights, e)).length / examples.length,
  baselines: {alwaysNothing: examples.filter((e) => took(e) === "nothing").length / examples.length}, weights};
console.log(JSON.stringify(result, null, 2));
if (arg("out")) writeFileSync(String(arg("out")), JSON.stringify(result, null, 2) + "\n");
