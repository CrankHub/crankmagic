# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""In the browser's full screen it is the game, not the website (ROB-696): tests/board-browser-fullscreen.mjs catches each.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-browser-fullscreen.py
"""
SUITES = ['tests/board-browser-fullscreen.mjs']
BREAKS = [
    ("the page under the board scrolling, its scrollbar beside the board", 'crankmagic-stage.css',
     'html:has(>body>#matrix-v2>.cm-layout>#cm-main>#cm-board){overflow:hidden}',
     ''),
    ('the legal footer left in full screen', 'crankmagic-stage.css',
     ':is(.cm-skip,.cm-sidebar,.cm-legal){display:none}',
     ':is(.cm-skip,.cm-sidebar){display:none}'),
    ('the rail left in full screen', 'crankmagic-stage.css',
     ':is(.cm-skip,.cm-sidebar,.cm-legal){display:none}',
     ':is(.cm-skip,.cm-legal){display:none}'),
    ("the lobby's table at its fixed height, not the screen's", 'crankmagic-stage.css',
     '.cm-lb-frame{flex:1 0 560px;height:auto}',
     '.cm-lb-frame{}'),
    ('the website gone from every page in full screen', 'crankmagic-stage.css',
     '#matrix-v2:has(>.cm-layout>#cm-main>:is(#cm-board,.cm-lb)) :is(.cm-skip',
     '#matrix-v2 :is(.cm-skip'),
]
