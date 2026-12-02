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
RESOLUTION = 'game/engine/script/resolution.mjs'
EACH = 'game/engine/script/effects/index.mjs'
BIND = 'game/engine/script/bind.mjs'

BREAKS = [
    # ---- the untap symbol in a mana ability (Pili-Pala; CR 107.6) ----
    ('{Q}: a mana ability may cost it', INDEX,
     '    || a?.atom === "{Q}"\n',
     ''),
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
    # ---- a council's dilemma's voters (Expropriate; CR 701.38) ----
    ('vote: its voters kept by choice', ASKING,
     '      voters: Object.fromEntries(awaiting.choices.map((c) => [c, awaiting.votes.filter((v) => v.choice === c).map((v) => v.player)]))};',
     '      voters: {}};'),
    ('vote: the voters given the resolution', RESOLUTION,
     '  if (!Array.isArray(outcome) && outcome.voters && typeof outcome.voters === "object") state.resolving.context.voters = structuredClone(outcome.voters);',
     ''),
    ('vote: the repetition told which choice', RESOLUTION,
     'const round = eachOf(state, effect.each, resolving.context, effect).flatMap(',
     'const round = eachOf(state, effect.each, resolving.context).flatMap('),
    ('vote: each voter of the choice', EACH,
     '  if (each === "voter") return players.filter((player) => (context.voters?.[params.voted] ?? []).includes(player)).map((player) => ({player}));',
     '  if (each === "voter") return players.map((player) => ({player}));'),
    ('vote: a selector owned by that player', BIND,
     '    bound.selector = {...bound.selector, owner: player ?? -1};',
     '    bound.selector = {...bound.selector, owner: undefined};'),
    ('vote: each voter names its choice', INDEX,
     '        if (effect.each === "voter" && !(typeof effect.voted === "string" && effect.voted.length)) problems.push(',
     '        if (false) problems.push('),
    ('vote: a direct repetition told which choice', EACH,
     '  for (const about of eachOf(state, params.each, context, params)) {',
     '  for (const about of eachOf(state, params.each, context)) {'),
    ('vote: a repetition may range over the voters', EACH,
     'export const REPEAT_EACH = Object.freeze([...RANGES, "voter"]);',
     'export const REPEAT_EACH = Object.freeze([...RANGES]);'),
]
