# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of the gentler Easy, taken out one at a time (breaks.py)."""
SUITES = ['tests/ai-easy.mjs']
LADDER, SCORED = 'game/engine/pilots/ladder.mjs', 'game/engine/pilots/scored-pilot.mjs'
BREAKS = [
    ('Easy as it was', SCORED, 'setting === "easy" && rules >= EASY_RULES ?', 'false ?'),
    ('an older match has it', SCORED, 'setting === "easy" && rules >= EASY_RULES ?', 'setting === "easy" ?'),
    ('every level has it', SCORED, 'setting === "easy" && rules >= EASY_RULES ? {...LADDER.easy, ...EASIER}', 'rules >= EASY_RULES ? {...LADDER[setting], ...EASIER}'),
    ('the second spell as before', LADDER, 'oneSpell: 0.85, block: 0.25', 'oneSpell: 0.6, block: 0.25'),
    ('the blocks as before', LADDER, 'oneSpell: 0.85, block: 0.25', 'oneSpell: 0.85, block: 0.4'),
    ('the kills as before', LADDER, 'block: 0.25, finish: 0.35', 'block: 0.25, finish: 0.5'),
    ('a block that would save it is missed', SCORED, '&& 2 * attackers.filter((a) => atMe.has(a.cardId)).reduce((n, a) => n + hits(a), 0) <= self.life) return {indices: []};', ') return {indices: []};'),
]
