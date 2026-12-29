# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-762: a cast for an alternative cost, and a convoked or improvised one, tapped for from untapped sources (rules/actions.mjs,
# `alternativeTaps`, `convokeTaps`): one break per rule, each caught by tests/engine-alternative-taps.mjs.
SUITES = ['tests/engine-alternative-taps.mjs']
A = 'game/engine/rules/actions.mjs'
M = 'game/engine/rules/mana.mjs'
P = 'game/room/decision-path.mjs'
BREAKS = [
    ('alternative costs: tapped for', A, '      ...(!tap && alternativeTaps(state) ? {tapped: true} : {}),\n', ''),
    ('alternative costs: one that taps creatures is not', A, '(!tap && alternativeTaps(state) ? {tapped: true}', '(alternativeTaps(state) ? {tapped: true}'),
    ('alternative costs: only a match that asks', A, 'const alternativeTaps = (state) => state.alternativeTaps === true && pooledTaps(state);', 'const alternativeTaps = (state) => pooledTaps(state);'),
    ('a graveyard cost: its other cards asked before its sources', A, '    || (action.alternative !== undefined && !Array.isArray(action.othersExiled) && alternativeCosts(', '    || (false && alternativeCosts('),
    ('convoke: the untapped sources count', A, '    const convokes = poolHelps || convokeAuto;', '    const convokes = poolHelps;'),
    ('convoke: only a match that asks', A, 'const convokeTaps = (state) => state.convokeTaps === true && pooledTaps(state);', 'const convokeTaps = (state) => pooledTaps(state);'),
    ('convoke: a creature that convokes makes no mana besides', A, 'free = units.filter((u) => !ids.has(u.id)), ways = new Map();', 'free = units, ways = new Map();'),
    ('convoke: its creatures asked before its sources', A, '    || (action.convoke === true && (!Array.isArray(action.convokeTap) || poolConvokes(state, player, action)))\n', ''),
    ('convoke: nothing tapped when the pool pays the rest', A, "    if (action.autoTap === true && !during && !poolConvokes(state, player, action)) {", '    if (action.autoTap === true && !during) {'),
    ('convoke: too few creatures, said so', A, '      if (action.convoke === true && !ways.length)\n', '      if (false)\n'),
    ('convoke: a creature pays a color it is, or generic', M, '      b.symbols.forEach((s, i) => { if (convokable(s) && paysSymbol(colors, s)) add(leftOf(b, [i], 0)); });', '      b.symbols.forEach((s, i) => { if (convokable(s)) add(leftOf(b, [i], 0)); });'),
    ('the printed cost named beside another', P, "if(own?.abilities?.some(a=>a.rule==='alternative-cost'))add(", 'if(false)add('),
]
