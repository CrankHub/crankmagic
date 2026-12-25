# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The Table view goes (ROB-673; Rob, 2026-12-21: "First, let's get rid of the table view"): Camera's View group is
Focus and 3D, a device that kept Table opens Focus and keeps Focus from then on, and a board pressed again in the
Boards module gives the focus back to your own board without changing the view. tests/board-flat-views.mjs reads each
(its "TWO VIEWS" block and its focusing block); tests/table-tabletop.mjs reads the View group's two buttons and
tests/board-r2-actions-inspection.mjs the kept view.

Browser suites: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-673.py
"""
SUITES = ['tests/board-flat-views.mjs', 'tests/table-tabletop.mjs', 'tests/board-r2-actions-inspection.mjs']
B = 'crankmagic-board.js'
BREAKS = [
    ("the Table button back in Camera's View group", B,
     'const VIEWS = [["focus", "◧", "Focus"], ["full", "⛶", "3D"]];',
     'const VIEWS = [["table", "⊞", "Table"], ["focus", "◧", "Focus"], ["full", "⛶", "3D"]];'),
    ('a device that kept Table opening 3D, its kept view left as it was', B,
     'if (v === "table") {localStorage.setItem(VIEW_KEY, "focus"); return "focus";} return VIEWS.some(',
     'return VIEWS.some('),
    ('a device that kept Table opening Focus but keeping Table', B,
     'if (v === "table") {localStorage.setItem(VIEW_KEY, "focus"); return "focus";} return VIEWS.some(',
     'if (v === "table") {return "focus";} return VIEWS.some('),
    ('a board pressed again in the Boards module keeping the focus', B,
     'if (el.closest(".cm-board-tile") && focus === seat && !phone() && seat !== view.seat) {focus = view.seat; return draw();}',
     'if (false) {focus = view.seat; return draw();}'),
]
