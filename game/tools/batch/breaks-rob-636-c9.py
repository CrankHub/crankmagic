# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-636 lane c9: one break per rule its cards need, each caught by their scenarios in tests/engine-cards.mjs.
# Suppression Field: "activated abilities cost {2} more to activate" (CR 601.2f, 602.2b) is mana tapped for from untapped
# sources -- with an ability's printed mana, and on one that prints none ("{T}: ..."), never owed from an empty pool.
# Dominion Saboteur: "it enters with additional counters on it equal to the same number and kinds of counters the copied
# permanent has on it" (CR 707.9a, 614.1c, 707.2) -- `except.copiedCounters` on a copy-on-enter.
# Stubborn Burrowfiend: "whenever this creature becomes saddled for the first time each turn" (CR 702.171b) -- saddle's
# effect an event, counted each turn on the Mount, and a trigger a card may name, with `firstTime`.
SUITES = ['tests/engine-cards.mjs']
A = 'game/engine/rules/actions.mjs'
E = 'game/engine/rules/entering.mjs'
P = 'game/engine/script/effects/permanents.mjs'
T = 'game/engine/rules/trigger.mjs'
IX = 'game/engine/cards/index.mjs'
VO = 'game/engine/vocabulary.mjs'
BREAKS = [
    ('ability cost increase: tapped for with no printed mana', A,
     'if (printed.length > 1 || (printed.length === 0 && more === 0) || cost',
     'if (printed.length !== 1 || cost'),
    ('ability cost increase: counted into what is tapped for', A,
     '  bill.generic += more;\n',
     ''),
    ('ability cost increase: not owed from the pool beside the taps', A,
     'costPayment(state, player, id, rest, X ?? 0, abilityCostIncrease(state, player)) !== null && abilityFunding',
     'costPayment(state, player, id, rest, X ?? 0, 0) !== null && abilityFunding'),
    ('copied counters: brought by the exception', E,
     '      if (awaiting.copy?.except?.copiedCounters === true)\n',
     '      if (false)\n'),
    ('copied counters: the same number', E,
     '          if (count > 0) counters[counter] = (counters[counter] ?? 0) + count;\n',
     '          if (count > 0) counters[counter] = (counters[counter] ?? 0) + 1;\n'),
    ('becomes saddled: an event', P,
     '  if (params.rule === "saddled" && Array.isArray(params.targets))\n',
     '  if (false)\n'),
    ('becomes saddled: counted each turn', P,
     '      recordUse(state, id, "saddled");\n',
     ''),
    ('becomes saddled: the first time each turn only', T,
     ' && (condition.firstTime !== true || fields.time === 1) ? [{card: sourceId}] : [];',
     ' ? [{card: sourceId}] : [];'),
    ('becomes saddled: this Mount only', T,
     '    return fields.card?.cardId === sourceId && (condition.firstTime',
     '    return true && (condition.firstTime'),
    ('becomes saddled: a trigger a card may name', IX,
     '  "becomes saddled": (t) => ((t.who ?? "self") === "self" ? {on: "GameEventCardSaddled", who: "self", ...(t.firstTime === true ? {firstTime: true} : {})} : null),',
     '  "becomes saddled": () => null,'),
    ('becomes saddled: firstTime carried', IX,
     ' who: "self", ...(t.firstTime === true ? {firstTime: true} : {})} : null),',
     ' who: "self"} : null),'),
    ('becomes saddled: a trigger event', VO,
     '  "becomes saddled",\n',
     ''),
]
