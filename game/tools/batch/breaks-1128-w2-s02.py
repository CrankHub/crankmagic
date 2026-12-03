# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# Card load 2026-11-28, Wave 2 path W2-S02 (ROB-558): one break per engine change -- the werewolves' "last turn"
# (Duskwatch Recruiter // Krallenhorde Howler; CR 603.4, 701.27a): each player's spells of the turn that ended, kept by
# rules/turn.mjs, and the condition script/condition.mjs reads them with -- and Garruk, Cursed Huntsman's -6 learned
# by the sentence library from Elspeth, Sun's Champion's -7 (CR 606.4, 613.4c): a loyalty cost the slot negated, a layer
# never a slot (cards/sentences.mjs).
SUITES = ['tests/engine-load-1128-w2-s02.mjs']
COND = 'game/engine/script/condition.mjs'
SENT = 'game/engine/cards/sentences.mjs'
BREAKS = [
    ('the turn that ended is kept', 'game/engine/rules/turn.mjs',
     '    state.spellsLastTurn = state.players.map((player) => (player.castThisTurn ?? []).length);\n',
     ''),
    ('counted per player, before the count is cleared', 'game/engine/rules/turn.mjs',
     '    state.spellsLastTurn = state.players.map((player) => (player.castThisTurn ?? []).length);\n',
     '    state.spellsLastTurn = state.players.map(() => 0);\n'),
    ('"none": any spell last turn says no', COND,
     '    if (condition.spellsCastLastTurn === "none" && counts.some((n) => n > 0)) return false;\n',
     ''),
    ('"two by a player": fewer says no', COND,
     '    if (condition.spellsCastLastTurn === "two by a player" && !counts.some((n) => n >= 2)) return false;\n',
     ''),
    ('"two by a player": two, not one', COND,
     '!counts.some((n) => n >= 2)) return false;\n',
     '!counts.some((n) => n >= 1)) return false;\n'),
    ('"two by a player": one player\'s, not everyone\'s together', COND,
     '!counts.some((n) => n >= 2)) return false;\n',
     '!(counts.reduce((a, n) => a + n, 0) >= 2)) return false;\n'),
    ('the first turn: no record, none cast', COND,
     '    const counts = state.spellsLastTurn ?? [];\n',
     '    const counts = state.spellsLastTurn ?? [1];\n'),
    ('a condition key the schema knows', COND,
     '  "spellsCastLastTurn",\n',
     ''),
    ('its values checked', COND,
     '  if ("spellsCastLastTurn" in condition && !["none", "two by a player"].includes(condition.spellsCastLastTurn)) problems.push(',
     '  if (false) problems.push('),
    ('a loyalty cost "-N" is its slot, negated', SENT,
     '    if (typeof v === "number" && v < 0 && key === "loyalty" && numbers.has(String(-v))) return {$slot: pop(numbers, String(-v)), negate: true};\n',
     ''),
    ('the negated slot filled negative', SENT,
     ': v.negate ? -s.v : s.v;',
     ': s.v;'),
    ('only a loyalty atom\'s amount is a loyalty cost', SENT,
     'k === "amount" && v.atom === "loyalty" ? "loyalty" : k);',
     'k);'),
    ('a layer is never a number of the sentence\'s', SENT,
     '    if (typeof v === "number" && key === "layer") return v;\n',
     ''),
]
