# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Rules wave RW-3 (ROB-614): choices and division -- a player's permanents separated into two piles (ROB-584, Liliana of the
Veil), a total divided among targets as a spell or a trigger goes on the stack, players included (ROB-598, Dragonlord Atarka,
Magma Opus), counters divided as an ability is activated (ROB-588, Ajani, Mentor of Heroes), a search within a total mana value
(ROB-594, Protean Hulk). ROB-599 (Birthing Pod, Oswald Fiddlebender) needed only its cards. One break for each engine change --
each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rw-3.py
"""
SUITES = [
    'tests/engine-rules-rw-3.mjs',
]

DIVISION = 'game/engine/rules/division.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
TURN = 'game/engine/rules/turn.mjs'
RESOURCES = 'game/engine/script/effects/resources.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
INDEX = 'game/engine/cards/index.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'

BREAKS = [
    # ---- ROB-598 / ROB-588: one division (rules/division.mjs) ----
    ('598: players among the targets divided', DIVISION,
     't?.kind === "object" || t?.kind === "player")', 't?.kind === "object")'),
    ('598: a player kept as p<id>', DIVISION,
     '(t.kind === "player" ? `p${t.id}` : `${t.id}`)', '`${t.id}`'),
    ('598: no more targets than the total', DIVISION,
     'max: Math.min(total, spec.count?.max ?? total)}', 'max: spec.count?.max ?? total}'),
    ('598: at least one target to divide among', DIVISION,
     'count: {min: Math.min(1, total),', 'count: {min: 0,'),
    ('588: counters said as counters', DIVISION,
     'return putting ? `${putting.counter ?? "+1/+1"} counters` : "damage";', 'return "damage";'),
    ('598: a player named as a player', DIVISION,
     '...(t.kind === "player" ? {playerId: t.id} : {cardId: t.id})', 'cardId: t.id'),
    ('598: no target more than leaves 1 for each other', DIVISION,
     'max: total - (among.length - 1)}', 'max: total}'),
    ('598: an amount for each target', DIVISION,
     'amounts.length !== among.length || ', ''),

    # ---- ROB-588: an activated ability's division (rules/actions.mjs) ----
    ('588: an activated ability divides', ACTIONS,
     ': action?.kind === "activate" ? activatedAbility(state, action)?.divided ?? null : null', ': null'),
    ('588: its words from its own effects', ACTIONS,
     '(action.kind === "cast" ? state.objects[action.objectId]?.spell?.effects : activatedAbility(state, action)?.effects)',
     '(state.objects[action.objectId]?.spell?.effects)'),
    ('588: one target given all of it', ACTIONS,
     '      action = {...structuredClone(action), division: [dividedTotal(state, player, action.objectId, divided)]};\n',
     '      action = action;\n'),
    ('588: its targets held to the total', ACTIONS,
     '  if (ability?.divided) return {specs: divisionSpecs(', '  if (false) return {specs: divisionSpecs('),
    ('588: its division kept on the stack', ACTIONS,
     '    if (ability.divided && Array.isArray(action.division)) entry.division = divisionKept(', '    if (false) entry.division = divisionKept('),
    ('598: a spell\'s division kept by target, players too', ACTIONS,
     '      entry.division = divisionKept(dividing, dividedTargets(action, dividing), action.division);\n',
     '      entry.division = {[dividing.target]: Object.fromEntries(dividedTargets(action, dividing).map((t, i) => [t.id, action.division[i]]))};\n'),

    # ---- ROB-598: a triggered ability's division (rules/trigger.mjs, turn.mjs) ----
    ('598: a trigger carries its division', TRIGGER,
     '  ...(ability.divided ? {divided: ability.divided} : {})}} : {});', '  }} : {});'),
    ('598: a trigger\'s targets held to its total', TRIGGER,
     '      entry.script.targets = divisionSpecs(entry.script.targets, entry.divided, total);\n', ''),
    ('598: a trigger\'s total counted as it goes on the stack', TRIGGER,
     '      entry.divided = {target: trigger.script.divided.target, total};\n',
     '      entry.divided = {target: trigger.script.divided.target, total: 1};\n'),
    ('598: its division asked once its targets are', TRIGGER,
     '  if (askDivision(state, entry)) return true;\n', ''),
    ('598: a trigger with none divides nothing', TRIGGER,
     '  if (!entry.divided) return false;\n', ''),
    ('598: one target given all of it', TRIGGER,
     '  entry.division = divisionKept(entry.divided, among, among.length ? [entry.divided.total] : []);\n', ''),
    ('598: two or more asked', TRIGGER,
     '  if (among.length > 1) {\n    entry.stage = "dividing";', '  if (false) {\n    entry.stage = "dividing";'),
    ('598: a dividing trigger asked again', TRIGGER,
     '    if (entry.stage === "dividing") { state.awaiting =', '    if (false) { state.awaiting ='),
    ('598: its division the question while dividing', TRIGGER,
     '  if (entry.stage === "dividing")\n    return divisionQuestion(', '  if (false)\n    return divisionQuestion('),
    ('598: a wrong division refused', TRIGGER,
     '  if (wrong) throw new Error(wrong);\n', ''),
    ('598: divided, it is aimed', TRIGGER,
     '  entry.division = divisionKept(entry.divided, among, amounts);\n  entry.stage = "waiting";\n',
     '  entry.division = divisionKept(entry.divided, among, amounts);\n'),
    ('598: what it is aimed at becomes its target then', TRIGGER,
     '  return [...becameTarget(state, entry), ...crimeCommitted(state, entry)];\n}\n\n/** The question for a trigger\'s counted target',
     '  return [];\n}\n\n/** The question for a trigger\'s counted target'),
    ('598: a division answered as a division', TURN,
     'if (awaiting.kind === "trigger-targets" && triggerDividing(state, awaiting)) {', 'if (false) {'),

    # ---- ROB-598 / ROB-588: dealt and put as divided (script/effects/resources.mjs) ----
    ('598: each player among them dealt its share', RESOURCES,
     '    for (const player of params.who !== undefined ? playersFor(state, params.who, context.controller) : []) hits.push(', '    for (const player of []) hits.push('),
    ('588: counters put as they were divided', RESOURCES,
     '  if (params.divided !== undefined) return ids.map((id) => ({id, kind, count: context.division?.[params.divided]?.[id] ?? 0}))', '  if (false) return ids.map((id) => ({id, kind, count: context.division?.[params.divided]?.[id] ?? 0}))'),

    # ---- the script's shape (script/schema.mjs, cards/index.mjs) ----
    ('588: a putCounter may be divided', SCHEMA,
     '["dealDamage", "putCounter"].includes(name) && Number.isInteger(effect.divided)', 'name === "dealDamage" && Number.isInteger(effect.divided)'),
    ('598: what is divided has no count, its players of that target', SCHEMA,
     'if (effect.divided !== undefined && (effect.count !== undefined || (effect.who !== undefined && effect.who?.target !== effect.divided)))',
     'if (false)'),
    ('598: an activated or triggered ability divides', SCHEMA,
     'if (!["spell", "activated", "triggered"].includes(ability.kind) || !spec ||', 'if (ability.kind !== "spell" || !spec ||'),
    ('588: an activated ability\'s division compiled', INDEX,
     'announced as it is activated (Ajani, Mentor of Heroes; ROB-588; rules/division.mjs). */\n        ...(ability.divided !== undefined ? {divided: structuredClone(ability.divided)} : {}),\n',
     'announced as it is activated (Ajani, Mentor of Heroes; ROB-588; rules/division.mjs). */\n'),
    ('598: a triggered ability\'s division compiled', INDEX,
     'announced as it is put on the stack (Dragonlord Atarka; ROB-598; rules/division.mjs). */\n        ...(ability.divided !== undefined ? {divided: structuredClone(ability.divided)} : {}),\n',
     'announced as it is put on the stack (Dragonlord Atarka; ROB-598; rules/division.mjs). */\n'),

    # ---- ROB-584: a player's permanents in two piles (script/effects/asking.mjs, twoPiles) ----
    ('584: permanents, not the library', ASKING,
     '    if (params.permanents === true) return permanentPiles(state, params, context);\n', ''),
    ('584: only that player\'s permanents', ASKING,
     'state.zones.battlefield.filter((id) => controllerOf(state, id) === player);', 'state.zones.battlefield.filter(() => true);'),
    ('584: no permanents, nobody asked', ASKING,
     'controllerOf(state, id) === player);\n  if (cards.length === 0) return false;\n', 'controllerOf(state, id) === player);\n'),
    ('584: separated by the effect\'s controller', ASKING,
     'chosen: "sacrifice",\n    player: context.controller, step: "separate"};', 'chosen: "sacrifice",\n    player, step: "separate"};'),
    ('584: whose permanents, said', ASKING,
     '      ...(awaiting.permanents ? {title: `Separate the permanents', '      ...(false ? {title: `Separate the permanents'),
    ('584: a pile to sacrifice, said', ASKING,
     'title: awaiting.permanents ? "Choose a pile to sacrifice" : `Choose a pile', 'title: `Choose a pile'),
    ('584: the pile chosen by that player', ASKING,
     'player: awaiting.chooser ?? awaiting.controller, step: "pick", pile};', 'player: awaiting.controller, step: "pick", pile};'),
    ('584: the pile chosen sacrificed', ASKING,
     '      for (const id of piles[index]) if (state.objects[id]?.zone === "battlefield" && controllerOf(state, id) === awaiting.chooser) sacrificeOne(state, id, events);\n', ''),
    ('584: only what is still theirs sacrificed', ASKING,
     'state.objects[id]?.zone === "battlefield" && controllerOf(state, id) === awaiting.chooser) sacrificeOne(', 'true) sacrificeOne('),
    ('584: that player gone, nothing to do', ASKING,
     '    if (awaiting.permanents) return [];\n', ''),

    # ---- ROB-594: a total mana value budget (script/effects/asking.mjs, chooseCard) ----
    ('594: a card over the budget alone not offered', ASKING,
     'const affordable = budget === null ? fitting : fitting.filter((id) => cardManaValue(state, id) <= budget);',
     'const affordable = fitting;'),
    ('594: the budget carried to the question', ASKING,
     '      ...(budget !== null ? {totalManaValue: budget} : {}),\n', ''),
    ('594: the budget said', ASKING,
     '        : awaiting.totalManaValue !== undefined ? `Search your ${ZONE_WORD[awaiting.zone]}: cards with total mana value', '        : false ? `Search your ${ZONE_WORD[awaiting.zone]}: cards with total mana value'),
    ('594: a set over the budget refused', ASKING,
     '    if (awaiting.totalManaValue !== undefined && spent > awaiting.totalManaValue)\n', '    if (false)\n'),
]
