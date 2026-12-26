# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The wheel's zoom glides (ROB-700): a turn of the wheel ends at the zoom it always gave, through frames in between,
the place under the pointer held at each; fine steps add up and are not eased twice; with Reduce motion on the zoom
lands at once. tests/board-zoom-glide.mjs catches each of these, in Focus and in 3D.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-zoom-glide.py
"""
SUITES = ['tests/board-zoom-glide.mjs']
BREAKS = [
    ('a turn of the wheel landing at once, with no frame between', 'crankmagic-board.js',
     'if (reduced()) {glideEnd(); zoomAt(host, next, event.clientX, event.clientY);}',
     'if (true) {glideEnd(); zoomAt(host, next, event.clientX, event.clientY);}'),
    ('the zoom gliding with Reduce motion on', 'crankmagic-board.js',
     'if (reduced()) {glideEnd(); zoomAt(host, next, event.clientX, event.clientY);}',
     'if (false) {glideEnd(); zoomAt(host, next, event.clientX, event.clientY);}'),
    ('a glide stopping just short of the zoom the turn gave', 'crankmagic-board.js',
     'if (there) z = g.target;',
     'if (there) z = z;'),
    ('fine steps each taken from where the zoom has got to, so they are eased twice and fall short', 'crankmagic-board.js',
     'from = gliding ? gliding.target : camera.zoom;',
     'from = camera.zoom;'),
    ('the place under the pointer let go while the zoom glides', 'crankmagic-board.js',
     'const after = before && CrankStage.pick(x, y);',
     'const after = null;'),
    ('the zoom kept on the device the one it had got to, not the one it was going to', 'crankmagic-board.js',
     'String(Math.round(zoomGlide ? zoomGlide.target : camera.zoom))',
     'String(Math.round(camera.zoom))'),
    ('a glide carrying on after Camera\'s slider set the zoom', 'crankmagic-board.js',
     'g.at !== camera.zoom || !view ||',
     '!view ||'),
    ('a glide running on past its time on a machine that draws slowly', 'crankmagic-board.js',
     'clearTimeout(zoomTimer); zoomTimer = setTimeout(zoomLand, ZOOM_GLIDE_MOST);',
     'clearTimeout(zoomTimer);'),
    ('the glide\'s timer ending it short of the zoom the turn gave', 'crankmagic-board.js',
     'if (!glideOver(g, host)) zoomAt(host, g.target, g.x, g.y);',
     ''),
]
