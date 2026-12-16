# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c13: one break per rule its cards needed, each caught by their scenarios in tests/engine-cards.mjs, a refusal's
# by that suite's section 4 (or engine-spells-w4d's), and the pass check by engine-pass-stack.
# Hero of the Dunes: a layer static's affects reads a mana value at most (CR 202.3, 202.3e).
# Squelch: "counter target activated ability" -- an activated ability's entry, never a trigger's (CR 113.3b, 701.6b).
# Stomped by the Foot: a kicker cost that is a sacrifice (CR 702.33a, 118.1).
# Dragon's Prey: "this spell costs {2} more to cast if it targets a Dragon" (CR 601.2c, 601.2f).
# Molten Exhale: as though it had flash if its caster beholds a Dragon besides (CR 601.2b, 701.4a).
# Damping Sphere: a land tapped for two or more mana makes {C} instead (CR 614.1a, 106.12); {1} more for each other spell
# that player cast this turn (CR 601.2f).
SUITES = ['tests/engine-cards.mjs', 'tests/engine-spells-w4d.mjs', 'tests/engine-pass-stack.mjs']
L = 'game/engine/rules/layers.mjs'
I = 'game/engine/cards/index.mjs'
A = 'game/engine/rules/actions.mjs'
S = 'game/engine/rules/statics.mjs'
F = 'game/engine/script/filter.mjs'
SC = 'game/engine/script/schema.mjs'
BREAKS = [
    ('hero: a layer static reads a mana value at most', L,
     '    if ((cost ? manaValue(parseManaCost(cost)) : 0) > rule.manaValue.max) return false;\n',
     ''),
    ('hero: manaValue a layer key', L,
     '  "manaValue",\n',
     ''),
    ('hero: manaValue said another way refused', I,
     "problems.push(`${ability.text}: a layer static's affects says manaValue as {max: a number}`);",
     ';'),
    ('squelch: an activated ability, never a trigger', F,
     '    if (selector.abilityKind === "activated" && entry.kind !== "ability") return false;\n',
     ''),
    ('stomped: the kicker sacrifice paid', A,
     '      if (atom.atoms) variants = variants.map((v) => (v.kicked ? {...v, atoms: [...v.atoms, ...atom.atoms]} : v));\n',
     ''),
    ('stomped: a kicker of atoms compiled as atoms', I,
     '...(typeof kicker === "string" ? {cost: kicker} : kicker)',
     'cost: kicker'),
    ('stomped: a kicker of another kind refused', I,
     '          problems.push(`${ability.text}: a kicker cost that is not mana is a sacrifice`);\n',
     ''),
    ('prey: each aim costed', A,
     'const aimsFor = (state, object, spell, context) => ((object.abilities ?? []).some((a) => a.kind === "static" && (a.rule === "this-costs-less" || a.rule === "this-costs-more") && a.targeting)',
     'const aimsFor = (state, object, spell, context) => ((object.abilities ?? []).some((a) => a.kind === "static" && a.rule === "this-costs-less" && a.targeting)'),
    ('prey: it costs more', S,
     '    total += amountOf(state, ability.amount ?? 1, {controller: player, source: cardId}); /* this-costs-more */\n',
     ''),
    ('prey: only for a Dragon', S,
     '    if (ability.targeting && !targetsFit(state, ability.targeting, (targets ?? []).flat(1), {controller: player, source: cardId})) continue;\n',
     ''),
    ('prey: a static rule', S,
     '  "this-costs-more": "rules/actions.mjs",\n',
     ''),
    ('prey: a counted target refused', I,
     '(a.rule === "this-costs-less" || a.rule === "this-costs-more") && a.targeting !== undefined)',
     'a.rule === "this-costs-less" && a.targeting !== undefined)'),
    ('prey: its targeting a selector', SC,
     '    if (ability.rule === "this-costs-more" && ability.targeting !== undefined) checkSelector(ability.targeting, `${path}.targeting`, errors);\n',
     ''),
    ('exhale: offered at an instant\'s time', A,
     '  if (!flashBehold)\n',
     '  if (true)\n'),
    ('exhale: only beholding', A,
     '  if (flashBehold) variants = variants.map((v) => ({...v, atoms: [...v.atoms, flashBehold]}));\n',
     ''),
    ('exhale: what it beholds asked', A,
     ' ?? flashIfBehold(state.objects[action.objectId]));',
     ');'),
    ('exhale: something to do with a Dragon to behold', A,
     '      && !(beholdsFor && beholdChoices(state, player, id, beholdsFor).length >= beholdsFor.count);',
     ';'),
    ('exhale: a static rule', S,
     '  "flash-if-behold": "rules/actions.mjs",\n',
     ''),
    ('exhale: no second behold', I,
     '    problems.push("a spell with flash if it beholds beholds nothing else as it is cast");\n',
     ''),
    ('exhale: says what it beholds', SC,
     '      if (!ability.selector || typeof ability.selector !== "object") errors.push({path: `${path}.selector`, message: "Flash if it beholds says what (`selector`)"});\n',
     ''),
    ('sphere: a land tapped for two makes {C}', A,
     '    ? printed.map((mana) => (Object.values(mana).reduce((sum, n) => sum + n, 0) >= 2 ? {C: 1} : mana)) : printed;',
     '    ? printed : printed;'),
    ('sphere: a land alone', S,
     '  if (!state.objects[source] || !(characteristicsOf(state, source).types ?? []).includes("Land")) return false;\n',
     '  if (!state.objects[source]) return false;\n'),
    ('sphere: a static rule', S,
     '  "land-mana-colorless": "rules/actions.mjs",\n',
     ''),
    ('sphere: that player the caster', S,
     'source: holderId, about: {player}});',
     'source: holderId});'),
]
