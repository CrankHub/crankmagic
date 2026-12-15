# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane b2: one break per part of the one engine change, each caught by Benevolent Offering's scenarios in
# tests/engine-cards.mjs -- a repetition for the opponent a "choose an opponent" chose (`repeatFor` each "chosen player";
# CR 608.2c, 115.1, 800.4a), and each later choice choosing anew, so the card's two choices may name two players.
SUITES = ['tests/engine-cards.mjs']
E = 'game/engine/script/effects/index.mjs'
R = 'game/engine/script/resolution.mjs'
BREAKS = [
    ('chosen player: a range repeatFor knows', E,
     '"other opponent", "who did", "chosen player"]);',
     '"other opponent", "who did"]);'),
    ('chosen player: only the player chosen', E,
     'return players.filter((player) => player === context.chosenPlayer).map((player) => ({player}));',
     'return players.filter((player) => player !== context.controller).map((player) => ({player}));'),
    ('chosen player: a second choice chooses anew', R,
     'if (!Array.isArray(outcome) && Number.isInteger(outcome.chosenPlayer)) state.resolving.context.chosenPlayer = outcome.chosenPlayer;',
     'if (!Array.isArray(outcome) && Number.isInteger(outcome.chosenPlayer)) state.resolving.context.chosenPlayer ??= outcome.chosenPlayer;'),
]
