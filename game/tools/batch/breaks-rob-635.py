# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-635: naming a card (CR 201.3; Tamiyo, Collector of Tales) never offers hundreds of names in one question -- under a
letter, ranges of names until they fit a step, labeled by their first and last names, with "Back" one step up. One break
for each change, and the suite that catches it:

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-635.py
"""
SUITES = [
    'tests/engine-name-question.mjs',
    'tests/engine-rules-rw-4.mjs',
]

ASKING = 'game/engine/script/effects/asking.mjs'
SCENARIO = 'game/engine/cards/scenario.mjs'

BREAKS = [
    # ---- the bound ----
    ('635: names that fit are offered, more are ranged', ASKING,
     '  if (names.length <= NAMES_PER_STEP) return {lo, names, ranges: null};\n', '  return {lo, names, ranges: null};\n'),
    ('635: at most the bound of ranges', ASKING,
     '  const parts = Math.min(NAMES_PER_STEP, Math.ceil(count / NAMES_PER_STEP));\n', '  const parts = Math.ceil(count / NAMES_PER_STEP);\n'),
    ('635: ranges of nearly equal size', ASKING,
     '  for (let i = 0, lo = 0; i < parts; i += 1) { const hi = lo + size + (i < extra ? 1 : 0); out.push([lo, hi]); lo = hi; }\n',
     '  for (let i = 0, lo = 0; i < parts; i += 1) { const hi = i === parts - 1 ? count : lo + size; out.push([lo, hi]); lo = hi; }\n'),
    # ---- every name reached once ----
    ('635: a range chosen is narrowed to', ASKING,
     '  const [lo, hi] = (awaiting.ranges ?? []).at(-1) ?? [0, all.length];\n', '  const [lo, hi] = [0, all.length];\n'),
    ('635: a range is kept in the letter\'s indices', ASKING,
     '    range: [lo + a, lo + b],\n', '    range: [a, b],\n'),
    # ---- the labels ----
    ('635: a label tells its range from the next', ASKING,
     '  return a.slice(0, Math.min(a.length, Math.max(min, n + 1))).trimEnd();\n', '  return a.slice(0, min).trimEnd();\n'),
    ('635: a label names its first and last names', ASKING,
     '  return first === last ? first : `${first}\\u2013${last}`;\n', '  return first;\n'),
    ('635: each step its own id', ASKING,
     '${awaiting.letter}${top ? `:${top[0]}-${top[1]}` : ""}`;\n', '${awaiting.letter}`;\n'),
    # ---- Back ----
    ('635: Back out of a range', ASKING,
     '      const ranges = (awaiting.ranges ?? []).slice(0, -1), rangeLabels = (awaiting.rangeLabels ?? []).slice(0, -1);\n',
     '      const ranges = [], rangeLabels = [];\n'),
    ('635: Back is offered', ASKING,
     '      options: [...offered.map((label, index) => ({index, label})), {index: offered.length, label: "Back"}]};\n',
     '      options: offered.map((label, index) => ({index, label}))};\n'),
    # ---- the scenario runner's way to a name ----
    ('635: stepTowardName finds the range', ASKING,
     '  return step.ranges.findIndex(({range: [lo, hi]}) => at >= lo && at < hi);\n', '  return 0;\n'),
    ('635: stepTowardName refuses a name not allowed', ASKING, '  if (at < 0) return -1;\n', ''),
]
