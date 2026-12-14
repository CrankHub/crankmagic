# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 tier A, lane a2: one break per engine change, each caught by the four cards' scenarios in tests/engine-cards.mjs --
# a permanent tapped for mana producing twice as much (Mana Reflection; CR 106.12, 614.1a), a gain of life causing a trigger
# to trigger an additional time (Dr. Beverly Crusher; CR 603.2d), and no life and no nonland permanent paid to cast a spell
# or activate an ability (Yasharn, Implacable Earth; CR 118.3, 119.4, 701.21a).
SUITES = ['tests/engine-cards.mjs']
A = 'game/engine/rules/actions.mjs'
S = 'game/engine/rules/statics.mjs'
T = 'game/engine/rules/trigger.mjs'
BREAKS = [
    ('more-mana: each static multiplies', S,
     'source: holderId})) times *= ability.times ?? 2;',
     'source: holderId})) times *= 1;'),
    ('more-mana: only the player it names', S,
     'if (compileSelector({what: "player", ...ability.affects})(state, player, {controller: holder.controller, source: holderId})) times *= ability.times ?? 2;',
     'times *= ability.times ?? 2;'),
    ('more-mana: only a mana ability with {T} in its cost', A,
     'const times = given?.tapSelf === true ? manaTimes(state, player) : 1;',
     'const times = manaTimes(state, player);'),
    ('gains life: causes a trigger to trigger again', T,
     'if (cause.event === "gains life") return event.kind === "GameEventPlayerLivesChanged" && fields.player?.playerId === context.controller',
     'if (cause.event === "gains life") return false && fields.player?.playerId === context.controller'),
    ('gains life: only its controller gaining it', T,
     'return event.kind === "GameEventPlayerLivesChanged" && fields.player?.playerId === context.controller\n',
     'return event.kind === "GameEventPlayerLivesChanged"\n'),
    ('cant-pay-costs: no life paid', A,
     'const payableLife = (state, player) => (lifePaymentForbidden(state, player) ? 0 : state.players[player].life);',
     'const payableLife = (state, player) => state.players[player].life;'),
    ('cant-pay-costs: no nonland permanent sacrificed (spells, "sacrifice another")', A,
     'const costSacrificable = (state, player, id) => !cantBeSacrificed(state, id) && !costSacrificeForbidden(state, player, id);',
     'const costSacrificable = (state, player, id) => !cantBeSacrificed(state, id);'),
    ('cant-pay-costs: an ability\'s "sacrifice a creature"', A,
     'return yoursFitting(state, player, sourceId, given).filter((id) => !costSacrificeForbidden(state, player, id));',
     'return yoursFitting(state, player, sourceId, given);'),
    ('cant-pay-costs: a spell\'s additional sacrifice', A,
     '&& costSacrificable(state, player, id)).map((id) => ({sacrifice: id}));',
     '&& !cantBeSacrificed(state, id)).map((id) => ({sacrifice: id}));'),
    ('cant-pay-costs: an ability\'s "sacrifice this"', A,
     '    if (atom.atom === "sacrifice" && atom.self === true && object.zone === "battlefield" && !costSacrificable(state, player, id)) return null;\n',
     ''),
    ('cant-pay-costs: a mana ability\'s "sacrifice this"', A,
     '      if (ability.sacrificeSelf && !costSacrificable(state, player, id)) continue;\n',
     ''),
    ('cant-pay-costs: a land may still be sacrificed', S,
     '&& matchesSelector({...forbids.sacrifice, what: "permanent"}, state, id, context));',
     '&& true);'),
]
