# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of how the AI seats treat a planeswalker close to its ultimate, taken out one at a time (breaks.py)."""
SUITES = ['tests/ai-walkers.mjs']
LADDER, SCORED = 'game/engine/pilots/ladder.mjs', 'game/engine/pilots/scored-pilot.mjs'
BREAKS = [
    ('Hard has no floor for walkers', LADDER, '? {...least, ...WALKERS} : least', '? least : least'),
    ('Normal has it too', LADDER, 'floor = setting === "hard" && rules >= WALKER_RULES', 'floor = rules >= WALKER_RULES'),
    ('an older match has it', LADDER, 'setting === "hard" && rules >= WALKER_RULES', 'setting === "hard"'),
    ('the floor is Vera\'s own', LADDER, 'walkerPressure: 0.6, ultimateWatch: 0.6})', 'walkerPressure: 0.8, ultimateWatch: 1})'),
    ('a walker is never waited for', SCORED, '+ ultimate(card) + worth(card)', '+ worth(card)'),
    ('any walker is waited for', SCORED, 'return watched(w, D.ultimateWatch) ? P.watchAim * D.ultimateWatch * pressing(w) : 0;', 'return P.watchAim * D.ultimateWatch * pressing(w);'),
    ('an older match waits', SCORED, 'if (rules < WALKER_RULES || setting === "easy" || !isWalker(c)) return 0;', 'if (setting === "easy" || !isWalker(c)) return 0;'),
]
