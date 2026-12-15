# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c7: one break per rule the lane's cards needed, each caught by their scenarios in tests/engine-cards.mjs.
# Krumar Initiate: "{X}{B}, {T}, Pay X life" -- the X announced for the ability's mana is the X of its life (CR 107.3, 602.2b),
# in what is offered (costPayment) and in what is paid (performOffered).
# Key to the Side-Door: a selector's sharesNameWith (CR 201.2) -- a permanent the selector describes has the card's name.
# Eagle's Rescue: an Aura returned "attached to target creature you control" enchants that creature, and nothing else
# (CR 303.4f, 303.4g).
# Levitating Statue: "whenever you cast a noncreature spell" -- the library's template had filled in the card's own type.
SUITES = ['tests/engine-cards.mjs']
A = 'game/engine/rules/actions.mjs'
F = 'game/engine/script/filter.mjs'
Z = 'game/engine/script/effects/zones.mjs'
KEY = 'game/engine/cards/k/key-to-the-side-door.json'
STATUE = 'game/engine/cards/l/levitating-statue.json'
BREAKS = [
    ('pay X life: offered only for an X its life can pay', A,
     'life += amountOf(state, atom.amount ?? 0, {controller: player, source: id, x});',
     'life += amountOf(state, atom.amount ?? 0, {controller: player, source: id});'),
    ('pay X life: the X announced is paid', A,
     '{controller: player, source: action.objectId, x: action.x ?? 0}), events);',
     '{controller: player, source: action.objectId}), events);'),
    ('sharesNameWith: the same name', F,
     '.some((other) => other !== id && state.objects[other].faceDown !== true && state.objects[other].card === object.card)) return false;',
     '.some((other) => other !== id && state.objects[other].faceDown !== true)) return false;'),
    ('sharesNameWith: only a permanent the selector describes', F,
     'if (!selectMatching(state, {what: "permanent", ...selector.sharesNameWith}, context)',
     'if (!selectMatching(state, {what: "permanent"}, context)'),
    ('key: a legendary permanent you control', KEY,
     '"Legendary"\n              ],\n              "controller": "you"\n',
     '"Legendary"\n              ]\n'),
    ('aura returned attached: onto what the effect names', Z,
     ' && (onto === null || onto.includes(host))) : null;',
     ') : null;'),
    ('aura returned attached: moveZone passes what it names', Z,
     '...(to === "battlefield" && Array.isArray(params.attachedTo) ? {onto: params.attachedTo} : {}),',
     ''),
    ('statue: a noncreature spell', STATUE,
     '"nonTypes": [\n            "Creature"',
     '"nonTypes": [\n            "Artifact"'),
]
