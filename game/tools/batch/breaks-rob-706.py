# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-706: an ability tapped for counts the floating mana it may spend, in a table's new matches; an AI seat's refused cost
answer leaves the game as it was. tests/engine-ability-mana.mjs and tests/engine-interaction-census.mjs.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-706.py
"""
SUITES = ['tests/engine-ability-mana.mjs', 'tests/engine-interaction-census.mjs']
A = 'game/engine/rules/actions.mjs'
R = 'game/room/room.mjs'
BREAKS = [
    ("an ability's mana read as a cast's", A,
     'payableLife(state, player), abilityManaTaps(state) ? abilityUse(id, ability) : undefined);',
     'payableLife(state, player));'),
    ('an equip ability not said to be one', A,
     'abilityManaTaps(state) ? abilityUse(id, ability) : undefined);',
     'abilityManaTaps(state) ? {ability: id} : undefined);'),
    ("a turn face up's mana read as a cast's", A,
     'payableLife(state, player), abilityManaTaps(state) ? {} : undefined);',
     'payableLife(state, player));'),
    ('a cast without the mana kept for it', A,
     'life = 0, use = {spell: id}) {',
     'life = 0, use = {}) {'),
    ('a match launched before changed too', A,
     'const abilityManaTaps = (state) => state.abilityManaTaps === true && abilityTaps(state);',
     'const abilityManaTaps = (state) => abilityTaps(state);'),
    ('a refused answer not undone', R,
     '      if (before) state = before;\n',
     ''),
    ('the question open again, the source left tapped', R,
     '      if (before) state = before;\n',
     '      if (before) {state.awaiting = before.awaiting; state.priorityPlayer = before.priorityPlayer;}\n'),
    ('a room that drops the key', R,
     ' ...(pod?.abilityManaTaps === true ? {abilityManaTaps: true} : {}),',
     ''),
    ("a table's new match without it", 'game/room/table.mjs',
     '      abilityManaTaps: true,\n',
     ''),
]
