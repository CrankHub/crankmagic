/* THE OWNER'S GAME EXPORT (Rob, 2026-12-21, ROB-668: "export game logs from the prior 24 hours for all games played on
 * Crank Magic. It needs the detail that an AI system would need to evaluate and fine-tune the decks").
 *
 *   GET /api/admin/games?hours=24   every game that ended in the last `hours` (1 to 168), whole, as one JSON file
 *
 * WHICH GAMES: the lounge's results (D1 match_results, migration 0010) name every game a table finished with a person at it
 * -- won, lost, drawn or ended unfinished -- and when it ended. Only the match id, the time and the counts are read from
 * them; the email column is never selected. A game still being played is not over, so it is not here.
 *
 * WHAT EACH GAME HOLDS: its table's own record of it (game/room/table.mjs `exportGame`): the pod (each seat's name, pilot
 * and deck list), the seed, the engine's journal (every draw, cast, land, zone change, mana, damage and life change, by turn,
 * with card names -- what was hidden during the game included, which is why it is the owner's alone), the decision tape,
 * the result, the departures and the refused AI answers. The journal's envelope is shortened (`compactEvent`), nothing in
 * it dropped. tools/game-log-report.mjs turns the file into the evaluator's dataset.
 *
 * WHO: the Worker's administrator gate admits the request (cloud/worker.mjs, the /api/admin block: a person, never a service
 * token), and each table checks the owner again itself (cloud/game-room.mjs, isAdmin). A table that refuses, or a game that
 * cannot be read, is listed in `skipped` with why, never left out silently. At most MAX_GAMES games go in one file;
 * `truncated` says when there were more, and a shorter window takes the rest.
 */
export const EXPORT_SCHEMA = "CrankGameExport@1";
export const MAX_HOURS = 168, DEFAULT_HOURS = 24, MAX_GAMES = 100;
const MATCH_ID = /^([a-z0-9]{8,40})g[1-9][0-9]{0,5}$/;
const AT_ONCE = 4;

/** A journal event without the envelope every event repeats: its sequence, kind, turn, phase and fields, nothing else changed. */
export function compactEvent(e) {
  const d = e && e.data ? e.data : {};
  const {turn, phase, fields, ...rest} = d;
  return {s: e.sequence, k: e.kind, t: turn ?? null, p: phase ?? null, f: fields ?? {}, ...(Object.keys(rest).length ? {d: rest} : {})};
}

/** `hours` as the route takes it: a whole number from 1 to MAX_HOURS, DEFAULT_HOURS when not given; otherwise null. */
export function hoursOf(given) {
  if (given === null || given === undefined || given === "") return DEFAULT_HOURS;
  if (!/^[0-9]{1,3}$/.test(String(given))) return null;
  const n = Number(given);
  return n >= 1 && n <= MAX_HOURS ? n : null;
}

/** The games that ended in the window: match id, end time and counts only. A database without the results table has none yet. */
export async function endedGames(db, {since, until, limit = MAX_GAMES + 1}) {
  try {
    const rows = await db.prepare("SELECT match_id, MAX(ended_at) AS ended_at, MAX(turns) AS turns, MAX(humans) AS humans, MAX(ai) AS ai FROM match_results"
      + " WHERE ended_at >= ? AND ended_at <= ? GROUP BY match_id ORDER BY ended_at ASC, match_id ASC LIMIT ?").bind(since, until, limit).all();
    return (rows && rows.results) || [];
  } catch (error) {
    if (/no such table: *match_results/i.test(String(error && error.message))) return [];
    throw error;
  }
}

/** One game, asked of its table as the owner: {game} or {skip: {matchId, status, reason}}. */
async function gameOf(env, row, email) {
  const m = MATCH_ID.exec(String(row.match_id || ""));
  if (!m) return {skip: {matchId: String(row.match_id || ""), status: 400, reason: "not a match id"}};
  const stub = env.TABLES.get(env.TABLES.idFromName(m[1]));
  let response;
  try {response = await stub.fetch(new Request(`https://table.internal/table/export?match=${row.match_id}`, {headers: {"x-crankmagic-email": email}}));}
  catch (error) {return {skip: {matchId: row.match_id, status: 502, reason: String(error && error.message || error)}};}
  let value = null;
  try {value = await response.json();} catch { /* an unreadable answer is skipped below */ }
  if (response.status !== 200 || !value || !value.game) return {skip: {matchId: row.match_id, status: response.status, reason: (value && value.error) || "the table gave no game"}};
  const g = value.game;
  return {game: {matchId: g.matchId, tableId: g.tableId, endedAt: row.ended_at, turns: row.turns ?? null, humans: row.humans ?? null, ai: row.ai ?? null,
    playtest: g.playtest, seed: g.seed, result: g.result, departures: g.departures, seats: g.seats, deckNames: g.deckNames, refusals: g.refusals,
    pod: g.pod, tape: g.tape, journal: (g.journal || []).map(compactEvent)}};
}

/**
 * The export's plan: its head (everything but the games and the skipped), the games as they come -- AT_ONCE tables asked
 * at a time, in the order they ended, so no more than AT_ONCE games are held at once (a game is a few hundred KB, a
 * Worker has 128 MB) -- and `skipped`, filled as the games are read.
 */
async function exportPlan(env, {email, hours = DEFAULT_HOURS, now = Date.now(), origin = ""}) {
  const until = new Date(now).toISOString(), since = new Date(now - hours * 3600 * 1000).toISOString();
  const rows = await endedGames(env.DB, {since, until});
  const truncated = rows.length > MAX_GAMES, chosen = rows.slice(0, MAX_GAMES), skipped = [];
  const head = {schema: EXPORT_SCHEMA, site: origin, generatedAt: until, since, until, hours, truncated,
    journalFormat: "each event {s: sequence, k: kind, t: turn, p: phase, f: fields} (cloud/game-export.mjs, compactEvent)"};
  async function* games() {
    for (let i = 0; i < chosen.length; i += AT_ONCE) {
      for (const r of await Promise.all(chosen.slice(i, i + AT_ONCE).map((row) => gameOf(env, row, email)))) {
        if (r.game) yield r.game; else skipped.push(r.skip);
      }
    }
  }
  return {head, games, skipped};
}
const byMatch = (list) => list.sort((a, b) => String(a.matchId).localeCompare(String(b.matchId)));

/**
 * The export as one value: `env` has DB and TABLES; `email` is the owner's, sent to each table as the Worker's own header.
 * @returns {Promise<object>} the CrankGameExport@1 document
 */
export async function exportGames(env, options) {
  const plan = await exportPlan(env, options), games = [];
  for await (const g of plan.games()) games.push(g);
  return {...plan.head, games, skipped: byMatch(plan.skipped)};
}

/** The route's answer: the export as a file to save, named for the site and the hour it was made, written game by game. */
export async function gameExportResponse(env, {email, url, now}) {
  if (!env.TABLES) return json(503, {error: "Play is not switched on here yet, so there are no games to export."});
  if (!env.DB) return json(503, {error: "The results database is not connected here, so there are no games to list."});
  const hours = hoursOf(url.searchParams.get("hours"));
  if (hours === null) return json(400, {error: `Give hours as a whole number from 1 to ${MAX_HOURS}.`});
  const plan = await exportPlan(env, {email, hours, now, origin: url.origin});
  const {readable, writable} = new TransformStream(), writer = writable.getWriter(), text = new TextEncoder();
  const put = (s) => writer.write(text.encode(s));
  (async () => {
    await put(JSON.stringify(plan.head).slice(0, -1) + ',"games":[');
    let first = true;
    for await (const g of plan.games()) {await put((first ? "" : ",") + JSON.stringify(g)); first = false;}
    await put(`],"skipped":${JSON.stringify(byMatch(plan.skipped))}}`);
    await writer.close();
  })().catch((error) => writer.abort(error).catch(() => {}));
  const host = url.hostname.replace(/[^a-z0-9.-]/gi, ""), stamp = plan.head.until.slice(0, 16).replace(/[:]/g, "");
  return new Response(readable, {status: 200, headers: {"content-type": "application/json; charset=utf-8", "cache-control": "no-store",
    "content-disposition": `attachment; filename="crankmagic-games-${host}-${stamp}Z-${hours}h.json"`}});
}

const json = (status, value) => new Response(JSON.stringify(value), {status, headers: {"content-type": "application/json; charset=utf-8", "cache-control": "no-store"}});
