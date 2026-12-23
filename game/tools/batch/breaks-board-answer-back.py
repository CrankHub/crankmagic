# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The board's Cancel on the legend rule goes back at once, and says where."""
SUITES = ['tests/board-answer-back.mjs']
BREAKS = [
 ('rewind pauses instead', 'crankmagic-board.js',
  "    if(view.decision.kind!=='priority' && view.decision.cancel?.way==='rewind'){cancelQuestion();return;}\n", ''),
 ('no note', 'crankmagic-board.js',
  "    const forRun = forRunNote(d) + rewindNote(d);\n    return `<section class=\"cm-board-decision cm-choice-flow\"",
  "    const forRun = forRunNote(d);\n    return `<section class=\"cm-board-decision cm-choice-flow\""),
 ('note shown without a way back', 'crankmagic-board.js',
  "const rewindNote = d => d.cancel?.way==='rewind' ?", "const rewindNote = d => d.cancel ?"),
]
