# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""A shuffled library is pure chance (ROB-685, Dec 23): no land smoothing, no spreading, no pattern, measured on the
game's own deal. tests/engine-shuffle-audit.mjs.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-shuffle-audit.py
"""
SUITES = ['tests/engine-shuffle-audit.mjs']
R = 'game/engine/rng.mjs'
M = 'game/engine/rules/mulligan.mjs'
DEAL = '  state.zones.library[player] = rng.shuffle(state.zones.library[player]);\n'
LAND = '(id) => String(state.objects[id]?.card ?? "").startsWith("Land ")'
BREAKS = [
    ('the upward Fisher-Yates: every j from the whole list', R,
     'const j = api.int(i + 1);',
     'const j = api.int(out.length);'),
    ('a shuffle that stops halfway', R,
     'for (let i = out.length - 1; i > 0; i -= 1) {',
     'for (let i = out.length - 1; i > out.length / 2; i -= 1) {'),
    ('a deal that reshuffles until the top seven hold two lands', M, DEAL,
     '  { const land = ' + LAND + '; let lib = rng.shuffle(state.zones.library[player]);'
     ' for (let t = 0; t < 5 && lib.slice(0, 7).filter(land).length < 2; t += 1) lib = rng.shuffle(lib);'
     ' state.zones.library[player] = lib; }\n'),
    ('a deal that moves a land off the top of any land pair', M, DEAL,
     '  { const land = ' + LAND + '; const lib = rng.shuffle(state.zones.library[player]);'
     ' for (let i = 1; i < lib.length; i += 1) if (land(lib[i]) && land(lib[i - 1])) {'
     ' const k = lib.findIndex((id, j) => j > i && !land(id)); if (k > 0) [lib[i], lib[k]] = [lib[k], lib[i]]; }'
     ' state.zones.library[player] = lib; }\n'),
]
