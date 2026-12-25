# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-677: each card name is asked once a session for every table of its kind (playtest or not), kept in the tab's session,
# questions of one kind wait their turn, and only a well-formed answer is kept or read back. Each break undoes a part of
# that, and tests/table-setup.mjs catches it:
#
#     python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-677.py
SUITES = ['tests/table-setup.mjs']
TABLE = 'crankmagic-table.js'
BREAKS = [
    ('every question asks every name again', TABLE,
     'const kept = known.answers, ask = wanted.filter((n) => !kept.has(n));',
     'const kept = known.answers, ask = wanted;'),
    ('a malformed answer is taken as an answer', TABLE,
     '        if (!answer || !Array.isArray(answer.unknown)) throw Error("Deck verification is unavailable. Choose its deck when the table can be checked.");\n        const unknown = new Set(answer.unknown);',
     '        const unknown = new Set(Array.isArray(answer && answer.unknown) ? answer.unknown : []);'),
    ('the deck counts ask the table again', TABLE,
     '    try {unknown = await tableUnknown(current, names);} catch {return;}',
     '    try {unknown = new Set((await api("POST", `${tableUrl(current.tableId)}/known`, {names})).unknown || []);} catch {return;}'),
    ('the answers kept for this page only', TABLE,
     '        try {sessionStorage.setItem(KNOWN_KEY + known.kind, JSON.stringify(Object.fromEntries(kept)));} catch {/* kept for this page only */}',
     ''),
    ('nothing kept read back', TABLE,
     '      try {kept = JSON.parse(sessionStorage.getItem(KNOWN_KEY + kind) || "null");} catch {/* nothing kept: ask */}',
     ''),
    ('a stored value read as an answer whatever it is', TABLE,
     'Object.entries(kept).filter(([, v]) => typeof v === "boolean")',
     'Object.entries(kept)'),
    ('a playtest table answered as any table', TABLE,
     '    const kind = table && table.playtest ? "playtest" : "table";',
     '    const kind = "table";'),
    ('two questions at once both ask', TABLE,
     '    const asked = known.turn.then(async () => {',
     '    const asked = Promise.resolve().then(async () => {'),
]
