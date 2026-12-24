# ROB-97: restore either duplicate or put Camera over the life dial.
SUITES = ['tests/table-camera-layout.mjs', 'tests/table-board.mjs']
# ROB-673: the two breaks that put Camera's Cards slider on the Table view's grid a second time ("four-seat Table restores its
# duplicate slider", "two-seat Table restores its duplicate slider") went with the grid: gridSlots, the function they broke, is deleted.
BREAKS = [
    ('Camera covers the life dial', 'crankmagic-stage.css',
     '.cm-board[data-shell="shared"]>.cm-stage-camera{position:fixed;top:68px}',
     '.cm-board[data-shell="shared"]>.cm-stage-camera{position:fixed;top:30%;right:40%}'),
    ('Camera scrolls behind the header', 'crankmagic-stage.css',
     '.cm-board[data-shell="shared"]>.cm-stage-camera{position:fixed;top:68px}',
     '.cm-board[data-shell="shared"]>.cm-stage-camera{position:absolute;top:68px}'),
]
