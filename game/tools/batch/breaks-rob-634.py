# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-634: the card names a player may choose (game/engine/cards/card-names.mjs) are loaded for a game that holds a card
naming a card, and for no other. One break for each change -- the lazy load, each host's load, each refusal -- and the
suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-634.py
"""
SUITES = [
    'tests/engine-lazy-card-names.mjs',
]

ASKING = 'game/engine/script/effects/asking.mjs'
ROOM = 'game/room/room.mjs'
TURN = 'game/engine/rules/turn.mjs'
MULLIGAN = 'game/engine/rules/mulligan.mjs'

BREAKS = [
    # ---- the names loaded when asked, not with the engine ----
    ('634: loaded with the engine again', ASKING, 'let CARD_NAMES = null;\n',
     'import {CARD_NAMES as EAGER} from "../../cards/card-names.mjs";\nlet CARD_NAMES = EAGER;\n'),
    ('634: a game that names a card is seen', ASKING,
     'export const needsCardNames = (state) => Object.values(state.objects ?? {}).some(namesACard);\n',
     'export const needsCardNames = (state) => false;\n'),
    # ---- each host loads them ----
    ('634: the room loads them as it starts', ROOM,
     '      if (needsCardNames(state)) await loadCardNames();\n      write(beginMulligans(state, rng));\n',
     '      write(beginMulligans(state, rng));\n'),
    ('634: the room loads them as it is restored', ROOM,
     '    if (needsCardNames(state)) await loadCardNames();\n    rng = createRng(point.seed, point.rng);\n',
     '    rng = createRng(point.seed, point.rng);\n'),
    ('634: the room loads them only when needed', ROOM,
     '      if (needsCardNames(state)) await loadCardNames();\n      write(beginMulligans(state, rng));\n',
     '      await loadCardNames();\n      write(beginMulligans(state, rng));\n'),
    # ---- a game that needs them and begins without them is refused as it begins ----
    ('634: beginGame refuses', TURN, '  /* A game holding a card that names a card needs the card names before it begins (ROB-634, effects/asking.mjs). */\n  requireCardNames(state);\n  state.startingPlayer', '  state.startingPlayer'),
    ('634: beginMulligans refuses', MULLIGAN, '  requireCardNames(state);\n', ''),
    ('634: the refusal says what to do', ASKING, 'and the card names are not loaded: await loadCardNames() "', 'and the card names are not loaded "'),
    ('634: asked before loaded, the engine says so', ASKING,
     '  if (CARD_NAMES === null) throw new Error("The card names are not loaded: await loadCardNames() before a game that names a card");\n', ''),
]
