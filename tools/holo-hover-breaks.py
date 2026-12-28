# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py tools/holo-hover-breaks.py
# A hologram shows its card (ROB-752): over bare table alone, steady, and in nobody's way.
SUITES = ['tests/board-holo-hover.mjs']
BOARD, HOLO, CSS = 'crankmagic-board.js', 'crankmagic-holo.js', 'crankmagic-stage.css'
BREAKS = [
    ('the pointer is never asked of the standees', BOARD, 'holoHover(event.target, event.buttons !== 0);', ''),
    ('it is asked over a card too', BOARD, '&& !showing && !own &&', '&& !showing &&'),
    ('a held button shows it', BOARD, 'holoHover(event.target, event.buttons !== 0);', 'holoHover(event.target, false);'),
    ('the fight ends and the card stays', BOARD, '    holoStill();\n', ''),
    ('a redraw in the fight takes it away', BOARD, ' || holoOver !== null || pictureAt(under, null)', ' || pictureAt(under, null)'),
    ('every move draws it again', BOARD, '    if (id === holoOver) return;\n', ''),
    ('off the standee it stays', BOARD, 'if (!asks || pressed || still) peek(null);', 'if (pressed || still) peek(null);'),
    ('the standees take the pointer', CSS, '.cm-holo,.cm-holo-glow,.cm-holo-puff{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;', '.cm-holo,.cm-holo-glow,.cm-holo-puff{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:auto;'),
]
