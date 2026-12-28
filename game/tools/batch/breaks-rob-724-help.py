# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-724, phase 5: the table's help names the menus there are. Prove with
   GEOMETRY_REQUIRED=1 python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-724-help.py"""
SUITES = ['tests/crankmagic-coach.mjs']
T = 'crankmagic-table.js'
BREAKS = [
    ('Help sends you to Tools again', T, 'Settings ⚙ › Audio sets it.', 'Tools › Sound sets it.'),
    ('Help names a tab Settings has not', T, 'in Settings ⚙ › Gameplay.</p>', 'in Settings ⚙ › Sound.</p>'),
    ('Help names a menu the table has not', T, 'Switch in <strong>Camera ▾</strong>.', 'Switch in <strong>View ▾</strong>.'),
]
