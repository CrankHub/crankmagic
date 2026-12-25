# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-655 (Ancient Vendetta): one break per rule the card needed, each caught by its scenarios in tests/engine-cards.mjs or
# by tests/engine-pilot-picks.mjs.
# "Search target opponent's graveyard, hand, and library": two or more of another player's zones searched as one by the
# ability's controller (CR 701.23; script/schema.mjs, `chooser: "you"` beside `zones`), each card said to be in "their" zone.
# That player is not searching their own library, so Opposition Agent's control of it does not apply (CR 701.23a, 722.1).
# The house pilot takes every card it may from another player's zones, their hand's first.
SUITES = ['tests/engine-cards.mjs', 'tests/engine-pilot-picks.mjs']
SCHEMA = 'game/engine/script/schema.mjs'
ASK = 'game/engine/script/effects/asking.mjs'
PILOT = 'game/engine/pilots/house-pilot.mjs'
BREAKS = [
    ('chooser "you": another player\'s zones searched as one', SCHEMA,
     '(effect.zone === "hand" || theirZones)',
     'effect.zone === "hand"'),
    ('their zones: said to be theirs, not "your"', ASK,
     'label: `${option.label}, in ${theirs(awaiting) ? "their" : "your"} ',
     'label: `${option.label}, in your '),
    ('their zones: no Opposition Agent while another searches them', ASK,
     'const agent = !choosingTheirs && (zone',
     'const agent = (zone'),
    ('the house pilot: every card it may from their zones', PILOT,
     '    if (id.startsWith("chooseCard:") && /^Search that player\'s/.test(title)) {',
     '    if (false) {'),
    ('the house pilot: their hand\'s first', PILOT,
     'const rank = (i) => ["hand", "library", "graveyard"].findIndex(',
     'const rank = (i) => ["graveyard", "hand", "library"].findIndex('),
]
