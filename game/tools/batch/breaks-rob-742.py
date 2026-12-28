# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-742, what a crowded board's payments cost: each thing kept, or not walked, taken away again.

Run from the repository root, with nothing else editing the worktree:

    python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-rob-742.py
"""
SUITES = ['tests/engine-funding-speed.mjs']
ACTIONS = 'game/engine/rules/actions.mjs'
LAYERS = 'game/engine/rules/layers.mjs'
MANA = 'game/engine/rules/mana.mjs'
BREAKS = [
    ('a view of the game has no memo of its own', LAYERS,
     'if (memoOff || (memo !== null && memo.state === state)) return fn();',
     'if (memoOff || memo !== null) return fn();'),
    ('one derivation of another game opens no memo', LAYERS,
     'if (!memoOff && (memo === null || memo.state !== state)) return deriving(',
     'if (!memoOff && memo === null) return deriving('),
    ('the game after a tap read again for each X', ACTIONS,
     'const next = onceAQuestion(state, `tapped|',
     'const next = ((s, key, fn) => fn())(state, `tapped|'),
    ('the same cost searched for again', ACTIONS,
     'return deriving(state, () => onceAQuestion(state, `funding|',
     'return deriving(state, () => ((s, key, fn) => fn())(state, `funding|'),
    ('a cost told by how its generic mana was printed', ACTIONS,
     '{...cost, symbols: cost.symbols.filter((s) => s.kind !== "generic")}',
     'cost'),
    ('the sources read again for each offer', ACTIONS,
     'onceAQuestion(state, `tap-units|${player}|${bundles}`, () =>',
     '((s, key, fn) => fn())(state, `tap-units|${player}|${bundles}`, () =>'),
    ('a pool short of the cost spent every way', MANA,
     '    if (rest < need) return;\n', ''),
    ('a hybrid symbol paid by one of its halves only', MANA,
     'for (const k of hybrid[i]) if (left[k] > 0)',
     'for (const k of hybrid[i].slice(0, 1)) if (left[k] > 0)'),
    ('the search given half its steps', MANA,
     'export const SEARCH_LIMIT = 4000;', 'export const SEARCH_LIMIT = 2000;'),
    ('what a permanent has read by copying all of it', LAYERS,
     'const {lostAbilities, granted} = derived(state, id);',
     'const {lostAbilities, granted} = characteristicsOf(state, id);'),
    ('what each permanent has read again for each tap', LAYERS,
     'read = onceAQuestion(state, "abilities-read", () => new Map());',
     'read = new Map();'),
]
