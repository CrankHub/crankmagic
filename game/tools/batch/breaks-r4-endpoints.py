# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
SUITES = ['tests/board-r4-caption-fit.mjs', 'tests/board-r4-folded-slot.mjs']
BREAKS = [
 ('game HUD caption falls below scaled floor', 'crankmagic-stage.css', '.cm-stage-priority,#matrix-v2 .cm-board .cm-board-turn{font-size:calc(var(--text-hud-caption)*var(--hud-scale,1))', '.cm-stage-priority,#matrix-v2 .cm-board .cm-board-turn{font-size:calc(10px*var(--hud-scale,1))'),
 # ROB-695: this break widened the steps at 1400 wide and up, where the strip's group has had room to spare since the priority text left the header
 # (936px for 345px of steps at 1440, HUD 200%), so nothing could outgrow it and the break was missed. Under 1400 the group is still tight (525px
 # at 1280), and this rule's padding is what fits the enlarged steps in it: the break is on that rule, and the suite reads 1280 at HUD 200%.
 ('enlarged phase strip exceeds its real group', 'crankmagic-stage.css', '#matrix-v2 .cm-board .cm-stage-top .cm-board-ribbon li{padding-left:3px;padding-right:3px}', '#matrix-v2 .cm-board .cm-stage-top .cm-board-ribbon li{padding-left:24px;padding-right:24px}'),
 ('light phone chrome inherits mat-white ink', 'crankmagic-stage.css', '.cm-phone-pill,#matrix-v2 .cm-board[data-phone] .cm-phone-icon{background:var(--color-panel);color:var(--color-ink);', '.cm-phone-pill,#matrix-v2 .cm-board[data-phone] .cm-phone-icon{background:var(--color-panel);color:var(--mat-ink);'),
 ('folded phone decision falls behind its Boards sheet', 'crankmagic-stage.css', '.cm-phone-ask:has(.cm-decision-slot:not([hidden])){position:relative;z-index:32}', '.cm-phone-ask:has(.cm-decision-slot:not([hidden])){position:relative;z-index:0}'),
]
