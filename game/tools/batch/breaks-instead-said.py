# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The history says when Alms Collector replaces a draw: once, before the cards, naming whose, and in new matches only.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-instead-said.py
"""
SUITES = ['tests/engine-draws-replaced.mjs']
Z = 'game/engine/script/effects/zones.mjs'
R = 'game/engine/script/resolution.mjs'
H = 'game/room/history.mjs'
BREAKS = [
    ('a match launched before says it too', Z, "  if (state.insteadSaid !== true) return;\n", ''),
    ("an effect's draw says nothing", Z, '      sayInstead(state, events, you, player, count);\n', ''),
    ('an enlarged draw says nothing', Z, '      if (by) sayInstead(state, events, by.controller, player, count, applied);\n', ''),
    ('beside a dredge, nothing said', R, '      resolving.events.push(...insteadSaid(state, effect, resolving.context));\n', '      {}\n'),
    ('the two players swapped', Z, 'player: {playerId: you}, drawer: {playerId: player}', 'player: {playerId: player}, drawer: {playerId: you}'),
    ('the history leaves it out', H, 'case "GameEventDrawReplaced":', 'case "GameEventDrawReplacedNot":'),
    ('the card not named for a look', H, 'each draw a card instead`, {...by(f.player.playerId), ...src(f.card)}', 'each draw a card instead`, {...by(f.player.playerId)}'),
    ('a state that drops the key', 'game/engine/state/index.mjs', '...(pod?.insteadSaid === true ? {insteadSaid: true} : {}),', ''),
    ('a room that drops the key', 'game/room/room.mjs', ' ...(pod?.insteadSaid === true ? {insteadSaid: true} : {}),', ''),
    ("a table's new match without it", 'game/room/table.mjs', '      insteadSaid: true,\n', ''),
]
