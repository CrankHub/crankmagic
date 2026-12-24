# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""3D on a landscape (ROB-681): a room laid out as before, the land drawn in place of the table, moving only when it
may, built once per rest, your side at its longest with its corner handles on its own corners, every word on a backing
that holds over grass. And the landscape for everyone (ROB-682): the default where nothing is kept, a kept room
honored, a still where the browser draws in software, laid where the page puts it and moved with the camera, and the
switch for the land's motion. tests/board-landscape.mjs catches each.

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
     'if(!s.looping&&!drawn){s.land?.time(landClock(s));s.scene.render();}',
     'if(!drawn){s.land?.time(landClock(s));s.scene.render();}'),
    ('a land built at every step of a drag', 'crankmagic-stage.js',
     's.landRested&&!s.opts.live',
     'true'),
    ("the engine's land drawn where the browser draws in software", 'crankmagic-stage.js',
     "if(!landBroken&&(kept==='engine'||!softwareGL()))return 'engine';",
     "if(!landBroken)return 'engine';"),
    ('a kept room dropped for the landscape', 'crankmagic-stage.js',
     '    if(can(found))return found;\n',
     ''),
    ("the default taken from the list's first room", 'crankmagic-stage.js',
     'const first=list.find(x=>x.id===DEFAULT_BACKGROUND);',
     'const first=list[0];'),
    ('the still left where it lay as the camera moves', 'crankmagic-stage.js',
     "      s.still.style.transform=`matrix3d(${m.join(',')})`;",
     "      if(!s.still.style.transform)s.still.style.transform=`matrix3d(${m.join(',')})`;"),
    ("the still stretched to the stage's width, not set by the plane's", 'crankmagic-stage.js',
     'k=P?w/P.across:0;',
     'k=P?w/P.width:0;'),
    ('the haze left on at the camera a person opens on', 'crankmagic-stage.js',
     's.haze.hidden=!(none>0);',
     's.haze.hidden=false;'),
    ('a table left standing under the still', 'crankmagic-stage.js',
     'if(pic){dropLand(s);if(s.table){s.table.dispose();s.table=null;}s.tableKey=null;}',
     'if(pic){dropLand(s);}'),
    ("the switch for the land's motion ignored", 'crankmagic-stage.js',
     '&&landMotion()&&',
     '&&'),
    ("the switch for the land's motion not kept", 'crankmagic-stage.js',
     "else localStorage.setItem(LAND_MOTION_KEY,'off');",
     ''),
    ("Cancel leaves the land's motion as it was set", 'crankmagic-board.js',
     ', "cm-stage-resolution", "cm-stage-land-motion"];',
     ', "cm-stage-resolution"];'),
    ('a motion switch offered over a still', 'crankmagic-board.js',
     '    if (S.landDraw() !== "engine") return `',
     '    if (false) return `'),
    ("the page behind the still left the room's dark", 'crankmagic-stage.css',
     '.cm-stage-region[data-land][data-land-still]{background:var(--land-grass,var(--land-haze))}',
     ''),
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
