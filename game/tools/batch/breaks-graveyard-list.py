# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""A graveyard opens as a list, and a card in it is cast from there (ROB-771): each promise broken once. From the repository root:

    python game/tools/batch/breaks.py game/tools/batch/breaks-graveyard-list.py
"""
SUITES = ['tests/engine-graveyard-why.mjs', 'tests/board-graveyard-list.mjs']
BOARD, WORDS = 'crankmagic-board.js', 'game/engine/rules/from-graveyard.mjs'
BREAKS = [
    ('flashback named by the printed cost', WORDS, 'cost: back?.mana ? paid(back.mana) : ""', 'cost: back?.mana ? paid(null) : ""'),
    ('a reason for a card already offered', WORDS, ' || actions.some((a) => a.objectId === id)) return null;', ') return null;'),
    ('a reason for another player\'s card', WORDS, ' || object.owner !== player', ''),
    ('the mana said before the time', WORDS, 'if ((slow || permit?.ability.sorcery) && !mainNow) return later("Cast", mine);', ''),
    ('the cards to exile not said', WORDS, 'if (held) return', 'if (false) return'),
    ('a double click that uses the top card', BOARD, "if(listed && (event?.detail>=2 || lastPress?.type==='touch'))", "if(listed && lastPress?.type==='touch')"),
    ('a tap that does not open it', BOARD, "if(listed && (event?.detail>=2 || lastPress?.type==='touch'))", 'if(listed && event?.detail>=2)'),
    ('the card menu over its own card', BOARD, '    m.style.left = "0px";\n    const r = m.getBoundingClientRect()', '    const r = m.getBoundingClientRect()'),
    ('oldest first', BOARD, 'all = [...zone.cards].reverse().map((c) => ({c, uses', 'all = [...zone.cards].map((c) => ({c, uses'),
    ('the usable cards left where they lie', BOARD, '${[...now, ...rest].map(row).join("")', '${all.map(row).join("")'),
    ('the two ways to use a card as one', BOARD, 'const key = JSON.stringify([o.act, o.use?.way || "", o.use?.cost || "", o.use?.also || ""]);', 'const key = o.act;'),
    ('the reason not shown', BOARD, 'why = !uses.length && c.why ?', 'why = false ?'),
    ('the focus lost when it closes', BOARD, 'if (back) pileButton(from)?.focus({preventScroll: true});', ''),
    ('the focus lost after Cancel', BOARD, 'closePileList();pileBack = {seat, zone, cardId: o.cardId};', 'closePileList();'),
    ('the focus taken after a cast that went through', BOARD, 'if (pileBack && whereIs(pileBack.cardId)?.zone !== pileBack.zone) pileBack = null;', ''),
    ('the focus lost on a pile with no control', BOARD, '.find((el) => el?.getClientRects().length);', '[0];'),
    ('a double click on the control that shuts it again', BOARD, 'if (event?.detail >= 2) return;', ''),
    ('the list as wide as ever beside a question', BOARD, 'if (room >= 220 && room < box.offsetWidth)', 'if (false)'),
    ('the life of a cast not said', WORDS, 'if (lifeCost !== null) return', 'if (false) return'),
    ('Escape that does not close it', BOARD, 'event.preventDefault(); event.stopImmediatePropagation(); closePileList();', ''),
    ('a press outside that leaves it open', BOARD, '    closePileList(false);\n', ''),
    ('the list over the question', BOARD, 'near(besides(question)) ?? near(besides(pile))', 'near(besides(pile))'),
    ('a list as tall as it likes', BOARD, 'box.style.maxHeight = `${Math.max(160, Math.floor(foot - head))}px`;', ''),
]
