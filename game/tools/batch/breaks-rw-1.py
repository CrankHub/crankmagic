# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Rules wave RW-1 (triggers & combat; Linear ROB-614): ROB-583, 590, 591, 595, 596, 603, 610 and 613, and the seven cards
they loaded (Deeproot Wayfinder, Fighter Class, Lady Octopus, Nissa Resurgent Animist, Akiri Fearless Voyager, Kaldra
Compleat, Runic Armasaur). One break for each engine change -- each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rw-1.py
"""
SUITES = [
    'tests/engine-rules-rw-1.mjs',
    'tests/engine-handoff-load-1128-w2.mjs',
]

INDEX = 'game/engine/cards/index.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
COMBAT = 'game/engine/rules/combat.mjs'
STACK = 'game/engine/rules/stack.mjs'
STATICS = 'game/engine/rules/statics.mjs'
BIND = 'game/engine/script/bind.mjs'
CONDITION = 'game/engine/script/condition.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'

TO_BATTLE = '  const toBattle = condition.battles === true && condition.on === "GameEventPlayerDamaged" && event.kind === "GameEventCardDamaged"\n'
BATTLE_TYPE = '    && state.objects[event.data?.fields?.card?.cardId] !== undefined && characteristicsOf(state, event.data.fields.card.cardId).types.includes("Battle");'
OWED = '  const owed = (state.effects ?? []).filter((e) => e.rule === "must-block" && (e.combat === undefined || e.combat === (state.combatsThisTurn ?? 0)));'
PAIRS = '  const pairs = options.filter((o) => owed.some((e) => (e.affects?.ids ?? []).includes(o.cardId) && (e.blocking ?? []).includes(o.attackerId))\n    && blockTax(state, [o]) === 0).slice(0, PAIRS_MOST);'
MENACE_LIMIT = '      if (hasNow(state, attacker, "Menace") && blockers.length < 2 && (ruleChanged(state, "blocked-by-one-at-most", attacker)\n'
MENACE_SECOND = '        || !options.some((o) => o.attackerId === attacker && !blockers.includes(o.cardId) && (uses.get(o.cardId) ?? 0) < blocksAllowed(state, o.cardId)))) return false;'
NONE_OBEYABLE = '  }\n  if (most === 0) return [];\n  const words = pairs.map('
WHY = '  const why = most === pairs.length\n'
COMPANION = '  const menace = most === pairs.length ? [...new Set(pairs.map((o) => o.attackerId))]'
BLOCKS_OF = '      const blocksOf = (id) => (need.by === "index" ? picked.filter((o) => o.index === id).map((o) => o.cardId) : bySeat.get(id) ?? []);'
NAMED_ON = 'add(need.by === "index" ? choice.options[id].attackerId : id, need.why);'
CLASS_LEVEL = '''      /* At a Class level (Fighter Class's level 2, CR 716.2a; ROB-590's card): had only once the Class is that level. */
      if (!conditionHolds(state, ability.condition, context)) continue;'''
NTH_SET = 'const nthAmong = (n) => Array.isArray(n) && n.length >= 2 && n.every((k) => Number.isInteger(k) && k >= 1);'
UNATTACH_FROM = '  const from = params.targets.map((id) => state.objects[id]?.attachedTo ?? null).filter((id) => id !== null);'
NTH_SCHEMA = '''  if ((ability.condition && typeof ability.condition === "object" && "nthResolution" in ability.condition)
    || (!["triggered", "activated"].includes(ability.kind) && asksNthResolution(ability.effects)))'''
SOURCE_KEPT = '  if (kept) return matchesLastKnown({what: "card", ...selector}, kept, {controller, source: sourceId});'
SOURCE_HERE = '  return state.objects[id] !== undefined && matchesSelector({...selector, what: "card", zone: state.objects[id].zone}, state, id, {controller, source: sourceId});'

BREAKS = [
    # ROB-583: combat damage "to a player or battle" (Deeproot Wayfinder; CR 510.1c, 310.9d).
    ('ROB-583: battles not compiled', INDEX, '      ...(t.battles === true ? {battles: true} : {}),\n', ''),
    ('ROB-583: a battle never watched', TRIGGER, TO_BATTLE, TO_BATTLE.replace('= condition.battles', '= false && condition.battles')),
    ('ROB-583: any permanent taken for a battle', TRIGGER, BATTLE_TYPE, '    && true;'),
    ('ROB-583: a gone card asked about', TRIGGER, BATTLE_TYPE, '    && characteristicsOf(state, event.data.fields.card.cardId).types.includes("Battle");'),
    ('ROB-583: the battle event turned away', TRIGGER, '  if (event.kind !== condition.on && !toPermanent && !toBattle && !copied) return [];',
     '  if (event.kind !== condition.on && !toPermanent && !copied) return [];'),
    ('ROB-583: the battle not the card damaged', TRIGGER, '    const damaged = toPermanent || toBattle ? fields.card?.cardId : undefined;',
     '    const damaged = toPermanent ? fields.card?.cardId : undefined;'),
    ("ROB-583: about the battle's controller, not its protector", TRIGGER, '    const to = toBattle ? battleProtector(state, damaged) : toPermanent',
     '    const to = toPermanent || toBattle'),
    # ROB-590: a target creature that must block "it" this combat (Fighter Class; CR 509.1c).
    ('ROB-590: thisCombat ignored', COMBAT, OWED, OWED.replace('(e.combat === undefined || e.combat === (state.combatsThisTurn ?? 0))', 'true')),
    ('ROB-590: a lasting one dropped', COMBAT, OWED, OWED.replace('e.combat === undefined || ', '')),
    ('ROB-590: any blocker owed', COMBAT, PAIRS, PAIRS.replace('(e.affects?.ids ?? []).includes(o.cardId) && ', '')),
    ('ROB-590: any attacker owed', COMBAT, PAIRS, PAIRS.replace(' && (e.blocking ?? []).includes(o.attackerId)', '')),
    ('ROB-590: a taxed block required', COMBAT, PAIRS, PAIRS.replace('\n    && blockTax(state, [o]) === 0)', ')')),
    ('ROB-590: no cap on the pairs weighed', COMBAT, 'const PAIRS_MOST = 12;', 'const PAIRS_MOST = 13;'),
    ('ROB-590: a blocker owed more blocks than it may make', COMBAT, '    if ([...uses].some(([id, n]) => n > blocksAllowed(state, id))) return false;\n', ''),
    ('ROB-590: blocked by one at most ignored', COMBAT, '      if (blockers.length > 1 && ruleChanged(state, "blocked-by-one-at-most", attacker)) return false;\n', ''),
    ('ROB-590: menace ignored', COMBAT, MENACE_LIMIT, MENACE_LIMIT.replace('hasNow(state, attacker, "Menace")', 'false')),
    ('ROB-590: menace and one at most', COMBAT, MENACE_LIMIT, MENACE_LIMIT.replace('(ruleChanged(state, "blocked-by-one-at-most", attacker)', '(false')),
    ('ROB-590: a second blocker already used', COMBAT, MENACE_SECOND, MENACE_SECOND.replace(' && (uses.get(o.cardId) ?? 0) < blocksAllowed(state, o.cardId)', '')),
    ('ROB-590: none obeyable still said', COMBAT, NONE_OBEYABLE, '  }\n  const words = pairs.map('),
    ('ROB-590: the words swapped', COMBAT, WHY, '  const why = most !== pairs.length\n'),
    ("ROB-590: menace's companion dropped", COMBAT, COMPANION, '  const menace = false ? [...new Set(pairs.map((o) => o.attackerId))]'),
    ('ROB-590: an option read as an attacker', COMBAT, BLOCKS_OF, '      const blocksOf = (id) => bySeat.get(id) ?? [];'),
    ('ROB-590: the refusal named on an index', COMBAT, NAMED_ON, 'add(id, need.why);'),
    ('ROB-590: blocking not bound', BIND, '  if ("blocking" in bound) bound.blocking = objectsOf(bound.blocking, context);\n', ''),
    ('ROB-590: blocking not kept', PERMANENTS, '{blocking: [...(params.blocking ?? [])], ...(params.thisCombat', '{blocking: [], ...(params.thisCombat'),
    ('ROB-590: this combat not recorded', PERMANENTS, '...(params.thisCombat === true ? {combat: state.combatsThisTurn ?? 0} : {})} : {}),',
     '...{}} : {}),'),
    ('ROB-590: a must-block naming nobody allowed', SCHEMA, '  if (name === "effectUntil" && effect.rule === "must-block" && (effect.targets === undefined || effect.blocking === undefined))',
     '  if (false)'),
    ("ROB-590: the Class's level not read by the equip discount", STATICS, CLASS_LEVEL, CLASS_LEVEL.split('\n')[0]),
    ('ROB-590: the equip discount refused a condition', INDEX, '  "equip-costs-less",\n', ''),
    # ROB-591: nthThisTurn over a set (Lady Octopus, Inspired Inventor).
    ('ROB-591: any list a set', INDEX, NTH_SET, 'const nthAmong = (n) => Array.isArray(n);'),
    ('ROB-591: a set refused', INDEX, '      || nthAmong(t.nthThisTurn)) && [undefined, true]', '      || false) && [undefined, true]'),
    ('ROB-591: a set kept as one number', INDEX, '      ...(Number.isInteger(t.nthThisTurn) ? {nthThisTurn: t.nthThisTurn} : {}),', '      ...(t.nthThisTurn !== undefined ? {nthThisTurn: t.nthThisTurn} : {}),'),
    ('ROB-591: the set not compiled', INDEX, '      ...(nthAmong(t.nthThisTurn) ? {nthAmong: [...new Set(t.nthThisTurn)].sort((a, b) => a - b)} : {}),', '      ...{},'),
    ('ROB-591: every draw one of the set', TRIGGER, '    if (Array.isArray(condition.nthAmong) && !condition.nthAmong.includes(fields.drawNumber)) return [];\n', ''),
    # ROB-595: "the second time this ability has resolved this turn" (Nissa, Resurgent Animist).
    ('ROB-595: any resolution the nth', CONDITION, '  if (condition.nthResolution !== undefined && resolvedBefore !== condition.nthResolution - 1) return false;\n', ''),
    ('ROB-595: any nth allowed', CONDITION, '  if ("nthResolution" in condition && !(Number.isInteger(condition.nthResolution) && condition.nthResolution >= 2))',
     '  if (false)'),
    ('ROB-595: not a condition key', CONDITION, '  "nthResolution",\n', ''),
    ('ROB-595: never asked', CONDITION, '''export const asksNthResolution = (effects) => JSON.stringify(effects ?? []).includes('"nthResolution"');''',
     'export const asksNthResolution = (effects) => false;'),
    ('ROB-595: never counted', STACK, '  if (asksNthResolution(script.effects)) return resolutionCounted(state, entry);\n', ''),
    ("ROB-595: an ability's own condition allowed", SCHEMA, NTH_SCHEMA, NTH_SCHEMA.replace('(ability.condition && typeof ability.condition === "object" && "nthResolution" in ability.condition)', 'false')),
    ("ROB-595: a static's effects allowed", SCHEMA, NTH_SCHEMA, NTH_SCHEMA.replace(' && asksNthResolution(ability.effects)', ' && false')),
    # ROB-603: once for each player attacked by equipped creatures (Akiri, Fearless Voyager; CR 508.3e).
    ('ROB-603: each player attacked, equipped or not', TRIGGER, '    const fitting = those ? attacks.filter((a) => those.includes(a.card?.cardId)) : attacks;',
     '    const fitting = attacks;'),
    ('ROB-603: a list unattached as one', PERMANENTS, '  if (Array.isArray(params.targets)) return unattachEach(state, params, context);\n', ''),
    ('ROB-603: nothing remembered', PERMANENTS, '  if (params.remember === "from") context.remembered = from;', '  if (false) context.remembered = from;'),
    ('ROB-603: nothing remembered as attached', PERMANENTS, UNATTACH_FROM, UNATTACH_FROM.replace('.filter((id) => id !== null)', '')),
    # ROB-610: a granted "deals combat damage to a creature" with a source check (Kaldra Compleat; CR 510.2, 603.2).
    ('ROB-610: dealtBy not compiled', INDEX, '      ...(t.to === "creature" && t.who === "self" ? {dealtBy: "self"} : {})}', '      ...{}}'),
    ('ROB-610: dealtBy for anyone', INDEX, '      ...(t.to === "creature" && t.who === "self" ? {dealtBy: "self"} : {})}', '      ...(t.to === "creature" ? {dealtBy: "self"} : {})}'),
    ("ROB-610: another creature's damage", TRIGGER, '    if (condition.dealtBy === "self" && fields.source?.cardId !== sourceId) return [];\n', ''),
    # ROB-613: an "ability activated" trigger filtered by its source (Runic Armasaur; CR 602.2, 605.3a, 113.7a).
    ('ROB-613: source not compiled', INDEX, '    ...(t.source && typeof t.source === "object" ? {source: t.source} : {}),\n', ''),
    ('ROB-613: any source', TRIGGER, '    if (condition.source && !activatedFrom(state, fields, condition.source, sourceId, controller)) return [];\n', ''),
    ('ROB-613: not as it last was', TRIGGER, SOURCE_KEPT, '  if (false) return null;'),
    ('ROB-613: not where it is', TRIGGER, SOURCE_HERE, '  return false;'),
]
