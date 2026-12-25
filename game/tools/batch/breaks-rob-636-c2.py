# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c2 (modal cards): one break per rule the two cards need, each caught by their scenarios in tests/engine-cards.mjs.
# Etched Host Doombringer: "if an opponent protects it" -- the selector key protector: "opponent" (CR 310.9a), a battle whose
# protector is an opponent of the selector's controller, not of the battle's controller (its three-player scenarios).
# Suncleanser: "can't have counters put on it" / "can't get counters" for as long as it remains on the battlefield (CR 101.2,
# 611.2b) -- the effectUntil rules cant-have-counters and cant-get-counters, read where every counter is placed
# (placeCounters) -- and "target opponent loses all counters", poison and the rest (CR 122.1, 122.1f).
SUITES = ['tests/engine-cards.mjs']
F = 'game/engine/script/filter.mjs'
S = 'game/engine/rules/statics.mjs'
P = 'game/engine/script/effects/permanents.mjs'
R = 'game/engine/script/effects/resources.mjs'
SUN = 'game/engine/cards/s/suncleanser.json'
BREAKS = [
    ('protector: only a battle an opponent protects', F,
     '      if (!Number.isInteger(protector) || protector === chooser) return false;\n',
     '      if (!Number.isInteger(protector)) return false;\n'),
    ("protector: an opponent of the selector's controller, not of the battle's", F,
     '      if (!Number.isInteger(protector) || protector === chooser) return false;\n',
     '      if (!Number.isInteger(protector) || protector === controllerOf(state, id)) return false;\n'),
    ("can't have counters: a permanent gets none", S,
     ' : ruleChanged(state, "cant-have-counters", id)) return {count: 0};',
     ' : false) return {count: 0};'),
    ("can't get counters: a player gets none", S,
     'if (player !== null ? playerRuleChanged(state, "cant-get-counters", player) : ',
     'if (player !== null ? false : '),
    ("can't get counters: the players the effect names", P,
     '    ...(params.rule === "cant-get-counters" || params.until === "their-next-turn"',
     '    ...(params.until === "their-next-turn"'),
    ("can't have counters: only while the Suncleanser remains", SUN,
     '"until": "this leaves"\n                }\n              ]\n            },\n            {',
     '"until": "ever"\n                }\n              ]\n            },\n            {'),
    ('a player loses all counters: poison', R,
     '    player.poison = 0;\n',
     ''),
    ('a player loses all counters: the other kinds', R,
     '    player.counters = {};\n',
     ''),
]
