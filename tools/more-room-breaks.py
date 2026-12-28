# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py tools/more-room-breaks.py
# More room to play in (Rob's play test, 2026-12-28): the playable area to 200%, the action pop-up 15% down, the callouts mid-screen, the divider pulled far down.
SUITES = ['tests/board-more-room.mjs']
STAGE, BOARD, CSS = 'crankmagic-stage.js', 'crankmagic-board.js', 'crankmagic-stage.css'
BREAKS = [
    ('the playable area stops at 130 again', STAGE, 'AREA=Object.freeze([70,100,200])', 'AREA=Object.freeze([70,100,130])'),
    ('past 130 the wood stays where it was', STAGE, 'const open=wide>0?', 'const open=wide>2?'),
    ('the action pop-up hangs lower', BOARD, 'const BAR_AT = .15,', 'const BAR_AT = .22,'),
    ('the other boards rise under the pop-up again', STAGE, 'const top=Math.max(LAND.top,Number(landTop)||0)', 'const top=Math.max(LAND.top,0)'),
    ('the callouts go back to the upper third', CSS, '.cm-board:not([data-phone])~.cm-board-callouts{top:50%;translate:0 -50%}', '.cm-board:not([data-phone])~.cm-board-callouts{top:16%}'),
    ('the divider stops at a full row of lands', BOARD, 'low=zoneKept(Number(mat.dataset.seat))?landLow:landMin;', 'low=landMin;'),
    ("the lands' cards keep their size in a low row", BOARD, "    lands.style.setProperty('--bc',", "    if(false)lands.style.setProperty('--bc',"),
    ('a divider pulled far down is forgotten on a reload', BOARD, 'value>=.2&&value<=ZONE_MOST?value:.6', 'value>=.2&&value<=.7?value:.6'),
]
