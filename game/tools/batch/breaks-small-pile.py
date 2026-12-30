# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""A small pile's double click opens its list and never casts (ROB-780): each promise broken once. From the repository root:

    python game/tools/batch/breaks.py game/tools/batch/breaks-small-pile.py
"""
SUITES = ['tests/board-small-pile.mjs']
BOARD, STAGE = 'crankmagic-board.js', 'crankmagic-stage.css'
HIDDEN = '#matrix-v2 .cm-board :is([data-tiny],.cm-stage-mini) .cm-board-pile:is([data-zone=graveyard],[data-zone=exile]) .cm-undo-drawer{display:none}'
BREAKS = [
    ('the quick button over a small pile', STAGE, HIDDEN, ''),
    ("the quick button over a small graveyard", STAGE, HIDDEN, HIDDEN.replace('[data-zone=graveyard],', '')),
    ('no quick button on your own pile either', STAGE, HIDDEN, HIDDEN.replace(':is([data-tiny],.cm-stage-mini) ', '')),
    ("a small pile's count that brings the board forward", BOARD, "if(heap?.querySelector('.cm-bcard[data-card]'))return openPileList(", "if(false)return openPileList("),
    ("the other pile's list from the count", BOARD, "dataset.seat),pileZone(heap.dataset.zone));\n    const seat=", "dataset.seat),heap.dataset.zone==='exile'?'Graveyard':'Exile');\n    const seat="),
]
