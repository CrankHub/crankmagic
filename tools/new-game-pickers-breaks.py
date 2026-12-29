# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Run with: GEOMETRY_REQUIRED=1 python game/tools/batch/breaks.py tools/new-game-pickers-breaks.py
# ROB-769: the New game screen's deck and marker color pickers, one fault for each promise.
SUITES = ['tests/marker-colors.mjs', 'tests/new-game-seats.mjs', 'tests/new-game-pickers.mjs']
LOUNGE, LOBBY, BOARD = 'crankmagic-lounge.js', 'crankmagic-table.js', 'crankmagic-board.js'
STAGE, TOKENS = 'crankmagic-stage.css', 'crankmagic-design.css'
TABLE, LIFE, MARKERS, INVITES = 'game/room/table.mjs', 'game/contracts/table-lifecycle.mjs', 'game/room/markers.mjs', 'cloud/game-invites.mjs'
BREAKS = [
    ('two colors look alike to a color-blind player', TOKENS, '--marker-green:#55bd85', '--marker-green:#d9803a'),
    ('two seats may share a color', MARKERS, 'if (twin !== undefined) fail(', 'if (false) fail('),
    ('any text is taken for a color', MARKERS, 'if (typeof id !== "string" || !MARKERS.includes(id)) fail(', 'if (false) fail('),
    ('an invited seat\'s color is dropped on the way', INVITES, "...(seat.color !== undefined ? {color: seat.color} : {})", ''),
    ('an invited seat\'s deck keeps whose library it is from', TABLE, 'if (setOut) delete read.source;', ''),
    ('anyone may set a deck out', TABLE, "seat.invited && isHost(email);", 'seat.invited;'),
    ('the host may change a seated guest\'s deck', TABLE, 'seat.kind === "human" && !seat.occupied && seat.invited && isHost(email)', 'seat.kind === "human" && isHost(email)'),
    ('a withdrawn guest\'s deck stays', TABLE, "      delete record.decks[seatId];   /* a deck set out for the person who is no longer coming */\n", ''),
    ('a removed guest\'s seat still counts a deck', LIFE, 'if(!seat.occupied)seat.deckVersion=null;', ''),
    ('the page sends whose deck it is', LOBBY, 'return invited ? list : {...list, source};', 'return {...list, source};'),
    ('the card is drawn over the list', LOUNGE, 'at.right + gap + w <= wide - edge ? at.right + gap :', 'at.right + gap + w <= wide - edge ? at.left :'),
    ('the card stays when the pointer leaves', LOUNGE, 'else if (st.peek && !st.tapped) dropCard();', ''),
    ('a tap\'s own mouseover takes its card away', LOUNGE, 'else if (st.peek && !st.tapped) dropCard();', 'else if (st.peek) dropCard();'),
    ('a finger\'s first tap chooses', LOUNGE, 'if (d && event.pointerType === "touch" && !el.dataset.use && st.tapped !== key) {st.tapped = key; showCard(key); break;}', ''),
    ('a deck that cannot be played may be chosen', LOUNGE, 'if (d && tools().deckRefusal(d, bracketNow())) {showCard(key); break;}', ''),
    ('a color another seat has may be picked', LOUNGE, '${by ? " disabled" : ""}>${markerDot(id)}', '>${markerDot(id)}'),
    ('a row that comes back shares a color', LOUNGE, 'closeMenus(); ownColors(); render();', 'closeMenus(); render();'),
    ('the rows are too narrow for their fields', STAGE, '52px 150px minmax(0,1fr) 150px 206px', '52px 250px minmax(0,1fr) 250px 306px'),
    ('other players\' boards have no outline', STAGE, 'outline:3px solid var(--marker)!important', 'outline:0!important'),
    ('your own board is outlined too', STAGE, '.cm-mat[data-marker]:not(.is-you,.is-hand-drop-ok,.is-hand-drop-no){outline:3px', '.cm-mat[data-marker]{outline:3px'),
    ('the outline hides where a dragged card may go', STAGE, ':not(.is-you,.is-hand-drop-ok,.is-hand-drop-no){outline:3px', ':not(.is-you){outline:3px'),
    ('the pictures have no ring', BOARD, 'data-seat-header="${p.playerId}"${markerAttrs(p.playerId)}>', 'data-seat-header="${p.playerId}">'),
]
