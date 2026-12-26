# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of the AI seats' tapping by hand, taken out one at a time (breaks.py)."""
SUITES = ['tests/engine-hand-taps.mjs']
TAPS, NAMING, SCORED, ROOM = ('game/engine/rules/hand-taps.mjs', 'game/engine/pilots/naming.mjs', 'game/engine/pilots/scored-pilot.mjs', 'game/room/room.mjs')
BREAKS = [
    ('restricted mana for anything', TAPS, 'if (ability.spendOnly && !wouldPay(state, player, ability.spendOnly, o.objectId, {spell: id})) continue;', ''),
    ('restricted mana for nothing', TAPS, 'if (ability.spendOnly && !wouldPay(state, player, ability.spendOnly, o.objectId, {spell: id})) continue;', 'if (ability.spendOnly) continue;'),
    ('no life paid', TAPS, 'state.players[player].life - LIFE_KEPT, {left', '0, {left'),
    ('life paid to the last', TAPS, 'state.players[player].life - LIFE_KEPT, {left', 'state.players[player].life, {left'),
    ('damage not counted', TAPS, 'return then.reduce((n, e) => n + e.amount, 0) + ', 'return '),
    ('the dearest way taken', TAPS, 'for (let most = 0; most <= 2; most += 1)', 'for (let most = 2; most <= 2; most += 1)'),
    ('no filters', TAPS, 'if (depth >= MOST_FILTERS) return null;', 'return null;'),
    ('found twice', TAPS, '!have.has(id) && ', ''),
    ('any phase', TAPS, '!["MAIN1", "MAIN2"].includes(state.phase)', 'false'),
    ('the real game tapped', TAPS, 'const copy = structuredClone(state);', 'const copy = state;'),
    ('the commander left out', TAPS, '["command", "hand"].flatMap', '["hand"].flatMap'),
    ('the room never looks', ROOM, 'const more = pilotRules >= 3 ? handTaps(state, seat, actions) : [];', 'const more = [];'),
    ('an older match taps by hand', ROOM, 'const more = pilotRules >= 3 ? handTaps(state, seat, actions) : [];', 'const more = handTaps(state, seat, actions);'),
    ('Easy stops halfway', SCORED, 'L.oneSpell > 0 && !paying && ', 'L.oneSpell > 0 && '),
    ('filters not counted', SCORED, ', ...actions.flatMap((a) => a.taps ?? [])', ''),
    ('the first type named', ROOM, 'return named === null ? pilot.answer(seen, choice) : {indices: [named]};', 'return pilot.answer(seen, choice);'),
    ('any question a naming', NAMING, 'if (!/^(entering-choose|chooseType):/.test(String(choice?.id ?? ""))) return null;', ''),
    ('the commander is one card in the deck', NAMING, 'weight = led.includes(name) ? 100 : 1', 'weight = 1'),
    ('a color it already makes', NAMING, '(made.has(COLORS[label]) ? 1 : 4)', '1'),
    ("an effect's question left", NAMING, '(entering-choose|chooseType)', '(entering-choose)'),
]
