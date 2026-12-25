# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""Card load 2026-11-28, path R1 (ROB-561, ROB-562): "whenever a spell or ability you control counters a spell" (Baral, Chief of
Compliance; CR 701.6a, 603.2), and a spell copy controlled, and its targets chosen anew, by the triggering spell's caster (Bonus
Round; CR 707.10c). One break for each engine change -- each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rules-1128-r1.py
"""
SUITES = [
    'tests/engine-load-1128-r1.mjs',
    'tests/engine-vocabulary.mjs',
]

INDEX = 'game/engine/cards/index.mjs'
TRIGGER = 'game/engine/rules/trigger.mjs'
ZONES = 'game/engine/script/effects/zones.mjs'
ASKING = 'game/engine/script/effects/asking.mjs'
BIND = 'game/engine/script/bind.mjs'
VOCABULARY = 'game/engine/vocabulary.mjs'
CONSTRUCTS = 'game/tools/engine-constructs.mjs'

BREAKS = [
    # ---- the counter trigger (Baral; CR 701.6a, 603.2) ----
    ('countered: who countered it, on the event', ZONES,
     '      counteredBy: context?.controller,\n',
     ''),
    ('countered: the trigger kind', INDEX,
     '  countered: (t) => ((t.by ?? "you") === "you" ? {on: "GameEventSpellResolved", countered: true, by: "you"} : null),\n',
     ''),
    ('countered: only by you is built', INDEX,
     '  countered: (t) => ((t.by ?? "you") === "you" ?',
     '  countered: (t) => (true ?'),
    ('countered: a spell, not an ability', TRIGGER,
     '    if (fields.kind !== "spell") return [];\n',
     ''),
    ('countered: by you, not an opponent', TRIGGER,
     '    return whoseIs(condition.by ?? "you", fields.counteredBy, controller) ? [{}] : [];\n',
     '    return [{}];\n'),
    ('countered: a trigger event of the vocabulary', VOCABULARY,
     '  "countered",\n',
     ''),
    ('countered: Forge\'s Countered mapped', CONSTRUCTS,
     '  Countered: "countered",\n',
     ''),
    # ---- the copy its caster controls (Bonus Round; CR 707.10c) ----
    ('copySpell: the copier, when named', ASKING,
     '    if (params.controller !== undefined) return copySpell.open(',
     '    if (false) return copySpell.open('),
    ('delayed trigger: "that player" kept for the event', BIND,
     '["targets", "spells", "who", "toPlayer", "chooser", "controller"]',
     '["targets", "spells", "who", "toPlayer", "chooser"]'),
]
