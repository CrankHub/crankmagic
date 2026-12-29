# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: python game/tools/batch/breaks.py tools/countdown-breaks.py
# ROB-769: the start countdown is five seconds, on the online table, for Play again and in the local lobby.
SUITES = ['tests/wireframe-conformance.mjs', 'game/tests/table-foundation.test.mjs', 'tests/game-table.mjs', 'tests/table-rematch.mjs']
LIFE, GAME = 'game/contracts/table-lifecycle.mjs', 'crankmagic-game.js'
BREAKS = [
    ('the table counts ten seconds again', LIFE, 't.countdownAt=now+5000', 't.countdownAt=now+10000'),
    ('the game may start before the countdown ends', LIFE, "t.phase!=='countdown'||now<t.countdownAt", "t.phase!=='countdown'"),
    ('the local lobby counts ten seconds again', GAME, 'const COUNTDOWN_SECONDS = 5;', 'const COUNTDOWN_SECONDS = 10;'),
]
