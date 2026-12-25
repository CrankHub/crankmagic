/* HOW LONG THE AI TOOK (ROB-618, under ROB-228; cloud/ai.mjs, cloud/migrations/0013_ai_latency.sql).
 *
 * Every AI call is logged in ai_calls; since 0013 the row also says how long the provider took, in latency_ms: from the
 * request sent to the answer read in full. The provider here is a stand-in that waits a known time before it answers,
 * fails or never answers, so each row's latency can be held to at least that wait.
 *
 *   With 0013    an answer, a provider error and an unreachable provider each log their latency.
 *   Without it   the same call is answered and logged exactly as before, with no column to write: nothing about a call
 *                depends on the migration being applied first.
 *   Applied late 0013 applied to a database already in use: the rows before it keep NULL, the next call writes its
 *                latency, with no restart.
 *   Not hidden   a database failure other than the missing column still fails the call, as it did.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {d1} from "./helpers/lounge-harness.mjs";
import {createAi, explain, settings, Closed} from "../cloud/ai.mjs";

let checks = 0;
const ok = (value, message) => {assert.ok(value, message); checks++; console.log(`  ok  ${message}`);};
const eq = (actual, expected, message) => {assert.deepEqual(actual, expected, message); checks++; console.log(`  ok  ${message}`);};

const BASE = ["0001_accounts.sql", "0002_ai.sql"], WITH = [...BASE, "0013_ai_latency.sql"];
const OWNER = "rob@example.com", who = {email: OWNER};
const config = settings({ANTHROPIC_API_KEY: "a-stand-in-key", AI_CAP_PERSON_CENTS: "100", AI_CAP_TOTAL_CENTS: "1000"});
const input = {deck: {name: "Krenko Goblins", commanders: ["Krenko, Mob Boss"], cards: ["Krenko, Mob Boss", "Goblin Chieftain", "Mountain"]}, score: {total: 6}};
const wait = (ms) => new Promise((go) => setTimeout(go, ms));
/* The provider: waits `ms`, then answers as the Messages API does, fails with `status`, or throws as an unreachable host. */
const provider = (ms, {status = 200, unreachable = false} = {}) => async () => {
  await wait(ms);
  if (unreachable) throw new TypeError("fetch failed");
  return new Response(JSON.stringify(status === 200
    ? {id: "msg_1", type: "message", model: config.model, stop_reason: "end_turn", content: [{type: "text", text: JSON.stringify({explanation: "[[Krenko, Mob Boss]] makes the goblins."})}], usage: {input_tokens: 900, output_tokens: 300}}
    : {type: "error", error: {type: "api_error", message: "account detail"}}), {status, headers: {"content-type": "application/json"}});
};
const rows = (db) => db.raw.prepare("SELECT * FROM ai_calls ORDER BY rowid").all().map((r) => ({...r}));
const call = (db, fetchImpl) => explain({ai: createAi(db, {owner: OWNER}), who, input, config, fetchImpl});

/* WITH 0013 */
{
  const db = d1(WITH);
  const answered = await call(db, provider(60));
  ok(answered.explanation.includes("Krenko"), "the call is answered as before");
  await assert.rejects(call(db, provider(30, {status: 500})), (e) => e instanceof Closed && e.status === 502);
  await assert.rejects(call(db, provider(20, {unreachable: true})), (e) => e instanceof Closed && e.status === 504);
  const [good, failed, unreachable] = rows(db);
  eq([good.outcome, failed.outcome, unreachable.outcome], ["ok", "error", "error"], "three calls, three rows: answered, a provider error, an unreachable provider");
  ok(Number.isInteger(good.latency_ms) && good.latency_ms >= 59 && good.latency_ms < 5000, `an answer logs how long the provider took, whole milliseconds, at least its wait (${good.latency_ms} ms for 60)`);
  ok(failed.latency_ms >= 29 && failed.latency_ms < 5000, `a provider error logs it too (${failed.latency_ms} ms for 30)`);
  ok(unreachable.latency_ms >= 19 && unreachable.latency_ms < 5000, `and a provider never reached, up to the failure (${unreachable.latency_ms} ms for 20)`);
  eq([good.cost_micros, good.input_tokens, good.output_tokens], [90 + 150, 900, 300], "the rest of the row is what it was: tokens and cost");
}

/* WITHOUT 0013: as before */
{
  const db = d1(BASE);
  ok(!db.raw.prepare("PRAGMA table_info(ai_calls)").all().some((c) => c.name === "latency_ms"), "a database without 0013 has no latency_ms");
  const answered = await call(db, provider(10));
  ok(answered.explanation.includes("Krenko"), "the call is answered");
  await assert.rejects(call(db, provider(5, {status: 500})), (e) => e instanceof Closed && e.status === 502);
  const logged = rows(db);
  eq(logged.map((r) => [r.outcome, r.cost_micros]), [["ok", 240], ["error", 0]], "and each call is logged as before, without the column");

  /* APPLIED LATE: the same database, 0013 applied while it is in use. */
  db.raw.exec(readFileSync(new URL("../cloud/migrations/0013_ai_latency.sql", import.meta.url), "utf8"));
  await call(db, provider(40));
  const after = rows(db);
  eq(after.slice(0, 2).map((r) => r.latency_ms), [null, null], "0013 applied to a database in use: the rows before it keep NULL");
  ok(after[2].latency_ms >= 39, `and the next call writes its latency, with nothing restarted (${after[2].latency_ms} ms)`);
}

/* NOT HIDDEN: any other database failure still fails the call. */
{
  const db = d1(WITH), real = db.prepare;
  /* Only the write with the column fails: taken for a missing column, the row would quietly go in without it. */
  db.prepare = (sql) => (/^INSERT INTO ai_calls .*latency_ms/.test(sql) ? {bind: () => ({run: async () => {throw new Error("D1_ERROR: disk I/O error");}})} : real(sql));
  await assert.rejects(call(db, provider(1)), /disk I\/O error/);
  eq(rows(db), [], "a database failure other than the missing column is not taken for it: the call fails, as before, and nothing is logged around it");
}

console.log(`ai-latency: ${checks} checks passed`);
