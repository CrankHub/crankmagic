# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The quick Cast under your own pile's card is reached by the mouse (ROB-780): each promise broken once. From the repository root:

    python game/tools/batch/breaks.py game/tools/batch/breaks-cast-in-reach.py
"""
SUITES = ['tests/board-cast-in-reach.mjs']
STAGE = 'crankmagic-stage.css'
BREAKS = [
    ('the pile that cuts its button off', STAGE, ':has(>.cm-card-slot>.cm-undo-drawer):hover{overflow:visible;z-index:12}', ':has(>.cm-card-slot>.cm-undo-drawer):hover{}'),
    ("the button gone over the pile's foot", STAGE, '.cm-stage-slot .cm-board-pile:hover>.cm-card-slot>.cm-undo-drawer{opacity:1;clip-path:inset(0);pointer-events:auto}', '.cm-stage-slot .cm-board-pile:hover>.cm-card-slot>.cm-undo-drawer{}'),
    ("the mat's edge over the button", STAGE, '.cm-stage-slot .cm-board-pile:is(:hover,:focus-within)>.cm-card-slot>.cm-undo-drawer)>.cm-mat-handle{pointer-events:none}', '.cm-stage-slot .cm-board-pile:is(:hover,:focus-within)>.cm-card-slot>.cm-undo-drawer)>.cm-mat-handle{}'),
    ("the mat's edge never dragged", STAGE, '.cm-stage-region:has(.cm-stage-slot .cm-board-pile:is(:hover,:focus-within)>.cm-card-slot>.cm-undo-drawer)>.cm-mat-handle{pointer-events:none}', '.cm-stage-region>.cm-mat-handle{pointer-events:none}'),
    ('the button over the card', STAGE, '.cm-stage-slot .cm-card-slot>.cm-undo-drawer{bottom:auto;top:100%}', '.cm-stage-slot .cm-card-slot>.cm-undo-drawer{bottom:0;top:auto}'),
]
