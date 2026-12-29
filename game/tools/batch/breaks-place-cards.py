# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Your cards stand where you put them (ROB-770): snapped or free, a stack of lands as one, through turns, sizes and a
reload, with a way back. tests/board-place-cards.mjs catches each of these.

A browser suite: run with GEOMETRY_REQUIRED=1, from the repository root, with nothing else editing the worktree. Every
break but the last two is caught by its Playmat walk alone (PLACE_PART=focus); those two need PLACE_PART=touch.

    GEOMETRY_REQUIRED=1 PLACE_PART=focus python3 -u game/tools/batch/breaks.py game/tools/batch/breaks-place-cards.py
"""
SUITES = ['tests/board-place-cards.mjs']
BOARD = 'crankmagic-board.js'
BREAKS = [
    ('a snapped card settling on a card already placed there', BOARD,
     'const open = zone.cells.filter(freeOf(placed));',
     'const open = zone.cells;'),
    ('Snap to grid Off settling on the grid all the same', BOARD,
     'if (!snapping()) return {x: x / zone.W',
     'if (false) return {x: x / zone.W'),
    ('a free card let go over a snapped one pushing it away', BOARD,
     'freeOf(boxes.filter(b=>b.snap))',
     'freeOf(boxes)'),
    ('the last card moved lying under the others', BOARD,
     "saveSpots([...spots().filter(p=>!moved.has(p[0]) && !(land && was.has(`${p[1]}:${p[2]}`) && cardIs(p[0],\"Land\"))),...ids.map(id=>[String(id),share(x),share(y),...(snap?[1]:[])])]);draw();",
     "saveSpots([...ids.map(id=>[String(id),share(x),share(y),...(snap?[1]:[])]),...spots().filter(p=>!moved.has(p[0]))]);draw();"),
    ('a land that joins a placed stack taking it nowhere: the split loses its place', BOARD,
     ".sort((a,b)=>b.cards.length-a.cards.length).filter(({cards,last:{p}})=>",
     ".sort((a,b)=>a.cards.length-b.cards.length).filter(({cards,last:{p}})=>"),
    ('a land let go among the creatures', BOARD,
     "const lands = /:(placed-)?lands$/.test(d.section), el = draggedEl(d), p = matPoint(grid, x, y), zone",
     "const p = matPoint(grid, x, y), lands = !!p && p.y > (grid.querySelector(':scope>.cm-board-lands')?.offsetTop ?? 0), el = draggedEl(d), zone"),
    ('a window that lost the pointer keeping the card in the air', BOARD,
     'addEventListener("blur", () => {if (handDrag?.lifted) handDragEnd();});',
     ''),
    ('a button let go unheard keeping the card in the air', BOARD,
     'if (!d.touch && event.buttons === 0) return handDragEnd();',
     ''),
    ('the click that ends a drag pressing the card', BOARD,
     'if (d.lifted) handClickGuard = true;',
     ''),
    ('a card arriving laid under a placed one', BOARD,
     'return placed.some(p=>overlapArea(cell,p)>w*h*(p.snap?.1:.4));',
     'return false;'),
    ('a card back from another zone going to the place it had', BOARD,
     "if(!joined.length && spots().every(p=>here.has(p[0])))return;",
     "if(!joined.length)return;"),
    ('Escape leaving the card the keyboard moved', BOARD,
     'carry = null; if (back) saveSpots(was.was);',
     'carry = null;'),
    ('the arrows moving a card on after Enter', BOARD,
     'if (!step) return endCarry(event.key === "Escape");',
     'if (!step) {if (event.key === "Escape") endCarry(true); return;}'),
    ('Tidy my cards keeping what was placed', BOARD,
     'saveSpots([]);cardRows.set(rowKey(),{});keep(rowKey(),"{}");',
     'cardRows.set(rowKey(),{});keep(rowKey(),"{}");'),
    ('Reset camera leaving Snap to grid Off', BOARD,
     'MAT_RECT_KEY, MAT_SIDE_KEY, SNAP_KEY]) {try',
     'MAT_RECT_KEY, MAT_SIDE_KEY]) {try'),
    ('the large card popping up while a card is held', BOARD,
     'clearTimeout(d.hold); d.lifted = true; peek(null); closeCardMenu(false);',
     'clearTimeout(d.hold); d.lifted = true; closeCardMenu(false);'),
    ('a finger held on a card moving nothing', BOARD,
     'if (handDrag.touch) handDrag.hold = setTimeout(',
     'if (false) handDrag.hold = setTimeout('),
    ('a phone offered the switch its rows cannot use', BOARD,
     '${phone() || view.spectator === true ? "" : `<div class="cm-camera-row cm-camera-snap">',
     '${view.spectator === true ? "" : `<div class="cm-camera-row cm-camera-snap">'),
]
