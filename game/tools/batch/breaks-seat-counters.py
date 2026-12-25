# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-693: each part of the AI seats' counterspells, taken out one at a time (breaks.py)."""
SUITES = ['tests/engine-seat-counters.mjs']
COUNTERS, PILOT, LADDER = ('game/engine/pilots/counters.mjs', 'game/engine/pilots/scored-pilot.mjs', 'game/engine/pilots/ladder.mjs')
BREAKS = [
    ('B2 nobody counters', PILOT, 'if (counter) return counter;', ''),
    ('B2 every worthy spell at Hard', PILOT, '>= L.counter.often) continue;', '>= 1) continue;'),
    ('B2 anything countered at Normal', LADDER, 'counter: Object.freeze({least: 1, often: 1})', 'counter: Object.freeze({least: 0.5, often: 1})'),
    ('B2 one countered already', COUNTERS, 'facts(e.name)?.use?.cls === "counter" && aimedAtEntry(e, entry))) return no;', 'false)) return no;'),
    ('B2 a wipe that costs nothing', COUNTERS, '>= BUILT)', '>= 0)'),
    ('B2 no mana kept at Normal', LADDER, 'hold: "leader"', 'hold: "never"'),
    ('B2 no mana kept at Hard', LADDER, 'hold: "worry"', 'hold: "never"'),
]
