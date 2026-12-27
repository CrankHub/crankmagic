# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-703: damage dealt by a card that is already gone is said, in the history and the table's events, by that card's name, and
never as "a face-down card". One break for each place the name is kept, carried or said, and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-damage-source-name.py
"""
SUITES = ['tests/game-history.mjs']

STACK = 'game/engine/rules/stack.mjs'
RESOURCES = 'game/engine/script/effects/resources.mjs'
RESOLUTION = 'game/engine/script/resolution.mjs'
HISTORY = 'game/room/history.mjs'
EVENTS = 'game/room/events.mjs'

BREAKS = [
    ('stack: name not passed', STACK,
     '    ...sourceCalledOf(entry),\n',
     ''),
    ('stack: own death (lastKnown)', STACK,
     '  if (entry.lastKnown?.name) return',
     '  if (false) return'),
    ('resolution: dropped', RESOLUTION,
     '      ...(context.sourceCalled ? {sourceCalled: context.sourceCalled} : {}),\n',
     ''),
    ('that creature, gone', RESOURCES,
     ', context.about?.lastKnown].filter',
     '].filter'),
    ('player event', RESOURCES,
     'combat: false, infect, ...departed,',
     'combat: false, infect,'),
    ('card event', RESOURCES,
     'amount: proposal.amount, combat: false, ...departed,',
     'amount: proposal.amount, combat: false,'),
    ('history player', HISTORY,
     'const from = f.source ?? f.departedSource;\n      return line(`${from ?',
     'const from = f.source;\n      return line(`${from ?'),
    ('history unknown source', HISTORY,
     '${from ? mention(from) : "Damage"} dealt',
     '${mention(from)} dealt'),
    ('history card', HISTORY,
     'const from = f.source ?? f.departedSource, dealer',
     'const from = f.source, dealer'),
    ('events player', EVENTS,
     'card(f.source ?? f.departedSource), target: {player',
     'card(f.source), target: {player'),
    ('events card', EVENTS,
     'card(f.source ?? f.departedSource), target: {card',
     'card(f.source), target: {card'),
]
