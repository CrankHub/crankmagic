# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: what makes Sable, Benny, Marcus and June who they are, and what they never outrank, taken out one at a time (breaks.py)."""
SUITES = ['tests/persona-nature.mjs']
SCORED = 'game/engine/pilots/scored-pilot.mjs'
BREAKS = [
    ('no grudge that shows', SCORED, 'if (L && rules >= GRUDGE_RULES && grudge > 0) {', 'if (false) {'),
    ('an older match has it', SCORED, 'if (L && rules >= GRUDGE_RULES && grudge > 0) {', 'if (L && grudge > 0) {'),
    ('a grudge comes before the leader', SCORED, 'if (first === null || first === f.playerId) lean.set', 'lean.set'),
    ('a grudge never spent', SCORED, 'PLAYED[setting].share * Math.max(0, pressure(f.playerId))', 'PLAYED[setting].share * Math.min(1, (view.pilotCombat?.taken?.[f.playerId] ?? 0) / 10)'),
    ('a grudge past all reason', SCORED, 'wipe: 12, grudge: 90}', 'wipe: 12, grudge: 900}'),
    ('no hug', SCORED, 'const hug = disposition?.groupHug ?? 0;', 'const hug = 0;'),
    ('nobody varies', SCORED, 'const temperature = disposition?.temperatureDelta ?', 'const temperature = false ?'),
    ('a missed block may kill', SCORED, '&& 2 * attackers.filter((a) => atMe.has(a.cardId)).reduce((n, a) => n + hits(a), 0) <= self.life) return {indices: []};', ') return {indices: []};'),
    ('a kill is worth nothing', SCORED, '>= L.finish ? 0 : W.lethal,', '>= L.finish ? 0 : 0,'),
]
