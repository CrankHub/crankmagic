# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane b3 (deck D11): one break per rule the two cards need, each caught by their scenarios in tests/engine-cards.mjs.
# Sage of the Skies: its cast trigger's intervening "if" (CR 603.4), "if you've cast another spell this turn" -- the card's
# own definition, the engine's copy of a permanent spell (CR 707.10, 608.3f) being proven already (Double Major).
# Perilous Snare: speed (CR 702.179) -- begun at 1 for a player with none who controls start your engines!, risen by the
# game's own trigger once a turn on its holder's turn when an opponent loses life, by 1 and never past 4 -- and max speed
# (CR 702.178), the ability only while its controller's speed is 4.
SUITES = ['tests/engine-cards.mjs']
SAGE = 'game/engine/cards/s/sage-of-the-skies.json'
D = 'game/engine/keywords/designations.mjs'
T = 'game/engine/rules/trigger.mjs'
R = 'game/engine/script/effects/resources.mjs'
C = 'game/engine/script/condition.mjs'
BREAKS = [
    ('sage: another spell this turn, not this one alone', SAGE,
     '"atLeast": 2',
     '"atLeast": 1'),
    ('sage: copied only when another spell was cast', SAGE,
     '"atLeast": 2',
     '"atLeast": 3'),
    ('speed: begins at 1', D,
     '    player.speed = 1;\n',
     ''),
    ('speed: begins only for a player with none', D,
     'if (Number.isInteger(player.speed) || player.lost || !engines',
     'if (player.lost || !engines'),
    ('speed: begins only for the controller of a permanent with start your engines!', D,
     ' || !engines.some((id) => controllerOf(state, id) === player.id)) continue;',
     ') continue;'),
    ('speed: max speed is 4', D,
     'export const SPEED_MAX = 4;',
     'export const SPEED_MAX = 5;'),
    ('speed: rises only on its holder\'s turn', T,
     'racer = state.players[state.activePlayer], loser',
     'racer = state.players.find((p) => Number.isInteger(p.speed)), loser'),
    ('speed: rises at most once each turn', T,
     ' || racer.speedTriggered === state.turn) return;',
     ') return;'),
    ('speed: triggers only below 4', T,
     ' || racer.speed >= SPEED_MAX || racer.speedTriggered',
     ' || racer.speedTriggered'),
    ('speed: only an opponent losing life', T,
     ' || !whoseIs("opponent", loser, racer.id)) return;',
     ') return;'),
    ('speed: only a loss of life', T,
     'if (!((fields.newLives ?? 0) < (fields.oldLives ?? 0)) || !Number',
     'if (!Number'),
    ('speed: rises by 1', R,
     '  player.speed += 1;\n',
     '  player.speed += 2;\n'),
    ('max speed: the ability only at speed 4', C,
     '  if (condition.maxSpeed === true && state.players[controller]?.speed !== SPEED_MAX) return false;\n',
     ''),
]
