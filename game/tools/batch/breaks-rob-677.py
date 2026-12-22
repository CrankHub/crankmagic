# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-677: a table is asked about each card name once for the page's life, and only a well-formed answer is kept. Each
# break undoes a part of that, and tests/table-setup.mjs catches it:
#
#     python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-677.py
SUITES = ['tests/table-setup.mjs']
TABLE = 'crankmagic-table.js'
BREAKS = [
    ('every question asks every name again', TABLE,
     '    const ask = wanted.filter((n) => !kept.has(n));',
     '    const ask = wanted;'),
    ('a malformed answer is taken as an answer', TABLE,
     '      if (!answer || !Array.isArray(answer.unknown)) throw Error("Deck verification is unavailable. Choose its deck when the table can be checked.");\n      const unknown = new Set(answer.unknown);',
     '      const unknown = new Set(Array.isArray(answer && answer.unknown) ? answer.unknown : []);'),
    ('the deck counts ask the table again', TABLE,
     '    try {unknown = await tableUnknown(current.tableId, names);} catch {return;}',
     '    try {unknown = new Set((await api("POST", `${tableUrl(current.tableId)}/known`, {names})).unknown || []);} catch {return;}'),
]
