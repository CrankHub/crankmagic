# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Chat in the lobby and at the table (Rob, 2026-12-29): each promise of docs/ui-lane/lounge-contract.md section 5, broken once.

tests/table-chat-room.mjs catches the table's; tests/table-chat-live.mjs, in a real browser with two people, the page's.
Run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree:

    GEOMETRY_REQUIRED=1 python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-table-chat.py
"""
SUITES = ['tests/table-chat-room.mjs', 'tests/table-chat-live.mjs']
ROOM, LOUNGE, FRONT = 'cloud/game-room.mjs', 'game/room/lounge.mjs', 'cloud/tables.mjs'
CHAT, BOARD, TABLE, STYLE = 'crankmagic-chat.js', 'crankmagic-board.js', 'crankmagic-table.js', 'crankmagic-stage.css'
BREAKS = [
    ("the front door forgetting to say the connection is the lobby's", FRONT,
     '["watch", "lobby"].find', '["watch"].find'),
    ('a stranger let onto a private table\'s chat', ROOM,
     'if (!(await t.lounge.mayHear(who))) throw', 'if (false) throw'),
    ('someone removed from a private table still hearing it', ROOM,
     'if (tags[0] === "lobby" && !(await', 'if (false && !(await'),
    ("the game's view sent down a lobby line", ROOM,
     '      if (seatId === "lobby") continue;\n',
     '      if (seatId === "lobby") {socket.send(JSON.stringify({type: "view", view: this.room.watch()})); continue;}\n'),
    ('a lobby line closing taken for a seat dropping', ROOM,
     'if (seatId === "watch" || seatId === "lobby") return;', 'if (seatId === "watch") return;'),
    ('typing told back to the one typing', ROOM,
     '      if (socket === not) continue;\n', ''),
    ('typing passed on as often as a page says it', LOUNGE,
     'if (last && now - last.at < TYPING_GAP) return null;', ''),
    ('someone who may not write shown as typing', LOUNGE,
     'if (rec.quit || (!who.admin && mine === null && !h.isHost(who.email))) return null;', 'if (rec.quit) return null;'),
    ('the lobby with no chat in it', TABLE,
     '      C.chat.mount("lobby");\n', ''),
    ('the lobby drawn anew over the line being written', TABLE,
     'if (was) was.outerHTML = html; else', ''),
    ("a message's words put in as HTML", CHAT,
     'text.textContent = m.text;', 'text.innerHTML = m.text;'),
    ('typing never said', CHAT,
     'saidAt = performance.now(); sayTyping(true);', 'saidAt = performance.now();'),
    ('typing never taken back when the box is emptied', CHAT,
     'if (!draft.trim()) {stopTyping(); return;}', 'if (!draft.trim()) return;'),
    ('the three dots filling together', STYLE,
     '.cm-chat-dots i:nth-child(2){animation-delay:calc(var(--dots-at,0ms) + .2s)}', ''),
    ('the dots standing still', STYLE,
     '@keyframes cm-chat-dot{0%,70%,100%{opacity:.2}30%{opacity:1}}', '@keyframes cm-chat-dot{0%,100%{opacity:1}}'),
    ('a line read as it comes still counted as new', CHAT,
     'arrived(fresh); paint(); seen(); told();}', 'arrived(fresh); paint(); told();}'),
    ('a refused line lost', CHAT,
     'if (!draft) write(text);', ''),
    ('what was read forgotten at a reload', CHAT,
     'if (was?.table === tableId) read = Number(was.read) || 0;', ''),
    ("the chat's keys reaching the game", CHAT,
     '    event.stopPropagation();\n', ''),
    ('a question taking the caret from the chat at a redraw', BOARD,
     " && !document.activeElement?.closest?.('[data-chat]'))required", ')required'),
    ('the caret lost as the game takes the page', CHAT,
     'if (box && document.activeElement === box) caret =', 'if (false) caret ='),
    ("the panel under a phone's board", STYLE,
     '~.cm-chat-panel{z-index:61;', '~.cm-chat-panel{'),
    ('the panel under the board', STYLE,
     '.cm-chat-panel[data-where=board]{border-left:0;z-index:56}', '.cm-chat-panel[data-where=board]{border-left:0}'),
    ('the Chat tab lying over the Stack tab', BOARD,
     "tab.style.top = `${stack.offsetTop + stack.offsetHeight + 6}px`;", ''),
    ("every key pressed in the lobby taken for the chat's", CHAT,
     'event.target.closest?.("[data-chat]");', 'event.target.closest?.("#cm-main");'),
]
