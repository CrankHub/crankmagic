# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Focus holds still (ROB-697): the player looked at, the drawers, the pop-ups and a mat set by hand.

Rob, 2026-12-25: "in this in focus view, make sure that the other session is correctly formatting and sizing that
occurs. Switching between players when drawers open and close with pop-ups." tests/board-focus-steady.mjs catches
each of these. The handles, the limits and Max themselves are broken in breaks-mat-resize.py.

Browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-focus-steady.py
"""
SUITES = ['tests/board-focus-steady.mjs']
BREAKS = [
    ('the top following the action pop-up again: a prompt raises the boards', 'crankmagic-board.js',
     '      opts.top = flatTop.top;\n',
     '      opts.top = barEl ? barEl.offsetTop + barEl.offsetHeight + region.clientTop + 6 : Math.round(76 * hudScale() / 100);\n'),
    ('the top starting from the old guess, not the pop-up read unseen: a board that opens on a prompt moves when it is answered', 'crankmagic-board.js',
     'flatTop = tall ? {key: topKey, top: down + tall + region.clientTop + 6} :',
     'flatTop = !tall ? {key: topKey, top: down + tall + region.clientTop + 6} :'),
    ("the top kept for a pop-up of one row only: another player's turn drops every board", 'crankmagic-board.js',
     'both.append(word, line); probe.append(both); region.append(probe);',
     'probe.append(word); region.append(probe);'),
    ('the mat fitted again while the Actions drawer is open', 'crankmagic-board.js',
     'rect: flat && hud() && !matMax ? matRect : null,',
     'rect: flat && hud() && !matMax && !stageRail ? matRect : null,'),
    ('the mat fitted again while the Stack drawer is open', 'crankmagic-board.js',
     'rect: flat && hud() && !matMax ? matRect : null,',
     'rect: flat && hud() && !matMax && !stageSide ? matRect : null,'),
    ("another player's board laid out as a fitted mat, not as the player set it", 'crankmagic-board.js',
     'rect: flat && hud() && !matMax ? matRect : null,',
     'rect: flat && hud() && !matMax && (focus ?? view.seat) === view.seat ? matRect : null,'),
    ('Max dropped while another player is looked at', 'crankmagic-board.js',
     'max: flat && hud() && matMax,',
     'max: flat && hud() && matMax && (focus ?? view.seat) === view.seat,'),
    ('Max dropped while a card is inspected', 'crankmagic-board.js',
     'max: flat && hud() && matMax,',
     'max: flat && hud() && matMax && !inspection,'),
    ('a double click on a board in the row looks at nobody', 'crankmagic-board.js',
     "const seat=Number(mat.dataset.seat);focus=seat;",
     "const seat=Number(mat.dataset.seat);"),
]
