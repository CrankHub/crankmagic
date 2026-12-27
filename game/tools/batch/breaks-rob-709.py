# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-709: "another" in a question asked with its source gone -- a sacrifice, a cost paid or not, a permanent chosen -- and in a
trigger whose source left before it was put on the stack. tests/engine-cards.mjs (the scenarios of Ruthless Lawbringer, Bolg of
the North, Faerie Impostor, Gravelgill Scoundrel, Temur Sabertooth, Tester of the Tangential and Myr Retriever).

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-709.py
"""
SUITES = ['tests/engine-cards.mjs']
ASKING = 'game/engine/script/effects/asking.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
BREAKS = [
    ('the sacrifice question not told what its source last was', ASKING,
     'source: context.source ?? null, ...goneSource(context, params.selector), ',
     'source: context.source ?? null, '),
    ('what may be sacrificed read without it', ASKING,
     '{controller: player, source, ...(lastKnown ? {lastKnown} : {})}) && !cantBeSacrificed',
     '{controller: player, source}) && !cantBeSacrificed'),
    ('a cost paid or not, not told what its source last was', ASKING,
     'source: context.source ?? null, ...goneSource(context, [params.tap, params.returnToHand]),',
     'source: context.source ?? null,'),
    ('a permanent to tap no longer another than a source gone', ASKING,
     '!state.objects[id].tapped && fits(state, id, asker))',
     '!state.objects[id].tapped && fits(state, id, {controller: player, source: awaiting.source}))'),
    ('a permanent to return no longer another than a source gone', ASKING,
     'filter((id) => fits(state, id, asker))\n      .map((id) => ({label: `Return',
     'filter((id) => fits(state, id, {controller: player, source: awaiting.source}))\n      .map((id) => ({label: `Return'),
    ('a permanent chosen, not told what its source last was', ASKING,
     '...goneSource(context, alternatives), ', ''),
    ('a source gone before the stack not kept', TRIGGER,
     '&& saysAnother(waiting.script)) waiting.lastKnown = structuredClone(gone);',
     '&& saysAnother(waiting.script)) continue;'),
    ('kept, and not put on the stack with its trigger', TRIGGER,
     '? trigger.cause : trigger.lastKnown ?? null,', '? trigger.cause : null,'),
    ('a reflexive trigger not told what its source last was', 'game/engine/script/effects/permanents.mjs',
     '...(source === null && context.lastKnown && saysAnother(script) ? {lastKnown: structuredClone(context.lastKnown)} : {}),', ''),
    ('its targets chosen without the source it is another than', TRIGGER,
     'source === null && entry.anotherThan !== undefined ? {became: entry.anotherThan} : ', ''),
    ("a dying creature's own trigger another than the permanent, not the card it became", TRIGGER,
     'if (trigger.lastKnown && entry.cardId === null && trigger.cause?.cardId !== trigger.source?.cardId) entry',
     'if (trigger.lastKnown && entry.cardId === null) entry'),
]
