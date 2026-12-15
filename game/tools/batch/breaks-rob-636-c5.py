# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c5 (Tier C batch 2): one break per rule the lane added, each caught by the cards' scenarios in
# tests/engine-cards.mjs, and one per hand-written sentence that leans on a choice a scenario pins.
# Dire Fleet Ravager: "a third of their life, rounded up" -- an amount's `per` with `rounded: "up"` (CR 107.1a).
# Salt Vampire: "look at target opponent's hand. You may choose a nonland card from it" -- chooseCard's `chooser: "you"`, the
# ability's controller choosing among another player's cards (CR 608.2d).
SUITES = ['tests/engine-cards.mjs']
A = 'game/engine/script/amount.mjs'
K = 'game/engine/script/effects/asking.mjs'
AINOK = 'game/engine/cards/a/ainok-wayfarer.json'
NUNCHAKU = 'game/engine/cards/n/novel-nunchaku.json'
SALT = 'game/engine/cards/s/salt-vampire.json'
BREAKS = [
    ('a third, rounded up (not down)', A,
     'n = value.rounded === "up" ? Math.ceil(n / value.per) : Math.floor(n / value.per);',
     'n = Math.floor(n / value.per);'),
    ('you choose from their hand', K,
     '    else if (params.chooser === "you" && player !== context.controller) Object.assign(awaiting, {searcher: player, player: context.controller});\n',
     ''),
    ('salt vampire: the choice is yours', SALT,
     '          "chooser": "you",\n',
     ''),
    ('ainok: the counter only when no land was taken', AINOK,
     '                "rememberedCount": true,\n                "filter": {\n                  "types": [\n                    "Land"\n                  ]\n                }\n',
     '                "rememberedCount": true\n'),
    ('nunchaku: the equipped creature fights', NUNCHAKU,
     '"from": "equipped",',
     '"from": "self",'),
]
