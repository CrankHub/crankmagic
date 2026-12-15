# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-636 lane A1: Disallow, Summary Dismissal and Nimble Obstructionist, and the one engine change they needed --
counterSpell's `selector`, "counter all abilities" (CR 701.6a), with its schema check. One break for the engine change
and its check, and one for each way of each card, and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-636-a1.py
"""
SUITES = [
    'tests/engine-schema.mjs',
    'tests/engine-cards.mjs',
]

ZONES = 'game/engine/script/effects/zones.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
DISALLOW = 'game/engine/cards/d/disallow.json'
DISMISSAL = 'game/engine/cards/s/summary-dismissal.json'
NIMBLE = 'game/engine/cards/n/nimble-obstructionist.json'

FROM_SELECTOR = '  const fromSelector = params.selector === undefined ? [] : selectMatching(state, params.selector, context);\n'
COUNTED = '...fromSpells, ...fromSelector]) {'
SCHEMA_CHECK = '  if (name === "counterSpell" && effect.selector !== undefined && effect.selector?.what !== "ability")\n'

BREAKS = [
    # The engine change: counterSpell counters every ability its selector matches (Summary Dismissal).
    ('counterSpell: the selector read as nothing', ZONES, FROM_SELECTOR, '  const fromSelector = [];\n'),
    ('counterSpell: the selector matched but not countered', ZONES, COUNTED, '...fromSpells]) {'),
    ('schema: any selector let through', SCHEMA, SCHEMA_CHECK, '  if (false)\n'),
    # Disallow: a spell, an activated ability, a triggered ability.
    ('Disallow: no ability is a target', DISALLOW, '"what": "ability"', '"what": "spell"'),
    ('Disallow: no spell is a target', DISALLOW, '"what": "spell"', '"what": "ability"'),
    # Summary Dismissal: all OTHER spells exiled, and all abilities countered.
    ('Summary Dismissal: exiles itself too', DISMISSAL, '"another": true', '"another": false'),
    ('Summary Dismissal: spells countered, not exiled', DISMISSAL, '"to": "exile"', '"to": "graveyard"'),
    ('Summary Dismissal: no ability countered', DISMISSAL, '"what": "ability"', '"what": "ability", "controller": "you"'),
    # Nimble Obstructionist: flash, flying, cycling, and the cycle trigger at an ability Rob does not control.
    ('Nimble Obstructionist: no flash', NIMBLE, '"keyword": "flash"', '"keyword": "vigilance"'),
    ('Nimble Obstructionist: no flying', NIMBLE, '"keyword": "flying"', '"keyword": "reach"'),
    ('Nimble Obstructionist: cycling draws nothing', NIMBLE, '"effect": "draw"', '"effect": "gainLife", "amount": 1'),
    ('Nimble Obstructionist: its own abilities a target', NIMBLE, '"controller": "opponent"', '"controller": "you"'),
    ('Nimble Obstructionist: the trigger aims at no stack entry', NIMBLE, '"stack": {', '"spells": {'),
]
