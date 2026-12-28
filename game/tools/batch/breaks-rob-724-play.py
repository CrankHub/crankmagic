# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""One definition of each Play setting, for the app and the table (ROB-724, phase 3).

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-724-play.py
"""
SUITES = ['tests/settings-play-rows.mjs', 'tests/board-settings-window.mjs', 'tests/board-table-menu-settings.mjs', 'tests/settings-play-defaults.mjs', 'tests/crankmagic-audio.mjs']
P, W, B = 'crankmagic-settings-play.js', 'crankmagic-settings-window.js', 'crankmagic-board.js'
BREAKS = [
    ('a row the table has and the app has not', P,
     "    pref('holograms','holograms','switch'", "    T()?.live()&&pref('holograms','holograms','switch'"),
    ('the press that brings Settings back lands on what is under it', W,
     'swallow=!!peek;', 'swallow=false;'),
    ('the decision lies over an open Table menu', 'crankmagic-stage.css',
     '.cm-stage-top:has(#cm-table-menu,.cm-stage-camera>div){z-index:61}', '.cm-stage-top:has(#cm-table-menu,.cm-stage-camera>div){z-index:30}'),
    ('Cancel leaves the mat that was tried', P,
     'preview(v){T()?.showMat(v===this.get()?null:v);}', 'preview(v){if(v!==this.get())T()?.showMat(v);}'),
    ('a land is kept as soon as it is tried', B,
     'showBackground(id) {backgroundPreview = id; redraw();},', 'showBackground(id) {backgroundPreview = id; if (id) keep("cm-stage-background", id); redraw();},'),
    ('a setting Restore Play defaults does not know', P,
     "key:'device:cm-stage-background'", "key:'device:cm-stage-backdrop'"),
    ('Restore leaves the choice not saved yet', P,
     '  C.dropSettings?.(r=>C.isPlaySetting(r.key));\n', ''),
    ('a level tried is stored', 'crankmagic-audio.js',
     'else trying[name] = name === "muted" ? !!value : clamp01(value); applyVolumes();}',
     'else {trying[name] = name === "muted" ? !!value : clamp01(value); prefs[name] = trying[name]; writePref(storage, name, prefs[name]);} applyVolumes();}'),
]
