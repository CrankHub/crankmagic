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
    # A face-down card: the board draws it with no picture, so the standee has none to take. What can go wrong is the
    # standee's own picture outliving the turn face down, or the back not drawn. (Ignoring the card's is-back class when
    # reading its picture cannot be caught: the board never puts a picture in a card it draws as the back.)
    ('the old picture kept when a standing card turns face down', H,
     '    st.el.replaceChildren();\n',
     ''),
    ('a face-down standee not drawn as the back', H,
     'st.el.classList.toggle("is-back", !st.src);',
     'st.el.classList.toggle("is-back", false);'),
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
    # Under Reduce motion nothing that makes smoke runs (no lunge, no arrival, no dissolve), so smoke's own Reduce-motion
    # guard cannot be caught alone; what is broken here is the dissolve, the one path to smoke that Reduce motion stops.
    ('a dying standee dissolves under Reduce motion', H,
     '    if (opts.reduced) {drop(st); return;}\n    st.life = {kind,',
     '    st.life = {kind,'),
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
    # The stage's own clear on going flat is not broken here: the board's draw clears the standees in Focus first, and
    # breaking that is 'standees drawn in Focus' above.
    ('no travel toward the defender', H,
     'const APPROACH = .42',
     'const APPROACH = 0'),
]
