# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-693: each commander rule of the AI seats, taken out one at a time (breaks.py)."""
SUITES = ['tests/engine-commander-rules.mjs']
PILOT, LADDER = ('game/engine/pilots/scored-pilot.mjs', 'game/engine/pilots/ladder.mjs')
BREAKS = [
    ('B4 no hurry for the commander', LADDER, 'save: 3, counter: Object.freeze({least: 1, often: 1}), hold: "leader", commander: 8', 'save: 3, counter: Object.freeze({least: 1, often: 1}), hold: "leader", commander: 0'),
    ('B4 held mana stops it', PILOT, 'if (spent > mana + (leads ? held : 0)) continue;', 'if (spent > mana) continue;'),
    ('B4 sacrificed to a cost', PILOT, 'if (givesUpCommander(view, a)) return false;', ''),
    ('B4 the commander like any other', PILOT, '(c?.commander ? 1000 : 0)', '0'),
    ('B4 a land before a token', PILOT, '(isLand(c) ? 3 : worth(c)) - (o.token ? 1.5 : 0)', 'worth(c)'),
    ('B4 what is kept', PILOT, '(keeps ? b.v - a.v : a.v - b.v)', '(a.v - b.v)'),
    ('B4 an unless-cost', PILOT, ' || id.startsWith("unless-sacrifice:")', ''),
]
