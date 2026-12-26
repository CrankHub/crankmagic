# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""A background kept before the landscape goes to the landscape, once (ROB-698).

A browser that kept a room before the landscape was the default is switched to the landscape one time, marked, and
keeps a room its player picks afterward; a kept landscape and the table design are left alone.
tests/board-background-switch.mjs catches each of these.

Browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-background-switch.py
"""
SUITES = ['tests/board-background-switch.mjs']
BREAKS = [
    ('an old room never switched', 'crankmagic-board.js',
     'if (kept !== null && !list.find((x) => x.id === kept)?.land) localStorage.removeItem("cm-stage-background");',
     ''),
    ('a kept landscape forgotten with the rooms', 'crankmagic-board.js',
     'if (kept !== null && !list.find((x) => x.id === kept)?.land) localStorage.removeItem("cm-stage-background");',
     'if (kept !== null) localStorage.removeItem("cm-stage-background");'),
    ('a background no longer offered left kept', 'crankmagic-board.js',
     'if (kept !== null && !list.find((x) => x.id === kept)?.land) localStorage.removeItem("cm-stage-background");',
     'if (kept !== null && list.find((x) => x.id === kept && !x.land)) localStorage.removeItem("cm-stage-background");'),
    ('the browser never marked', 'crankmagic-board.js',
     '      localStorage.setItem(BACKGROUND_SWITCHED_KEY, "1");\n',
     ''),
    ('the mark not read: a room picked later switched again', 'crankmagic-board.js',
     'if (!list || stored(BACKGROUND_SWITCHED_KEY)) return;',
     'if (!list) return;'),
    ('Restore default settings forgetting the mark: a room picked after a reset switched again', 'crankmagic-settings-play.js',
     "'cm-stage-background','cm-stage-table',",
     "'cm-stage-background','cm-stage-background-switched','cm-stage-table',"),
    ('the table design forgotten with the room', 'crankmagic-board.js',
     '      localStorage.setItem(BACKGROUND_SWITCHED_KEY, "1");\n',
     '      localStorage.setItem(BACKGROUND_SWITCHED_KEY, "1"); localStorage.removeItem("cm-stage-table");\n'),
]
