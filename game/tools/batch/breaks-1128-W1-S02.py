# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Card load 2026-11-28, path W1-S02 (stack, copies, counters, control; lands and mana): buyback (CR 702.27a; Reiterate), "as
though it had flash if you pay {2} more" (Harbinger of the Tides; CR 601.3), a kicked trigger's effect read once its source is
gone (Sea Gate Stormcaller; CR 702.33d), a mana ability tapping two or three Elves (Birchlore Rangers, Heritage Druid; CR
605.1a), mana that gives haste for good (Hall of the Bandit Lord; CR 611.2a), and a spell's sacrificed creature as it last
existed (Fling; CR 608.2h). One break for each engine change -- each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-1128-W1-S02.py
"""
SUITES = [
    'tests/engine-load-1128-w1-s02.mjs',
    'tests/engine-vocabulary.mjs',
]

INDEX = 'game/engine/cards/index.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
STACK = 'game/engine/rules/stack.mjs'
STATICS = 'game/engine/rules/statics.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
RESOLUTION = 'game/engine/script/resolution.mjs'

BREAKS = [
    # ---- buyback (Reiterate; CR 702.27a) ----
    ('buyback: its cost kept', INDEX,
     '      buyback = String(ability.cost ?? "");\n',
     '      buyback = null;\n'),
    ('buyback: a mana cost', INDEX,
     'parsed.variable > 0) problems.push(`${ability.text}: buyback is a mana cost`);',
     'parsed.variable > 0) {}'),
    ('buyback: an instant or sorcery', INDEX,
     'problems.push(`${ability.text}: buyback on a card that is not an instant or sorcery`);',
     '{}'),
    ('buyback: on the spell', INDEX,
     '  if (buyback !== null) spell = ',
     '  if (false) spell = '),
    ('buyback: a variant of its own', ACTIONS,
     '[v, {...v, mana: v.mana + (atom.cost ?? ""), buyback: true}]',
     '[v, {...v, mana: v.mana + (atom.cost ?? "")}]'),
    ('buyback: said on the offer', ACTIONS,
     '        ...(variant.buyback ? {buyback: true} : {}),\n',
     ''),
    ('buyback: on the stack entry', ACTIONS,
     '    if (action.buyback === true) entry.buyback = true;\n',
     ''),
    ('buyback: to the hand', STACK,
     ': entry.graveyardToLibraryBottom ? "library" : boughtBack ? "hand" : "graveyard";',
     ': entry.graveyardToLibraryBottom ? "library" : "graveyard";'),
    ('buyback: only when it resolves', STACK,
     '    const boughtBack = entry.buyback === true && !fizzled;\n',
     '    const boughtBack = entry.buyback === true;\n'),

    # ---- flash for {2} more (Harbinger of the Tides; CR 601.3) ----
    ('flash-for-more: a static rule', STATICS,
     '  "flash-for-more": "rules/actions.mjs",\n',
     ''),
    ('flash-for-more: its amount checked', SCHEMA,
     '    if (ability.rule === "flash-for-more" && !(typeof',
     '    if (false && !(typeof'),
    ('flash-for-more: read from the card', ACTIONS,
     'a.kind === "static" && a.rule === "flash-for-more")?.amount ?? null;',
     'a.kind === "static" && a.rule === "flash-for-more") && null;'),
    ('flash-for-more: only when not timely', ACTIONS,
     '  const flashMore = timely ? null : flashForMore(object);\n',
     '  const flashMore = flashForMore(object);\n'),
    ('flash-for-more: offered then', ACTIONS,
     '  if (!timely && !sneaking && !flashIf && !flashMore) return actions;\n',
     '  if (!timely && !sneaking && !flashIf) return actions;\n'),
    ('flash-for-more: the {2} paid', ACTIONS,
     '  if (flashMore) variants = variants.map((v) => ({...v, mana: v.mana + flashMore}));\n',
     ''),
    ('flash-for-more: nothing to do counts the {2}', ACTIONS,
     '.some((aim) => needs(castCost(state, player, id, tax, false, null, "", aim)) + more <= mana);',
     '.some((aim) => needs(castCost(state, player, id, tax, false, null, "", aim)) <= mana);'),
    ('flash-for-more: something to do', ACTIONS,
     '    if (!object.manaCost || (slow && !flashForMore(object))) return false;\n',
     '    if (!object.manaCost || slow) return false;\n'),
    ('flash-for-more: why not', ACTIONS,
     '!flashGranted(state, player, id) && !mainNow && flashForMore(object))\n',
     '!flashGranted(state, player, id) && !mainNow && false)\n'),

    # ---- a kicked trigger's effect, its source gone (Sea Gate Stormcaller; CR 702.33d) ----
    ('kicked: in the trigger context', STACK,
     '    ...(entry.sourceKicked ? {kicked: entry.sourceKicked} : {}),\n    /* Its targets as they were chosen',
     '    /* Its targets as they were chosen'),
    ('kicked: kept by the resolution', RESOLUTION,
     '      ...(context.kicked ? {kicked: context.kicked} : {}),\n',
     ''),
    ('kicked: asked by an effect condition', RESOLUTION,
     '      kicked: resolving.context.kicked})) {',
     '      kicked: undefined})) {'),

    # ---- tapping two or three Elves for mana (Birchlore Rangers, Heritage Druid; CR 605.1a) ----
    ('tap N: a mana ability', INDEX,
     '|| (a?.atom === "tapCreature" && Number.isInteger(a.count ?? 1) && (a.count ?? 1) >= 1 && Boolean(a.selector)',
     '|| (a?.atom === "tapCreature" && (a.count ?? 1) === 1 && Boolean(a.selector)'),
    ('tap N: its count kept', INDEX,
     '?.count ?? 1) > 1 ? {tapCount: cost.find((a) => a.atom === "tapCreature").count} : {}),',
     '?.count ?? 1) > 1 ? {} : {}),'),
    ('tap N: one offer per set', ACTIONS,
     '        : ability.tapCreature && ability.tapCount > 1 ? tapSets(',
     '        : false ? tapSets('),
    ('tap N: the set named', ACTIONS,
     'costNames: costChoice.tapAll ? costChoice.tapAll.map((c) => state.objects[c].card) : [',
     'costNames: false ? [] : ['),
    ('tap N: each tapped', ACTIONS,
     '    if (ability.tapCreature && Array.isArray(action.costChoice?.tapAll)) for (const id of action.costChoice.tapAll) {',
     '    if (false) for (const id of action.costChoice.tapAll) {'),

    # ---- haste for good (Hall of the Bandit Lord; CR 611.2a) ----
    ('lasting: only on gains', INDEX,
     '  if (when.lasting !== undefined && !(when.lasting === true && gains)) problems.push(',
     '  if (false) problems.push('),
    ('lasting: kept apart', ACTIONS,
     '      if (rider.whenSpent.gains && rider.whenSpent.lasting === true) {',
     '      if (false) {'),
    ('lasting: on the spell', ACTIONS,
     '    if (lastingGains.length && state.objects[entry.objectId]) state.objects[entry.objectId].castGainsLasting = lastingGains;\n',
     ''),
    ('lasting: on the permanent, for good', STACK,
     'apply: {addKeywords: [...object.castGainsLasting]}, until: null,',
     'apply: {addKeywords: [...object.castGainsLasting]}, until: "end-of-turn",'),

    # ---- the sacrificed creature as it last existed (Fling; CR 608.2h) ----
    ('fling: the sacrificed remembered', ACTIONS,
     '      if (kind === "sacrifice") { const was = lastKnown(state, id); if (was) (entry.sacrificed ??= []).push({...was}); }\n',
     ''),
]
