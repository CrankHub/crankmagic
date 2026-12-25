# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-693: each part of the AI seats' windows, taken out one at a time (breaks.py)."""
SUITES = ['tests/engine-cast-windows.mjs', 'tests/engine-effect-check.mjs']
WINDOWS, PILOT, ROOM = ('game/engine/pilots/windows.mjs', 'game/engine/pilots/scored-pilot.mjs', 'game/room/room.mjs')
BREAKS = [
    ('B1 cast in an upkeep', PILOT, 'if (L && !(inOwnMain(view, seat) && view.stackSize === 0)) return respond(view, offered);', ''),
    ('B1 a reaction with nobody attacking', WINDOWS, 'case "reaction": return said(attacksOn(view, seat).length > 0, "when it is attacked");', 'case "reaction": return said(true, "");'),
    ('B1 protection that does not protect', WINDOWS, 'if (protects.indestructible && kills) return true;', 'if (protects.indestructible) return true;'),
    ('B1 a ritual for nothing', PILOT, 'if (r.cls === "ritual") return ritualPays(view, a, r, offered);', ''),
    ('B1 any end step', WINDOWS, 'view.turnPlayerId !== seat && nextIsMine(view, seat);', 'view.turnPlayerId !== seat;'),
    ('B1 Hard does not wait', PILOT, 'L.ownTurn >= 1 || (L.ownTurn > 0', 'true || (L.ownTurn > 0'),
    ('B3 the indestructible destroyed', WINDOWS, 'if (r.destroy && !sturdy) return true;', 'if (r.destroy) return true;'),
    ('B3 damage short of toughness', WINDOWS, 'return !sturdy && (n === null || n >= left);', 'return true;'),
    ('B3 no floor', PILOT, 'const floorOf = (r) => L.floor *', 'const floorOf = (r) => 0 *'),
    ('the match forgets', ROOM, '...(pod?.pilotLadder === true ? {pilotLadder: true} : {}),', ''),
]
