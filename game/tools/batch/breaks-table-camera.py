# ROB-97: restore either duplicate or put Camera over the life dial.
SUITES = ['tests/table-camera-layout.mjs', 'tests/table-board.mjs']
# Since 74418ce0 Table has no row bar, and one function (gridSlots) draws it for any number of seats: each break puts
# Camera's own Cards slider on the Table a second time, for the tables of its size alone.
SLIDER = '<label>Cards <input type="range" min="70" max="${CAMERA_MAX}" value="${camera.cards}" data-stage-camera="cards" aria-label="Tabletop card size"></label>'
BREAKS = [
    ('four-seat Table restores its duplicate slider', 'crankmagic-board.js',
     '${active === null ? "" : fan(active)}${slots}</div>`;',
     '${active === null ? "" : fan(active)}${slots}${ps.length > 2 ? `' + SLIDER + '` : ""}</div>`;'),
    ('two-seat Table restores its duplicate slider', 'crankmagic-board.js',
     '${active === null ? "" : fan(active)}${slots}</div>`;',
     '${active === null ? "" : fan(active)}${slots}${ps.length === 2 ? `' + SLIDER + '` : ""}</div>`;'),
    ('Camera covers the life dial', 'crankmagic-stage.css',
     # ROB-695: Camera is a control in the header now and its sliders drop from it. The rule this break changed
     # (.cm-board[data-shell="shared"]>.cm-stage-camera) matches nothing on a desktop, so the break was missed. What the
     # life dial showed is in the turn box at the top left (.cm-stage-caption): the break drops the sliders as a band
     # under the header, across it.
     '#matrix-v2 .cm-board[data-stage=on] .cm-stage-top .cm-stage-camera>div,#matrix-v2 .cm-board[data-stage=on] .cm-stage-top .cm-table-menu>div{top:calc(100% + 6px);bottom:auto}',
     '#matrix-v2 .cm-board[data-stage=on] .cm-stage-top .cm-stage-camera>div{position:fixed;top:var(--hud-top);left:0;right:0;bottom:auto;width:auto;max-width:none}#matrix-v2 .cm-board[data-stage=on] .cm-stage-top .cm-table-menu>div{top:calc(100% + 6px);bottom:auto}'),
    # ROB-695: Camera has no place of its own to scroll from any more. It stays at the top of the window because the
    # whole game is pinned to the window (AGENTS.md, "The game fits the window; it never scrolls"), so the break unpins
    # the game: the window then scrolls it, and Camera with it, off the top.
    ('Camera scrolls behind the header', 'crankmagic.css',
     '.cm-board{position:fixed;inset:0;z-index:50;',
     '.cm-board{position:absolute;inset:0;z-index:50;'),
]
