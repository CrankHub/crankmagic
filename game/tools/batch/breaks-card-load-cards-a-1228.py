# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Breaks for lane cards-a of the December 28 playtest card load (ROB-727): each card's definition broken one way at a time,
each caught by the load's suite, which runs the four cards' scenarios.

    python -u game/tools/batch/breaks.py game/tools/batch/breaks-card-load-cards-a-1228.py
"""
SUITES = ['tests/engine-card-load-cards-a-1228.mjs']
THERMO = 'game/engine/cards/t/thermo-alchemist.json'
POSITION = 'game/engine/cards/p/privileged-position.json'
GROWTH = 'game/engine/cards/h/hydras-growth.json'
FRONT = 'game/engine/cards/u/united-front.json'

BREAKS = [
    ('thermo: no defender', THERMO, '"keyword": "defender"', '"keyword": "reach"'),
    ('thermo: the damage is its controller\'s', THERMO, '"who": "opponent"', '"who": "you"'),
    ('thermo: anyone\'s spell untaps it', THERMO, '"caster": "you"', '"caster": "any"'),
    ('thermo: it taps instead of untapping', THERMO, '"effect": "untap"', '"effect": "tap"'),
    ('position: it gives itself hexproof too', POSITION, '"another": true', '"another": false'),
    ('position: it covers opponents instead', POSITION, '"controller": "you",', '"controller": "opponent",'),
    ('growth: no counter as it enters', GROWTH, '"count": 1\n', '"count": 0\n'),
    ('growth: every upkeep', GROWTH, '"yours": true', '"yours": false'),
    ('growth: adds one instead of doubling', GROWTH, '"effect": "multiplyCounters",\n          "targets": "enchanted",',
     '"effect": "putCounter",\n          "count": 1,\n          "targets": "enchanted",'),
    ('front: always three Allies', FRONT, '"count": "X",', '"count": 3,'),
    ('front: the counters miss creatures', FRONT, '"effect": "putCounterAll",', '"effect": "draw",'),
]
