# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Going back a step is offered only while the game is exactly as Next step left it; a backed-out activation holds."""
SUITES = ['tests/room-step-back.mjs']
BREAKS = [
 ('unsafe events kept', 'game/room/step-back.mjs',
  'saved && events.every((e) => SAFE.has(e.kind)) ? saved : saved && null', 'saved'),
 ('copy not saved', 'game/room/room.mjs',
  'stepSaved = stepBackOn && record.stepSaved === true ? JSON.parse(await storage.get(STEP_KEY) || "null") : null;',
  'stepSaved = null;'),
 ('copy integrity ignored', 'game/room/step-back.mjs',
  ' || hashState(saved.before) !== saved.beforeHash', ' || false'),
 ('not held where it went back to', 'game/room/room.mjs',
  '      heldBy = seat;\n      note(`${seats[seat].name} went back to', '      note(`${seats[seat].name} went back to'),
 ('no history line', 'game/room/room.mjs',
  'note(`${seats[seat].name} went back to ${QUIET_STEP[saved.phase] ?? saved.phase}`);', ''),
 ('store refuses a step back', 'game/engine/storage.mjs',
  '"yield", "cancel", "step-back"].includes(t.kind)', '"yield", "cancel"].includes(t.kind)'),
 ('back-out passes', 'game/room/room.mjs',
  'if (backOutHolds) castBy = null;', ''),
 ('kept without the rule', 'game/room/room.mjs',
  'stepSaved = stepBackOn && action.kind === "pass" && seats[seat].pilot', 'stepSaved = action.kind === "pass" && seats[seat].pilot'),
]
