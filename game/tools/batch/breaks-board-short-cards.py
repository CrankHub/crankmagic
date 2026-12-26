# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The look of a board after piece B (ROB-674): a battlefield card ends under its type line while piles and the hand
keep the whole card; no zone of yours clips a card; a mark never sits on power and toughness; 3D opens at Tilt 52 and
drops an angle kept before; static words are said, not shown. tests/board-short-cards.mjs catches each of those. Three suites that were there before
catch what was built so the cut card broke nothing: a row of lands that scrolls shows a turned card whole, at rest
and at its end (tests/board-r3-zone-navigation.mjs), Camera's Cards still sizes a board's cards (tests/table-camera-layout.mjs, in Focus since the Table view went), and
a lands row that does not scroll clips no land (tests/table-tabletop.mjs).

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-board-short-cards.py
"""
SUITES = ['tests/board-short-cards.mjs', 'tests/board-r3-zone-navigation.mjs', 'tests/table-camera-layout.mjs', 'tests/table-tabletop.mjs']
BREAKS = [
    ('a battlefield card left whole', 'crankmagic-stage.css',
     '--card-keep:.635;',
     '--card-keep:1;'),
    ('a stack of lands as tall as a whole card', 'crankmagic-stage.css',
     'width:var(--bc);height:calc(var(--bc)*var(--card-tall));isolation:isolate',
     'width:var(--bc);height:calc(var(--bc)*1.4);isolation:isolate'),
    ('the picture centered, so the cut takes the name and the type line too', 'crankmagic-stage.css',
     '.cm-bcard img{object-fit:cover;object-position:50% 0}',
     '.cm-bcard img{object-fit:cover}'),
    ("a row marked as scrolling before its zone had its height, clipping its turned cards", 'crankmagic-board.js',
     '      fitCardRows(host);\n      markScrollingZones(host);',
     '      fitCardRows(host);\n      void 0;'),
    ('a lands row that scrolls with no air for a turned card above its first row', 'crankmagic-board.js',
     "viewport.style.paddingTop=`${4+air}px`;",
     ''),
    ('a lands row that scrolls showing less of the next row than a turned card stands past its own', 'crankmagic-board.js',
     'peek=Math.max(10,Math.round(cellHeight*.16),Math.ceil(air));',
     'peek=Math.max(10,Math.round(cellHeight*.16));'),
    # ROB-673: "Camera's Cards doing nothing to a Table board's cards under the size their marks need" went with the Table view: the rule it
    # broke (.cm-mat[data-fit=table]'s --bc) is deleted, so there is nothing left to break.
    ('a mark left on the power and toughness', 'crankmagic-board.js',
     "    fitCardMarks(host);\n    const free=",
     "    const free="),
    ('a mark drawn over the power and toughness of a card too short to lift it clear', 'crankmagic-stage.css',
     '.cm-bcard>.cm-bcard-pt{z-index:4}',
     '.cm-bcard>.cm-bcard-pt{}'),
    # ROB-697: a mark never leaves its card.
    ('a mark lifted past the top of a card too short for it', 'crankmagic-board.js',
     "marks.style.bottom=`${Math.min(lift(),most)}px`;",
     "marks.style.bottom=`${lift()}px`;"),
    ('the badge of a short card left as tall as on a card with room, so the mark sits on it', 'crankmagic-stage.css',
     '.cm-bcard[data-snug]>.cm-bcard-pt{padding-block:0;line-height:1}',
     '.cm-bcard[data-snug]>.cm-bcard-pt{}'),
    ('3D opening at the old angle', 'crankmagic-board.js',
     'TILT_DEFAULT = 52;',
     'TILT_DEFAULT = 40;'),
    ('an angle kept before the default changed still read', 'crankmagic-board.js',
     'TILT_KEY = "cm-board-tilt-v5"',
     'TILT_KEY = "cm-board-tilt-v4"'),
    ('Reset leaving the old angle kept', 'crankmagic-board.js',
     'for (const k of [TILT_KEY, "cm-board-tilt-v4", "cm-board-tilt-v2"',
     'for (const k of [TILT_KEY, "cm-board-tilt-v2"'),
    ('"Your hand" on the hand\'s tab again', 'crankmagic-board.js',
     '<span class="cm-stage-hand-chevron" aria-hidden="true">${handHidden ? "▴" : "▾"}</span><b>${n}</b></button>',
     'Your hand · ${n}</button>'),
    ("a pile's name shown beside its count again", 'crankmagic-board.js',
     '<figcaption><b>${zone.count}</b></figcaption>',
     '<figcaption>${e(label)} <b>${zone.count}</b></figcaption>'),
    ('"No permanents yet." shown again', 'crankmagic-board.js',
     '<p class="cm-board-empty cm-sr-only">No permanents yet.</p>',
     '<p class="cm-board-empty">No permanents yet.</p>'),
    ('"No cards in hand" shown again', 'crankmagic-board.js',
     '<span class="cm-stage-hand-empty cm-sr-only">',
     '<span class="cm-stage-hand-empty">'),
    ("the battlefield's name no longer said", 'crankmagic-board.js',
     ' role="group" aria-label="Battlefield" data-zone-name="Battlefield"',
     ''),
    ("the lands row's name and count no longer said", 'crankmagic-board.js',
     ' role="group" aria-label="Lands, ${lands.length}" data-zone-name="Lands, ${lands.length}"',
     ''),
    ("the hand's tab no longer saying how many cards", 'crankmagic-board.js',
     '`${e(p.name)}\'s hand`}, ${n} ${n === 1 ? "card" : "cards"}">',
     '`${e(p.name)}\'s hand`}">'),
]
