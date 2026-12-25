# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c11: one break per rule the lane's cards needed, each caught by their scenarios in tests/engine-cards.mjs.
# Wild Ride: harmonize tapped for from untapped sources as flashback is (CR 702.180a), never with the creature it taps.
# Marooned: "can't be beamed up" (CR 101.2) -- never the creature beam me up's cost returns; sneak's return still may be.
# Ronin, Shadow Stalker: mana spendable on equip abilities (CR 106.6, 702.6a) -- the ability asked after, not its source.
# Kaya, Intangible Slayer: "each opponent may scry 1" -- a scry by another player, of their own library (CR 701.22a).
# Wolverine, Fierce Fighter: damage that heals the damage already marked (CR 614.1a, 120.6), a combat step's at once (510.2).
#
#     python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-636-c11.py
SUITES = ['tests/engine-cards.mjs']
A = 'game/engine/rules/actions.mjs'
S = 'game/engine/rules/statics.mjs'
M = 'game/engine/rules/restricted-mana.mjs'
K = 'game/engine/script/effects/asking.mjs'
P = 'game/engine/rules/replacement.mjs'
R = 'game/engine/script/effects/resources.mjs'
C = 'game/engine/rules/combat.mjs'
BREAKS = [
    ('harmonize: not tapped for, as before', A,
     '!back.sacrifice && flashbackTaps(state);',
     '!back.sacrifice && back.harmonize !== true && flashbackTaps(state);'),
    ('harmonize: its creature tapped for mana besides, as offered', A,
     'tappable().filter((u) => u.id !== variant.harmonize), lifeLeft);',
     'tappable(), lifeLeft);'),
    ('harmonize: its creature tapped for mana besides, as paid', A,
     'const free = action.harmonize === undefined ? units : (units ?? tapUnits(state, player, undefined, pooledTaps(state))).filter((u) => u.id !== action.harmonize);',
     'const free = units;'),
    ("beam me up: its return not marked", A,
     '? cost.map((a) => (a.atom === "returnToHand" ? {...a, beamUp: true} : a)) : cost);',
     '? cost : cost);'),
    ("beam me up: sneak's return marked too", A,
     'const beamedUp = (ability, cost) => (ability.zone === "graveyard" && ability.graveyardToExile === true\n',
     'const beamedUp = (ability, cost) => (true\n'),
    ("can't be beamed up: returned all the same", A,
     '      if (atom.beamUp === true) options = options.filter((o) => !cantBeBeamedUp(state, o.returnToHand));\n',
     ''),
    ("can't be beamed up: the static not read", S,
     'ability.rule === "cant-be-beamed-up"',
     'ability.rule === "cant-be-beamed-down"'),
    ('equip mana: refused for an equip ability', M,
     'return (entry.equipAbility === true && use.equip === true) || ',
     'return '),
    ('equip mana: spent on any ability', M,
     'return (entry.equipAbility === true && use.equip === true) || ',
     'return (entry.equipAbility === true) || '),
    ('equip mana: not kept with the mana', M,
     '...(only.equipAbility === true ? {equipAbility: true} : {}), ',
     ''),
    ('equip mana: refused by the compiler', M,
     '"abilitySource", "equipAbility", "uncounterable"]);',
     '"abilitySource", "uncounterable"]);'),
    ('equip mana: an ability use never says it is an equip', A,
     'const abilityUse = (id, ability) => ({ability: id, ...(ability?.equip === true ? {equip: true} : {})});',
     'const abilityUse = (id, ability) => ({ability: id});'),
    ("equip mana: an ability's cost reckoned without it", A,
     '    const pool = poolFor(state, player, abilityUse(id, ability));\n',
     '    const pool = poolFor(state, player, {ability: id});\n'),
    ('equip mana: the activation paid without it', A,
     'action.payWith ?? tappedWay, bentFor(action), ability);',
     'action.payWith ?? tappedWay, bentFor(action));'),
    ('equip mana: not spent as the ability is activated', A,
     'spendFor(state, player, abilityUse(action.objectId, ability), payment.mana.mana',
     'spendFor(state, player, {ability: action.objectId}, payment.mana.mana'),
    ("scry by another player: its controller asked", K,
     'const scrier = Number.isInteger(params.chooser) ? params.chooser : context.controller;',
     'const scrier = context.controller;'),
    ("scry by another player: not their own scry", K,
     '...(owner !== scrier ? {owner} : {})',
     '...(owner !== context.controller ? {owner} : {})'),
    ('heal the rest: the replacement marks nothing', P,
     '    if (ability.change.healOther === true) next.healOther = true;\n',
     ''),
    ('heal the rest: nothing healed', R,
     '  object.damage = 0;\n}',
     '}'),
    ("heal the rest: not as a spell's damage is dealt", R,
     '      healOther(state, proposal);\n',
     ''),
    ('heal the rest: not as combat damage is dealt', C,
     '        healOther(state, hit);\n',
     ''),
    ("heal the rest: a combat step's second hit heals the first", R,
     '    if (object.healBatch === proposal.batch) return;\n',
     ''),
]
