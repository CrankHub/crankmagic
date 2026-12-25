# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
"""ROB-694: "another" in a resolving condition with its source gone, and a morph or disguise permanent turned face up with more
than one way to tap for it. tests/engine-libload-l6.mjs (Splitskin Doll's scenarios) and
tests/engine-load-1128-w1-s02.mjs (Voidmage Prodigy's); tests/engine-cards.mjs runs both too.

    python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-694.py
"""
SUITES = ['tests/engine-libload-l6.mjs', 'tests/engine-load-1128-w1-s02.mjs']
BREAKS = [
    ('the count not told what its source last was', 'game/engine/script/condition.mjs',
     '...(about ? {about} : {}), ...(lastKnown ? {lastKnown} : {})})) continue;',
     '...(about ? {about} : {})})) continue;'),
    ('a turn face up weighed as a cast face down', 'game/engine/rules/actions.mjs',
     ': action?.kind === "cast" && action?.disguise === true ? withFaceDown(',
     ': action?.disguise === true ? withFaceDown('),
]
