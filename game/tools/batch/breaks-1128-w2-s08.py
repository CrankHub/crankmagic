# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The card load of 2026-11-28, path W2-S08: one break for each engine change, each caught by the path's suite."""

SUITES = ['tests/engine-card-load-1128-w2-s08.mjs']

FILTER = 'game/engine/script/filter.mjs'
ZONES = 'game/engine/script/effects/zones.mjs'
ACTIONS = 'game/engine/rules/actions.mjs'
INDEX = 'game/engine/cards/index.mjs'

BREAKS = [
    # Terastodon: a destroy's remember keeps who controlled each permanent it put into a graveyard ...
    ('destroy whose kept', ZONES,
     ' destroyedWas.push(before); whose[moved] = before.controller; }',
     ' destroyedWas.push(before); }'),
    # ... and hands it on, for "its controller creates" (rememberedCount's controlledBy).
    ('destroy whose remembered', ZONES,
     'context.movedWas = destroyedWas; context.rememberedControllers = whose; }',
     'context.movedWas = destroyedWas; }'),
    # Semblance Anvil: "exiled" is a word a selector's sharesCardTypeWith may say ...
    ('sharesCardTypeWith exiled allowed', FILTER,
     'shared !== "moved" && shared !== "exiled" && ',
     'shared !== "moved" && '),
    # ... read as the card types of what the source's imprint exiled.
    ('sharesCardTypeWith exiled read', FILTER,
     'const sharedWith = selector.sharesCardTypeWith === "exiled" ? exiledWithSource(state, linkSource(context)).flatMap((card) => typesOf(state, card)) : selector.sharesCardTypeWith;',
     'const sharedWith = selector.sharesCardTypeWith;'),
    # Thunderherd Migration: a behold from the hand alone chooses no permanent ...
    ('behold fromHand no permanents', ACTIONS,
     'const permanents = atom?.fromHand === true ? [] : state.zones.battlefield;',
     'const permanents = state.zones.battlefield;'),
    # ... and is asked as a reveal.
    ('behold fromHand said', ACTIONS,
     'const asked = atom?.fromHand === true ? `reveal',
     'const asked = false ? `reveal'),
    # ... and a fromHand other than true is refused.
    ('behold fromHand checked', INDEX,
     '  if (atom.fromHand !== undefined && atom.fromHand !== true) fits = false;',
     ''),
]
