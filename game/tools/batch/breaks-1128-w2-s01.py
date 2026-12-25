# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, path W2-S01 (graveyard & recursion; tokens, counters, sacrifice): one break for each engine
change.

- Intimidate (Mikaeus, the Unhallowed, Nim Deathmantle; CR 702.13b): keywords/combat.mjs, who may block, and its family;
  rules/combat.mjs, the blockers record; vocabulary.mjs, the keyword.
- Retrace (Worm Harvest; CR 702.81a): cards/index.mjs compiles the keyword to the card's own cast-self-from with a land card
  discarded, and guards it; rules/actions.mjs asks that cost of a cast through the card's own permission only, and taps for a
  card's own permission at a table that asks (`permittedTaps`, permittedTap -- its guard already the permitted-taps breaks').
- "Exile that card instead of putting it into your graveyard as it resolves" (Feather, the Redeemed; CR 608.2n, 614.1a, 603.7):
  rules/statics.mjs names the rule, script/schema.mjs guards it, rules/stack.mjs exiles the spell, returns it and uses it up.
- A dig of "any number" and its X (Genesis Wave): script/effects/asking.mjs, script/schema.mjs.
- "Instant and sorcery spells ... from among them" (Epic Experiment): script/effects/asking.mjs, play's selector.
- A target counted in a condition's comparison (Meren of Clan Nel Toth): script/condition.mjs.
- A gone card's owner (Nim Deathmantle): script/filter.mjs.

Run from the repository root, with nothing else editing the worktree:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-1128-w2-s01.py
"""
SUITES = ['tests/engine-load-1128-w2s01.mjs']
IX = 'game/engine/cards/index.mjs'
KC = 'game/engine/keywords/combat.mjs'
CB = 'game/engine/rules/combat.mjs'
AC = 'game/engine/rules/actions.mjs'
SK = 'game/engine/rules/stack.mjs'
ST = 'game/engine/rules/statics.mjs'
SC = 'game/engine/script/schema.mjs'
AS = 'game/engine/script/effects/asking.mjs'
CO = 'game/engine/script/condition.mjs'
FI = 'game/engine/script/filter.mjs'
VO = 'game/engine/vocabulary.mjs'
BREAKS = [
    # Intimidate
    ('intimidate never read', KC, '  if (has(state, attackerId, "Intimidate")) {\n', '  if (false) {\n'),
    ('an artifact creature cannot block it', KC,
     'if (!(blocker.types ?? []).includes("Artifact") && !(blocker.colors ?? []).some((c) => colors.includes(c))) return false;',
     'if (!(blocker.colors ?? []).some((c) => colors.includes(c))) return false;'),
    ('a creature sharing a color cannot block it', KC,
     'if (!(blocker.types ?? []).includes("Artifact") && !(blocker.colors ?? []).some((c) => colors.includes(c))) return false;',
     'if (!(blocker.types ?? []).includes("Artifact")) return false;'),
    ('intimidate is no evasion keyword', KC, ' card load 1128 W2-S01): canBlockAttacker, below. */\n    "Intimidate",\n', ' card load 1128 W2-S01): canBlockAttacker, below. */\n'),
    ('the blockers record does not name intimidate', CB,
     '        ...(hasNow(state, attacker, "Intimidate") ? ["Intimidate: needs an artifact creature or one that shares a color"] : []),\n', ''),
    ('intimidate and retrace are no keywords', VO, '  "retrace", "intimidate",\n', ''),
    # Retrace
    ('retrace never compiled', IX, '    if (word === "retrace") {\n', '    if (false) {\n'),
    ('retrace with a cost of its own taken', IX,
     '      if (ability.cost !== undefined) problems.push(`${ability.text}: retrace has no cost of its own',
     '      if (false) problems.push(`${ability.text}: retrace has no cost of its own'),
    ('retrace discards nothing', IX,
     ' zones: ["graveyard"],\n        additionalCost: [{atom: "discard", selector: {types: ["Land"]}}]});', ' zones: ["graveyard"]});'),
    ('the card does not say it has retrace', IX, '      keywords.push("Retrace");\n', ''),
    ('a card\'s own permission is never tapped for', AC, '  if (!ability) return selfCastFrom(state.objects[id], from) !== undefined;\n', ''),
    ('a card\'s own permission read in every zone', AC,
     'a.rule === "cast-self-from" && (a.zones ?? []).includes(from));', 'a.rule === "cast-self-from");'),
    ('retrace\'s cost asked of a cast through another permission', AC,
     '  const selfFrom = permit ? undefined : selfCastFrom(object, from);', '  const selfFrom = selfCastFrom(object, from);'),
    ('retrace\'s cost never asked', AC, 'additionalVariants([...(selfFrom?.additionalCost ?? []), ', 'additionalVariants(['),
    # Feather, the Redeemed
    ('the rule is not declared', ST, '  "exile-as-it-resolves": "rules/stack.mjs",\n', ''),
    ('the schema takes the rule without its spell, or for a turn', SC,
     '  if (name === "effectUntil" && effect.rule === "exile-as-it-resolves" && (', '  if (false && ('),
    ('the spell is never exiled', SK, '    if (feathered) planned = "exile";\n', ''),
    ('a spell that did not resolve is exiled and returned', SK, '    const feathered = feathers.length > 0 && !fizzled;', '    const feathered = feathers.length > 0;'),
    ('the effect is never used up', SK, '    if (feathers.length) state.effects = state.effects.filter((e) => !feathers.includes(e));\n', ''),
    ('the exiled spell never returns', SK, '    if (feathered)\n      delayedTrigger(state, {at: "end step", text: `Return ', '    if (false)\n      delayedTrigger(state, {at: "end step", text: `Return '),
    # Genesis Wave, Epic Experiment
    ('a dig of any number takes one', AS,
     '    const take = params.take === "any" ? offered.length : Math.min(params.take ?? 1, offered.length);', '    const take = Math.min(params.take ?? 1, offered.length);'),
    ('a dig\'s selector without its X', AS, ', source: context.source ?? null, ...(context.x !== undefined ? {x: context.x} : {})})) : looked;',
     ', source: context.source ?? null})) : looked;'),
    ('the schema takes any take', SC, '  if (name === "dig" && typeof effect.take === "string" && !(', '  if (false && !('),
    ('play casts any card among them', AS,
     '        && (params.selector === undefined || compileSelector({...params.selector, what: "card", zone: state.objects[id].zone})(state, id, context)));',
     ');'),
    # Meren of Clan Nel Toth
    ('a comparison cannot count a target', CO, '      ...(targets !== undefined ? {targets} : {}),\n      ...(cast', '      ...(cast'),
    # Nim Deathmantle
    ('a gone card\'s owner refused', FI, '  "owner",\n  "keywords", "counters", "colors"];', '  "keywords", "counters", "colors"];'),
    ('"your graveyard" is every graveyard', FI, '  if (s.owner === "you" && lki.owner !== context.controller) return false;\n', ''),
    ('"an opponent\'s" is anyone\'s', FI, '  if (s.owner === "opponent" && lki.owner === context.controller) return false;\n', ''),
]
