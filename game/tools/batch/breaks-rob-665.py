# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-665 (ten cards Rob listed on 2026-12-21: Throne of the High City, Spawning Pit, Spike Weaver, Semester's End, Ignite the
# Beacon, Tandem Lookout, Tilonalli's Summoner, Cloudstone Curio, Wandering Archaic // Explore the Vastlands, Empowered
# Autogenerator). One break per engine change they needed, each caught by the cards' scenarios in tests/engine-cards.mjs or by
# tests/engine-rob-665.mjs:
#
#     python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-665.py
SUITES = ['tests/engine-rob-665.mjs', 'tests/engine-cards.mjs']
INDEX = 'game/engine/cards/index.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
MANA = 'game/engine/rules/mana.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
FILTER = 'game/engine/script/filter.mjs'
ASK = 'game/engine/script/effects/asking.mjs'
ZONES = 'game/engine/script/effects/zones.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'
BREAKS = [
    # Empowered Autogenerator (ROB-653; CR 605.3b): a counter on its own source, then the mana counted with it there.
    ('countersFirst: compiled', INDEX,
     '&& ability.effects?.[1]?.effect === "addMana" ? {counter: leading.counter, count: leading.count ?? 1} : null;',
     '&& false ? {counter: leading.counter, count: leading.count ?? 1} : null;'),
    ('countersFirst: a fixed number on the source alone', INDEX,
     'const countersFirst = leading?.effect === "putCounter" && leading.targets === "self" && typeof leading.counter === "string"',
     'const countersFirst = leading?.effect === "putCounter" && typeof leading.counter === "string"'),
    ('countersFirst: its mana counted after the counter', ACTIONS,
     'const printed = printedAlternatives(countersFirstView(state, player, given, source), player, given, source);',
     'const printed = printedAlternatives(state, player, given, source);'),
    ('countersFirst: as many as would be put (Doubling Season)', ACTIONS,
     'const placed = countersPlaced(state, source, first.counter, first.count ?? 1, player);',
     'const placed = first.count ?? 1;'),
    ('countersFirst: the counter put on as it resolves', ACTIONS,
     'addCounters(state, action.objectId, ability.countersFirst.counter, ability.countersFirst.count ?? 1, events, player);',
     ''),
    ('countersFirst: no unless-cost plain source', MANA,
     '&& !a.tapCreature && !a.exileFromGraveyard && !a.countersFirst && (a.produces',
     '&& !a.tapCreature && !a.exileFromGraveyard && (a.produces'),
    # Tilonalli's Summoner: "you may pay {X}{R}".
    ('{X}{R}: colored mana beside amountX', SCHEMA,
     '&& (effect.mana === undefined || effect.joinForces === undefined && typeof effect.mana === "string" && /^(\\{[WUBRGC]\\})+$/.test(effect.mana))))',
     '&& effect.mana === undefined))'),
    ('{X}{R}: colored mana only', SCHEMA,
     '/^(\\{[WUBRGC]\\})+$/.test(effect.mana)', '/^(\\{[0-9WUBRGC]\\})+$/.test(effect.mana)'),
    ('{X}{R}: each X offered only if X and the {R} can be paid', ASK,
     'const payable = (x) => (mana ? unlessPlans(state, player, `${x > 0 ? `{${x}}` : ""}${mana}`, 1).plans.length > 0 : canPayGeneric(state, player, x));',
     'const payable = (x) => canPayGeneric(state, player, x);'),
    ('atEndStepCondition: the delayed exile asks it', PERMANENTS,
     '...(params.atEndStepCondition ? {condition: structuredClone(params.atEndStepCondition)} : {})}]}, context);',
     '}]}, context);'),
    ('atEndStepCondition: only beside atEndStep', SCHEMA,
     'if (effect.atEndStep === undefined) errors.push({path: `${path}.atEndStepCondition`',
     'if (false) errors.push({path: `${path}.atEndStepCondition`'),
    ('atEndStepCondition: a condition the engine reads', SCHEMA,
     'for (const message of conditionProblems(effect.atEndStepCondition)) errors.push(',
     'for (const message of []) errors.push('),
    # Semester's End: a +1/+1 counter on a creature, a loyalty counter on a planeswalker.
    ('returnWithCounter: by permanent type', ZONES,
     'const each = typeof params.withCounter === "string" ? {Creature: params.withCounter} : params.withCounter;',
     'const each = {Creature: typeof params.withCounter === "string" ? params.withCounter : params.withCounter.Creature};'),
    ('returnWithCounter: only permanent types', INDEX,
     '.every(([type, counter]) => ["Artifact", "Creature", "Enchantment", "Land", "Planeswalker", "Battle"].includes(type) && typeof counter === "string" && counter))))',
     '.every(([type, counter]) => typeof counter === "string" && counter))))'),
    # Cloudstone Curio: "another target nonland permanent you control that shares a permanent type with it".
    ('sharesPermanentTypeWith: a selector key', FILTER, '  "sharesPermanentTypeWith",\n', ''),
    ('sharesPermanentTypeWith: the permanent types alone', FILTER,
     'const theirs = typesOf(state, other).filter((type) => PERMANENT_TYPES.includes(type));',
     'const theirs = typesOf(state, other);'),
    ('sharesPermanentTypeWith: nothing shares a type with what is gone', FILTER,
     '      if (other === undefined || other === null || !state.objects[other]) return false;\n      const theirs = typesOf(state, other).filter(',
     '      if (other === undefined || other === null) return true;\n      const theirs = typesOf(state, other).filter('),
    # Explore the Vastlands: each player's own top five, up to one land and up to one instant or sorcery.
    ('dig who: that player looks at their own library', ASK,
     'const [looker] = params.who === undefined ? [context.controller] : playersFor(state, params.who, context.controller);',
     'const [looker] = [context.controller];'),
    ('takeOneOf: asked a kind at a time', ASK,
     '    if (Array.isArray(params.takeOneOf)) {\n      const asking',
     '    if (false) {\n      const asking'),
    ('takeOneOf: a kind none of them is, never asked', ASK,
     'while (next.groupAt < next.groups.length && !digGroupOffered(state, next).length) next',
     'while (false) next'),
    ('takeOneOf: a card taken once', ASK,
     'return awaiting.cards.filter((id) => !awaiting.picked.includes(id) && fits(',
     'return awaiting.cards.filter((id) => fits('),
    ('dig who: a looker who leaves is no choice for anyone', ASK,
     '  left(state, awaiting) {\n    if (awaiting.revealed) unshowRevealed(state, awaiting.player);\n    return [];',
     '  left(state, awaiting) {\n    if (awaiting.revealed) unshowRevealed(state, awaiting.player);\n    return {another: awaiting};'),
    ('dig who: answered for a looker who leaves', ASK,
     '  left(state, awaiting) {\n    if (awaiting.revealed) unshowRevealed(state, awaiting.player);',
     '  gone(state, awaiting) {\n    if (awaiting.revealed) unshowRevealed(state, awaiting.player);'),
    ('takeOneOf: two kinds or more, upTo', SCHEMA,
     'if (!(Array.isArray(effect.takeOneOf) && effect.takeOneOf.length >= 2 && effect.upTo === true && effect.selector === undefined && effect.take === undefined',
     'if (!(Array.isArray(effect.takeOneOf)'),
]
