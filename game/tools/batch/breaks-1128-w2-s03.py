# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, Wave 2, path W2-S03: one break for each engine change, each caught by the path's suite."""

SUITES = ['tests/engine-card-load-1128-w2-s03.mjs']

ACTIONS = 'game/engine/rules/actions.mjs'
SCENARIO = 'game/engine/cards/scenario.mjs'

BREAKS = [
    # Multani: "return two lands" -- each set of `count` of them its own offer, not one land each.
    ('returnToHand sets', ACTIONS,
     ': back ? discardSets(sacrificeChoices(state, player, id, back.selector), back.count ?? 1).map((r) => ({returnToHand: r}))',
     ': back ? sacrificeChoices(state, player, id, back.selector).map((r) => ({returnToHand: r}))'),
    # The offer names every land of its set.
    ('returnToHand cost names', ACTIONS,
     '          : Array.isArray(costChoice.returnToHand) ? costChoice.returnToHand.map((c) => state.objects[c].card)\n',
     ''),
    # Each land of the set is returned as the cost is paid.
    ('returnToHand pays each', ACTIONS,
     'for (const back of [].concat(action.costChoice.returnToHand)) moveOne(state, back, "hand", events);',
     'moveOne(state, [].concat(action.costChoice.returnToHand)[0], "hand", events);'),
    # A count that is no whole number of one or more is refused.
    ('returnToHand count checked', ACTIONS,
     '    && (atom.count === undefined || (Number.isInteger(atom.count) && atom.count >= 1)))',
     ')'),
    # A scenario names the lands it returns.
    ('scenario returnToHand key', SCENARIO,
     'for (const key of ["sacrifice", "discard", "untap", "blight", "returnToHand"]) if',
     'for (const key of ["sacrifice", "discard", "untap", "blight"]) if'),
]
