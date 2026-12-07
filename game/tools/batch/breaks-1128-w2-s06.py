# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Card load 2026-11-28, W2-S06: one break per engine change -- "when you cast this spell" carries the spell's X (Hydroid
# Krasis; rules/trigger.mjs), and only its own cast's.
SUITES = ['tests/engine-load-1128-w2-s06.mjs']
T = 'game/engine/rules/trigger.mjs'
BREAKS = [
    ('a cast trigger carries its spell\'s X', T,
     '    const own = condition.who === "self" ? {x: xOnStack(state, spell)} : {};\n',
     '    const own = {};\n'),
    ('only its own cast\'s X', T,
     'const own = condition.who === "self" ? {x: xOnStack(state, spell)} : {};\n',
     'const own = {x: xOnStack(state, spell)};\n'),
]
