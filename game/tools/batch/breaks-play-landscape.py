# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""3D on a landscape (ROB-681): the land drawn under the boards, moving only when it may, built once per rest, your
side at its longest with its corner handles on its own corners, every word on a backing that holds over grass. And the
landscape for everyone (ROB-682): the default where nothing is kept, a kept landscape honored (a room kept from before
ROB-705 drawn as Meadow), a still where the browser draws in software, laid where the page puts it and moved with the
camera, and the switch for the land's motion. tests/board-landscape.mjs catches each.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-play-landscape.py
"""
SUITES = ['tests/board-landscape.mjs']
BREAKS = [
    ('the loop never stopped for reduced motion', 'crankmagic-stage.js',
     '&&!calm(s)&&',
     '&&'),
    ('a change of the camera drawn by the layout while the loop runs', 'crankmagic-stage.js',
     'if(!s.looping&&!drawn){s.land?.time(landClock(s));s.scene.render();}',
     'if(!drawn){s.land?.time(landClock(s));s.scene.render();}'),
    ('a land built at every step of a drag', 'crankmagic-stage.js',
     's.landRested&&!s.opts.live',
     'true'),
    ('a browser with no WebGL at all opened on the landscape', 'crankmagic-stage.js',
     'softwareGL();if(noGL)return null;',
     'softwareGL();'),
    ("the engine's land drawn where the browser draws in software", 'crankmagic-stage.js',
     "if(!landBroken&&(kept==='engine'||!softwareGL()))return 'engine';",
     "if(!landBroken)return 'engine';"),
    ('a kept landscape dropped for the default', 'crankmagic-stage.js',
     'return found&&landDraw(found)?found:list.find(x=>x.id===DEFAULT_BACKGROUND);',
     'return list.find(x=>x.id===DEFAULT_BACKGROUND);'),
    ('a background no longer offered drawn as nothing', 'crankmagic-stage.js',
     'return found&&landDraw(found)?found:list.find(x=>x.id===DEFAULT_BACKGROUND);',
     'return found&&landDraw(found)?found:undefined;'),
    ('the still left where it lay as the camera moves', 'crankmagic-stage.js',
     "      s.still.style.transform=`matrix3d(${m.join(',')})`;",
     "      if(!s.still.style.transform)s.still.style.transform=`matrix3d(${m.join(',')})`;"),
    ("the still stretched to the stage's width, not set by the plane's", 'crankmagic-stage.js',
     'k=P?(w-inset*2)/P.across*(1+open/(streamY-rearY+WOOD[0])):0;',
     'k=P?(w-inset*2)/P.width*(1+open/(streamY-rearY+WOOD[0])):0;'),
    ('the haze left on at the camera a person opens on', 'crankmagic-stage.js',
     's.haze.hidden=!(none>0);',
     's.haze.hidden=false;'),
    ("the switch for the land's motion ignored", 'crankmagic-stage.js',
     '&&landMotion()&&',
     '&&'),
    ("the switch for the land's motion not kept", 'crankmagic-stage.js',
     "else localStorage.setItem(LAND_MOTION_KEY,'off');",
     ''),
    ("Cancel leaves the land's motion as it was set", 'crankmagic-settings-play.js',
     'S.previewLandMotion(v===this.get()?null:v);',
     'S.setLandMotion(v);'),
    ('a motion switch offered over a still', 'crankmagic-settings-play.js',
     "S.landDraw()!=='engine'?{id:'land-motion'",
     "false?{id:'land-motion'"),
    ('the still left unclipped, so the stage can be scrolled', 'crankmagic-stage.css',
     '.cm-stage-ground{position:absolute;inset:0;overflow:hidden;overflow:clip;',
     '.cm-stage-ground{position:absolute;inset:0;'),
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
