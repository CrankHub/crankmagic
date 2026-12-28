# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Tapping by hand for a spell being paid for, on a phone, and the bar that casts it (tests/board-swap-by-hand.mjs).

SWAP_WIDTH=390, 320 or 1440 runs the suite at one width; the two "from its card" faults are caught at 1440 only.
"""
BOARD, SHEET = 'crankmagic-board.js', 'crankmagic-stage.css'
SUITES = ['tests/board-swap-by-hand.mjs']
BREAKS = [
    ('a land tapped from the drawer ends the swap (the flaw)', BOARD,
     "if(manaSwap && cardId!==manaSwap.cardId && !options.some(o=>o.act==='activate-mana'))endSwap();",
     "if(manaSwap && cardId!==manaSwap.cardId)endSwap();"),
    ('confirming the tap ends the swap', BOARD,
     "if(view.decision.kind==='priority' && view.decision.options.find(o=>o.index===answer.indices[0])?.act!=='activate-mana')endSwap();",
     "endSwap();"),
    ('another spell does not end the swap', BOARD,
     "if(manaSwap && cardId!==manaSwap.cardId && !options.some(o=>o.act==='activate-mana'))endSwap();", ""),
    ('the land tapped from its menu ends the swap', BOARD,
     "if (d.kind === 'priority' && !['activate-mana','undo-mana'].includes(o.act)) endSwap();", "endSwap();"),
    ('the label is on one line and clipped (the flaw)', SHEET,
     "padding:8px 12px;line-height:1.2;white-space:normal;overflow-wrap:anywhere}",
     "padding:8px 12px;line-height:1.2;white-space:nowrap;overflow:hidden;max-width:120px}"),
    ('the bar lies over the tabs again (the flaw)', SHEET,
     ".cm-mana-swap.is-phone{position:relative;inset:auto;", ".cm-mana-swap.is-phone{position:fixed;inset:auto 8px 8px;"),
    ('the open drawer runs under the bar', SHEET,
     "#matrix-v2 .cm-board[data-phone]:has(.cm-mana-swap.is-phone) .cm-drawer{", "#matrix-v2 .cm-board[data-phone]:has(.cm-none) .cm-drawer{"),
    ("the bar's height is not measured", BOARD, "      fitSwapBar(host);\n", ""),
    ('the X is too small for a finger', SHEET, "grid-row:1;grid-column:3;width:44px;height:44px}", "grid-row:1;grid-column:3}"),
    ('from its card, sent at once, the swap stays', BOARD,
     "if (d.kind === 'priority' && !['activate-mana','undo-mana'].includes(o.act)) endSwap();", ""),
    ('from its card, confirmed, the swap stays', BOARD,
     "if(view.decision.kind==='priority' && view.decision.options.find(o=>o.index===answer.indices[0])?.act!=='activate-mana')endSwap();", ""),
]
