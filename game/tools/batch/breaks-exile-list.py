# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Exile opens as a list, and a card in it is played from there (ROB-780): each promise broken once. From the repository root:

    python game/tools/batch/breaks.py game/tools/batch/breaks-exile-list.py
"""
SUITES = ['tests/engine-exile-why.mjs', 'tests/board-exile-list.mjs']
BOARD, STAGE, WORDS = 'crankmagic-board.js', 'crankmagic-stage.css', 'game/engine/rules/from-graveyard.mjs'
BREAKS = [
    ('a card in exile with no words for its button', WORDS, 'if (!["graveyard", "exile"].includes(object?.zone)', 'if (!["graveyard"].includes(object?.zone)'),
    ('a face-down card named to who may not look', WORDS, '  if (object.faceDown === true && !mayLookAt(state, object, player)) return null;\n  return graveyardFacts.faceUp(state, id, () => deriving(', '  if (object.faceDown === true && !mayLookAt(state, object, player)) return "A secret.";\n  return graveyardFacts.faceUp(state, id, () => deriving('),
    ('a face-down card cast by its own words', WORDS, '(object.faceDown === true || land || ', '(land || '),
    ('a color missing though any mana pays', WORDS, 'ways.length === 1 && permit?.ability.anyMana !== true', 'ways.length === 1'),
    ('the mana to make first not said', WORDS, 'if (float && ', 'if (false && '),
    ('a plotted card silent on its first turn', WORDS, 'state.turn <= ability.afterTurn)', 'false)'),
    ('a plotted card cast at any time', WORDS, '(slow || permit?.ability.sorcery) && !mainNow', 'false'),
    ('a suspended card silent', WORDS, 'return object.owner === player && n > 0 ?', 'return false ?'),
    ('a suspended card explained to everyone', WORDS, 'return object.owner === player && n > 0 ?', 'return n > 0 ?'),
    ('airbend named by the mana cost', WORDS, 'priced ? [ability?.manaInstead ?? null] : []', 'priced ? [null] : []'),
    ("a reason only in one's own pile", WORDS, 'for (const {zones} of projected.players) for', 'for (const {zones} of [projected.players[seat]]) for'),
    ('no control on the exile pile', BOARD, 'z.Exile.cards.at(-1), {list: i})', 'z.Exile.cards.at(-1))'),
    ('a double click that opens nothing there', BOARD, '.cm-board-pile:is([data-zone=graveyard],[data-zone=exile])', '.cm-board-pile:is([data-zone=graveyard])'),
    ('its menu without the list', BOARD, 'if (!["Graveyard", "Exile"].includes(zone) ||', 'if (!["Graveyard"].includes(zone) ||'),
    ('the graveyard shown for exile', BOARD, '?.zones[pileList.zone] || null', '?.zones.Graveyard || null'),
    ("the other pile's control that only shuts the list", BOARD, 'open = pileList?.seat === seat && pileList.zone === zone;', 'open = pileList?.seat === seat;'),
    ('the focus given to the other pile', BOARD, '`.cm-pile-open[data-seat="${seat}"][data-pile="${ZONE_WORD[zone]}"]`', '`.cm-pile-open[data-seat="${seat}"][data-pile="graveyard"]`'),
    ('a face-down card you may look at not named', BOARD, 'c.name || (c.faceDownName ?', 'c.name || (false ?'),
    ("a double click under a question that opens the graveyard's", BOARD, 'zone:pileZone(heap.dataset.zone),x:', 'zone:"Graveyard",x:'),
    ('exile over a question with no room beside it', BOARD, 'const share = question && !besides(question).length ?', 'const share = false ?'),
    ('the card pointed at over the exile button', STAGE, '.cm-board-pile:has(>.cm-card-slot:is(:hover,:focus-within))>.cm-pile-open{z-index:12}', '.cm-board-pile:has(>.cm-card-slot:is(:hover,:focus-within))>.cm-pile-open{}'),
]
