# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""3D on a landscape (ROB-681): a room laid out as before, the land drawn in place of the table, moving only when it
may, built once per rest, your side at its longest with its corner handles on its own corners, every word on a backing
that holds over grass, and no landscape where the browser draws in software. tests/board-landscape.mjs catches each.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-play-landscape.py
"""
SUITES = ['tests/board-landscape.mjs']
BREAKS = [
    ("a room laid out at the landscape's height on the screen", 'crankmagic-stage.js',
     'screenY=land?Math.max(h*LAND.screenY,LAND.top+farUp):h*.43;',
     'screenY=Math.max(h*LAND.screenY,LAND.top+farUp);'),
    ('the table left standing under the land', 'crankmagic-stage.js',
     '    if(s.table){s.table.dispose();s.table=null;}\n    s.tableKey=null;\n    if(!root.CrankLand){',
     '    if(!root.CrankLand){'),
    ('the loop never stopped for reduced motion', 'crankmagic-stage.js',
     '&&!calm(s)&&',
     '&&'),
    ('a change of the camera drawn by the layout while the loop runs', 'crankmagic-stage.js',
     'if(!s.looping){s.land?.time(landClock(s));s.scene.render();}',
     '{s.land?.time(landClock(s));s.scene.render();}'),
    ('a land built at every step of a drag', 'crankmagic-stage.js',
     's.landRested&&!s.opts.live',
     'true'),
    ('a landscape drawn where the browser draws in software', 'crankmagic-stage.js',
     '    return !softwareGL();\n  }\n  /** The background drawn for a kept or offered id',
     '    return true;\n  }\n  /** The background drawn for a kept or offered id'),
    ("the corner handles on the plane's corners, in open grass", 'crankmagic-board.js',
     'const cornerQuad = () => (stageGeom?.land ? stageGeom.front.quad : stageGeom?.quad);',
     'const cornerQuad = () => stageGeom?.quad;'),
    ("your side at a table's length on a landscape", 'crankmagic-board.js',
     'reachDefault = () => (landDrawn() ? 1 : 0);',
     'reachDefault = () => 0;'),
    ("a room's scrim under the words on a landscape", 'crankmagic-stage.css',
     '--mat-scrim:rgb(0 0 0 / .9);',
     ''),
]
