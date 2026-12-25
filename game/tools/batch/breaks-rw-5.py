# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Rules wave RW-5 (ROB-614): mana, zones and hidden information -- mana in any combination of colors spent only on spells
and kept until end of turn (ROB-604, Klauth, Unrivaled Ancient), a card at random in target player's hand looked at by its
looker alone (ROB-609, Urza's Bauble), "if it wasn't put onto the battlefield with this ability" (ROB-612, Kodama of the
East Tree). One break for each engine change -- each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rw-5.py
"""
SUITES = [
    'tests/engine-rules-rw-5.mjs',
]

RESOURCES = 'game/engine/script/effects/resources.mjs'
RESTRICTED = 'game/engine/rules/restricted-mana.mjs'
TURN = 'game/engine/rules/turn.mjs'
RESOLUTION = 'game/engine/script/resolution.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
CARDS = 'game/engine/cards/index.mjs'
STACK = 'game/engine/rules/stack.mjs'
ZONES = 'game/engine/script/effects/zones.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
CONDITION = 'game/engine/script/condition.mjs'

BREAKS = [
    # ---- ROB-604: Klauth, Unrivaled Ancient ----
    ('604: restricted mana marked with its turn', RESOURCES,
     '    params.untilEndOfTurn === true ? state.turn : undefined);\n',
     '    undefined);\n'),
    ('604: restricted mana kept is not plain mana kept', RESOURCES,
     'Object.entries(params.spendOnly ? {} : mana)) player.turnMana',
     'Object.entries(mana)) player.turnMana'),
    ('604: each entry carries untilTurn', RESTRICTED,
     '      ...(Number.isInteger(untilTurn) ? {untilTurn} : {})});\n',
     '      });\n'),
    ('604: only this turn\'s entries last', RESTRICTED,
     '.filter((entry) => entry.untilTurn === turn);\n',
     '.filter((entry) => entry.untilTurn !== undefined);\n'),
    ('604: the lasting entries taken out of the list', RESTRICTED,
     '  if (lasting.length) player.restrictedMana = player.restrictedMana.filter((entry) => !lasting.includes(entry));\n',
     ''),
    ('604: none lasts past the cleanup step', TURN,
     'lastingRestricted(player, state.phase === "CLEANUP" ? null : state.turn);\n',
     'lastingRestricted(player, state.turn);\n'),
    ('604: the lasting entries put back', TURN,
     '    if (lastingTurn.length) player.restrictedMana = [...(player.restrictedMana ?? []), ...lastingTurn];\n',
     ''),
    ('604: the colors asked carry untilEndOfTurn', RESOLUTION,
     '        ...(effect.untilEndOfTurn === true ? {untilEndOfTurn: true} : {}),\n',
     ''),
    ('604: the question keeps untilEndOfTurn', ASKING,
     '      ...(params.untilEndOfTurn === true ? {untilEndOfTurn: true} : {}),\n',
     ''),
    ('604: the answer adds the mana kept', ASKING,
     '      ...(awaiting.untilEndOfTurn === true ? {untilEndOfTurn: true} : {})}, {controller: awaiting.player, source: awaiting.source})};\n',
     '      }, {controller: awaiting.player, source: awaiting.source})};\n'),
    ('604: the compiler allows untilEndOfTurn true', CARDS,
     '          && [undefined, true].includes(effect.untilEndOfTurn)))\n',
     '          && effect.untilEndOfTurn === undefined))\n'),
    ('604: the compiler allows nothing else', CARDS,
     '          && [undefined, true].includes(effect.untilEndOfTurn)))\n',
     '          && true))\n'),
    # ---- ROB-609: Urza's Bauble ----
    ('609: the look at random queued', RESOLUTION,
     '      if (effect.random === true) resolving.queue[0].random = true;\n',
     ''),
    ('609: no stream, refused', ASKING,
     '  if (!rng) throw new Error("A card looked at at random needs the game\'s random stream");\n',
     ''),
    ('609: one card, by the stream', ASKING,
     '  return [rng.pick(cardsIn(state, "hand", player))];\n',
     '  return cardsIn(state, "hand", player);\n'),
    ('609: the stream reaches the look as it opens', ASKING,
     '  open(state, params, context, rng) {\n    const seats = state.players.length, apnap',
     '  open(state, params, context) {\n    const seats = state.players.length, apnap'),
    ('609: the first hand\'s card picked', ASKING,
     '    if (params.random === true) Object.assign(state.awaiting, {random: true, cards: lookedAt(state, hands[0], rng)});\n',
     ''),
    ('609: the title names no card', ASKING,
     '    if (awaiting.random === true) return {id: `handLook:${awaiting.from}:${state.turn}`, title: `${name ? `${name}: ` : ""}you look at a card at random in',
     '    if (false) return {id: `handLook:${awaiting.from}:${state.turn}`, title: `${name ? `${name}: ` : ""}you look at a card at random in'),
    ('609: the stream reaches the next hand', ASKING,
     '  apply(state, awaiting, indices, extra, rng) {\n    if ((indices ?? []).length !== 0) throw new Error("Nothing is chosen from a hand you look at',
     '  apply(state, awaiting, indices) {\n    if ((indices ?? []).length !== 0) throw new Error("Nothing is chosen from a hand you look at'),
    ('609: the next hand\'s card picked', ASKING,
     '      if (awaiting.random === true) state.awaiting.cards = lookedAt(state, next[0], rng);\n',
     ''),
    ('609: the compiler: random of a hand, true', CARDS,
     '    if (effect.effect === "peekAndReveal" && effect.random !== undefined && !(effect.random === true && effect.zone === "hand"))',
     '    if (false)'),
    # ---- ROB-612: Kodama of the East Tree ----
    ('612: an ability resolving says which', STACK,
     '    ...(entry.kind !== "spell" ? {ability: thisAbility(entry)} : {}),\n',
     ''),
    ('612: a spell is no ability', STACK,
     '    ...(entry.kind !== "spell" ? {ability: thisAbility(entry)} : {}),\n',
     '    ...{ability: thisAbility(entry)},\n'),
    ('612: this ability, its object and id', STACK,
     'const thisAbility = (entry) => ({cardId: entry.cardId, abilityId: entry.abilityId});\n',
     'const thisAbility = (entry) => ({cardId: entry.cardId});\n'),
    ('612: asked again as it resolves', STACK,
     '    ability: thisAbility(entry),\n    ...(entry.sourceKicked',
     '    ...(entry.sourceKicked'),
    ('612: the resolution keeps the ability', RESOLUTION,
     '      ...(context.ability ? {ability: context.ability} : {}),\n',
     ''),
    ('612: a permanent records the ability it entered with', ZONES,
     '  if (destination === "battlefield" && state.resolving?.context?.ability && state.objects[moved]) state.objects[moved].enteredWith = {...state.resolving.context.ability};\n',
     ''),
    ('612: only as an ability resolves', ZONES,
     '  if (destination === "battlefield" && state.resolving?.context?.ability && state.objects[moved]) state.objects[moved].enteredWith = {...state.resolving.context.ability};\n',
     '  if (destination === "battlefield" && state.objects[moved]) state.objects[moved].enteredWith = {...(state.resolving?.context?.ability ?? {cardId: null})};\n'),
    ('612: the trigger keeps what it entered with', TRIGGER,
     '      ...(fields.to?.zoneType === "Battlefield" && state.objects[fields.becomes]?.enteredWith ? {enteredWith: {...state.objects[fields.becomes].enteredWith}} : {}),\n',
     ''),
    ('612: asked as it triggers', TRIGGER,
     '            ability: {cardId: id, abilityId: ability.id}})) continue;\n',
     '            })) continue;\n'),
    ('612: the condition known', CONDITION,
     '  "enteredWithThisAbility",\n',
     ''),
    ('612: the condition refuses', CONDITION,
     '    if (byThis !== condition.enteredWithThisAbility) return false;\n',
     ''),
    ('612: the same object', CONDITION,
     'entered && ability && entered.cardId === ability.cardId && entered.abilityId === ability.abilityId);\n',
     'entered && ability && entered.abilityId === ability.abilityId);\n'),
    ('612: the same ability', CONDITION,
     'entered && ability && entered.cardId === ability.cardId && entered.abilityId === ability.abilityId);\n',
     'entered && ability && entered.cardId === ability.cardId);\n'),
    ('612: gone, as the trigger saw it', CONDITION,
     ' : undefined) ?? about?.enteredWith;\n',
     ' : undefined);\n'),
    ('612: true or false', CONDITION,
     '  if ("enteredWithThisAbility" in condition && typeof condition.enteredWithThisAbility !== "boolean") problems.push("enteredWithThisAbility is true or false");\n',
     ''),
]
