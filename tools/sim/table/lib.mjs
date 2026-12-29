/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* Shared by the table-simulation tools (ROB-738): games played through the real room (game/room/room.mjs), the rules
   engine's own pilots, and Rob's game records. Nothing here writes into the repository: records, deck files and output
   live outside it, on the machine that runs the program. */
import {existsSync, readFileSync, readdirSync} from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

export const REPO = process.env.CRANKMAGIC_REPO || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const mod = (p) => import(pathToFileURL(path.join(REPO, p)).href);
export const HOME = process.env.USERPROFILE || process.env.HOME || "";
/* The kit (records and deck files) is private and is wherever SIM_KIT says; output goes to SIM_RUNS. */
export const KIT = process.env.SIM_KIT || "";
export const RUNS = process.env.SIM_RUNS || path.join(HOME, "CrankMagic", "sim-runs");

export function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const next = process.argv[i + 1];
  return next === undefined || next.startsWith("--") ? true : next;
}

export function readRecords(dir = KIT ? path.join(KIT, "records") : "") {
  if (!dir || !existsSync(dir)) throw new Error(`There is no records folder${dir ? ` at ${dir}` : ""}. Set SIM_KIT to the folder that holds records/.`);
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort()
    .map((file) => ({file, record: JSON.parse(readFileSync(path.join(dir, file), "utf8"))}));
}

/** The short id a record is called by in every report: its match id's first twelve characters and its game number. */
export const shortId = (matchId) => `${matchId.slice(0, 12)}${matchId.slice(-2)}`;
