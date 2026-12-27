# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of the AI seats' blocks on a creature with menace, taken out one at a time (breaks.py)."""
SUITES = ['tests/engine-menace-blocks.mjs']
SCORED, HOUSE, RESERVE, ROOM = ('game/engine/pilots/scored-pilot.mjs', 'game/engine/pilots/house-pilot.mjs', 'game/engine/pilots/reserve.mjs', 'game/room/room.mjs')
BREAKS = [
    ('no level pairs', SCORED, '>= 2 ? mayPair : null)', '>= 2 ? null : null)'),
    ('an older match pairs', SCORED, '((view?.pilotRules ?? 0) >= 2', '(true'),
    ('the floor never pairs', HOUSE, 'if ((view.pilotRules ?? 0) >= 2) {', 'if (false) {'),
    ('the floor pairs in an older match', HOUSE, 'if ((view.pilotRules ?? 0) >= 2) {', 'if (true) {'),
    ('the floor blocks the rest first', HOUSE, 'through(after) < self.life || through(before) >= through(after) ? after : before', 'after'),
    ('no second look when dying', SCORED, 'if (wall.through < life) blocks = wall.blocks;', ''),
    ('two where one may block', SCORED, 'offered(b, a) && !single(a)', 'offered(b, a)'),
    ('half a pair declared', SCORED, 'paid.filter((i) => !Array.isArray(out.blocks.get(at(i))) || paid.filter((j) => at(j) === at(i)).length > 1)', 'paid'),
    ('the floor declares half a pair', HOUSE, 'paid.filter((i) => !alone(i))', 'paid'),
    ('two die for nothing', SCORED, 'if (want === "trade") return r.attackerDies && r.lost.reduce', 'if (want === "trade") return r.lost.reduce'),
    ('the biggest cut alone', SCORED, 'return each.through < most.through ? each : most;', 'return most;'),
    ('a trampler stopped by one', SCORED, '[blocker].flat().reduce(', '[blocker].flat().slice(0, 1).reduce('),
    ('first strike ignored', SCORED, 'if (!quick(attacker) && kills(pair.filter(quick)))', 'if (false)'),
    ('the dead hit back', SCORED, 'kills(quick(attacker) ? pair.filter((b) => quick(b) || !lost.includes(b)) : pair)', 'kills(pair)'),
    ('indestructible blockers die', SCORED, '!has(b, "Indestructible") && power(attacker) > 0)', 'power(attacker) > 0)'),
    ('nobody held home in twos', RESERVE, 'const two = !pairs ? null', 'const two = true ? null'),
    ('a sure kill the record never doubts', SCORED, 'defend: (w) => defend({canPair: pairing(view), ...w})', 'defend'),
    ('the match never says it', ROOM, '...(pilotRules >= 2 ? {pilotRules} : {})', ''),
]
