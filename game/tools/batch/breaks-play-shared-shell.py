# ROB-99: each regression must be caught by the real browser shell walk.
SUITES = ['tests/table-shared-shell.mjs']
BREAKS = [
    # Since 74418ce0 Focus and Full screen are one view (stageView): one header, with Camera in it. (Table was the third until ROB-673, and
    # this break took the header from Table; it takes it from Focus now.)
    ('Focus loses the shared header', 'crankmagic-board.js',
     'return `${boardHeader()}\n      <div class="cm-full-mine cm-stage-region"',
     'return `${mode === "focus" ? "" : boardHeader()}\n      <div class="cm-full-mine cm-stage-region"'),
    ('Focus loses Camera', 'crankmagic-board.js',
     '${cameraMenu()}${stageProfile(me)}', '${mode === "focus" ? "" : cameraMenu()}${stageProfile(me)}'),
    ('Tilt leaks outside Full', 'crankmagic-board.js',
     '${stageEnabled() ? cameraRow("◢"', '${true ? cameraRow("◢"'),
    ('closed drawers lose focus isolation on redraw', 'crankmagic-board.js',
     '!!fan || (el.matches(".cm-stage-rail, .cm-stage-side") && !el.classList.contains("is-open"))', '!!fan'),
    ('drawer width is forgotten', 'crankmagic-board.js',
     '    keep(PANELW_KEY, w);\n', ''),
    # ROB-724: the pages are in the account menu now, which the app places in the window; what hangs from the header still is
    # Settings, History and the two menus. The break leaves the board's avatar without its pages.
    ('the account menu at the table has no pages', 'crankmagic-board.js',
     'accountMenu.querySelector("#cm-account-out").before(pages);', ''),
    # ROB-695: the break below was missed because the suite stopped fanning the hand when Focus lost its "Show hand" button.
    # Space still fans it, and the suite does that again, over an open History.
    ('Escape closes the background before the hand', 'crankmagic-board.js',
     '    if (event.key === "Escape" && showing) {', '    if (false) {'),
    # ROB-700: the rim of the Stack tab a pixel past the board's right edge again, so the board can be scrolled sideways by it.
    ('the Stack tab\'s rim past the board\'s edge, a pixel the board scrolls sideways by', 'crankmagic-stage.css',
     '>.cm-stage-right::before{right:max(-1px,calc(0px - var(--play-inspector,0px) - var(--stage-side-offset,0px)))}',
     '>.cm-stage-right::before{right:-1px}'),
]
