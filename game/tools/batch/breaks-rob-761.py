# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-761: what came after a permanent left the battlefield does not trigger on that (Victimize returning Blood Artist).

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-761.py
"""
SUITES = ['tests/engine-dies-from-graveyard.mjs']
T = 'game/engine/rules/trigger.mjs'
BREAKS = [
    ('what came after sees what left before it', T,
     "        if (zone === \"battlefield\" && later?.has(id)) continue;\n", ''),
    ('what came after and has left since sees it too', T,
     "      if (later?.has(gone.cardId)) continue;\n", ''),
    ('a Teysa returned after the death doubles it', T,
     "    if (later?.has(holder)) continue;\n", ''),
    ('what came first and stayed not seeing it either', T,
     'const later = events.slice(events.indexOf(event) + 1).map(arrivalOf)',
     'const later = events.map(arrivalOf)'),
    ('a token made after not counted as come after', T,
     'event.data.fields.enteredAs ?? event.data.fields.becomes ?? event.data.fields.card?.cardId : undefined);\nfunction cameAfter',
     'event.data.fields.enteredAs : undefined);\nfunction cameAfter'),
    ('a match launched before changed too', T,
     'if (state.leavesLookBack !== true || event.kind', 'if (event.kind'),
    ('a state that drops the key', 'game/engine/state/index.mjs',
     '...(pod?.leavesLookBack === true ? {leavesLookBack: true} : {}),', ''),
    ('a room that drops the key', 'game/room/room.mjs',
     ', ...(pod?.leavesLookBack === true ? {leavesLookBack: true} : {})', ''),
    ("a table's new match without it", 'game/room/table.mjs',
     '      leavesLookBack: true,\n', ''),
]
