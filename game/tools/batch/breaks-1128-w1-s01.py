# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, path W1-S01: one break for each engine change, each caught by the path's suite."""

SUITES = ['tests/engine-card-load-1128-w1-s01.mjs', 'tests/engine-play-from-zones.mjs']

ASKING = 'game/engine/script/effects/asking.mjs'
CONDITION = 'game/engine/script/condition.mjs'
RESOLUTION = 'game/engine/script/resolution.mjs'
REPLACEMENT = 'game/engine/rules/replacement.mjs'
ZONES = 'game/engine/script/effects/zones.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'
STATICS = 'game/engine/rules/statics.mjs'
SCHEMA = 'game/engine/script/schema.mjs'

BREAKS = [
    # Jace, the Mind Sculptor's +2: the library of the player `who` names, not the looker's own.
    ('scry who', ASKING,
     'const [owner] = params.who === undefined ? [context.controller] : playersFor(state, params.who, context.controller);',
     'const [owner] = [context.controller];'),
    # The cards go back into that player's library.
    ('scry owner library', ASKING,
     '  const player = awaiting.owner ?? awaiting.player;\n  const library = state.zones.library[player];',
     '  const player = awaiting.player;\n  const library = state.zones.library[player];'),
    # Another player's library looked at is no scry of the looker's.
    ('scry not scried', ASKING,
     '  if (awaiting.owner === undefined) events.push(scried(state, awaiting, "scry"));',
     '  events.push(scried(state, awaiting, "scry"));'),
    # Ral, Monsoon Mage: the branch sees the coin it flipped.
    ('branch flipsWon', RESOLUTION,
     '        flipsWon: resolving.context.flipsWon,\n',
     ''),
    ('compare flipsWon', CONDITION,
     '      ...(flipsWon !== undefined ? {flipsWon} : {}),\n',
     ''),
    # Ral, Leyline Prodigy entering transformed: his back face's printed loyalty.
    ('printed loyalty', REPLACEMENT,
     'loyalty = printed !== undefined ? printed : state.objects[objectId]?.loyalty;',
     'loyalty = state.objects[objectId]?.loyalty;'),
    ('back face loyalty passed', ZONES,
     ',\n      ...(backUp ? {loyalty: face.loyalty ?? null} : {})})',
     '})'),
    # Ral, Leyline Prodigy's +1: the cost change carries its player and amount, and the cast totals it.
    ('cost change of a player', PERMANENTS,
     '    ...(params.rule === "spells-cost-less" ? {players: [context.controller], amount: Number.isInteger(params.amount) ? params.amount : 1} : {}),\n',
     ''),
    ('resolved cost change totaled', STATICS,
     '    total += effect.amount ?? 1;\n  }\n  for (const ability of object.abilities ?? []) {',
     '  }\n  for (const ability of object.abilities ?? []) {'),
    # Ral, Leyline Prodigy's -8: only the instant and sorcery cards among them.
    ('mayPlay spells selector', ZONES,
     'state.objects[id].zone === params.zone) && fits(id));',
     'state.objects[id].zone === params.zone));'),
    ('schema mayPlay spells accepted', SCHEMA,
     'effect.spells !== undefined && !(effect.spells && typeof effect.spells === "object" && !Array.isArray(effect.spells)))',
     'effect.spells !== undefined)'),
    ('schema mayPlay spells refused', SCHEMA,
     'effect.spells !== undefined && !(effect.spells && typeof effect.spells === "object" && !Array.isArray(effect.spells)))',
     'false)'),
    ('schema mayPlay named selector keys', SCHEMA,
     '  else if (name === "mayPlay" && effect.from === undefined && effect.spells !== undefined) checkSelector(effect.spells, `${path}.spells`, errors, {choice: true});\n',
     ''),
    # Fleeting Reflection: the target that becomes the copy.
    ('becomeCopy from', PERMANENTS,
     ': Array.isArray(params.from) ? params.from : [context.source];',
     ': [context.source];'),
]
