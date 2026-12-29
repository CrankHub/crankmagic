# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The owner of an AI-only game watches it (Linear ROB-338): game/room/lounge.mjs says so, crankmagic-table.js keeps the lobby the owner's own.

Run from the repository root, with nothing else editing the worktree:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-observed-owner.py
"""
SUITES = ['tests/admin-ai-table.mjs', 'tests/lounge-watch.mjs', 'tests/new-game-pickers.mjs']
L = 'game/room/lounge.mjs'
RULE = "mine === null && (rec.observe === true || !h.isHost(who.email))"
BREAKS = [
    ('the owner of an AI-only game not told they are watching', L, RULE, "mine === null && !h.isHost(who.email)"),
    ('a watcher of a game with people in it not told so', L, RULE, "mine === null && rec.observe === true"),
    ('the owner told they only watch the lobby they must start', 'crankmagic-table.js',
     '${t.youAreHost ? "Your game." : t.spectating ?', '${t.youAreHost && !t.spectating ? "Your game." : t.spectating ?'),
]
