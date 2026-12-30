# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""The chat under a game (ROB-784's follow-up, 2026-12-30): each thing a real game on staging found, broken once.

tests/table-chat-steady.mjs catches them, in a real browser with two people.
Run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-table-chat-steady.py
"""
SUITES = ['tests/table-chat-steady.mjs']
CHAT, BOARD, STYLE = 'crankmagic-chat.js', 'crankmagic-board.js', 'crankmagic-stage.css'
BREAKS = [
    ('a press on Send taking the caret out of the box', CHAT,
     'if (event.target.closest?.(".cm-chat-form, .cm-chat-again, .cm-chat-newer")', 'if (event.target.closest?.(".cm-chat-newer")'),
    ('Send throwing up a keyboard that was shut', CHAT,
     '(matchMedia("(pointer:coarse)").matches && panel?.contains(box) ? part("list") : box).focus(', 'box.focus('),
    ('the next line stopped while one is on its way', CHAT,
     'if (!text || !may || !tableId) return;', 'if (!text || !may || !tableId || posting) return;'),
    ('a line on its way not shown', CHAT,
     '}).concat(outbox.map((l, n) => {', '}).concat([].map((l, n) => {'),
    ('the same words waiting behind a line lost with it', CHAT,
     'if (answer?.message) add([answer.message]); outbox = outbox.filter((l) => l !== line);', 'outbox = outbox.filter((l) => l !== line); if (answer?.message) add([answer.message]);'),
    ('a refused line dropped when another is being written', CHAT,
     'if (draft === text) outbox =', 'outbox ='),
    ('your hand laid out under the open chat in 3D', BOARD,
     'right: chat.offsetWidth};', 'right: 0};'),
    ('your hand under the Actions drawer when the chat is open too', BOARD,
     'querySelector(":scope > .cm-stage-rail.is-open")?.offsetWidth || 0, right', 'querySelector(":scope > .cm-stage-never")?.offsetWidth || 0, right'),
    ('a small hand moved though the chat is clear of it', BOARD,
     'Math.max(low, Math.min(high, whole / 2))', '(low + high) / 2'),
    ("the chat over a question's corner", BOARD,
     'else if (s.right - ask.right - 8 >= CHAT_NARROW) left = ask.right + 8;', 'else if (s.right - ask.right - 8 >= CHAT_NARROW) top = bottom - CHAT_LEAST;'),
    ('the chat over a question that fills the window', BOARD,
     'top = bottom - CHAT_SLIM;}', 'top = bottom - CHAT_LEAST;}'),
    ('the chat over the menus opened over it', BOARD,
     'panel.style.clipPath = holes.length ?', 'panel.style.clipPath = false ?'),
    ('the hole left in the chat when a menu shuts', BOARD,
     'new ResizeObserver(() => underMenus())', 'new ResizeObserver(() => {})'),
    ('the wheel lost on a menu over the chat', BOARD,
     'if (el.scrollTop !== was) return;', 'el.scrollTop = was; return;'),
    ('the wheel over a menu turning the chat', BOARD,
     "event.preventDefault();\n    for (let el = event.target; el; el = el === menu ? null : el.parentElement) {", "for (let el = panel.querySelector('[data-part=list]'); el; el = null) {"),
    ('a long History under the drawer the chat stands in, on a phone', STYLE,
     '.cm-board[data-phone] #cm-board-history{z-index:32}', '.cm-board[data-phone] #cm-board-history{z-index:10}'),
    ('the messages left at the oldest when the panel changes its height', BOARD,
     'chatSize = size; C.chat.settle();', 'chatSize = size;'),
]
