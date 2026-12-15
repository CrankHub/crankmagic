# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c4 (multi-face cards): one break per rule the lane's cards need, each caught by their scenarios in
# tests/engine-cards.mjs.
# Burglar's Plot: "two target nonland permanents that share a card type" (CR 205.2a, 601.2c) -- a group of candidates for
# each card type, and a chosen pair refused unless a card type is common to both (script/bind.mjs).
# Invasion of Pyrulea: "if it's a land or double-faced card" (CR 712.1), the selector `doubleFaced` (script/filter.mjs).
# Gargantuan Slabhorn: "other transformed permanents you control" (CR 701.27a, 712.14a), a layer static's affects
# `transformed` (rules/layers.mjs).
# Lazotep Convert: "enter as a copy of any creature card in a graveyard" (CR 707.2, 614.1c), what may be copied read from
# every graveyard (rules/entering.mjs).
SUITES = ['tests/engine-cards.mjs']
B = 'game/engine/script/bind.mjs'
F = 'game/engine/script/filter.mjs'
L = 'game/engine/rules/layers.mjs'
E = 'game/engine/rules/entering.mjs'
BREAKS = [
    ('card type share: each group only the candidates of that type', B,
     'ids: objects.filter((id) => cardTypes.get(id).includes(type))',
     'ids: objects'),
    ('card type share: a pair with no card type in common refused', B,
     'objects.length > 1 && !typesOf(state, objects[0]).some',
     'objects.length > 99 && !typesOf(state, objects[0]).some'),
    ('double-faced: a card with one face is none', F,
     '    if (selector.doubleFaced === true && !object.mdfc) return false;\n',
     ''),
    ('transformed: only a permanent with its back face up', L,
     '  if (rule.transformed === true && !(state.objects[current.id]?.mdfc?.transforming === true && state.objects[current.id]?.face === "back")) return false;\n',
     ''),
    ('copy of a card in a graveyard: read from the graveyards', E,
     '(q.copyOf.zone === "graveyard"',
     '(false'),
]
