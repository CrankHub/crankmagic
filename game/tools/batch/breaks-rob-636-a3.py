# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-636 card load, lane A3: a fact about a target scaled -- "damage equal to TWICE ITS POWER" (Animist's Might; CR 608.2h,
107.1) -- `times` and `plus` beside a `{powerOf: {target: n}}` read as an amount's count is (script/bind.mjs, scaledFact);
and Warden of the Grove's endure X (CR 701.63a) guards: endure 0 does nothing, and a creature gone before the trigger
resolves gets the Spirit alone. One break for each change -- each guard, each branch -- and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-636-a3.py
"""
SUITES = [
    'tests/engine-targets.mjs',
    'tests/engine-cards.mjs',
]

BIND = 'game/engine/script/bind.mjs'
WARDEN = 'game/engine/cards/w/warden-of-the-grove.json'

BREAKS = [
    # ---- a fact about a target, scaled ----
    ('636-a3: the fact is scaled where it is bound', BIND,
     '  return scaledFact(value, readFact(key, value, context, state), context);\n',
     '  return readFact(key, value, context, state);\n'),
    ('636-a3: only a fact with times or plus is scaled', BIND,
     '  if (!Number.isFinite(fact) || !("times" in value || "plus" in value)) return fact;\n',
     '  if (!Number.isFinite(fact)) return fact;\n'),
    ('636-a3: times "X" is the X chosen', BIND,
     '  const times = value.times === "X" ? Math.max(0, context.x ?? 0) : value.times ?? 1;\n',
     '  const times = value.times ?? 1;\n'),
    ('636-a3: times multiplies', BIND,
     '  const total = fact * times + (value.plus ?? 0);\n',
     '  const total = fact + (value.plus ?? 0);\n'),
    ('636-a3: plus adds', BIND,
     '  const total = fact * times + (value.plus ?? 0);\n',
     '  const total = fact * times;\n'),
    ('636-a3: at least 0', BIND,
     '  return times < 0 || value.signed === true ? total : Math.max(0, total);\n',
     '  return total;\n'),
    ('636-a3: signed keeps it below zero', BIND,
     '  return times < 0 || value.signed === true ? total : Math.max(0, total);\n',
     '  return times < 0 ? total : Math.max(0, total);\n'),
    # ---- Warden of the Grove's endure X ----
    ('636-a3: endure 0 does nothing', WARDEN,
     '              "atLeast": 1\n',
     '              "atLeast": 0\n'),
    ('636-a3: the creature still on the battlefield, or the Spirit alone', WARDEN,
     '              "zone": "battlefield"\n',
     '              "types": ["Creature"]\n'),
]
