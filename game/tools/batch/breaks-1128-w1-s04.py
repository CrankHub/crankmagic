# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, path W1-S04 (tokens, counters, sacrifice, graveyards): one break for each engine change.

- Eminence (Inalla, Archmage Ritualist; CR 113.6, 903.3): rules/trigger.mjs, a triggered ability marked so works from its
  owner's command zone, and only that ability; cards/index.mjs carries the mark and refuses a malformed one.
- Strive (Twinflame; CR 207.2c, 601.2c, 601.2f): rules/statics.mjs names the rule; cards/index.mjs makes it an additional
  cost and guards it; rules/actions.mjs makes each number of targets beyond the first its own cast and carries it to the
  targets' question; script/bind.mjs counts the target exactly; script/schema.mjs holds the count and the cost.
- A counted target in a triggered ability's mode its controller chooses (Oracle of Tragedy): cards/index.mjs, "choose one".

Run from the repository root, with nothing else editing the worktree:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-1128-w1-s04.py
"""
SUITES = ['tests/engine-load-1128-w1s04.mjs']
TR = 'game/engine/rules/trigger.mjs'
IX = 'game/engine/cards/index.mjs'
AC = 'game/engine/rules/actions.mjs'
BI = 'game/engine/script/bind.mjs'
SC = 'game/engine/script/schema.mjs'
ST = 'game/engine/rules/statics.mjs'
BREAKS = [
    # Eminence
    ('no command-zone object is read for eminence', TR,
     '&& (state.objects[id]?.abilities ?? []).some((a) => a.kind === "triggered" && a.eminence === true));',
     '&& false);'),
    ('a commander\'s other triggered abilities work from the command zone too', TR,
     '          if (zone === "eminence" && ability.eminence !== true) continue;\n', ''),
    ('the compiler drops the eminence mark', IX,
     '...(ability.eminence === true ? {eminence: true} : {})', '...({})'),
    ('a malformed eminence taken', IX,
     'if (ability.eminence !== undefined && (ability.eminence !== true || ability.zone !== undefined)) problems.push(',
     'if (false) problems.push('),
    # Strive: the compiler
    ('strive never made an additional cost', IX,
     'else spell = {...spell, additionalCost: [...(spell.additionalCost ?? []), {atom: "strive", cost: String(strive[0].cost)}]};',
     'else spell = spell;'),
    ('strive taken without its counted target', IX,
     'else if (!spell || spell.modal || (spell.targets ?? []).length !== 1 || spell.targets[0]?.count?.strive !== true)',
     'else if (false)'),
    ('a target counted by strive taken without strive', IX,
     'if ((spell?.targets ?? []).some((t) => t?.count?.strive === true) && !strive.length) problems.push',
     'if (false) problems.push'),
    ('strive with an X cost taken', IX,
     'if (strive.length > 1 || !parsed || !parsed.symbols.length || parsed.variable > 0) problems.push(',
     'if (strive.length > 1) problems.push('),
    # Strive: the cast
    ('one cast only, whatever the targets', AC,
     'variants = variants.flatMap((v) => Array.from({length: MULTIKICK_MOST + 1}, (_, k) => ({...v, mana: v.mana + (atom.cost ?? "").repeat(k), strive: k})));',
     'variants = variants;'),
    ('the targets beyond the first cost nothing', AC,
     'mana: v.mana + (atom.cost ?? "").repeat(k), strive: k', 'mana: v.mana, strive: k'),
    ('the offer\'s aims counted as paid for none', AC,
     '  cast.strive = variant.strive ?? 0;\n', ''),
    ('the offer forgets what strive paid for', AC,
     '        ...(variant.strive ? {strive: variant.strive} : {}),\n', ''),
    ('the targets\' question forgets what strive paid for', AC,
     '  if (action.kind === "cast") context.strive = Number.isInteger(action.strive) ? action.strive : 0;\n', ''),
    ('a target counted by strive is any number', BI,
     '  if (bounds && count.strive === true) return strove > 0 ? {min: strove + 1, max: strove + 1} : {min: Math.min(bounds.min, 1), max: 1};\n', ''),
    # Strive: the schema and the rule
    ('a count by strive with a most taken', SC,
     '|| (k === "strive" && count[k] === true && (count.min ?? 0) === 0 && count.max === undefined))', '|| (k === "strive"))'),
    ('strive without its cost taken', SC,
     'if (ability.rule === "strive" && !isText(ability.cost)) errors.push(', 'if (false) errors.push('),
    ('a count by strive on an activated ability taken', SC,
     '(count?.plusKicked !== undefined || count?.strive !== undefined) && ability.kind !== "spell"', 'count?.plusKicked !== undefined && ability.kind !== "spell"'),
    ('strive is no rule', ST,
     '  "strive": "rules/actions.mjs",\n', ''),
    # A counted target in a chosen mode
    ('a counted target in a chosen mode still refused', IX,
     'if (modal && !modal.random && ((modal.choose ?? 1) !== 1 || modal.upTo) && modal.modes.some(',
     'if (modal && !modal.random && modal.modes.some('),
    ('a counted target in modes chosen one or more taken', IX,
     'if (modal && !modal.random && ((modal.choose ?? 1) !== 1 || modal.upTo) && modal.modes.some(',
     'if (modal && !modal.random && false && modal.modes.some('),
]
