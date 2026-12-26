# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Declaring attackers in Focus, the pop-up stands under the creatures it asks about (ROB-697, for ROB-689's creature
dragged onto an opponent): where the middle of the window would put it over a creature that may attack, it starts just
under the lowest of them and is no taller than the window leaves below; a window too low for that leaves it in the
middle. tests/board-drag-drop.mjs catches each of those, at 1280x640, 1280x720, 1440x900, 1920x1080 and 1280x540.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-focus-attackers.py
"""
SUITES = ['tests/board-drag-drop.mjs']
BREAKS = [
    ('the Declare attackers pop-up left in the middle of the window, over the creatures that may attack', 'crankmagic-board.js',
     'placeAsk(host);   /* before what stands beside the pop-up is placed */',
     'void 0;'),
    ('the pop-up told where to start and drawn in the middle all the same', 'crankmagic-stage.css',
     '.cm-required-popup[data-under]{top:var(--ask-top)!important;transform:translate(-50%,0)!important;',
     '.cm-required-popup[data-under]{'),
    ('the pop-up under the creatures as tall as it likes, past the foot of the window', 'crankmagic-board.js',
     'slot.style.setProperty("--ask-max", `${room}px`);',
     'slot.style.setProperty("--ask-max", "9999px");'),
    ('a window too low to hold the pop-up under the creatures moving it all the same', 'crankmagic-board.js',
     'if (room < ASK_LEAST || slot.getBoundingClientRect().top >= under) return;',
     'if (slot.getBoundingClientRect().top >= under) return;'),
]
