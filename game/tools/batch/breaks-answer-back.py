# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Cancel on the legend rule goes back to the choice that made the copy, only while nothing else has happened since."""
SUITES = ['tests/room-answer-back.mjs']
BREAKS = [
 ('unsafe events kept', 'game/room/answer-back.mjs',
  '(saved && events.every((e) => SAFE.has(e.kind) || created(e)) ? saved : null)', 'saved'),
 ('any token kept', 'game/room/answer-back.mjs',
  '(event.data?.fields?.from?.zoneType ?? null) === null\n', 'true\n'),
 ('copy integrity ignored', 'game/room/answer-back.mjs',
  ' || hashState(saved.before) !== saved.beforeHash', ' || false'),
 ('another seat may go back', 'game/room/answer-back.mjs',
  'if (!saved || saved.player !== seat || state.turn !== saved.turn) return false;', 'if (!saved || state.turn !== saved.turn) return false;'),
 ('copy not saved', 'game/room/room.mjs',
  'answerSaved = answerBackOn && record.answerSaved === true ? JSON.parse(await storage.get(ANSWER_KEY) || "null") : null;',
  'answerSaved = null;'),
 ('a later answer replaces the first', 'game/room/answer-back.mjs',
  'if (kept && kept.player === player && kept.resolvingId === resolvingId && kept.turn === state.turn) return kept;', ''),
 ('no history line', 'game/room/room.mjs',
  '    note(`${seats[seat].name} went back to ${saved.title ?? "their choice"} · the legend rule did not apply`);\n', ''),
 ('kept without the rule', 'game/room/room.mjs',
  'answerSaved = answerBackOn && seats[seat].pilot === "human"', 'answerSaved = seats[seat].pilot === "human"'),
]
