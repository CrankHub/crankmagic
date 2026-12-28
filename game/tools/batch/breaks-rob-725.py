# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Battlefield, Realm and Playmat; Realm the default, once for a device that kept another view; landscapes only (ROB-725).

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-725.py
"""
SUITES = ['tests/crankmagic-coach.mjs', 'tests/board-background-switch.mjs', 'tests/board-flat-views.mjs']
B, S, T = 'crankmagic-board.js', 'crankmagic-stage.js', 'crankmagic-table.js'
BREAKS = [
    ('a device that kept Focus stays in it', B,
     'if (v !== null && v !== "full") localStorage.setItem(VIEW_KEY, "full");', 'if (v === "focus") {localStorage.setItem(VIEW_SWITCHED_KEY, "1"); return v;}'),
    ('Playmat chosen afterward goes back to Realm each time', B,
     'if (!localStorage.getItem(VIEW_SWITCHED_KEY)) {', 'if (true) {'),
    ('Playmat is listed first', B,
     '[["full", "⛶", W.realm], ["focus", "◧", W.playmat]]', '[["focus", "◧", W.playmat], ["full", "⛶", W.realm]]'),
    ('a table design is offered again', S,
     'const appearances = Object.freeze({backgrounds: [...LANDS]});', 'const appearances = Object.freeze({backgrounds: [...LANDS], tables: [{id: "walnut", name: "Walnut"}]});'),
    ('a room video is offered again', S,
     'const appearances = Object.freeze({backgrounds: [...LANDS]});', 'const appearances = Object.freeze({backgrounds: [...LANDS, {id: "lounge", name: "Lounge", src: "assets/environments/lounge.webm"}]});'),
    ('Help names the menu Table again', T,
     '<strong>${W.Field} ▾</strong> is what you do in this game', '<strong>Table ▾</strong> is what you do at this table'),
]
