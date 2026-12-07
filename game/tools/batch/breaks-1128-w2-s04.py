# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, path W2-S04: one break for each engine change, each caught by the path's suite."""

SUITES = ['tests/engine-card-load-1128-w2-s04.mjs']

FILTER = 'game/engine/script/filter.mjs'
ZONES = 'game/engine/script/effects/zones.mjs'
PERMANENTS = 'game/engine/script/effects/permanents.mjs'
INDEX = 'game/engine/cards/index.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'

BREAKS = [
    # Nether Traitor: a departure's filter may name its owner.
    ('lki owner key', FILTER,
     '  "owner",\n  "keywords", "counters", "colors"];',
     '  "keywords", "counters", "colors"];'),
    # ... and "your graveyard" is the owner's: Maya's creature dying is not put into Rob's.
    ('lki owner you', FILTER,
     '  if (s.owner === "you" && lki.owner !== context.controller) return false;\n',
     ''),
    ('lki owner opponent', FILTER,
     '  if (s.owner === "opponent" && lki.owner === context.controller) return false;\n',
     ''),
    # Open the Vaults: an Aura returned with an artifact can't enchant it (CR 303.4f).
    ('moveZoneAll notOnto', ZONES,
     'controller: under, notOnto: arrivedAll});',
     'controller: under});'),
    # Chandra's +2: each opponent gets the emblem, not its controller.
    ('emblem who', PERMANENTS,
     'const players = params.who === undefined ? [context.controller] : playersFor(state, params.who, context.controller);',
     'const players = [context.controller];'),
    # Kaya's emblem: a choice whose alternatives name zones looks in each.
    ('selectMatching zones', FILTER,
     '    ? [...new Set(selector.anyOf.map((one) => one?.zone ?? DEFAULT_ZONE[what]))] : [selector.zone ?? DEFAULT_ZONE[what]];',
     '    ? [selector.zone ?? DEFAULT_ZONE[what]] : [selector.zone ?? DEFAULT_ZONE[what]];'),
    # Mizzix: a counted least mana value.
    ('manaValue min counted', FILTER,
     '  const least = rule.min !== null && typeof rule.min === "object" ? amountOf(state, rule.min, context) : rule.min;',
     '  const least = rule.min;'),
    ('manaValue min checked', FILTER,
     '  if (least !== null && typeof least === "object" && amountProblems(least).length) throw new Error(`A selector\'s manaValue.min: ${amountProblems(least).join("; ")}`);',
     ''),
    # Basri Ket's -2: a delayed trigger keeps "one or more".
    ('delayed when batch', INDEX,
     '        const on = compiled && when.batch === true ? {...compiled, batch: true} : compiled;',
     '        const on = compiled;'),
    ('delayed batch joined', TRIGGER,
     '        if (d.on.batch === true && joined(d, about)) continue;\n',
     ''),
    ('delayed batch opened', TRIGGER,
     '        if (d.on.batch === true) opened(d, about);\n',
     ''),
]
