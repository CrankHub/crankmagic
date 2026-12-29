# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The payment's rows fit a phone (tests/board-pay-replace-fits.mjs).

PAY_WIDTH=320, 390 or 1440 runs the suite at one width; the faults in the 360px block are caught at 320 only, and
so is the big spell's cost (its case is "ten"). PAY_CASE=<name> runs one case of it.
"""
SHEET = 'crankmagic-stage.css'
SUITES = ['tests/board-pay-replace-fits.mjs']
MANY = '#matrix-v2 .cm-board .cm-flow-pay .cm-choice-review li:has(>.cm-mana~.cm-mana~.cm-mana)'
BREAKS = [
    ('the narrowest phones get no rule of their own (the flaw at 320)', SHEET,
     "@media(max-width:360px){\n  #matrix-v2 .cm-board .cm-flow-pay .cm-choice-review li:not(.cm-pay-others)",
     "@media(max-width:1px){\n  #matrix-v2 .cm-board .cm-flow-pay .cm-choice-review li:not(.cm-pay-others)"),
    ('a row of many mana stays on one line (the flaw at 390)', SHEET, MANY + "{flex-wrap:wrap}", MANY + "{flex-wrap:nowrap}"),
    ('a choice of several lands stays on one line (ROB-768)', SHEET,
     ".cm-flow-option.is-several{flex-wrap:wrap;", ".cm-flow-option.is-several{flex-wrap:nowrap;"),
    ('a land of a choice is not kept in one piece', 'crankmagic-board.js',
     "o.items.length>1?`<span class=\"cm-pay-part\">", "o.items.length>9?`<span class=\"cm-pay-part\">"),
    ('a name breaks at any letter again (Rob\'s screenshot, ROB-768)', SHEET,
     ".cm-flow-option span{overflow-wrap:normal;word-break:normal}", ".cm-flow-option span{overflow-wrap:anywhere}"),
    ('the list is as wide as its widest row again, and scrolls sideways', SHEET,
     ".cm-flow-pay .cm-choice-review{grid-template-columns:minmax(0,1fr)}", ".cm-flow-pay .cm-choice-review{grid-template-columns:auto}"),
    ('choices never go under each other', SHEET,
     "li.cm-pay-others{display:flex;flex-wrap:wrap;", "li.cm-pay-others{display:flex;flex-wrap:nowrap;"),
    ('the cost of a big spell stays on one line', SHEET,
     ".cm-flow-cost{display:flex;flex-wrap:wrap;", ".cm-flow-cost{display:flex;flex-wrap:nowrap;"),
]
