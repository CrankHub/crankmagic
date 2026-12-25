# Copyright (c) 2026 Rob Minor. All rights reserved. See LICENSE.
# ROB-669 (Rob, 2026-12-21: "only the precons are the population AI randomly selects from ... by default, only precons"):
# the AI pool is the precons alone, sent as precons, and Choose a deck lists nothing of CrankMagic's own beside them. Each
# break puts back a part of what was taken out, and tests/table-setup.mjs catches it:
#
#     python3 game/tools/batch/breaks.py game/tools/batch/breaks-rob-669.py
SUITES = ['tests/table-setup.mjs']
TABLE = 'crankmagic-table.js'
BREAKS = [
    ('another data file read into the AI pool', TABLE,
     '    const [latest, all] = await Promise.all([get("preconsLatest"), get("precons")]);',
     '    const [latest, all] = await Promise.all([get("preconsLatest"), get("precons"), fetch("/house").catch(() => null)]);'),
    ('a deck sent with more than a precon carries', TABLE,
     'const seatDeck = (d) => ({name: d.name, commander: [...d.commander], cards: [...d.cards]});',
     'const seatDeck = (d) => ({name: d.name, commander: [...d.commander], cards: [...d.cards], bracket: 3});'),
    ('a precon renamed as something else', TABLE,
     'const seatDeck = (d) => ({name: d.name,',
     'const seatDeck = (d) => ({name: `${d.name} (house deck)`,'),
    ('another list in the chooser beside the precons', TABLE,
     '${shared}${precons}</div>',
     '${shared}<section aria-label="House decks"><h3>House decks</h3><ul class="cm-table-decks" data-precon-group="house"></ul></section>${precons}</div>'),
]
