# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c8: one break per rule its cards needed, each caught by their scenarios in tests/engine-cards.mjs.
# Cut Short: "target planeswalker that was activated this turn" -- a loyalty ability of it activated this turn (CR 606.3).
# Common Goal: each object chosen for its first, counted target, in turn ("first target", CR 608.2b, 608.2c).
# Aggressive Negotiations, Traumatic Revelation: a card chosen from a revealed hand by the effect's controller, up to one
# and exiled rather than discarded (CR 701.9a, 406.3), remembered for what follows.
# Cruel Alliance: a teamworked spell's own targets and effects, the additional cost decided before targets (CR 601.2b-c).
# Canyon Vaulter: "whenever this creature saddles a Mount or crews a Vehicle" -- tapped to pay a crew or saddle cost
# (CR 702.122d, 702.171c), about that Mount or Vehicle.
SUITES = ['tests/engine-cards.mjs']
F = 'game/engine/script/filter.mjs'
E = 'game/engine/script/effects/index.mjs'
A = 'game/engine/script/effects/asking.mjs'
S = 'game/engine/rules/stack.mjs'
ACT = 'game/engine/rules/actions.mjs'
T = 'game/engine/rules/trigger.mjs'
I = 'game/engine/cards/index.mjs'
BREAKS = [
    ('cut short: only a planeswalker activated this turn', F,
     '    if (selector.loyaltyActivatedThisTurn === true && usesThisTurn(state, id, "loyalty") === 0) return false;\n',
     ''),
    ('common goal: each first target in turn', E,
     '  if (each === "first target") return [].concat((context.targets ?? [])[0] ?? []).filter((t) => t?.kind === "object" && state.objects[t.id])\n',
     '  if (each === "first target") return [].concat((context.targets ?? [])[1] ?? []).filter((t) => t?.kind === "object" && state.objects[t.id])\n'),
    ('common goal: a first target gone is skipped', E,
     '.filter((t) => t?.kind === "object" && state.objects[t.id])\n    .map((t) => ({card: t.id, player: state.objects[t.id].zone',
     '.filter((t) => t?.kind === "object")\n    .map((t) => ({card: t.id, player: state.objects[t.id]?.zone'),
    ('revealed hand: the card chosen is exiled, not discarded', A,
     '    const gone = ids.map((id) => (awaiting.exile === true ? exileFromHand(state, id, player, events) : discardOne(state, id, player, events)));\n',
     '    const gone = ids.map((id) => discardOne(state, id, player, events));\n'),
    ('revealed hand: up to one, none chosen allowed', A,
     '    mode: count === 1 && !upTo ? "one" : "many", min: upTo ? 0 : count, max: count,',
     '    mode: count === 1 ? "one" : "many", min: count, max: count,'),
    ('revealed hand: what was chosen is remembered', A,
     '        ...(params.remember ? {remembering: [], rememberAll: true} : {})}, asked);',
     '}, asked);'),
    ('teamwork: its own effects as it resolves', S,
     '    if (entry.cast?.additionalPaid === true && spell?.teamworked) return spell.teamworked;\n',
     ''),
    ('teamwork: its own targets offered', ACT,
     '          : variant.teamworkSet && object.spell?.teamworked ? object.spell.teamworked\n',
     ''),
    ('teamwork: its own targets asked', ACT,
     '    const ofCast = Array.isArray(action.teamwork) && object.spell?.teamworked ? object.spell.teamworked : spell;\n',
     '    const ofCast = spell;\n'),
    ('teamwork: compiled', I,
     '        ...(ability.teamworked ? {teamworked: {targets: ability.teamworked.targets ?? [], effects: ability.teamworked.effects ?? []}} : {}),\n',
     ''),
    ('crews: the tap that crews says what it crews', ACT,
     '{card: cardRef(state, id), tapped: true, crewing: cardRef(state, action.objectId)}',
     '{card: cardRef(state, id), tapped: true}'),
    ('crews: about that Mount or Vehicle', T,
     ' ? [{card: fields.crewing.cardId}] : [];',
     ' ? [{card: id}] : [];'),
    ('crews: only a crew or saddle tap', T,
     'fields.crewing?.cardId !== undefined && fits(state, id, condition, sourceId, controller) ? [{card: fields.crewing.cardId}]',
     'fits(state, id, condition, sourceId, controller) ? [{card: fields.crewing?.cardId ?? id}]'),
    ('crews: compiled', I,
     '  crews: (t) => ((t.who ?? "self") === "self" ? {on: "GameEventCardTapped", crews: true, who: "self"} : null),\n',
     '  crews: () => null,\n'),
]
