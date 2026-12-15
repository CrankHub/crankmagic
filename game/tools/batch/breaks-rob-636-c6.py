# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c6: one break per rule the lane's cards need, each caught by their scenarios in tests/engine-cards.mjs.
# Flummoxed Cyclops: "this creature can't block this combat" -- an effect until end of combat ends as the end of combat
# step ends and the combat phase with it (CR 511.3, 500.5a), so a second combat phase that turn has it no more; and the
# card's own trigger, two or more attackers its controller's opponents control (CR 508.1, 603.2).
SUITES = ['tests/engine-cards.mjs']
CYCLOPS = 'game/engine/cards/f/flummoxed-cyclops.json'
T = 'game/engine/rules/turn.mjs'
BREAKS = [
    ('end of combat: the effect ends with the combat phase', T,
     '    state.effects = state.effects.filter((e) => e.until !== "end-of-combat");\n',
     ''),
    ('end of combat: it ends at the end of combat step, not before blockers', T,
     'if (state.phase === "COMBAT_END" && (state.effects ?? []).some((e) => e.until === "end-of-combat"))',
     'if (state.phase === "COMBAT_DECLARE_ATTACKERS" && (state.effects ?? []).some((e) => e.until === "end-of-combat"))'),
    ('cyclops: this combat only, not this turn', CYCLOPS,
     '"until": "end-of-combat"',
     '"until": "end-of-turn"'),
    ('cyclops: two or more attackers, not one', CYCLOPS,
     '"atLeast": 2',
     '"atLeast": 1'),
]
