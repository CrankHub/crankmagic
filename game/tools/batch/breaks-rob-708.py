# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-708: mana in any combination of colors is one offer whose split is asked for, in a table's new matches; a match launched
before lists what it did. tests/engine-mana-splits.mjs.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-708.py
"""
SUITES = ['tests/engine-mana-splits.mjs']
A = 'game/engine/rules/actions.mjs'
M = 'game/engine/rules/mana.mjs'
H = 'game/engine/rules/hand-taps.mjs'
R = 'game/room/room.mjs'
BREAKS = [
    # Bounded, both: two million offers would hold the suite for minutes before it failed.
    ('every split listed again', A,
     '(state.manaSplits === true ? SPLITS_LISTED : SPLITS_BEFORE)', '(state.manaSplits === true ? 1000 : SPLITS_BEFORE)'),
    ('a match launched before asked too', A,
     '(state.manaSplits === true ? SPLITS_LISTED : SPLITS_BEFORE)', 'SPLITS_LISTED'),
    ('a match launched before still stops', A,
     'const SPLITS_BEFORE = 200000;', 'const SPLITS_BEFORE = 215000;'),
    ('a long list spread into one call', A,
     '  for (const offer of mana) actions.push(offer);\n', '  actions.push(...mana);\n'),
    ('two mana asked for', A,
     'export const SPLITS_LISTED = 15;', 'export const SPLITS_LISTED = 14;'),
    ('any amounts taken for an answer', A,
     "if (amounts?.length !== choice.options.length || !splitFits(awaiting.action.split, mana)) throw", 'if (amounts?.length !== choice.options.length) throw'),
    ('a split said with the tap not checked', A,
     ': splitFits(splitOf(state, player, ability, action.objectId), action.mana) ? {...action.mana} : undefined;', ': {...action.mana};'),
    ('more than it makes', A,
     "\n  && total(mana) === split.total * split.times;", ';'),
    ('every color offered', A,
     'return {total, colors: [...combinationColors(ability)],', 'return {total, colors: [...COLORS],'),
    ('twice as much forgotten', A,
     'times: given.tapSelf === true ? manaTimes(state, player) : 1};', 'times: 1};'),
    ('a land made to make {C} split all the same', A,
     '|| (given.tapSelf === true && source !== null && landManaDamped(state, source))) return null;', ') return null;'),
    ("a triggered mana ability's pick not asked", A,
     'if (!action.mana || extras.length > 1) {', 'if (!action.mana) {'),
    ('its only pick not made', A,
     '      if (extras[0]) action = {...structuredClone(action), extra: extras[0]};\n', ''),
    ('a cast that cannot tap for it', A,
     "      units.get(offer.objectId).split ??= {...offer.split, abilityId: offer.abilityId};\n", ''),
    ('only one color planned for', M,
     '      if (left === 0) keep(split); else colors.forEach((_, j) => keep(split.map((n, k) => (k === j ? n + left : n))));\n',
     '      if (left === 0) keep(split); else keep(split.map((n, k) => (k === 0 ? n + left : n)));\n'),
    ('one way to cover the cost', M,
     'n >= 0 && n >= Math.min(asks[i], left - (room[i + 1] ?? 0)); n -= 1)', 'n >= 0 && n >= Math.min(asks[i], left); n -= 1)'),
    ('a filter split not found by hand', H,
     '      for (const mana of split ? splitsFor(split, cost) : manaAlternatives', '      for (const mana of split ? [] : manaAlternatives'),
    ('an AI seat that splits for nothing', R,
     '    if (split) return split;\n', ''),
    ('a split for the smallest spell', H,
     'b.size - a.size || a.id - b.id);', 'a.size - b.size || a.id - b.id);'),
    ('a split that says nothing at the table', R,
     '    if (a.kind === "activate-mana" && a.split) parts.push(splitWords(a.split));\n', ''),
    ('no untap once split', R,
     'tapAsked = was && by === "person" && action.split && state.awaiting ? {objectId: action.objectId, ...was} : null;', 'tapAsked = null;'),
    ('no untap after the room is opened again', R,
     ' tapAsked = record.tapAsked ?? null;', ''),
    ('a room that drops the key', R,
     ' ...(pod?.manaSplits === true ? {manaSplits: true} : {}),', ''),
    ("a table's new match without it", 'game/room/table.mjs', '      manaSplits: true,\n', ''),
]
