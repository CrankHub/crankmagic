# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-688, what to tap worked out once: each question that only reads the board, asked again with no memo around it.

Run from the repository root, with nothing else editing the worktree:

    python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-rob-688.py
"""
SUITES = ['tests/engine-funding-derived-once.mjs']
ACTIONS = 'game/engine/rules/actions.mjs'
BREAKS = [
    ('what could be tapped, derived afresh', ACTIONS,
     'return deriving(state, () => unitsAmong(state, offered ?? manaOffers(state, player), bundles));',
     'return unitsAmong(state, offered ?? manaOffers(state, player), bundles);'),
    ('the sources tapped for a cast read for what they trigger, derived afresh', 'game/engine/rules/trigger.mjs',
     'return deriving(state, () => manaMade(state, event, picks));',
     'return manaMade(state, event, picks);'),
    ('what pays "unless you pay", derived afresh', 'game/engine/rules/mana.mjs',
     'deriving(state, () => plainAmong(state, player))',
     'plainAmong(state, player)'),
    # The memo kept from being a memo of another question: sources read as if they made nothing.
    ('the sources a cast may tap, one color each', ACTIONS,
     '    if (unit.via[color]) continue;\n    unit.colors.push(color);',
     '    if (unit.colors.length) continue;\n    unit.colors.push(color);'),
]
