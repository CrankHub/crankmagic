"""ROB-99: shared controls keep readable ink and preserve choice highlights.
Run with GEOMETRY_REQUIRED=1 A11Y_FAIL_FAST=1; the baseline must pass first.

"closed previews mark every played card selected" went with the code it anchored on (ROB-236): since f407c890 (r4 C1:
native card activation) a press on a card opens its menu and selects nothing, so no card on the board is ever marked
selected and there is no closed-preview guard left to break.

"History inherits the dark profile ink on its light panel" went with the profile menu (ROB-724, phase 4): no markup drew it any
more, and its rules are gone with the pages list that hung off Table.
"""
SUITES = ['tests/a11y-board.mjs']
BREAKS = [
    ('the shared header uses light-theme ink on its dark ground', 'crankmagic-stage.css',
     '#matrix-v2 .cm-board .cm-stage-top,#matrix-v2 .cm-board .cm-stage-top .cm-board-ribbon li{color:var(--color-ink)}',
     '#matrix-v2 .cm-board .cm-stage-top,#matrix-v2 .cm-board .cm-stage-top .cm-board-ribbon li{color:#11161f}'),
    ('Camera view buttons inherit unreadable theme ink', 'crankmagic-stage.css',
     '#matrix-v2 .cm-stage-camera .cm-board-views .v-button{height:38px;color:#edf6ef;background:#1c302e}',
     '#matrix-v2 .cm-stage-camera .cm-board-views .v-button{height:38px;background:#1c302e}'),
    ('Camera slider rows collapse around their output', 'crankmagic-stage.css',
     'grid-template-columns:18px 102px minmax(0,1fr) 42px;gap:8px;align-items:center;min-height:30px;',
     'grid-template-columns:18px 102px minmax(0,1fr) 42px;gap:0;align-items:center;height:6px;'),
]
