# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Breaks for ROB-705: the rooms and the table designs removed, only the three landscapes left (Rob, 2026-12-25). Each is a change
the removal made in the stage or the board, undone, and the suite that holds it.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python -u game/tools/batch/breaks.py game/tools/batch/breaks-play-backdrops-removal.py
"""
SUITES = ['tests/board-3d-camera.mjs', 'tests/board-landscape.mjs']
BREAKS = [
    ('a stage that cannot start dressed as a landscape', 'crankmagic-stage.js',
     'const b=backgroundOf(opts.background);return landDraw(b)?b:null;};',
     'return backgroundOf(opts.background);};'),
    ("the plane's corners read from the last frame drawn, stale over a still", 'crankmagic-stage.js',
     'const view=s.camera.getViewMatrix(true).multiply(s.camera.getProjectionMatrix());',
     'const view=s.scene.getTransformMatrix();'),
    ("the menu event of a hold's release opening a card's menu", 'crankmagic-board.js',
     'if (performance.now() - letGoAt < 300) {event.preventDefault(); return;}',
     'if (false) {event.preventDefault(); return;}'),
]
