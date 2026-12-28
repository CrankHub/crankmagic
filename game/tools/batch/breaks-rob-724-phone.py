# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The phone board's header: every button clear of the next, and an open menu over the opening hand (ROB-724, staging 2026-12-28).

    GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-724-phone.py
"""
SUITES = ['tests/board-phone-header.mjs']
S = 'crankmagic-stage.css'
BREAKS = [
    ('Send feedback is as wide as the phone draws its symbol', S,
     '.cm-phone-rail .cm-feedback-glyph{width:34px;min-width:34px;height:44px;min-height:44px}', '.cm-phone-rail .cm-feedback-glyph{padding:0 9px!important;width:auto;min-width:34px;height:44px;min-height:44px}'),
    ('Table stands where it did, over the account button', S,
     '>.cm-table-menu{right:calc(7px + var(--phone-camera));width:var(--phone-table)}', '>.cm-table-menu{right:108px;width:var(--phone-table)}'),
    ('an open Table menu lies under the opening hand', S,
     '>:is(.cm-table-menu:has(>#cm-table-menu),.cm-stage-camera:has(>div)){z-index:61}', '>.cm-stage-camera:has(>div){z-index:61}'),
    ('Send feedback is back in the header of a phone narrower than 360', S,
     '.cm-phone-rail .cm-feedback-glyph{display:none}', '.cm-phone-rail .cm-feedback-glyph{}'),
    ('the hand, History and Coach keep 44px at 320, and push the account under Table', S,
     'width:clamp(38px,calc((100vw - 194px)/3),44px)', 'width:44px'),
    ('Table\'s menu runs off the left of a small phone', S,
     'right:min(0px,calc(100vw - 277px - var(--phone-camera)))', 'right:0'),
]
