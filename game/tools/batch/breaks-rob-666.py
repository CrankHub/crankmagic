# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-666 (Rob, 2026-12-21): every precon loaded is open to AI seats, and an AI seat's deck is chosen at random among those the
# table can play, precons alone (ROB-669 took the house decks back out). One break per part of the change, each caught by
# tests/table-setup.mjs:
#
#     python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-666.py
SUITES = ['tests/table-setup.mjs']
TABLE = 'crankmagic-table.js'
BREAKS = [
    ('every precon loaded, not only the newest release', TABLE,
     'return ordered.map((d) => {',
     'return ordered.filter((d) => newest.has(d.id)).map((d) => {'),
    ('the newest release first, then the most recently released', TABLE,
     '|| when(b).localeCompare(when(a)) ||',
     '|| when(a).localeCompare(when(b)) ||'),
    ('an AI seat\'s precon chosen at random', TABLE,
     'candidates=shuffled(lists.filter(',
     'candidates=(lists.filter('),
    ('a different precon for each AI seat while there are enough', TABLE,
     'const order=[...candidates.filter(d=>!taken.has(d.id)),',
     'const order=[...candidates.filter(d=>true),'),
    ('a seat repeats a precon once every one is taken', TABLE,
     '...candidates.filter(d=>!taken.has(d.id)),...candidates.filter(d=>taken.has(d.id))];',
     '...candidates.filter(d=>!taken.has(d.id))];'),
    ('the table asked in parts', TABLE,
     'for (let i = 0; i < ask.length; i += KNOWN_BATCH) {\n        const part = ask.slice(i, i + KNOWN_BATCH), answer',
     'for (let i = 0; i < ask.length; i += ask.length) {\n        const part = ask.slice(i, i + KNOWN_BATCH), answer'),
    ('every part\'s answer joined', TABLE,
     'for (const n of part) kept.set(n, !unknown.has(n));',
     'if (!i) for (const n of part) kept.set(n, !unknown.has(n));'),
    ('a malformed part is a failure', TABLE,
     'if (!answer || !Array.isArray(answer.unknown)) throw Error("Deck verification is unavailable. Choose its deck when the table can be checked.");',
     'if (!answer || !Array.isArray(answer.unknown)) continue;'),
    ('the chooser lists the older precons', TABLE,
     '${olderPrecons.map(preconRow).join("")}',
     ''),
    ('the newest release on its own list', TABLE,
     'newestPrecons = availablePrecons.filter((d) => d.latest),',
     'newestPrecons = availablePrecons.filter((d) => true),'),
]
