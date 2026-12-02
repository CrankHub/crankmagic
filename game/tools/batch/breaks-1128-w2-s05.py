# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Card load 2026-11-28, path W2-S05 (stack, copies, counters, control; lands and mana). One break for each engine change --
each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-1128-w2-s05.py
"""
SUITES = [
    'tests/engine-load-1128-w2-s05.mjs',
]

INDEX = 'game/engine/cards/index.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
AMOUNT = 'game/engine/script/amount.mjs'

BREAKS = [
    # ---- the untap symbol in a mana ability (Pili-Pala; CR 107.6) ----
    ('{Q}: a mana ability may cost it', INDEX,
     '    || a?.atom === "{Q}")) return "unbuilt";\n',
     '    )) return "unbuilt";\n'),
    ('{Q}: the ability untaps its source', INDEX,
     '    ...(cost.some((a) => a.atom === "{Q}") ? {untapSelf: true} : {}),\n',
     ''),
    ('{Q}: offered only while tapped', ACTIONS,
     '      if (ability.untapSelf && (!object.tapped || sickForAbilities(state, id))) continue;\n',
     '      if (ability.untapSelf && sickForAbilities(state, id)) continue;\n'),
    ('{Q}: untapped as it is paid', ACTIONS,
     '    if (ability.untapSelf) {\n      object.tapped = false;\n',
     '    if (ability.untapSelf) {\n'),
    # ---- transmute's "same mana value as this card" (Muddle the Mixture; CR 702.53a, 608.2h) ----
    ('transmute: the discarded card remembered', ACTIONS,
     '      ...(object.zone === "hand" && (ability.cost ?? []).some((a) => a.atom === "discard" && a.self === true) ? {lastKnown: lastKnown(state, action.objectId)} : {})});',
     '      });'),
    ('transmute: its mana value as it last was', AMOUNT,
     '      : id === null && value.manaValueOf === "self" ? context.lastKnown?.manaValue ?? 0 : 0;',
     '      : 0;'),
    ('transmute: the amount counted as the search begins', ASKING,
     '    if (exactly !== null && typeof exactly === "object") params =',
     '    if (false) params ='),
]
