# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-693: each part of the AI seats' block in the game's record, taken out one at a time (breaks.py)."""
SUITES = ['tests/room-behavior-record.mjs']
ROOM, TABLE, BEHAVIOR = ('game/room/room.mjs', 'game/room/table.mjs', 'game/engine/pilots/behavior.mjs')
BREAKS = [
    ('B7 not in the record', TABLE, '...(behavior ? {behavior} : {})', ''),
    ('B7 told while the game goes on', ROOM, 'if (!pilotLadder || !finished()) return null;', 'if (!pilotLadder) return null;'),
    ('B7 lost when the room closes', ROOM, 'await storage.put(BEHAVIOR_KEY, JSON.stringify(behaved)); ', ''),
    ('B7 no turns', ROOM, '{track(); watchTurn();}', 'track();'),
    ('B7 its own notes left in', BEHAVIOR, 'return structuredClone(t);};', 'return structuredClone({...t, seen, lastTop});};'),
]
