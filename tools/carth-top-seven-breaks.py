# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: python -u game/tools/batch/breaks.py tools/carth-top-seven-breaks.py
# A dig shows every card it looks at (Carth the Lion's top seven, ROB-707): each piece undone is caught.
SUITES = ['tests/engine-carth-top-seven.mjs', 'tests/board-dig-looked.mjs']
ASKING, BOARD, CSS = 'game/engine/script/effects/asking.mjs', 'crankmagic-board.js', 'crankmagic-stage.css'
BREAKS = [
    ('nothing to take: the seven go to the bottom unseen', ASKING,
     'if (fits !== null && params.reveal !== true && (params.rest ?? "bottom") === "bottom" && (params.random === true || looked.length === 1)) {',
     'if (false) {'),
    ('the OK shows only one of the cards', ASKING,
     'card to take`,\n      mode: "ack", min: 0, max: 0, options: cardOptions(state, awaiting.cards)};',
     'card to take`,\n      mode: "ack", min: 0, max: 0, options: cardOptions(state, awaiting.cards.slice(0, 1))};'),
    ('the OK leaves the seven on top', ASKING,
     'digRest(state, awaiting.player, awaiting.cards, {rest: "bottom", random: awaiting.random === true}, rng, events);', ''),
    ('a planeswalker to take: only it is shown', ASKING, 'const looked = !awaiting.revealed && offered.length < awaiting.cards.length', 'const looked = false'),
    ('every card looked at is said to be takeable', ASKING, 'offered: offered.includes(id)}))} : {};', 'offered: true}))} : {};'),
    ('the looked cards are out of order', ASKING, '{looked: awaiting.cards.map((id) =>', '{looked: [...awaiting.cards].reverse().map((id) =>'),
    ('the board never draws the looked cards', BOARD, 'body = lookedRow(d) + (proliferating(d)', 'body = (proliferating(d)'),
    ('the cards that cannot be taken are not dimmed', CSS, '.cm-board-looked-card:not(.is-offered){opacity:.45}', '.cm-board-looked-card:not(.is-offered){opacity:1}'),
    ('the looked cards wrap onto a second line', CSS, '.cm-board-looked{margin-bottom:8px;--bc:64px}', '.cm-board-looked{margin-bottom:8px;--bc:120px}'),
    ('a looked card has no zoom', BOARD, '{where: "peek", action: "board-zoom-open"})}</span>`).join("")}</div>` : "";',
     '{where: "peek"})}</span>`).join("")}</div>` : "";'),
]
