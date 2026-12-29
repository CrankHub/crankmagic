# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-753: deathtouch damage is asked about by one check of state-based actions, its mark then dropped, in a table's new matches.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-753.py
"""
SUITES = ['tests/engine-deathtouch-mark.mjs']
B = 'game/engine/rules/sba.mjs'
DROP = 'for (const id of [...state.zones.battlefield, ...(state.phasedOut ?? [])]) {'
BREAKS = [
    ('the mark never dropped', B, 'if (once) ' + DROP, 'if (false) ' + DROP),
    ('a match launched before changed too', B, 'const once = state.deathtouchOnce === true, touched', 'const once = true, touched'),
    ('a phased-out one forgotten', B, DROP, 'for (const id of state.zones.battlefield) {'),
    ('the mark dropped while its controller is choosing', B, 'state.objects[id].deathtouched === true && !undecided.has(id)', 'state.objects[id].deathtouched === true'),
    ('nothing destroyed for it', B, 'if (once && object.deathtouched === true && !keywordsOf(state, id).includes("Indestructible")) touched.add(id);', ''),
    ('indestructible read as each is acted on', B, 'if (once && object.deathtouched === true && !keywordsOf(state, id).includes("Indestructible"))', 'if (once && object.deathtouched === true)'),
    ('a state that drops the key', 'game/engine/state/index.mjs', '...(pod?.deathtouchOnce === true ? {deathtouchOnce: true} : {}),', ''),
    ('a room that drops the key', 'game/room/room.mjs', ', ...(pod?.deathtouchOnce === true ? {deathtouchOnce: true} : {})', ''),
    ("a table's new match without it", 'game/room/table.mjs', '      deathtouchOnce: true,\n', ''),
]
