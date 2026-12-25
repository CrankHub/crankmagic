# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-668, the game-log export: one break for each guard and each fact the export and its report promise.

Run from the repository root, with nothing else editing the worktree:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-668.py
"""
SUITES = ['tests/game-export.mjs']
TABLE = 'game/room/table.mjs'
ROOM = 'cloud/game-room.mjs'
WORKER = 'cloud/worker.mjs'
EXPORT = 'cloud/game-export.mjs'
REPORT = 'tools/game-log-report.mjs'
BREAKS = [
    # The table's own gate: the owner alone, a game of this table, a game that is over.
    ('the table exports to anyone', TABLE,
     '      if (admin !== true) throw new TableError(403, "Only CrankMagic\'s owner exports games.");\n', ''),
    ('the table takes any name for a game', TABLE,
     '      if (!MATCH_ID.test(String(matchId))) throw new TableError(404, "There is no such game at this table.");\n', ''),
    ('the table exports a game still being played', TABLE,
     '      if (game.status !== "finished") throw new TableError(409, "A game is exported once it is over.");\n', ''),
    ('the export carries no journal', TABLE,
     'tape: await store.readTape(), journal: await store.readJournal(), ...(pressure ? {pressure} : {})};', 'tape: await store.readTape(), journal: [], ...(pressure ? {pressure} : {})};'),
    ('the export carries no tape', TABLE,
     'tape: await store.readTape(), journal: await store.readJournal(), ...(pressure ? {pressure} : {})};', 'tape: [], journal: await store.readJournal(), ...(pressure ? {pressure} : {})};'),
    ('the room takes the admin flag from anyone', ROOM,
     '{admin: who.admin})});', '{admin: true})});'),
    # The Worker's route.
    ('the Worker has no export route', WORKER,
     "      if (path === '/api/admin/games') return gameExportResponse(env, {email: who.email, url, now: ms()});\n", ''),
    # The window and its bound.
    ('hours over the bound are taken', EXPORT,
     'return n >= 1 && n <= MAX_HOURS ? n : null;', 'return n >= 1 ? n : null;'),
    ('zero hours is taken', EXPORT,
     'return n >= 1 && n <= MAX_HOURS ? n : null;', 'return n <= MAX_HOURS ? n : null;'),
    ('hours default to a week', EXPORT,
     'if (given === null || given === undefined || given === "") return DEFAULT_HOURS;', 'if (given === null || given === undefined || given === "") return MAX_HOURS;'),
    ('the window ignores its start', EXPORT,
     ' WHERE ended_at >= ? AND ended_at <= ? GROUP BY', ' WHERE ended_at >= ? OR ended_at <= ? GROUP BY'),
    ('the listing reads addresses', EXPORT,
     '"SELECT match_id, MAX(ended_at) AS ended_at,', '"SELECT match_id, email, MAX(ended_at) AS ended_at,'),
    ('more games than the cap are all exported', EXPORT,
     'chosen = rows.slice(0, MAX_GAMES),', 'chosen = rows,'),
    ('a capped export does not say so', EXPORT,
     'const truncated = rows.length > MAX_GAMES,', 'const truncated = false,'),
    ('a table that refuses is not listed as skipped', EXPORT,
     'if (r.game) yield r.game; else skipped.push(r.skip);', 'if (r.game) yield r.game;'),
    ('the Worker sends no owner to the table', EXPORT,
     '{headers: {"x-crankmagic-email": email}}', '{headers: {}}'),
    ('compactEvent drops the fields', EXPORT,
     'f: fields ?? {},', 'f: {},'),
    ('compactEvent drops the turn', EXPORT,
     't: turn ?? null,', 't: null,'),
    ('the export is not a file to save', EXPORT,
     '"content-disposition": `attachment; filename="crankmagic-games-${host}-${stamp}Z-${hours}h.json"`', '"x-none": ""'),
    ('the file leaves out the games', EXPORT,
     'for await (const g of plan.games()) {await put((first ? "" : ",") + JSON.stringify(g)); first = false;}', 'first = false;'),
    ('the file leaves out the skipped', EXPORT,
     'await put(`],"skipped":${JSON.stringify(byMatch(plan.skipped))}}`);', 'await put(`],"skipped":[]}`);'),
    ('the export answers without a results database', EXPORT,
     '  if (!env.DB) return json(503,', '  if (false) return json(503,'),
    # The report.
    ('a mulligan is not counted', REPORT,
     'opening[p].seen.push([...hand[p]]); opening[p].mulligans += 1;', 'opening[p].seen.push([...hand[p]]);'),
    ('a mulliganed hand stays in hand', REPORT,
     '        for (const x of [...hand[p]]) {leaveHand(p, x); card(p, x).seen -= 1;}\n', ''),
    ('the cards put on the bottom are not named', REPORT,
     'if (to === "Library" && f.toBottom && !openingDone) opening[pFrom].bottomed.push(name);', ''),
    ('a play\'s hand leaves out the card played', REPORT,
     '      const before = [...hand[p]];', '      const before = hand[p].filter((x) => x !== name);'),
    ('a cast is not counted', REPORT,
     'else {c.cast += 1; c.castRounds.push(round);', 'else {c.castRounds.push(round);'),
    ('a draw is not counted', REPORT,
     '          card(pTo, name).drawn += 1;\n', ''),
    ('a card\'s roles are not its groups', REPORT,
     'groups: [...g.roles, ...g.types], handBefore', 'groups: [...g.types], handBefore'),
]
