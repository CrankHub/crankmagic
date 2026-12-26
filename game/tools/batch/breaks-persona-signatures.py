# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of what keeps the personas apart at every level, taken out one at a time (breaks.py)."""
SUITES = ['tests/persona-signatures.mjs']
LADDER, SCORED, ROOM = 'game/engine/pilots/ladder.mjs', 'game/engine/pilots/scored-pilot.mjs', 'game/room/room.mjs'
BREAKS = [
    ("Hard's floor is Dane's own again", LADDER, 'floor: Object.freeze({leaderFocus: 0.5, engineFocus: 0.3})', 'floor: Object.freeze({leaderFocus: 0.8, engineFocus: 0.8})'),
    ('no floor at Hard', LADDER, 'floor: Object.freeze({leaderFocus: 0.5, engineFocus: 0.3})', 'floor: Object.freeze({})'),
    ('Easy plays all of a persona', LADDER, 'share: 0.5', 'share: 1'),
    ('Normal plays all of a persona', LADDER, 'share: 0.8', 'share: 1'),
    ('a share changes which ultimates are watched', LADDER, 'if (k === "ultimateWatch" && dials[k] >= strong)', 'if (false)'),
    ('everybody watches every ultimate', LADDER, 'if (k === "ultimateWatch" && dials[k] >= strong)', 'if (k === "ultimateWatch")'),
    ('nobody is the sheriff', LADDER, 'export const POLICES = 0.6;', 'export const POLICES = 2;'),
    ('the dials are not played', SCORED, 'if (ladder && rules >= PERSONA_RULES) Object.assign', 'if (false) Object.assign'),
    ('the sheriff spends it on anybody', SCORED, 'if (ahead !== null && c.entry.playerId !== ahead && c.value < 1) continue;', ''),
    ('the sheriff lets the end of the game by', SCORED, 'c.entry.playerId !== ahead && c.value < 1) continue;', 'c.entry.playerId !== ahead) continue;'),
    ("the sheriff misses the leader's spell", SCORED, 'if (ahead === null || c.entry.playerId !== ahead)\n', '\n'),
    ('an open seat is not worth more', SCORED, 'P.open = Math.max(P.open, OPEN_SEAT)', 'P.open = P.open'),
    ('the hunter looks at the seat', SCORED, 'LADDER[setting].topAim * (1 - D.engineFocus)', 'LADDER[setting].topAim'),
    ('the room never says which rules', ROOM, 'ladder: pilotLadder, rules: pilotRules}', 'ladder: pilotLadder}'),
    ('nor the seat its pilot', ROOM, 'if (level && rules) return', 'if (false) return'),
]
