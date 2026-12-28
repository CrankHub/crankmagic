# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The Table view goes (ROB-673; Rob, 2026-12-21: "First, let's get rid of the table view"): Camera's View group is
Focus and 3D, a device that kept Table opens the 3D view (since ROB-725; Focus before), and a board pressed again in the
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
     'const VIEWS = [["full", "⛶", W.realm], ["focus", "◧", W.playmat]];',
     'const VIEWS = [["table", "⊞", "Table"], ["full", "⛶", W.realm], ["focus", "◧", W.playmat]];'),
    # The two breaks of what a kept Table view becomes went with that rule (ROB-725: it opens Realm, once, with Focus): breaks-rob-725.py.
    ('a board pressed again in the Boards module keeping the focus', B,
     'if (el.closest(".cm-board-tile") && focus === seat && !phone() && seat !== view.seat) {focus = view.seat; return draw();}',
     'if (false) {focus = view.seat; return draw();}'),
]
