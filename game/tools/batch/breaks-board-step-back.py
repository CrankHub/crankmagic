# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The board offers "Back to <step>" where the room offers it, and a press sends the step back."""
SUITES = ['tests/board-step-back.mjs']
BREAKS = [
 ('not beside the pass', 'crankmagic-board.js',
  'aria-label="Your actions">${stepBackButton("")}${passButton("")}', 'aria-label="Your actions">${passButton("")}'),
 ('not in the attackers pop-up', 'crankmagic-board.js',
  "${chosen.length?b('None','board-attack-none',{},false,{disabled:sending}):''}${stepBackButton()}", "${chosen.length?b('None','board-attack-none',{},false,{disabled:sending}):''}"),
 ('press sends nothing', 'crankmagic-board.js',
  'socket.send(JSON.stringify({type: "step-back", choiceId: view.decision.id}));', ''),
 ('shown when not offered', 'crankmagic-board.js',
  'const d = view.decision, to = d?.stepBack?.to;', 'const d = view.decision, to = d?.stepBack?.to ?? "Main 1";'),
]
