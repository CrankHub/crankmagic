# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The hologram standees of the 3D board (Linear ROB-369, H0): crankmagic-holo.js, the board's call into it and the
camera into the fight (crankmagic-board.js), and the stage calling it each frame (crankmagic-stage.js).

Run from the repository root, with nothing else editing the worktree:

    python game/tools/batch/breaks.py game/tools/batch/breaks-holo.py
"""
SUITES = ['tests/board-holo.mjs']
H = 'crankmagic-holo.js'
B = 'crankmagic-board.js'
S = 'crankmagic-stage.js'
BREAKS = [
    ('a face-down card shows its art', H,
     'src: img && !el.classList.contains("is-back") ? img.currentSrc || img.src : null,',
     'src: img ? img.currentSrc || img.src : null,'),
    ('standees drawn in Focus', B,
     '{on: !!region && stageEnabled() && p.on,',
     '{on: !!region && p.on,'),
    ('the Holograms switch ignored', B,
     '{on: !!region && stageEnabled() && p.on,',
     '{on: !!region && stageEnabled(),'),
    ('standees travel under Reduce motion', H,
     '      if (opts.reduced) {st.at = st.home; st.move = null; continue;}\n',
     ''),
    ('smoke at Effects 0', H,
     '    if (opts.reduced || !(opts.effects > 0) || !layer) return;',
     '    if (opts.reduced || !layer) return;'),
    ('smoke under Reduce motion', H,
     '    if (opts.reduced || !(opts.effects > 0) || !layer) return;',
     '    if (!(opts.effects > 0) || !layer) return;'),
    ('the glow kept at Effects 0', H,
     'st.glow.hidden = !(opts.effects > 0);',
     'st.glow.hidden = false;'),
    ('the camera moves under Reduce motion', B,
     'const on = stageEnabled() && !reduced() && !!(view?.state?.combat?.attacks || []).length',
     'const on = stageEnabled() && !!(view?.state?.combat?.attacks || []).length'),
    ('the camera never moves into the fight', B,
     '    if (!flat) Object.assign(opts, fightOpts(opts));',
     '    if (false) Object.assign(opts, fightOpts(opts));'),
    ('the camera not folded when the player moves it', B,
     '    fight.k = 0; fight.to = 0; fight.folded = !!(view?.state?.combat?.attacks || []).length;',
     '    fight.to = 1;'),
    ('standees never placed by the stage', S,
     'root.CrankHolo?.place(s.host,g)',
     'void 0'),
    ('standees left behind when the stage goes flat', S,
     'root.CrankHolo?.clear();   /* standees are the 3D view',
     'void 0;   /* standees are the 3D view'),
    ('no travel toward the defender', H,
     'const APPROACH = .42',
     'const APPROACH = 0'),
]
