# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-693: each part of the difficulty ladder and of what is counted, taken out one at a time (breaks.py)."""
SUITES = ['tests/engine-ladder.mjs']
BEHAVIOR, PILOT, TOOL = ('game/engine/pilots/behavior.mjs', 'game/engine/pilots/scored-pilot.mjs', 'tools/pressure-calibration.mjs')
BREAKS = [
    ('B5 Easy sees every kill', PILOT, 'chance(seed, seat, view.turn, "finish") >= L.finish ? 0 : W.lethal', 'false ? 0 : W.lethal'),
    ('B5 no lean at Hard', PILOT, 'if (v > D[k]) {D[k] = v; D.any = true;}', ''),
    ('B5 Easy plays everything', PILOT, 'chance(seed, seat, view.turn, "one-spell") < L.oneSpell', 'false'),
    ('B6 a chance counted twice', BEHAVIOR, 'if (t.seen.includes(n.stack)) continue;', ''),
    ('B6 dead plays not counted', BEHAVIOR, 'if (!does) out.push(', 'if (false) out.push('),
    ('B6 a turn counted twice', BEHAVIOR, 't.turns = t.turns.filter((x) => x.turn < stood.turn);', ''),
    ('B6 out of band called in', TOOL, 'value >= band[0] && value <= band[1]', 'true'),
]
