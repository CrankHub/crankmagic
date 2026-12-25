# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""A press that ends the turn shows before the AI seats play on (ROB-692): a slice stops as an AI seat's turn begins, leaving
or ending mid-slice waits for the AI seats, and the board plays motion and callouts for each slice's view.
tests/room-slices.mjs and tests/board-callouts.mjs catch each. From the repository root, nothing else editing the worktree:

    python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-turn-shown.py
"""
SUITES = ['tests/room-slices.mjs', 'tests/board-callouts.mjs']
BREAKS = [
    ("an AI seat's turn beginning stops no slice", 'game/room/room.mjs',
     'if (steps >= slice || (slice !== Infinity && steps > 0 && aiTurnBegan())) {continuing',
     'if (steps >= slice) {continuing'),
    ('a room given no slice stopped all the same', 'game/room/room.mjs',
     '(slice !== Infinity && steps > 0 && aiTurnBegan())',
     '(steps > 0 && aiTurnBegan())'),
    ('leaving mid-slice refused at once', 'cloud/game-room.mjs',
     'export const LEAVE_WAITS = 4;',
     'export const LEAVE_WAITS = 0;'),
    ('what the AI seats played while a person was leaving never shown', 'cloud/game-room.mjs',
     '      room = await this.load();\n      if (room) this.broadcast(w);\n',
     '      room = await this.load();\n'),
    ("a slice's view at the same revision taken for the one before", 'crankmagic-board.js',
     'return was.continuing === true && last(next) > last(was);',
     'return false;'),
    ('the same view sent again played again', 'crankmagic-board.js',
     'last(next) > last(was);',
     'last(next) >= last(was);'),
]
