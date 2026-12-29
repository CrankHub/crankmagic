# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py tools/combat-side-breaks.py
# Your whole side stays in the window in combat (ROB-766).
SUITES = ['tests/board-combat-side.mjs']
STAGE, BOARD = 'crankmagic-stage.js', 'crankmagic-board.js'
BREAKS = [
    ('the camera goes the whole way into the fight, whatever leaves the window', BOARD, '    try {limitFight(box, o);}', '    try {}'),
    ('the foot of your side is not looked at', STAGE, 'g.height-Math.max(...ys)]', 'Infinity]'),
    ('the camera never comes closer', BOARD, 'const k = fight.k * fight.near,', 'const k = 0,'),
    ('the camera does not go lower', BOARD, 'FIGHT.tilt * fight.k * fight.low', 'FIGHT.tilt * 0'),
    ("your board's rows keep the fight's size on the way back", BOARD, '    if (!want) {const k = fight.k;', '    if (false) {const k = fight.k;'),
    ('the limits found for one window are kept for another', BOARD, 'if (key === fight.key) return;', 'if (fight.key) return;'),
    ('a view the player zoomed is held back too', BOARD, '    if (Math.min(...rest) < 0) return;\n', ''),
]
