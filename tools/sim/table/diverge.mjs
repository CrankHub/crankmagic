/* Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE. */

/* WHERE A RECORD PARTS FROM TODAY'S BUILD (ROB-738, phase 0). Replays a record's tape on a fresh room and reports the
   first journal event that differs from the one the record kept, with the events around it, and the tape entry being
   applied then. Usage: node tools/sim/table/diverge.mjs <short id> */
import {mod, readRecords, shortId} from "./lib.mjs";

const {startRoom} = await mod("game/room/room.mjs");
const {memoryStorage, createMatchStore} = await mod("game/engine/storage.mjs");
const {tableCards, tableCandidates} = await mod("cloud/game-room.mjs");

const want = process.argv[2];
const found = readRecords().find((r) => shortId(r.record.matchId) === want);
if (!found) throw new Error(`No record ${want}`);
const record = found.record;
const storage = memoryStorage();
const room = await startRoom({storage, matchId: record.matchId, pod: record.pod, seed: record.seed, cards: tableCards, candidates: tableCandidates});
const store = createMatchStore(storage, record.matchId);

const text = (e) => JSON.stringify({kind: e.kind, data: e.data});
async function firstDifference() {
  const journal = await store.readJournal();
  for (let i = 0; i < journal.length; i += 1) if (text(journal[i]) !== text(record.journal[i] ?? {})) return {i, journal};
  return null;
}
const short = (e) => (e ? `${e.kind} ${JSON.stringify(e.data).slice(0, 260)}` : "(none)");
let previous = 0;
for (const entry of record.tape) {
  let failed = null;
  try {await room.replay(entry);} catch (x) {failed = x;}
  const d = await firstDifference();
  if (d || failed) {
    console.log(`record ${want}: parts at tape entry ${entry.n} (${entry.kind})${failed ? `; the replay refused it: ${failed.message}` : ""}`);
    console.log(`tape entry: ${JSON.stringify(entry).slice(0, 400)}`);
    const i = d ? d.i : previous;
    console.log(`first differing journal event ${d ? d.i : "(none)"}:`);
    for (let k = Math.max(0, i - 8); k <= i + 1; k += 1) console.log(`  [${k}] replay ${short((d?.journal ?? await store.readJournal())[k])}\n       record ${short(record.journal[k])}`);
    break;
  }
  previous = (await store.readJournal()).length;
}
console.log("done");
