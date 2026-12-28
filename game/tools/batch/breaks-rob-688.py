# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-688, what to tap worked out once: each question that only reads the board, asked again with no memo around it.

Run from the repository root, with nothing else editing the worktree:

    python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-rob-688.py
"""
SUITES = ['tests/engine-funding-derived-once.mjs']
ACTIONS = 'game/engine/rules/actions.mjs'
BREAKS = [
    ('what could be tapped, derived afresh', ACTIONS,
     'return deriving(state, () => (pricedTaps(state) ? onceAQuestion(state, `tap-units|${player}|${bundles}`, () => unitsAmong(state, manaOffers(state, player, null, true), bundles))\n'
     '    : unitsAmong(state, offered ?? manaOffers(state, player), bundles)));',
     'return (pricedTaps(state) ? onceAQuestion(state, `tap-units|${player}|${bundles}`, () => unitsAmong(state, manaOffers(state, player, null, true), bundles))\n'
     '    : unitsAmong(state, offered ?? manaOffers(state, player), bundles));'),
    ('the sources tapped for a cast read for what they trigger, derived afresh', 'game/engine/rules/trigger.mjs',
     'return deriving(state, () => manaMade(state, event, picks));',
     'return manaMade(state, event, picks);'),
    ('what pays "unless you pay", derived afresh', 'game/engine/rules/mana.mjs',
     'deriving(state, () => plainAmong(state, player))',
     'plainAmong(state, player)'),
    ('what a selector matches, derived afresh', 'game/engine/script/filter.mjs',
     'return deriving(state, () => matching(state, selector, context));',
     'return matching(state, selector, context);'),
    ('which permanent to keep, derived afresh', 'game/engine/script/effects/asking.mjs',
     'deriving(state, () => state.zones.battlefield.filter((id) => controllerOf(state, id) === player && typesOf(state, id).includes(type)));',
     'state.zones.battlefield.filter((id) => controllerOf(state, id) === player && typesOf(state, id).includes(type));'),
]
