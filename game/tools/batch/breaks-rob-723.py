# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-723: a draw one effect makes larger can still be replaced by another that looks for two or more (Thought Reflection beside
another player's Alms Collector), each applied once, the choices the drawing player's.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-723.py
"""
SUITES = ['tests/engine-draws-replaced.mjs']
Z = 'game/engine/script/effects/zones.mjs'
S = 'game/engine/rules/statics.mjs'
R = 'game/engine/script/resolution.mjs'
A = 'game/engine/script/effects/asking.mjs'
T = 'game/engine/rules/turn.mjs'
BREAKS = [
    ('a match launched before changed too', Z, 'if (state.enlargedDraws !== true) return null;', ''),
    ('never redrawn', Z, 'if (state.enlargedDraws !== true) return null;', 'return null;'),
    ("the Collector's player not reached", Z, 'reached.add(by.controller);', '{}'),
    ('redrawn with no draw made larger', Z,
     'const both = (player) => drawsInsteadBy(state, player, 2).length > 0 && ', 'const both = (player) => drawsInsteadBy(state, player, 2).length > 0 || '),
    ('redrawn with no Collector', Z,
     'const both = (player) => drawsInsteadBy(state, player, 2).length > 0 && ', 'const both = (player) => '),
    ('a Collector applied again', S, 'found.filter((by) => !applied.includes(by.key))', 'found'),
    ("a Collector's use forgotten", Z, 'applied: [...applied, by.key]', 'applied'),
    ("a Reflection's use forgotten", Z, 'applied: [...applied, by.key]', 'applied: [by.key]'),
    ('two of one player\'s Collectors taken for one', Z, 'left.unshift(...(by ? [by.controller, player]', 'if (by) applied.push(...could.map((c) => c.key));\n      left.unshift(...(by ? [by.controller, player]'),
    ('an enlarged draw not replaced', Z, 'const by = could.find((c) => c.controller === whose) ?? could[0];', 'const by = undefined;'),
    ('whose not asked', Z, 'if (ask && options.length > 1 && !options.includes(whose))', 'if (false)'),
    ('the answer to whose ignored', Z, 'could.find((c) => c.controller === whose) ?? could[0]', 'could[0]'),
    ('a wrong answer to whose taken', Z, 'if (indices?.length !== 1 || awaiting.options[index] === undefined) throw new Error("Invalid selection");', ''),
    ('drawn out of turn order', Z, '[by.controller, player].sort((a, b) => rank(a) - rank(b)).map((who) => ({player: who, count: 1',
     '[by.controller, player].map((who) => ({player: who, count: 1'),
    ('a forbidden draw replaced', Z, 'if (drawForbidden(state, player)) continue;', ''),
    ('a winning draw made two first', Z, 'const wins = cardsIn(state, "library", player).length === 0 && emptyDrawWins(state, player);', 'const wins = false;'),
    ('no dredge asked', Z, 'dredgers(state, player).map((d) => ({kind: "dredge", id: d.id, amount: d.amount}));\n    if (ways.length) {', '[];\n    if (ways.length) {'),
    ('the Lich before the Reflection, unasked', Z, 'const question = more ? {player, step: "which", ways, more: {...more}} : beginReplacedDraw', 'const question = beginReplacedDraw'),
    ('the Reflection chosen and not applied', Z, 'if (awaiting.more) then = [{player, count: awaiting.more.count, applied: [...applied, awaiting.more.key]}, ...pending];\n    else', ''),
    ('a plain draw doubled again', Z, '    else drawOne(state, player, events, applied);\n  } else next', '    else drawOne(state, player, events);\n  } else next'),
    ('the rest of the draws lost at an answer', Z, 'next = next ? {...next, applied, pending} : drawOn(state, then, events, true);', 'next = next ? {...next, applied, pending} : null;'),
    ('two questions with one name', Z, 'const nth = awaiting.asked ? `:${awaiting.asked}` : "";', 'const nth = "";'),
    ("an effect's draw not redrawn as it resolves", R, '(asked = redrawn(state, effect, resolving.context))', '(asked = null)'),
    ('what was drawn not remembered', A, 'if (params.remember) context.remembered = drawnBy(state, params.remember, events);', ''),
    ('what an answer drew not remembered', A, '    drawnOn(state, awaiting.remember, events);\n    if (!next) return events;\n    if (awaiting.remember) next',
     '    if (!next) return events;\n    if (awaiting.remember) next'),
    ("the Collector's own card counted among theirs", Z, 'f?.drawn === true && players.includes(f.to?.player?.playerId)', 'f?.drawn === true'),
    ('the rest lost when the one asked leaves', A, 'if (!awaiting.pending) return [];', 'return [];'),
    ("the draw step's draw not redrawn", T, 'const redraw = redrawn(state, {who: [player]}, {controller: player});', 'const redraw = null;'),
    ('the draw step asking dredge twice', T, 'if (dredgers(state, state.activePlayer).length && redrawn(', 'if (false && redrawn('),
    ('the draw step going on without its question', T, 'const next = drawOn(state, redraw, events, !state.awaiting);', 'const next = drawOn(state, redraw, events, false);'),
    ('the draw step losing cards when the one asked leaves', T, 'if (withdrawn?.kind === "replaced-draw" && withdrawn.pending) {', 'if (false) {'),
    ("Teferi's Ageless Insight at the step's first card", Z, '(one ? drawsMore(state, player).length > 0 : playerRuleChanged(state, "draws-more", player))', 'playerRuleChanged(state, "draws-more", player)'),
    ('a state that drops the key', 'game/engine/state/index.mjs', '...(pod?.enlargedDraws === true ? {enlargedDraws: true} : {}),', ''),
    ('a room that drops the key', 'game/room/room.mjs', ' ...(pod?.enlargedDraws === true ? {enlargedDraws: true} : {}),', ''),
    ("a table's new match without it", 'game/room/table.mjs', '      enlargedDraws: true,\n', ''),
]
