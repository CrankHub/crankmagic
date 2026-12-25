# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-687: each part of the pressure personas, taken out one at a time (breaks.py)."""
SUITES = ['tests/ai-personas.mjs', 'tests/engine-pressure.mjs']
PRESSURE, PILOT, ROOM, ROSTER = ('game/engine/pilots/pressure.mjs', 'game/engine/pilots/scored-pilot.mjs', 'game/room/room.mjs', 'game/engine/pilots/roster.mjs')
BREAKS = [
    ('B1 no walker attacked', PILOT, 'value: P.walker * D.walkerPressure * w.worth', 'value: 0 * w.worth'),
    ('B2 nothing watched', PRESSURE, 'dial > 0 && read.turns <= WATCH_TURNS', 'false && read.turns <= WATCH_TURNS'),
    ('B2 a mild ultimate watched', PRESSURE, 'read.cls >= (dial >= WATCHES_STRONG ? 1 : 2)', 'read.cls >= 0'),
    ('B2 doublers ignored', PRESSURE, 'helps.some((h) => h.includes("D")) ? 2 : 1', 'false ? 2 : 1'),
    ('B3 no engine', PRESSURE, 'if (!card || isLand(card)) return 0;', 'return 0;'),
    ('B3 a target aimed at twice', PILOT, 'if (coming >= (isWalker(card) ? Math.max(1, card.counters?.loyalty ?? 1) : 1)) return 0;', ''),
    ('B4 a wipe while ahead', PRESSURE, 'behind: well ?', 'behind: true ?'),
    ('B4 an X wipe spent small', PILOT, ' || (behind && !(a.x < (known(a.label)?.wipeAt ?? 0))))', ' || behind)'),
    ('B5 no leader', PRESSURE, 'threats.over(threats.top) >= LEAD', 'false'),
    ('B6 no open board', PRESSURE, 'if (!cards.some((c) => isCreature(c) && !c.tapped)) return 1;', ''),
    ('B7 no second kill', PILOT, 'if (finishes && foes.length > (L ? 0 : 1)) {', 'if (false) {'),
    ('an older match plays the new way', PILOT, 'dialsOf(pressured ? disposition : null), finishes = pressured && setting', 'dialsOf(disposition), finishes = setting'),
    ('the record keeps no line', ROOM, 'if (pressed.events.length < PRESSURE_KEPT) pressed.events.push(line);', ''),
    ('Vera past her dials', ROSTER, 'walkerPressure: 0.8, ultimateWatch: 1, engineFocus: 0.8, leaderFocus: 0.3}', 'walkerPressure: 1, ultimateWatch: 1, engineFocus: 0.8, leaderFocus: 0.3}'),
]
