# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""A battlefield that scrolls shows it (ROB-700): where your battlefield has rows below and none is cut at its foot, it
ends a little short of the last whole row's foot, so the next row peeks in. tests/board-r3-zone-navigation.mjs catches
each of these, in Focus and in 3D, at 1440x900 and at nine window heights.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-field-cue.py
"""
SUITES = ['tests/board-r3-zone-navigation.mjs']
BREAKS = [
    ('a battlefield whose rows fit to the pixel showing nothing of the row below', 'crankmagic-board.js',
     'if(!rows.length || rows.some(([top,foot])=>top<room-6 && foot>room))continue;',
     'continue;'),
    ('the battlefield ending at a row\'s foot, the next row not peeking', 'crankmagic-board.js',
     'peek=Math.max(10,Math.round((foot-top)*.16));',
     'peek=0;'),
]
