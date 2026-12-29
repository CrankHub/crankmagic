# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The graveyard's list and what stands by it (ROB-771): each promise broken once. From the repository root:

    python game/tools/batch/breaks.py game/tools/batch/breaks-list-room.py
"""
SUITES = ['tests/board-list-room.mjs']
BOARD, STAGE = 'crankmagic-board.js', 'crankmagic-stage.css'
BREAKS = [
    ('the list over a question with no room beside it', BOARD, 'const share = question && !besides(question).length ?', 'const share = false ?'),
    ('the question under the Stack tab', BOARD, 'end = (tab?.height && tab.top > innerHeight / 2 ? tab.top : innerHeight) - gap;', 'end = innerHeight - gap;'),
    ('no room for the answers on a short phone', BOARD, 'const start = end - gap - top >= q.height + PILE_LEAST.h ? top : gap,', 'const start = top,'),
    ('the question left aside when the list closes', BOARD, 'document.getElementById("cm-pile-list")?.remove(); freeQuestion();', 'document.getElementById("cm-pile-list")?.remove();'),
    ('the card pointed at over the list button', STAGE, '.cm-board-pile:has(>.cm-card-slot:is(:hover,:focus-within))>.cm-pile-open{z-index:12}', '.cm-board-pile:has(>.cm-card-slot:is(:hover,:focus-within))>.cm-pile-open{}'),
    ('the card pointed at over the count', STAGE, ':has(>.cm-card-slot:is(:hover,:focus-within))>figcaption{z-index:11}', ':has(>.cm-card-slot:is(:hover,:focus-within))>figcaption{}'),
    ('a double click under a question that shows the card alone', BOARD, 'd.close(); openPileList(from.seat, from.zone);', 'd.close();'),
    ('a click long after taken for the second of two', BOARD, '!(event.timeStamp - from.at < 500)', '!(event.timeStamp - from.at < 50000)'),
    ('the bar measured as it drops in', BOARD, 'moving.forEach((a) => {a.currentTime = a.effect.getComputedTiming().endTime;});', ''),
]
