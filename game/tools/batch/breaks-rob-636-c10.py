# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c10: one break per rule its cards need, each caught by their scenarios in tests/engine-cards.mjs or by the
# suite that pins the rule's grammar.
# Skull Skaab: "whenever a creature you control exploits a nontoken creature" (CR 702.110a, 603.10a) -- any exploit whose
# sacrifice its controller makes, the creature sacrificed as it last existed.
# Zurgo, Thunder's Decree: "during your end step, Warrior tokens you control have 'This token can't be sacrificed'" -- a
# condition on a rule static (CR 611.3a) and duringStep "END_OF_TURN".
# Tocatli Honor Guard: "creatures entering the battlefield don't cause abilities of permanents to trigger" -- `entering`,
# what entered (CR 603.2, 603.10a).
# First Contact: "if this spell is the first spell you've cast this game" -- spellsCastThisGame with no name (CR 601.2i).
# Aether Snap: "remove all counters from all permanents" -- removeCounter by a selector (CR 122.1).
# Inspire Awe: "except ... enchanted creatures" -- a selector's enchanted false (CR 303.4).
# Hoshi Sato, Exolinguist: "the number of creature types among non-Borg creatures you control" -- creatureTypesAmong
# (CR 205.3m, 702.73a).
# Melkotian Adjudicator: "whenever you face a dilemma" -- modes chosen for a spell cast, an ability activated or a trigger
# put on the stack (CR 700.2a, 601.2b, 602.2b, 603.3c).
# Vulcan Mind-Meld: a target player looks at a face-down exile, and may play it (CR 406.3, 609.4b).
SUITES = ['tests/engine-precons-b.mjs', 'tests/engine-history-records.mjs', 'tests/engine-card-load-1128-w2-s03.mjs',
          'tests/engine-counted-amounts.mjs', 'tests/engine-face-down-play.mjs', 'tests/engine-cards.mjs']
I = 'game/engine/cards/index.mjs'
T = 'game/engine/rules/trigger.mjs'
ST = 'game/engine/rules/statics.mjs'
CO = 'game/engine/script/condition.mjs'
AM = 'game/engine/script/amount.mjs'
RS = 'game/engine/script/effects/resources.mjs'
FI = 'game/engine/script/filter.mjs'
SK = 'game/engine/rules/stack.mjs'
AC = 'game/engine/rules/actions.mjs'
BI = 'game/engine/script/bind.mjs'
ZO = 'game/engine/script/effects/zones.mjs'
BREAKS = [
    # Skull Skaab.
    ('skaab: a creature you control exploits -- compiled', I,
     '    : t.who === "any" && t.by === "you" ? {on: "GameEventCardChangeZone", exploits: true, who: "any", by: "you", ...(t.filter ? {filter: t.filter} : {})} : null),',
     '    : null),'),
    ('skaab: the creature sacrificed fits the filter', I,
     'exploits: true, who: "any", by: "you", ...(t.filter ? {filter: t.filter} : {})}',
     'exploits: true, who: "any", by: "you"}'),
    ('skaab: an exploit\'s sacrifice, not any', T,
     'if (condition.exploits && condition.by !== undefined) return fields.sacrificed === true && fields.exploitedBy !== undefined && whoseIs',
     'if (condition.exploits && condition.by !== undefined) return fields.sacrificed === true && whoseIs'),
    ('skaab: a sacrifice of yours, not an opponent\'s', T,
     'fields.exploitedBy !== undefined && whoseIs(condition.by, fields.sacrificer, controller)',
     'fields.exploitedBy !== undefined && true'),
    ('skaab: nontoken, as it last existed', T,
     '      && (!condition.filter || matchesLastKnown(condition.filter, fields.leftBehind ?? {}, {controller, source: sourceId}));',
     ';'),
    # Zurgo, Thunder's Decree.
    ('zurgo: can\'t be sacrificed only while the condition holds', ST,
     '        && conditionHolds(state, ability.condition, {controller: holder.controller, source: holderId})) return true;',
     '        ) return true;'),
    ('zurgo: a rule static may read a condition', I,
     '  "cant-be-sacrificed",\n',
     ''),
    ('zurgo: the end step is a step a condition may name', CO,
     '!["COMBAT_DECLARE_ATTACKERS", "END_OF_TURN"].includes(condition.duringStep)',
     '!["COMBAT_DECLARE_ATTACKERS"].includes(condition.duringStep)'),
    # Tocatli Honor Guard.
    ('tocatli: only what entered the creature it names', T,
     'const enteringFits = (state, a, arrived, gone, context) => a.entering === undefined\n  || (',
     'const enteringFits = (state, a, arrived, gone, context) => true\n  || ('),
    ('tocatli: no triggers of permanents for a creature entering', T,
     'return conditionHolds(state, a.condition, context) && matchesSelector(a.affects ?? {what: "permanent"}, state, id, context) && enteringFits(state, a, arrived, null, context);',
     'return false;'),
    ('tocatli: a land entering still triggers', T,
     'matchesSelector(a.affects ?? {what: "permanent"}, state, id, context) && enteringFits(state, a, arrived, null, context);',
     'matchesSelector(a.affects ?? {what: "permanent"}, state, id, context);'),
    # First Contact.
    ('first contact: every spell counted, with no name', AM,
     'n = value.named === undefined ? Object.values(names).reduce((sum, k) => sum + k, 0) : names[value.named] ?? 0;',
     'n = names[value.named] ?? 0;'),
    ('first contact: a name, when there is one, still a string', AM,
     'if ("spellsCastThisGame" in value && "named" in value && !(typeof value.named === "string" && value.named.length))',
     'if (false)'),
    # Aether Snap.
    ('aether snap: every permanent the selector matches', RS,
     'for (const id of params.selector === undefined ? params.targets ?? [] : selectMatching(state, params.selector, context)) {',
     'for (const id of params.targets ?? []) {'),
    # Inspire Awe.
    ('inspire awe: enchanted false, no Aura attached', FI,
     '    if (selector.enchanted === false && (object.attachments ?? []).some((other) => state.objects[other] && subtypesOf(state, other).includes("Aura"))) return false;\n',
     ''),
    # Hoshi Sato, Exolinguist.
    ('hoshi: creature types counted', AM,
     '      : new Set(among.flatMap((id) => (state.objects[id].zone === "battlefield" ? subtypesOf(state, id) : state.objects[id].subtypes ?? [])).filter(isCreatureType)).size;',
     '      : among.length;'),
    ('hoshi: a changeling is every creature type', AM,
     '      ? CREATURE_TYPES.length\n',
     '      ? 1\n'),
    ('hoshi: its selector held to the grammar', AM,
     '"totalPower", "creatureTypesAmong", "mostAmongOpponents"',
     '"totalPower", "mostAmongOpponents"'),
    # Melkotian Adjudicator.
    ('melkotian: a trigger event the engine declares', 'game/engine/vocabulary.mjs',
     '  "dilemma faced",\n',
     ''),
    ('melkotian: no dilemma without modes chosen', SK,
     '  if (!Array.isArray(modes) || modes.length === 0 || Number.isInteger(entry?.randomMode)) return [];',
     '  if (false) return [];'),
    ('melkotian: a spell cast with modes', AC,
     '    events.push(...dilemmaFaced(state, entry));\n',
     ''),
    ('melkotian: an ability activated with modes', AC,
     '    events.push(...dilemmaFaced(state, entry, ability.modal ? action.modes : undefined));\n',
     ''),
    ('melkotian: a trigger put on the stack with modes', T,
     '  return [...faced, ...[entry, ...alike].flatMap((e) => [...becameTarget(state, e), ...crimeCommitted(state, e)])];',
     '  return [...[entry, ...alike].flatMap((e) => [...becameTarget(state, e), ...crimeCommitted(state, e)])];'),
    ('melkotian: your dilemma, not an opponent\'s', T,
     'return whoseIs(condition.chooser ?? "you", chooser, controller) ? [{player: chooser}] : [];',
     'return [{player: chooser}];'),
    # Vulcan Mind-Meld.
    ('vulcan: a target player looks and may play', BI,
     '  for (const key of ["look", "player"]) if (isRef(bound[key])) {',
     '  for (const key of []) if (isRef(bound[key])) {'),
    ('vulcan: the target player looks, not the caster', ZO,
     ': Number.isInteger(look) && look >= 0 ? [look] : []);',
     ': []);'),
    ('vulcan: a look by a target player compiles', I,
     '(effect.look === true || Number.isInteger(effect.look?.target)) && effect.faceDown === true',
     'effect.look === true && effect.faceDown === true'),
]
