# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Card load 2026-11-28, W2-S06: one break per engine change -- "when you cast this spell" carries the spell's X (Hydroid
# Krasis; rules/trigger.mjs), and only its own cast's.
SUITES = ['tests/engine-load-1128-w2-s06.mjs']
T = 'game/engine/rules/trigger.mjs'
BREAKS = [
    ('a cast trigger carries its spell\'s X', T,
     '    return [{card: spell, player: caster, ...spellWas(state, spell), ...(condition.who === "self" ? {x: xOnStack(state, spell)} : {})}];\n',
     '    return [{card: spell, player: caster, ...spellWas(state, spell)}];\n'),
    ('only its own cast\'s X', T,
     '...(condition.who === "self" ? {x: xOnStack(state, spell)} : {})}];\n',
     '...({x: xOnStack(state, spell)})}];\n'),
]
