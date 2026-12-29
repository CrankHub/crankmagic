# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Nothing is drawn over a drawer tab's word (tests/board-tab-words-clear.mjs)."""
SHEET = 'crankmagic-stage.css'
SUITES = ['tests/board-tab-words-clear.mjs']
BREAKS = [
    ("the handle's old arrow is drawn on a phone's tabs again (the flaw)", SHEET,
     "#matrix-v2 .cm-board[data-phone] .cm-drawer-tab::before{content:none}",
     "#matrix-v2 .cm-board[data-phone] .cm-drawer-tab::before{content:\"\"}"),
    ("a desktop tab's background comes in front of its word", SHEET,
     '.cm-drawer-tab::after{content:"";position:absolute;z-index:-1;', '.cm-drawer-tab::after{content:"";position:absolute;z-index:1;'),
]
