# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The accessibility walk on the tabletop's Full screen (2026-10-17): the suite's Full screen section was rewritten for
the tabletop after the rewrite of 2026-10-14 removed the rail it drove (ROB-15). These breaks prove the new checks can
fail, and the tabletop's fixes of the same day too: the profile menu losing its name, the table panel losing its scroll,
the rear seat label losing its plate over the mat art, and the renderer destroyed on leaving Full screen (Pixi 8's
accessibility listeners then reach a null renderer on the next Tab).

Browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-a11y-tabletop.py
"""
SUITES = ['tests/a11y-board.mjs']
BREAKS = [
    # ROB-682: a tilted chip's words are read inside the chip (the suite's wordsContrast), so a tapped card's chip that
    # cannot be read must still fail: only a tapped card's power and toughness made faint.
    ("a tapped card's power and toughness too faint to read", 'crankmagic-stage.css',
     '#matrix-v2 .cm-board [data-card-section]>.cm-bcard.is-tapped{transform:rotate(30deg)}',
     '#matrix-v2 .cm-board [data-card-section]>.cm-bcard.is-tapped{transform:rotate(30deg)}#matrix-v2 .cm-board .cm-bcard.is-tapped .cm-bcard-pt{color:#5a5a58}'),
    # ROB-682: a chip laid back by the 3D view is read inside the chip too, so a land stack's count that cannot be read
    # must still fail: only its ink made faint, on its own dark chip.
    ("a land stack's count too faint to read", 'crankmagic-stage.css',
     'background:rgb(0 0 0 / .65);color:var(--mat-ink);font:700 calc(15px*var(--hud-scale,1))/1.15',
     'background:rgb(0 0 0 / .65);color:#5a5a58;font:700 calc(15px*var(--hud-scale,1))/1.15'),
    # The board has no profile menu of its own since r4 D2 (b3008cb4): its avatar opens the app's Account popover, whose
    # named group is "You", in the page (6b70a600). The suite reads the page as index.html.
    ('the profile menu not a named group', 'index.html',
     '<section class="cm-menu-group" role="group" aria-label="You">',
     '<section class="cm-menu-group">'),
    ('the table panel never scrolls', 'crankmagic-stage.css',
     'color:#edf6ef;overflow:auto}',
     'color:#edf6ef;overflow:hidden}'),
    ('the rear seat label without its plate', 'crankmagic-stage.css',
     'padding:2px 6px;background:#091b1de6;border:0;border-radius:6px;white-space:nowrap}',
     'padding:2px 6px;background:none;border:0;white-space:nowrap}'),
    ('the pile captions without their plate over the art', 'crankmagic-stage.css',
     '.cm-stage-region .cm-mat .cm-board-pile figcaption{background:#091b1de6;padding:2px 4px;border-radius:5px}',
     ''),
    # Babylon has no Pixi accessibility listener bug. Renderer disposal/re-entry is now
    # checked by breaks-play-adoption.py against the live Babylon engine instance list.
]
