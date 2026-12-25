# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Rules wave RW-6 (ROB-614): Necromancy (ROB-597) -- "as though it had flash" as the card's own static, a cast at a time a
sorcery couldn't have been cast remembered and the permanent it becomes sacrificed at the beginning of the next cleanup step
(CR 514.3a), and an enchantment that becomes an Aura enchanting the creature it put onto the battlefield (CR 303.4). One break
for each engine change -- each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rw-6.py
"""
SUITES = [
    'tests/engine-rules-rw-6.mjs',
]

STATICS = 'game/engine/rules/statics.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
STACK = 'game/engine/rules/stack.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
SBA = 'game/engine/rules/sba.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'

BREAKS = [
    # ---- (a) as though it had flash ----
    ('597: the flash rule a script may name', STATICS, '  "this-as-though-flash": "rules/statics.mjs",\n', ''),
    ('597: the card\'s own flash read', STATICS,
     '  if ((object.abilities ?? []).some((a) => a.kind === "static" && a.rule === "this-as-though-flash")) return true;\n', ''),
    # ---- (b) a cast when a sorcery couldn't have been, and the sacrifice at the next cleanup step ----
    ('597: the sacrifice rule a script may name', STATICS, '  "cleanup-sacrifice-unless-sorcery-time": "rules/stack.mjs",\n', ''),
    ('597: sorcery time is the caster\'s turn', ACTIONS,
     '    const sorceryTimeCast = player === state.activePlayer && MAIN_PHASES.includes(state.phase) && state.stack.length === 0;\n',
     '    const sorceryTimeCast = MAIN_PHASES.includes(state.phase) && state.stack.length === 0;\n'),
    ('597: sorcery time is a main phase', ACTIONS,
     '    const sorceryTimeCast = player === state.activePlayer && MAIN_PHASES.includes(state.phase) && state.stack.length === 0;\n',
     '    const sorceryTimeCast = player === state.activePlayer && state.stack.length === 0;\n'),
    ('597: sorcery time is an empty stack', ACTIONS,
     '    const sorceryTimeCast = player === state.activePlayer && MAIN_PHASES.includes(state.phase) && state.stack.length === 0;\n',
     '    const sorceryTimeCast = player === state.activePlayer && MAIN_PHASES.includes(state.phase);\n'),
    ('597: remembered on the spell', ACTIONS, '    if (!sorceryTimeCast) entry.cast.notSorceryTime = true;\n', ''),
    ('597: only a cast when a sorcery couldn\'t have been', STACK,
     '    if (to === "battlefield" && entry.cast?.notSorceryTime === true\n', '    if (to === "battlefield"\n'),
    ('597: only a card with the rule', STACK,
     '      && (object.abilities ?? []).some((a) => a.kind === "static" && a.rule === "cleanup-sacrifice-unless-sorcery-time"))\n', ''),
    ('597: at the cleanup step', STACK,
     '      delayedTrigger(state, {at: "cleanup", text: `Sacrifice ${card.name} at the beginning of the next cleanup step.`,\n',
     '      delayedTrigger(state, {at: "end step", text: `Sacrifice ${card.name} at the beginning of the next cleanup step.`,\n'),
    ('597: the cleanup step a moment', TRIGGER,
     '    if (event.kind === "GameEventTurnPhase" && event.data?.fields?.phase === "CLEANUP") moment = "cleanup";\n', ''),
    # ---- (c) an enchantment that becomes an Aura ----
    ('597: an Aura by enchantOnly alone', SBA,
     '      const becameAura = !object.enchant && object.enchantOnly !== undefined;\n', '      const becameAura = false;\n'),
    ('597: attachable as an Aura', SBA, '        || object.enchantOnly !== undefined);\n', ');\n'),
    ('597: attached only to its creature', PERMANENTS,
     '  if (!source.enchant && source.enchantOnly !== undefined && params.enchants !== true && source.enchantOnly !== hostId) return events;\n', ''),
]
