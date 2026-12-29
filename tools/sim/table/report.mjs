/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* THE AGREEMENT TABLE (ROB-738, phase 1; the same table measures a fitted pilot in phase 2). Reads what capture.mjs
   wrote, sorts every answer (sort.mjs), writes decisions.jsonl with its kind and agreement, and prints agreement by
   kind, the commander and protection measures, and the commonest disagreements with an example of each.

   Usage: node tools/sim/table/report.mjs --in <capture dir> [--games id,id | --not id,id] [--json <file>] [--md <file>] */
import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import path from "node:path";
import {arg, readRecords, shortId} from "./lib.mjs";
import {sort} from "./sort.mjs";

const dir = arg("in");
if (!dir) throw new Error("Say which capture directory to read: --in <dir>.");
const only = arg("games") ? String(arg("games")).split(",") : null;
const not = arg("not") ? String(arg("not")).split(",") : [];

const commanderOf = Object.fromEntries(readRecords().map(({record}) => [shortId(record.matchId), record.pod.seats[0].commander]));
const rows = [];
for (const file of readdirSync(dir).filter((f) => f.endsWith(".jsonl") && f !== "decisions.jsonl").sort()) {
  const game = file.slice(0, -6);
  if (only && !only.includes(game)) continue;
  if (not.includes(game)) continue;
  for (const line of readFileSync(path.join(dir, file), "utf8").split("\n").filter(Boolean)) {
    const row = JSON.parse(line);
    rows.push({...row, sorted: sort(row, commanderOf[game])});
  }
}
writeFileSync(path.join(dir, "decisions.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");

const kept = rows.filter((r) => !r.sorted.skip);
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : "n/a");
const tally = (list) => ({n: list.length, agree: list.filter((r) => r.sorted.agree).length});

const byKind = {};
for (const r of kept) (byKind[r.sorted.kind] ??= []).push(r);
const kinds = Object.entries(byKind).map(([kind, list]) => ({kind, ...tally(list)})).sort((a, b) => b.n - a.n);

const commander = rows.filter((r) => r.sorted.commanderTiming);
const commanderAgree = commander.filter((r) => r.sorted.commanderTiming.rob === r.sorted.commanderTiming.pilot);
const robCast = commander.filter((r) => r.sorted.commanderTiming.rob);
const guard = rows.filter((r) => r.sorted.guard);
const guardAgree = guard.filter((r) => r.sorted.guard.rob === r.sorted.guard.pilot);
const attacks = byKind.attack ?? [];
const overall = tally(kept);

const skipped = {};
for (const r of rows.filter((x) => x.sorted.skip)) skipped[r.sorted.skip] = (skipped[r.sorted.skip] ?? 0) + 1;

/* The commonest disagreements: the same kind and the same pair of deeds, with card names folded to what they are. */
const fold = (kind, s) => (["cast", "land", "activate", "protection", "commander", "pass"].includes(kind) ? String(s).split(" ")[0] : String(s) === "(none)" ? "nothing" : "something");
const groups = {};
for (const r of kept.filter((x) => !x.sorted.agree)) {
  const key = `${r.sorted.kind}: Rob ${fold(r.sorted.kind, r.sorted.rob)}, pilot ${fold(r.sorted.kind, r.sorted.pilot)}`;
  (groups[key] ??= []).push(r);
}
const commonest = Object.entries(groups).sort((a, b) => b[1].length - a[1].length).slice(0, 10);
/* A long list (a hundred triggers, a hand of sixty) is cut: the line is for reading. decisions.jsonl has it whole. */
const cut = (v, most = 220) => (String(v).length > most ? `${String(v).slice(0, most)}…` : String(v));
const example = (r) => `${r.game} turn ${r.turn} ${r.phase ?? ""}${r.ownTurn ? "" : " (another's turn)"}: Rob "${cut(r.sorted.rob)}", pilot "${cut(r.sorted.pilot)}". Hand: ${r.state.hand.length > 10 ? `${r.state.hand.slice(0, 10).join(", ")}, and ${r.state.hand.length - 10} more` : r.state.hand.join(", ") || "empty"}. Lands ${r.state.lands[0]}, life ${r.state.life.join("/")}.`;

const lines = [];
lines.push(`Answers: ${rows.length}. Counted: ${kept.length}. Left out: ${rows.length - kept.length} (${Object.entries(skipped).map(([k, v]) => `${k} ${v}`).join("; ")}).`, "");
lines.push("| Kind | Decisions | Agree | Share |", "| --- | --- | --- | --- |");
for (const k of kinds) lines.push(`| ${k.kind} | ${k.n} | ${k.agree} | ${pct(k.agree, k.n)} |`);
lines.push(`| **all** | ${overall.n} | ${overall.agree} | **${pct(overall.agree, overall.n)}** |`, "");
const apart = rows.filter((r) => r.sorted.apart);
const apartAgree = apart.filter((r) => r.sorted.apart.agree).length;
if (apart.length) lines.push(`Shown apart, not in the table: ${apart.length} "which applies first" questions, agree ${pct(apartAgree, apart.length)}. With them the headline would be ${pct(overall.agree + apartAgree, overall.n + apart.length)}.`);
lines.push(`Commander timing (own main phase, the commander castable): ${commander.length} points, agree ${pct(commanderAgree.length, commander.length)}. Rob cast it at ${robCast.length}; the pilot also cast it at ${robCast.filter((r) => r.sorted.commanderTiming.pilot).length}.`);
lines.push(`Holding or using a counter or protection spell: ${guard.length} points with one castable, agree ${pct(guardAgree.length, guard.length)}. Rob used one at ${guard.filter((r) => r.sorted.guard.rob).length}; the pilot at ${guard.filter((r) => r.sorted.guard.pilot).length}, ${guard.filter((r) => r.sorted.guard.rob && r.sorted.guard.pilot === r.sorted.guard.rob).length} of them where Rob did. A pilot that never used one would agree at ${pct(guard.filter((r) => !r.sorted.guard.rob).length, guard.length)}.`);
lines.push(`Attacks: ${attacks.length} declarations; same attack-or-hold ${pct(attacks.filter((r) => r.sorted.attackOrNot).length, attacks.length)}; same attackers ${pct(attacks.filter((r) => r.sorted.sameAttackers).length, attacks.length)}; same attackers at the same players ${pct(tally(attacks).agree, attacks.length)}; mean overlap ${attacks.length ? (attacks.reduce((n, r) => n + r.sorted.overlap, 0) / attacks.length).toFixed(2) : "n/a"}.`, "");
lines.push("The commonest disagreements:", "");
commonest.forEach(([key, list], i) => {lines.push(`${i + 1}. **${key}** (${list.length}). ${example(list[Math.floor(list.length / 2)])}`);});

const text = lines.join("\n");
console.log(text);
if (arg("md")) writeFileSync(String(arg("md")), text + "\n");
if (arg("json")) writeFileSync(String(arg("json")), JSON.stringify({overall, kinds, commander: {points: commander.length, agree: commanderAgree.length}, guard: {points: guard.length, agree: guardAgree.length}, attacks: {n: attacks.length, agree: tally(attacks).agree}, skipped}, null, 2));
