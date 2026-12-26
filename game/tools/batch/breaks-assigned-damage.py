# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-704: each part of the AI seats' reading of assigned damage, taken out one at a time (breaks.py)."""
SUITES = ['tests/engine-assigned-damage.mjs']
READ, VIEW, HOUSE, SCORED, THREAT, URGENCY, ROOM = ('game/engine/pilots/combat-read.mjs', 'game/engine/projection.mjs', 'game/engine/pilots/house-pilot.mjs',
    'game/engine/pilots/scored-pilot.mjs', 'game/engine/pilots/threat.mjs', 'game/engine/pilots/urgency.mjs', 'game/room/room.mjs')
BREAKS = [
    ('the view never says it', VIEW, 'combat && shown && object.zone === "battlefield"', 'false'),
    ('the view always says it', VIEW, '...(assigns !== Math.max(0, current.power ?? 0) ? {assigns} : {})', 'assigns'),
    ('a wall is never let out', VIEW, '...(swings === wall ? {swings} : {})', ''),
    ('every pilot reads power', READ, 'card?.assigns ?? card?.power', 'card?.power'),
    ('every pilot reads defender', READ, 'card?.swings === undefined', 'true'),
    ('a pump grows power alone', READ, 'card.assigns === card.toughness ? toughness : power', 'power'),
    ('the floor reads power', HOUSE, 'card?.assigns ?? card?.power', 'card?.power'),
    ('the ladder reads power', SCORED, 'const power = dealt;', 'const power = (card) => Math.max(0, card?.power ?? 0);'),
    ('the threat table reads power', THREAT, 'const hits = (c) => dealt(c)', 'const hits = (c) => Math.max(0, c.power ?? 0)'),
    ('removal counts a wall as an attacker', URGENCY, 'isCreature(card) && !staysHome(card)', 'isCreature(card)'),
    ('a saved match forgets', ROOM, "...(pilotRules ? {pilotRules} : {}), ...(pilotCombatMemory", '...(pilotCombatMemory'),
]
