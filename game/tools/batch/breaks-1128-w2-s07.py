# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Card load 2026-11-28, path W2-S07 (graveyard & recursion; combat & equipment): "up to three target cards from their
graveyard" after "target player" (Gaea's Blessing; CR 115.1), beam me up (Federation Resupply) tapped for and exiled, the
scenarios' `return` cost, swampwalk and mountainwalk (CR 702.14), the census's list of tokens (Triplicate Titan), a present
condition about "that player" (Dance of the Dead), and reconfigure (CR 702.151; Lion Sash) with its `unattach` (CR 701.3d)
and the creature subtypes it loses. One break for each engine change -- each guard, each branch -- and the suite that
catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-1128-w2-s07.py
"""
SUITES = [
    'tests/engine-load-1128-w2s07.mjs',
    'tests/engine-vocabulary.mjs',
]

INDEX = 'game/engine/cards/index.mjs'
SCENARIO = 'game/engine/cards/scenario.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
LAYERS = 'game/engine/rules/layers.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
BIND = 'game/engine/script/bind.mjs'
CONDITION = 'game/engine/script/condition.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'
EFFECTS = 'game/engine/script/effects/index.mjs'
COMBAT = 'game/engine/keywords/combat.mjs'
VOCABULARY = 'game/engine/vocabulary.mjs'
CENSUS = 'game/tools/interaction-census.mjs'

REMOVE_TYPES = '  if (change.removeTypes) current.types = current.types.filter((type) => !change.removeTypes.includes(type));\n'
CORRESPONDING = ('  if (change.correspondingSubtypes === true) {\n'
                 '    const has = (type) => current.types.includes(type);\n'
                 '    current.subtypes = current.subtypes.filter((subtype) => !((isLandType(subtype) && !has("Land")) || (isPlaneswalkerType(subtype) && !has("Planeswalker"))\n'
                 '      || (isEnchantmentType(subtype) && !has("Enchantment")) || (isCreatureType(subtype) && !has("Creature") && !has("Kindred"))));\n'
                 '    if (!has("Creature") && !has("Kindred")) current.everyCreatureType = false;\n'
                 '  }\n')
CORRESPONDING_COMMENT = ('  /* "It loses all other ... card types" (Darksteel Mutation; wave 4c, k2): an object has only the subtypes of the card types it\n'
                         '     has (CR 205.3d) -- a land\'s, a planeswalker\'s or an enchantment\'s subtypes go with that type (a Dryad Arbor\'s Forest, an\n'
                         '     animated Gideon\'s Gideon), a creature\'s go once it is no creature (and no kindred); any other kept, an Equipment\'s among\n'
                         '     them (the card\'s ruling). `correspondingSubtypes`, after the types are set. */\n')

BREAKS = [
    # ---- Gaea's Blessing: counted cards of the targeted player's graveyard (CR 115.1) ----
    ('gaea: the schema takes a counted target after a player', SCHEMA,
     'ownedByControllerOf < index && (count === undefined || ofPlayer)',
     'ownedByControllerOf < index && (count === undefined)'),
    ('gaea: the schema takes a player as the related target', SCHEMA,
     '&& (ofPlayer || (related?.what ?? "permanent") === "permanent")',
     '&& ((related?.what ?? "permanent") === "permanent")'),
    ('gaea: that player\'s own cards', BIND,
     '  if (first && !Array.isArray(first) && first.kind === "player") return candidate?.kind === "object" && state.objects[candidate.id]?.owner === first.id;\n',
     ''),
    ('gaea: counted picks kept as it resolves', BIND,
     '  if (Array.isArray(candidate)) return true;\n',
     ''),
    # ---- beam me up (Federation Resupply) ----
    ('beam me up: the way says it exiles', ACTIONS,
     '      ...(ability.graveyardToExile === true ? {graveyardToExile: true} : {}),\n',
     ''),
    ('beam me up: exiled as it leaves the stack', ACTIONS,
     ' || during?.graveyardToExile || way?.graveyardToExile) entry.graveyardToExile = true;',
     ' || during?.graveyardToExile) entry.graveyardToExile = true;'),
    ('beam me up: tapped for, as sneak is', ACTIONS,
     'const tappedWay = (w) => w.sneak === true || w.graveyardToExile === true || w.disguise === true || w.tapped === true;',
     'const tappedWay = (w) => w.sneak === true || w.disguise === true || w.tapped === true;'),
    ('beam me up: the compiler takes a return-to-hand alternative cost', INDEX,
     '        if (!(atom?.atom === "returnToHand" && atom.selector && typeof atom.selector === "object"))',
     '        if (true)'),
    ('scenarios: which creature a return cost returns', SCENARIO,
     '"returnToHand", "return"]) if',
     '"returnToHand"]) if'),
    # ---- swampwalk and mountainwalk (CR 702.14) ----
    ('landwalk: swampwalk\'s Swamp', COMBAT, ', Swampwalk: "Swamp"', ''),
    ('landwalk: mountainwalk\'s Mountain', COMBAT, ', Mountainwalk: "Mountain"', ''),
    ('landwalk: evasion keywords', COMBAT, '    "Swampwalk", "Mountainwalk",\n', ''),
    ('landwalk: the vocabulary', VOCABULARY, '  "swampwalk", "mountainwalk",\n', ''),
    # ---- the census's list of tokens (Triplicate Titan) ----
    ('census: a with clause ends at the next token', CENSUS, r'|, (?:a|an) (?:\d+|X|\*)\/', ''),
    # ---- Dance of the Dead: "that player" in a present condition ----
    ('dance: the present condition knows whom the trigger is about', CONDITION,
     'if (!matchesSelector(condition.present, state, id, {controller, source, ...(about ? {about} : {}), ...(lastKnown ? {lastKnown} : {})})) continue;',
     'if (!matchesSelector(condition.present, state, id, {controller, source, ...(lastKnown ? {lastKnown} : {})})) continue;'),
    # ---- reconfigure (Lion Sash; CR 702.151) ----
    ('reconfigure: unattach attached to nothing does nothing', PERMANENTS,
     '  if (!source || source.zone !== "battlefield" || source.attachedTo === null || source.attachedTo === undefined) return [];\n',
     '  if (!source || source.zone !== "battlefield") return [];\n'),
    ('reconfigure: unattach off the host\'s attachments', PERMANENTS,
     '  if (host) host.attachments = (host.attachments ?? []).filter((id) => id !== sourceId);\n  source.attachedTo = null;\n  /* Off what',
     '  source.attachedTo = null;\n  /* Off what'),
    ('reconfigure: unattach takes it off', PERMANENTS,
     '  source.attachedTo = null;\n  /* Off what (`from`)',
     '  /* Off what (`from`)'),
    ('reconfigure: unattach is an effect', EFFECTS,
     '  /* Card load 1128 W2-S07: reconfigure\'s "unattach this permanent" (Lion Sash; CR 702.151a, 701.3d). */\n  unattach,\n',
     ''),
    ('reconfigure: unattach is a primitive', VOCABULARY, '"attach", "unattach", "gainControl"', '"attach", "gainControl"'),
    ('reconfigure: the subtypes go after the type', LAYERS,
     REMOVE_TYPES + CORRESPONDING_COMMENT + CORRESPONDING,
     CORRESPONDING_COMMENT + CORRESPONDING + REMOVE_TYPES),
    ('reconfigure: the compiler takes correspondingSubtypes beside removing Creature', INDEX,
     '      && !(ability.apply.correspondingSubtypes === true && ability.layer === 4 && ability.apply.setTypes === undefined && (ability.apply.removeTypes ?? []).includes("Creature"))\n',
     ''),
]
