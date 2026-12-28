# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Breaks for the card load of Rob's nine decks, 2026-12-28, lane B (ROB-728): Deification's rule and choice, and the parts of the
other three definitions a scenario has to hold.

    python -u game/tools/batch/breaks.py game/tools/batch/breaks-rob-decks-load-1228-b.py
"""
SUITES = ['tests/engine-rob-decks-load-1228-b.mjs']
REPLACEMENT = 'game/engine/rules/replacement.mjs'
RESOURCES = 'game/engine/script/effects/resources.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
SCHEMA = 'game/engine/script/schema.mjs'
CARDS = 'game/engine/cards/'

BREAKS = [
    ('deification: the damage removes every counter', RESOURCES, 'object.counters.loyalty = left;', 'object.counters.loyalty = Math.max(0, before - amount);'),
    ('deification: no counter removed is still said', RESOURCES, 'if (left !== before || left === 0) events.push(', 'events.push('),
    ('deification: any loss leaves one', REPLACEMENT, 'proposal.loyalty > 0 && proposal.left === 0', 'proposal.loyalty > 0'),
    ('deification: the type is not read', REPLACEMENT, '...chosenFor(watches.filter ?? {}, holder)})(state, proposal.objectId, {controller: holder.controller, source: holder.id});\n\n  if (proposal.event === "damage")',
     '...watches.filter})(state, proposal.objectId, {controller: holder.controller, source: holder.id});\n\n  if (proposal.event === "damage")'),
    ('deification: one is left without a creature', CARDS + 'd/deification.json', '"types": [\n            "Creature"\n          ],', '"types": [\n            "Enchantment"\n          ],'),
    ('types: an opponent\'s come first too', ASKING, '.filter((o) => (o.owner === player || (o.zone === "battlefield" && o.controller === player)) && ', '.filter((o) => '),
    ('types: only those in the game', ASKING, '...PLANESWALKER_TYPES.filter((type) => !theirs.has(type))]', ']'),
    ('naming: planeswalkers are not read', 'game/engine/pilots/naming.mjs', '["Creature", "Planeswalker"]', '["Creature"]'),
    ('schema: all but one of anything', SCHEMA, 'if ((ability.change?.allButOne !== undefined || ability.watches?.event === "loyalty-loss")', 'if (false && (true)'),
    ('heirloom: any creature', CARDS + 'h/herd-heirloom.json', '"min": 4', '"min": 1'),
    ('heirloom: the mana pays for anything', CARDS + 'h/herd-heirloom.json', '"spell": {\n              "types": [\n                "Creature"\n              ]\n            }', '"spell": {}'),
    ('wings: a Zombie a card', CARDS + 'o/on-wings-of-gold.json', '"batch": true', '"batch": false'),
    ('precious: equip costs no life', CARDS + 'm/my-precious-allure-of-power.json', '"amount": 2', '"amount": 0'),
]
