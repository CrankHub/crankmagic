# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Card load 2026-11-28, path W2-S09 (tokens, counters and sacrifice; combat and equipment): outlast (CR 702.107a; Abzan
Falconer), miracle (CR 702.94a; Entreat the Angels) -- its reveal asked before the trigger goes on the stack, and the cast
for a cost paid rather than the mana cost, X its caster's (`play`'s `instead`) -- and "attach this Aura to a creature you
control" (Breath of Fury; chooseCard's `attach: "self"`). One break for each engine change -- each guard, each branch --
and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-1128-w2-s09.py
"""
SUITES = [
    'tests/engine-card-load-1128-w2-s09.mjs',
    'tests/engine-vocabulary.mjs',
]

INDEX = 'game/engine/cards/index.mjs'
VOCABULARY = 'game/engine/vocabulary.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
TURN = 'game/engine/rules/turn.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
SCHEMA = 'game/engine/script/schema.mjs'

BREAKS = [
    # ---- outlast (Abzan Falconer; CR 702.107a) ----
    ('outlast: a word the compiler knows', VOCABULARY,
     '  "outlast", "miracle",\n',
     '  "miracle",\n'),
    ('outlast: a mana cost, without X', INDEX,
     'parsed.variable > 0) problems.push(`${ability.text}: an outlast cost of mana, without X`);',
     'parsed.variable > 0) {}'),
    ('outlast: X refused', INDEX,
     '    if (!parsed || !parsed.symbols.length || parsed.variable > 0) problems.push(`${ability.text}: an outlast',
     '    if (!parsed || !parsed.symbols.length) problems.push(`${ability.text}: an outlast'),
    ('outlast: only on a creature', INDEX,
     'problems.push(`${ability.text}: outlast on a card that is not a creature`);',
     '{}'),
    ('outlast: as a sorcery', INDEX,
     '    abilities.push({id, kind: "activated", timing: "sorcery", text: ability.text, cost: [...structuredClone(cost), {atom: "{T}"}], targets: [],',
     '    abilities.push({id, kind: "activated", text: ability.text, cost: [...structuredClone(cost), {atom: "{T}"}], targets: [],'),
    ('outlast: {T} in its cost', INDEX,
     'cost: [...structuredClone(cost), {atom: "{T}"}], targets: [],',
     'cost: [...structuredClone(cost)], targets: [],'),
    ('outlast: the keyword kept', INDEX,
     '      keywords.push("Outlast");\n',
     ''),

    # ---- miracle's keyword (Entreat the Angels; CR 702.94a) ----
    ('miracle: a word the compiler knows', VOCABULARY,
     '  "outlast", "miracle",\n',
     '  "outlast",\n'),
    ('miracle: a mana cost', INDEX,
     'problems.push(`${ability.text}: a miracle cost of mana`);',
     '{}'),
    ('miracle: never on a land', INDEX,
     'problems.push(`${ability.text}: miracle on a land, which is never cast`);',
     '{}'),
    ('miracle: a trigger from the hand', INDEX,
     'abilities.push({id, kind: "triggered", zone: "hand", miracle: true, text: ability.text,',
     'abilities.push({id, kind: "triggered", zone: "hand", text: ability.text,'),
    ('miracle: the first card drawn this turn', INDEX,
     'drawn: true, drawer: "you", nthThisTurn: 1, who: "self"},',
     'drawn: true, drawer: "you", who: "self"},'),
    ('miracle: cast for its miracle cost', INDEX,
     'effects: [{effect: "play", from: "targets", targets: "self", instead: parsed ? cost[0].cost : ""}]});',
     'effects: [{effect: "play", from: "targets", targets: "self", payMana: true}]});'),
    ('miracle: the keyword kept', INDEX,
     '      keywords.push("Miracle");\n',
     ''),

    # ---- miracle's trigger and reveal (rules/trigger.mjs, rules/turn.mjs) ----
    ('drawn trigger: the card drawn, in the hand', TRIGGER,
     '    const justDrawn = drew !== undefined && state.objects[drew]?.zone === "hand" ? [drew] : [];',
     '    const justDrawn = [];'),
    ('drawn trigger: its zone watched', TRIGGER,
     'zone === "cast" ? justCast : zone === "drawn" ? justDrawn : zone === "graveyard"',
     'zone === "cast" ? justCast : zone === "drawn" ? [] : zone === "graveyard"'),
    ('drawn trigger: a miracle alone', TRIGGER,
     '          if (zone === "drawn" && ability.miracle !== true) continue;\n',
     ''),
    ('reveal: the trigger waits on it', TRIGGER,
     '            ...(ability.miracle === true ? {reveal: "miracle"} : {}),\n',
     ''),
    ('reveal: asked before the stack', TRIGGER,
     '  if (askReveal(state)) return true;\n',
     ''),
    ('reveal: a card gone from the hand is not asked about', TRIGGER,
     '    if (state.objects[trigger.source.cardId]?.zone !== "hand") {',
     '    if (false) {'),
    ('reveal: its question names the card', TRIGGER,
     '  const name = state.objects[awaiting.cardId]?.card ?? "this card";',
     '  const name = "this card";'),
    ('reveal: one answer, 0 or 1', TRIGGER,
     '  if (!Array.isArray(indices) || indices.length !== 1 || ![0, 1].includes(index)) throw new Error("Invalid selection");\n',
     ''),
    ('reveal: revealed, the trigger goes on', TRIGGER,
     '    delete trigger.reveal;\n',
     '    trigger.reveal = "miracle";\n'),
    ('reveal: shown to the table', TRIGGER,
     '    events.push({kind: "GameEventCardRevealed", data: {turn: state.turn, phase: state.phase, fields: {card: eventCard(state, awaiting.cardId), player: {playerId: awaiting.player}, miracle: true}}});\n',
     ''),
    ('reveal: not revealed, it never triggered', TRIGGER,
     '  } else if (trigger) state.pendingTriggers.splice(state.pendingTriggers.indexOf(trigger), 1);\n',
     '  } else if (trigger) delete trigger.reveal;\n'),
    ('reveal: the question asked', TURN,
     '  if (awaiting.kind === "reveal-miracle") return revealChoice(state, awaiting);\n',
     ''),
    ('reveal: the answer taken', TURN,
     '    const events = resolveReveal(state, awaiting, indices);\n',
     '    const events = [];\n'),
    ('reveal: nothing to cancel, said', TURN,
     '  "reveal-miracle": "The card is drawn either way: reveal it for its miracle, or don\'t reveal it, to go on (CR 702.94a).",\n',
     ''),

    # ---- play's `instead` (effects/asking.mjs) ----
    ('instead: without X, the one cost', ASKING,
     '  if (!parseManaCost(instead).variable) return payableCost(state, player, instead) ? [{...action, cost: instead}] : [];',
     '  if (!parseManaCost(instead).variable) return [{...action, cost: instead}];'),
    ('instead: X no further than the mana', ASKING,
     '    if (!payableCost(state, player, cost)) break;\n',
     '    if (x > 3) break;\n'),
    ('instead: X said on the offer', ASKING,
     '    offers.push({...action, cost, x, label: `${action.label} (X = ${x})`});',
     '    offers.push({...action, cost, x});'),
    ('instead: X on the spell', ASKING,
     '    offers.push({...action, cost, x, label: `${action.label} (X = ${x})`});',
     '    offers.push({...action, cost, label: `${action.label} (X = ${x})`});'),
    ('instead: used', ASKING,
     '        if (instead) return insteadCosts(state, player, action, instead);\n',
     ''),
    ('instead: read from the effect', ASKING,
     '    if (typeof params.instead === "string") terms.instead = params.instead;\n',
     ''),
    ('instead: a mana cost', SCHEMA,
     '  if (name === "play" && effect.instead !== undefined && !(typeof effect.instead === "string" && /^(\\{[^{}]+\\})+$/.test(effect.instead)',
     '  if (name === "play" && effect.instead !== undefined && !(typeof effect.instead === "string"'),
    ('instead: alone', SCHEMA,
     '    && effect.free === undefined && effect.anyMana === undefined && effect.payMana === undefined))',
     '    ))'),

    # ---- chooseCard's attach: "self" (Breath of Fury) ----
    ('attach self: the source', ASKING,
     '      : params.attach === "self" ? context.source ?? undefined : undefined;',
     '      : undefined;'),
    ('attach self: nothing to attach, nobody asked', ASKING,
     '    if (params.attach === "self" && attaching === undefined) return false;\n',
     ''),
    ('attach self: allowed', SCHEMA,
     '    if (!(effect.attach === "self" && effect.to === "stay" && effect.zone === "battlefield")) errors.push(',
     '    if (!(effect.attach === "nothing" && effect.to === "stay" && effect.zone === "battlefield")) errors.push('),
    ('attach self: chosen where it is', SCHEMA,
     '    if (!(effect.attach === "self" && effect.to === "stay" && effect.zone === "battlefield")) errors.push(',
     '    if (!(effect.attach === "self")) errors.push('),
]
