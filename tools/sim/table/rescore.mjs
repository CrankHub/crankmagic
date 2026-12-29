/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* ASK ANOTHER PILOT AT THE SAME POINTS (ROB-738, phase 2), without replaying: each captured decision's snapshot is
   reopened and the pilot asked. Writes the same lines as capture.mjs with the pilot's answer replaced, so report.mjs
   reads them the same way.

   Usage: node tools/sim/table/rescore.mjs --from <capture dir> --out <dir> [--pilot trey|hard] [--games id,id] [--jobs 6] */
import {createReadStream, mkdirSync, readFileSync, readdirSync, writeFileSync} from "node:fs";
import {createGunzip} from "node:zlib";
import {createInterface} from "node:readline";
import {spawn} from "node:child_process";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {arg, readRecords, shortId} from "./lib.mjs";

const from = arg("from"), out = arg("out"), pilotName = arg("pilot", "trey");
if (!from || !out) throw new Error("Say where to read and write: --from <capture dir> --out <dir>.");

if (!arg("only")) {
  mkdirSync(out, {recursive: true});
  const wanted = arg("games") ? String(arg("games")).split(",") : null;
  const queue = readdirSync(from).filter((f) => f.endsWith(".snaps.gz")).map((f) => f.slice(0, -9)).filter((g) => !wanted || wanted.includes(g));
  const failed = [];
  await Promise.all(Array.from({length: Math.max(1, Number(arg("jobs", 6)))}, async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const code = await new Promise((done) => {
        spawn(process.execPath, [fileURLToPath(import.meta.url), "--only", id, "--from", from, "--out", out, "--pilot", pilotName], {stdio: ["ignore", "inherit", "inherit"], windowsHide: true}).on("close", done);
      });
      if (code !== 0) failed.push(id);
    }
  }));
  console.log(failed.length ? `FAILED: ${failed.join(", ")}` : "rescored");
  process.exit(failed.length ? 1 : 0);
}

const {askPilot, fromSnapshot} = await import("./ask.mjs");
const makePilot = pilotName === "trey" ? (await import("./trey-pilot.mjs")).treyMaker : undefined;
const game = arg("only");
const matchId = readRecords().find((r) => shortId(r.record.matchId) === game).record.matchId;
const rows = new Map(readFileSync(path.join(from, `${game}.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.n, r]));
const lines = [];
for await (const line of createInterface({input: createReadStream(path.join(from, `${game}.snaps.gz`)).pipe(createGunzip()), crlfDelay: Infinity})) {
  if (!line) continue;
  const {n, keys} = JSON.parse(line);
  const row = rows.get(n);
  if (!row) continue;
  let pilot = null, pilotError = null;
  try {pilot = await askPilot({storage: await fromSnapshot(keys), matchId, ...(makePilot ? {makePilot} : {})});} catch (x) {pilotError = String(x.message || x).slice(0, 300);}
  lines.push(JSON.stringify({...row, pilot, ...(pilotError ? {pilotError} : {pilotError: undefined})}));
}
writeFileSync(path.join(out, `${game}.jsonl`), lines.join("\n") + "\n");
console.log(`${game}: ${lines.length} decisions`);
