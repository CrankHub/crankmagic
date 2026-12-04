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
RESTRICTED = 'game/engine/rules/restricted-mana.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'
SBA = 'game/engine/rules/sba.mjs'
FILTER = 'game/engine/script/filter.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'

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
    # ---- mana that can't be spent to cast a nonartifact spell (Hydraulic Helper; CR 106.6) ----
    ('cantSpend: a spell its selector fits', RESTRICTED,
     'const withholds = (state, entry, use) => (entry.cantSpend.spell !== undefined\n',
     'const withholds = (state, entry, use) => (false\n'),
    ('cantSpend: the spell selector compiles', INDEX,
     "(JSON.stringify(effect.cantSpend) === '{\"castFrom\":\"hand\"}' || cantSpendSpell)",
     "(JSON.stringify(effect.cantSpend) === '{\"castFrom\":\"hand\"}')"),
    ('cantSpend: only the spell selector', INDEX,
     'Object.keys(effect.cantSpend).length === 1 && effect.cantSpend.spell',
     'effect.cantSpend.spell'),
    # ---- opponents can't cast noncreature spells this turn (Ranger-Captain of Eos; CR 601.3) ----
    ('cant-cast: the spells a selector fits', PERMANENTS,
     '  if (params.rule === "cant-cast" && params.spells !== undefined) {\n',
     '  if (false) {\n'),
    ('cant-cast: a selector alone', SCHEMA,
     '    if (effect.named !== undefined || effect.allSpells !== undefined || effect.fromAnywhereButHand !== undefined || effect.who === undefined)\n',
     '    if (false)\n'),
    ('cant-cast: the older shapes not asked of it', SCHEMA,
     'if (name === "effectUntil" && effect.spells === undefined && effect.rule === "cant-cast"',
     'if (name === "effectUntil" && effect.rule === "cant-cast"'),
    # ---- control for as long as you control this (Roil Elemental; CR 611.2b) ----
    ('control: a duration you control this', PERMANENTS,
     'export const CONTROL_DURATIONS = Object.freeze(["end-of-turn", "this leaves", "you control this"]);',
     'export const CONTROL_DURATIONS = Object.freeze(["end-of-turn", "this leaves"]);'),
    ('control: never starts without its source', PERMANENTS,
     '  if (params.until === "you control this" && (source === null ||',
     '  if (false && (source === null ||'),
    ('control: the record knows its source', PERMANENTS,
     '...(params.until === "this leaves" || params.until === "you control this" ? {source} : {})',
     '...(params.until === "this leaves" ? {source} : {})'),
    ('control: ends as its source leaves', PERMANENTS,
     '  for (let record; (record = nextRecord(state, (e) => e.until === "you control this" && e.source === departed));) endControlChange(state, record, events);\n',
     ''),
    ('control: ends as its source changes hands', PERMANENTS,
     '    && controllerOf(state, e.source) !== e.sourceController));) endControlChange(state, record, events);',
     '    && false));) endControlChange(state, record, events);'),
    ('control: asked as the game is checked', SBA,
     '  controlWhileControlled(state, events);\n',
     ''),
    # ---- a mana value equal to an amount (Blast Zone; CR 608.2h) ----
    ('mana value: exactly an amount', FILTER,
     '  if (rule.exactly !== null && typeof rule.exactly === "object") return value === amountOf(state, rule.exactly, context);\n',
     ''),
    ('mana value: exactly an amount, checked', FILTER,
     '  if (exactly !== null && typeof exactly === "object" && amountProblems(exactly).length) throw',
     '  if (false) throw'),
    # ---- a spell that targets only Zada, copied for each other creature it could target (Zada, Hedron Grinder; CR 707.10) ----
    ('Zada: the trigger keeps targetsOnly', INDEX,
     '    ...(t.targetsOnly ? {targetsOnly: t.targetsOnly} : {}),\n',
     ''),
    ('Zada: every target is its source', TRIGGER,
     '      && (!one.targetsOnly || (aimed().length > 0 && aimed().every((t) => aimedAt(t, one.targetsOnly))));',
     '      && true;'),
    ('Zada: a copy for each it could target', ASKING,
     '    if (params.eachCould && typeof params.eachCould === "object") {\n',
     '    if (false) {\n'),
    ('Zada: only those the spell could target', ASKING,
     '          && aimed.every(({index}) => (retargetOptions(state, {stackId: original.stackId, index})?.others ?? []).some((c) => c.kind === "object" && c.id === id)));',
     '          );'),
    ('Zada: each copy aimed at its creature', ASKING,
     '          for (const {index} of aimed) copy.targets[index] = {kind: "object", id};\n',
     ''),
]
