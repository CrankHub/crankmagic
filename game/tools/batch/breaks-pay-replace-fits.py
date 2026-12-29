# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The payment's rows fit a phone (tests/board-pay-replace-fits.mjs).

PAY_WIDTH=320 or 390 runs the suite at one width; the faults in the 360px block are caught at 320 only.
"""
SHEET = 'crankmagic-stage.css'
SUITES = ['tests/board-pay-replace-fits.mjs']
MANY = '#matrix-v2 .cm-board .cm-flow-pay .cm-choice-review li:has(>.cm-mana~.cm-mana~.cm-mana)'
BREAKS = [
    ('the narrowest phones get no rule of their own (the flaw at 320)', SHEET,
     "@media(max-width:360px){\n  #matrix-v2 .cm-board .cm-flow-pay .cm-choice-review li:not(.cm-pay-others)",
     "@media(max-width:1px){\n  #matrix-v2 .cm-board .cm-flow-pay .cm-choice-review li:not(.cm-pay-others)"),
    ('a row of many mana stays on one line (the flaw at 390)', SHEET, MANY + "{flex-wrap:wrap}", MANY + "{flex-wrap:nowrap}"),
]
