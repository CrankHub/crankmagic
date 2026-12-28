# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-722: a way to tap that is offered pays, in a table's new matches -- a source whose mana changes as the others are tapped
goes first, and a way with no order that pays is not offered. tests/engine-counted-taps.mjs.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-722.py
"""
SUITES = ['tests/engine-counted-taps.mjs']
A = 'game/engine/rules/actions.mjs'
BREAKS = [
    ('the fix undone', A,
     '  if (!countedTaps(state)) return read(limit);\n', '  return read(limit);\n'),
    ('a match launched before changed too', A,
     'const countedTaps = (state) => state.countedTaps === true && pooledTaps(state);', 'const countedTaps = (state) => pooledTaps(state);'),
    ('one that changes tapped last', A,
     'return {...plan, taps: [...moving, ...fixed]};', 'return {...plan, taps: [...fixed, ...moving]};'),
    ('a counted amount taken for a fixed one', A,
     ''' || typeof (ability.count ?? 1) !== "number"
''', '\n'),
    ('"activate only if" not looked at', A,
     'Boolean(ability.condition || ability.reflect', 'Boolean(ability.reflect'),
    ('two that change tapped as they come', A,
     '  const order = find(state, moving, []);\n', '  const order = moving;\n'),
    ('only the first order tried', A,
     '      if (found) return found;\n', '      return found;\n'),
    ('what the way pays not checked', A,
     '(pool[k] ?? 0) >= (plan.payment.mana[k] ?? 0)) ? order : null;', '(pool[k] ?? 0) >= 0) ? order : null;'),
    ('the unspent mana not seen', A,
     '    addPoolMana(view, player, made);\n', ''),
    ('a source not seen tapped', A,
     '{...state.objects[unit.id], tapped: true}}', '{...state.objects[unit.id]}}'),
    ("a triggered mana ability's mana not seen", A,
     ' addPoolMana(view, extra.player, extra.mana);\n    return view;', ' void extra;\n    return view;'),
    ('no dearer way looked for', A,
     '    if (more.length) return more;\n', '    if (more.length || more) return more;\n'),
    ('a room that drops the key', 'game/room/room.mjs',
     ' ...(pod?.countedTaps === true ? {countedTaps: true} : {}),', ''),
    ("a table's new match without it", 'game/room/table.mjs', '      countedTaps: true,\n', ''),
]
